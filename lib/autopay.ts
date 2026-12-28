import crypto from "crypto";
import axios from "axios";
import Razorpay from "razorpay";
import { env } from "@/environment";
import AutopayChargeModel from "@/models/AutopayCharge";
import AutopayMandateModel from "@/models/AutopayMandate";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import Notification from "@/models/Notification";
import PropertyModel from "@/models/Property";
import UserModel from "@/models/User";
import { notifyAdmin } from "@/lib/admin-notify";
import { propertyHasModule } from "@/lib/plan-access";
import { formatMoney } from "@/lib/format";
import { BookingStatus, InvoiceStatus, TransactionType } from "@/utils/contants";
import { ensurePayToken } from "@/utils/tenantPaymentLink";

/**
 * UPI Autopay through Razorpay recurring payments.
 *
 * 1. The tenant approves a mandate once (createAutopaySetup -> Razorpay Checkout -> syncMandate).
 * 2. The daily job debits each due invoice (chargeDueInvoices). Razorpay sends the tenant the
 *    pre-debit notice and takes the money about 25 hours later.
 * 3. The webhook settles the result; the daily job re-checks anything the webhook missed.
 *
 * Money goes to the Rentities Razorpay account, so this only runs for properties where Rentities
 * collects rent online (is_paymentRecieveSelf === false).
 */

const DUE = [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE];
const HOUR = 60 * 60_000;
/** Above this, UPI asks the tenant to approve every single debit. */
export const NO_PIN_LIMIT = 15_000;
/** Razorpay's highest UPI mandate for ordinary merchants. */
const MANDATE_LIMIT = 99_999;
const MAX_ATTEMPTS = 2;
/** The debit lands about a day after it is requested, so ask two days before the due date. */
const CHARGE_BEFORE_DUE = 48 * HOUR;
const RETRY_AFTER = 48 * HOUR;

const paise = (rupees: number) => Math.round(Number(rupees) * 100);
const errorText = (error: any) =>
  String(error?.error?.description || error?.response?.data?.error?.description || error?.message || "Unknown error").slice(0, 300);

const configured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
const client = (): any => new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });

/**
 * The most one debit may take: 1.5 x rent leaves room for a small rise or a carried-forward balance.
 * Rents within the no-PIN limit stay within it, because some UPI apps refuse larger mandates.
 */
export function mandateMaxAmount(rent: number) {
  const withRoom = Math.ceil((rent * 1.5) / 100) * 100;
  return Math.min(withRoom, rent <= NO_PIN_LIMIT ? NO_PIN_LIMIT : MANDATE_LIMIT);
}

export async function autopayUrlFor(user: any) {
  const token = await ensurePayToken(user);
  const base = String(env.APP_URL).replace(/\/$/, "");
  return token ? `${base}/autopay/${encodeURIComponent(token)}` : `${base}/user/dashboard`;
}

export type AutopayState = {
  status: "off" | "pending" | "active" | "paused";
  available: boolean;
  reason: string;
  maxAmount: number;
  approveEachTime: boolean;
};

/** Whether a booking has Autopay, and if not, whether it could. */
export async function bookingAutopay(booking: any, property?: any): Promise<AutopayState> {
  const rent = Number(booking.amount || 0);
  const mandate: any = await AutopayMandateModel.findOne({ bookingId: booking._id, status: { $in: ["pending", "active", "paused"] } })
    .sort({ createdAt: -1 }).lean();
  const live = mandate && mandate.status !== "pending" ? mandate : null;
  property ||= await PropertyModel.findById(booking.propertyId).select("is_paymentRecieveSelf").lean();

  let reason = "";
  if (property?.is_paymentRecieveSelf !== false) reason = "Your property collects rent straight to the owner's bank or UPI, so Autopay isn't available.";
  else if (!configured()) reason = "Autopay isn't switched on yet.";
  else if (booking.status !== BookingStatus.CHECKED_IN || !booking.frequency) reason = "Autopay is only for tenants who are checked in and pay rent regularly.";
  else if (rent < 1 || rent > MANDATE_LIMIT) reason = `Autopay works for rent up to ${formatMoney(MANDATE_LIMIT)}.`;
  // An Autopay that is already on keeps collecting; the plan only decides whether a new one can start.
  else if (!live && !(await propertyHasModule(booking.propertyId?._id || booking.propertyId, "automaticRentCollection")))
    reason = "Autopay isn't available for this property.";

  return {
    status: mandate?.status || "off",
    available: !reason && !live,
    reason,
    maxAmount: live?.maxAmount ?? (rent > 0 ? mandateMaxAmount(rent) : 0),
    approveEachTime: rent > NO_PIN_LIMIT,
  };
}

/** Creates the Razorpay order the tenant approves. The oldest unpaid invoice is paid in the same step. */
export async function createAutopaySetup(user: any, booking: any, property: any) {
  const state = await bookingAutopay(booking, property);
  if (!state.available) return { status: 409, error: state.reason || "Autopay is already on for this stay." };

  const maxAmount = state.maxAmount;
  const invoice: any = await InvoiceModel.findOne({
    bookingId: booking._id, status: { $in: DUE }, deleted: false, disabled: false, amount: { $gte: 1, $lte: maxAmount }, autopayStatus: { $ne: "processing" },
  }).sort({ dueDate: 1 }).lean();
  const amount = invoice ? Number(invoice.amount) : 1;

  // Opening the page twice reuses the same order, so the tenant can't approve two mandates.
  const recent: any = await AutopayMandateModel.findOne({
    bookingId: booking._id, status: "pending", authAmount: amount, maxAmount,
    authInvoiceId: invoice?._id ?? null, authPaymentId: null, createdAt: { $gt: new Date(Date.now() - 24 * HOUR) },
  }).sort({ createdAt: -1 }).lean();
  let orderId = recent?.authOrderId;
  let customerId = recent?.customerId;

  if (!recent) {
    const razorpay = client();
    const customer = await razorpay.customers.create({
      name: `${user.firstName || ""} ${user.lastName || ""}`.trim().slice(0, 50) || "Tenant",
      contact: contactOf(user),
      email: emailOf(user),
      fail_existing: 0,
    });
    customerId = customer.id;
    const order = await razorpay.orders.create({
      amount: paise(amount),
      currency: "INR",
      customer_id: customerId,
      method: "upi",
      payment_capture: true,
      receipt: `autopay-${booking._id}`.slice(0, 40),
      notes: { purpose: "autopay_setup", bookingId: String(booking._id), ...(invoice ? { invoiceId: String(invoice._id) } : {}) },
      token: {
        max_amount: paise(maxAmount),
        expire_at: Math.floor(Date.now() / 1000) + 5 * 365 * 24 * 3600,
        // Rent dates and carried-forward amounts vary, so no fixed cycle.
        frequency: "as_presented",
      },
    });
    orderId = order.id;
    await AutopayMandateModel.create({
      businessId: booking.businessId, propertyId: booking.propertyId, bookingId: booking._id, userId: booking.userId,
      maxAmount, customerId, authOrderId: orderId, authAmount: amount, authInvoiceId: invoice?._id,
    });
  }

  return {
    status: 200,
    checkout: {
      key: env.RAZORPAY_KEY_ID, orderId, customerId, amount, currency: "INR",
      name: property?.name || "Rentities",
      description: invoice ? `Autopay setup and invoice ${invoice.invoiceId}` : "Autopay setup",
    },
  };
}

const contactOf = (user: any) => `${user.countryCode || "+91"}${user.phone || ""}`.replace(/[^\d+]/g, "");
// Razorpay needs an email on every recurring payment; many tenants have none.
const emailOf = (user: any) => user.email || env.AUTOPAY_FALLBACK_EMAIL;

export function checkoutSignatureMatches(orderId: string, paymentId: string, signature: string) {
  const expected = crypto.createHmac("sha256", env.RAZORPAY_KEY_SECRET || "").update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ""));
  return Boolean(env.RAZORPAY_KEY_SECRET) && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Marks an unpaid invoice paid once. If it was already settled another way, tells the admin to refund. */
export async function settleInvoice(invoiceId: unknown, paymentId: string) {
  const paid: any = await InvoiceModel.findOneAndUpdate(
    { _id: invoiceId, status: { $in: DUE } },
    { status: InvoiceStatus.PAID, balance: 0, paymentId, paidAt: new Date(), paymentGateway: TransactionType.RAZORPAY, autopayStatus: null },
    { new: true }
  );
  if (paid) return paid;
  const current: any = await InvoiceModel.findById(invoiceId).select("invoiceId paymentId").lean();
  if (current?.paymentId !== paymentId) {
    await notifyAdmin({
      type: "invoice", title: "Rent may have been paid twice", href: "/admin/payments",
      message: `Razorpay payment ${paymentId} arrived for ${current?.invoiceId || "an invoice"}, which was already settled. Check it and refund the tenant if needed.`,
    });
  }
  return null;
}

async function notifyBoth(row: any, title: string, tenantMessage: string, ownerMessage = tenantMessage) {
  try {
    const tenant: any = await UserModel.findById(row.userId).select("firstName lastName").lean();
    const name = `${tenant?.firstName || "Tenant"} ${tenant?.lastName || ""}`.trim();
    await Notification.create({ businessId: row.businessId, userId: row.userId, title, message: tenantMessage, href: "/user/invoices" });
    await Notification.create({ businessId: row.businessId, title, message: `${name}: ${ownerMessage}`, href: "/business/invoices" });
  } catch (error: any) {
    console.error("Autopay notification failed:", error?.message);
  }
}

/**
 * Brings a mandate in line with Razorpay. Safe to call repeatedly and from any order of events:
 * the checkout page, the webhook and the daily job all use it.
 */
export async function syncMandate(mandate: any, paymentId?: string): Promise<string> {
  const razorpay = client();
  let payment: any = null;
  const knownPayment = paymentId || mandate.authPaymentId;
  if (knownPayment) payment = await razorpay.payments.fetch(knownPayment);
  else {
    const attempts = await razorpay.orders.fetchPayments(mandate.authOrderId);
    payment = attempts?.items?.find((p: any) => p.status === "captured") || null;
  }
  if (!payment || payment.order_id !== mandate.authOrderId || payment.status !== "captured") return mandate.status;

  const tokenId = payment.token_id || mandate.tokenId;
  const first: any = await AutopayMandateModel.findOneAndUpdate(
    { _id: mandate._id, authPaymentId: null },
    { authPaymentId: payment.id, ...(tokenId ? { tokenId } : {}) },
    { new: true }
  );
  if (first && mandate.authInvoiceId) await settleInvoice(mandate.authInvoiceId, payment.id);
  if (first && !mandate.authInvoiceId) {
    try {
      await razorpay.payments.refund(payment.id, { amount: paise(mandate.authAmount) });
      await AutopayMandateModel.findByIdAndUpdate(mandate._id, { refundedAt: new Date() });
    } catch (error) {
      console.error("Autopay ₹1 refund failed:", errorText(error));
    }
  }
  if (!tokenId) return mandate.status;
  const token = await razorpay.customers.fetchToken(mandate.customerId, tokenId);
  return applyTokenStatus({ ...mandate, tokenId }, token?.recurring_details?.status, token?.recurring_details?.failure_reason);
}

const TOKEN_STATUS: Record<string, string> = {
  confirmed: "active", paused: "paused", rejected: "rejected", cancelled: "cancelled", cancellation_initiated: "cancelled",
};

/** Applies a Razorpay token status. A cancelled or rejected mandate never comes back to life. */
export async function applyTokenStatus(mandate: any, tokenStatus?: string, reason?: string): Promise<string> {
  const status = TOKEN_STATUS[String(tokenStatus)];
  if (!status || status === mandate.status) return mandate.status;
  const ended = status === "cancelled" || status === "rejected";
  const updated: any = await AutopayMandateModel.findOneAndUpdate(
    { _id: mandate._id, status: { $nin: [status, "cancelled", "rejected"] } },
    { status, reason: reason || "", tokenId: mandate.tokenId, ...(status === "active" ? { activatedAt: new Date() } : {}), ...(ended ? { endedAt: new Date() } : {}) },
    { new: true }
  );
  if (!updated) return mandate.status;

  if (status === "active") {
    const other: any = await AutopayMandateModel.findOne({ bookingId: mandate.bookingId, status: "active", _id: { $ne: mandate._id } }).lean();
    if (other) {
      await cancelMandate(updated, "Duplicate approval");
      return "cancelled";
    }
    await notifyBoth(updated, "UPI Autopay is on", `Rent up to ${formatMoney(updated.maxAmount)} will be collected automatically.`);
  } else if (mandate.status === "active" || mandate.status === "paused") {
    await notifyBoth(updated, status === "paused" ? "UPI Autopay paused" : "UPI Autopay stopped", "Please pay rent from the payment link until Autopay is on again.", "rent will not be collected automatically.");
  }
  return status;
}

/** Cancels at Razorpay first: the mandate is only shown as off once no more money can be taken. */
export async function cancelMandate(mandate: any, reason: string) {
  if (mandate.tokenId) {
    await axios.put(
      `https://api.razorpay.com/v1/customers/${encodeURIComponent(mandate.customerId)}/tokens/${encodeURIComponent(mandate.tokenId)}/cancel`,
      {},
      { auth: { username: env.RAZORPAY_KEY_ID, password: env.RAZORPAY_KEY_SECRET }, timeout: 15_000 }
    );
  }
  await AutopayMandateModel.findByIdAndUpdate(mandate._id, { status: "cancelled", reason, endedAt: new Date() });
}

/** Records the final result of a debit. Returns false when the order isn't an Autopay charge. */
export async function settleCharge(orderId: string, payment: { id?: string; status: string; reason?: string }) {
  const charge: any = await AutopayChargeModel.findOne({ orderId }).lean();
  if (!charge) return false;
  if (payment.status === "captured") {
    // A bank can confirm late, after the attempt was written off, so "failed" may still become "paid".
    const updated = await AutopayChargeModel.findOneAndUpdate({ _id: charge._id, status: { $ne: "paid" } }, { status: "paid", paymentId: payment.id, reason: "" });
    if (updated) {
      const invoice: any = await settleInvoice(charge.invoiceId, payment.id!);
      if (invoice) await notifyBoth(charge, "Rent collected by Autopay", `${formatMoney(charge.amount)} was paid for ${invoice.invoiceId}.`);
    }
  } else if (payment.status === "failed") {
    await failCharge(charge, payment.reason || "The bank declined the payment", payment.id);
  }
  return true;
}

async function failCharge(charge: any, reason: string, paymentId?: string) {
  const updated = await AutopayChargeModel.findOneAndUpdate({ _id: charge._id, status: "processing" }, { status: "failed", reason, paymentId });
  if (!updated) return;
  await InvoiceModel.findOneAndUpdate({ _id: charge.invoiceId, autopayStatus: "processing" }, { autopayStatus: "failed" });
  await notifyBoth(charge, "Autopay payment failed", `${formatMoney(charge.amount)} could not be collected: ${reason}. Please pay from the payment link.`, `${formatMoney(charge.amount)} could not be collected: ${reason}.`);
}

/** The daily job: tidy up mandates, chase unanswered debits, then request the debits that are due. */
export async function runAutopay(now = new Date()) {
  if (!configured()) return { charged: 0 };
  await finishPendingMandates(now);
  await reconcileCharges(now);
  return { charged: await chargeDueInvoices(now) };
}

async function finishPendingMandates(now: Date) {
  const pending: any[] = await AutopayMandateModel.find({ status: "pending", createdAt: { $gt: new Date(now.getTime() - 7 * 24 * HOUR) } }).lean();
  for (const mandate of pending) {
    try {
      await syncMandate(mandate);
    } catch (error) {
      console.error("Autopay mandate check failed:", errorText(error));
    }
  }
}

async function reconcileCharges(now: Date) {
  const waiting: any[] = await AutopayChargeModel.find({ status: "processing", createdAt: { $lt: new Date(now.getTime() - 36 * HOUR) } }).lean();
  for (const charge of waiting) {
    try {
      const attempts = charge.orderId ? (await client().orders.fetchPayments(charge.orderId))?.items || [] : [];
      const done = attempts.find((p: any) => p.status === "captured");
      const open = attempts.some((p: any) => p.status === "created" || p.status === "authorized");
      if (done) await settleCharge(charge.orderId, { id: done.id, status: "captured" });
      else if (!open) {
        const failed = attempts.find((p: any) => p.status === "failed");
        await failCharge(charge, failed?.error_description || "Razorpay has no payment for this debit", failed?.id);
      }
    } catch (error) {
      console.error("Autopay charge check failed:", errorText(error));
    }
  }
}

async function chargeDueInvoices(now: Date) {
  const mandates: any[] = await AutopayMandateModel.find({ status: "active", tokenId: { $ne: null } }).lean();
  let charged = 0;
  for (const mandate of mandates) {
    try {
      const booking: any = await BookingModel.findById(mandate.bookingId).select("status deleted disabled").lean();
      if (!booking || booking.deleted || booking.disabled || booking.status !== BookingStatus.CHECKED_IN) {
        await cancelMandate(mandate, "The stay has ended");
        continue;
      }
      const property: any = await PropertyModel.findById(mandate.propertyId).select("is_paymentRecieveSelf").lean();
      if (property?.is_paymentRecieveSelf !== false) continue;
      if (await chargeOldestInvoice(mandate, now)) charged += 1;
    } catch (error) {
      console.error("Autopay charge failed:", errorText(error));
    }
  }
  return charged;
}

async function chargeOldestInvoice(mandate: any, now: Date) {
  // One debit at a time per mandate; Razorpay asks merchants to wait for the previous result.
  if (await AutopayChargeModel.exists({ mandateId: mandate._id, status: "processing" })) return false;
  const invoices: any[] = await InvoiceModel.find({
    bookingId: mandate.bookingId, status: { $in: DUE }, deleted: false, disabled: false,
    amount: { $gte: 1, $lte: mandate.maxAmount }, dueDate: { $lte: new Date(now.getTime() + CHARGE_BEFORE_DUE) }, autopayStatus: { $ne: "processing" },
  }).sort({ dueDate: 1 }).lean();

  for (const invoice of invoices) {
    const earlier: any[] = await AutopayChargeModel.find({ invoiceId: invoice._id }).sort({ createdAt: -1 }).lean();
    if (earlier.length >= MAX_ATTEMPTS) continue;
    if (earlier[0] && now.getTime() - new Date(earlier[0].createdAt).getTime() < RETRY_AFTER) continue;

    // Claiming the invoice first stops a second run, or the payment page, from collecting it too.
    const claimed: any = await InvoiceModel.findOneAndUpdate(
      { _id: invoice._id, status: { $in: DUE }, autopayStatus: { $ne: "processing" } }, { autopayStatus: "processing" }, { new: true }
    );
    if (!claimed) continue;
    await requestDebit(mandate, claimed);
    return true;
  }
  return false;
}

async function requestDebit(mandate: any, invoice: any) {
  const amount = Number(invoice.amount);
  const charge: any = await AutopayChargeModel.create({
    mandateId: mandate._id, invoiceId: invoice._id, businessId: mandate.businessId, userId: mandate.userId, amount,
  });
  const row = { _id: charge._id, invoiceId: invoice._id, businessId: mandate.businessId, userId: mandate.userId, amount };
  const razorpay = client();
  let order: any;
  let user: any;
  try {
    user = await UserModel.findById(mandate.userId).select("email phone countryCode").lean();
    order = await razorpay.orders.create({
      amount: paise(amount), currency: "INR", payment_capture: true, receipt: String(invoice.invoiceId).slice(0, 40),
      notes: { purpose: "autopay_rent", invoiceId: String(invoice._id), bookingId: String(mandate.bookingId) },
    });
    await AutopayChargeModel.findByIdAndUpdate(charge._id, { orderId: order.id });
  } catch (error) {
    // Nothing has been charged at this point.
    return failCharge(row, errorText(error));
  }
  try {
    const payment = await razorpay.payments.createRecurringPayment({
      email: emailOf(user), contact: contactOf(user), amount: paise(amount), currency: "INR", order_id: order.id,
      customer_id: mandate.customerId, token: mandate.tokenId, recurring: true, description: `Rent ${invoice.invoiceId}`.slice(0, 50),
    });
    if (payment?.razorpay_payment_id) await AutopayChargeModel.findByIdAndUpdate(charge._id, { paymentId: payment.razorpay_payment_id });
  } catch (error: any) {
    // A 4xx is a definite refusal. After a timeout or 5xx the debit may still go through, so it stays
    // "processing" and reconcileCharges asks Razorpay what happened.
    const code = Number(error?.statusCode);
    if (code >= 400 && code < 500) await failCharge(row, errorText(error));
    else console.error("Autopay debit result unknown, will re-check:", errorText(error));
  }
}
