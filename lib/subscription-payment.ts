import Razorpay from "razorpay";
import { env } from "@/environment";
import { notifyAdmin } from "@/lib/admin-notify";
import { formatDate, formatMoney } from "@/lib/format";
import { BusinessModel, SubscriptionPaymentModel } from "@/models/Business";
import { SubscritptionPaymentStatus, TransactionType } from "@/utils/contants";

/**
 * Server-only: an owner pays their monthly Rentities subscription invoice through Razorpay.
 * The money goes to the Rentities Razorpay account. This has nothing to do with rent.
 *
 * Each invoice keeps one Razorpay order (razorpay_orderId) and reuses it for every attempt.
 * Razorpay accepts only one successful payment per order, so an invoice can't be paid twice.
 */

export const razorpayReady = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

const client = (): any => new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });

export const isPaid = (invoice: any) => invoice?.status === SubscritptionPaymentStatus.PAID;

/** The invoice, only if it belongs to this business. */
export function findSubscriptionInvoice(id: string, businessId: string): Promise<any> {
  if (!/^[a-f0-9]{24}$/i.test(String(id || ""))) return Promise.resolve(null);
  return SubscriptionPaymentModel.findOne({ _id: id, businessId }).lean() as any;
}

/** Marks an invoice paid once. Safe to repeat: the pay page and the webhook can both call it. */
export async function settleSubscriptionInvoice(invoice: any, payment: { id: string }) {
  const updated: any = await SubscriptionPaymentModel.findOneAndUpdate(
    { _id: invoice._id, status: { $ne: SubscritptionPaymentStatus.PAID } },
    {
      $set: {
        status: SubscritptionPaymentStatus.PAID,
        paidAt: new Date(),
        paymentMethod: TransactionType.RAZORPAY,
        razorpay_paymentId: payment.id,
        razorpay_status: "captured",
      },
    },
    { new: true }
  );
  if (!updated) return;
  const business: any = await BusinessModel.findById(invoice.businessId).select("name").lean();
  await notifyAdmin({
    type: "invoice",
    title: "Subscription invoice paid",
    message: `${business?.name || "A business"} paid ${formatMoney(invoice.total_price, invoice.currency || "₹")} for ${formatDate(invoice.startDate, { month: "long", year: "numeric" })}`,
    href: "/admin/payments",
  });
}

/** Asks Razorpay whether this invoice's order has been paid, and settles it if so. Returns true when paid. */
export async function syncSubscriptionInvoice(invoice: any): Promise<boolean> {
  if (isPaid(invoice)) return true;
  if (!invoice.razorpay_orderId) return false;
  const razorpay = client();
  const load = async (): Promise<any[]> => (await razorpay.orders.fetchPayments(invoice.razorpay_orderId))?.items || [];

  let payments = await load();
  const authorized = payments.find((p) => p.status === "authorized");
  if (authorized && !payments.some((p) => p.status === "captured")) {
    // Accounts without automatic capture leave the payment authorized; uncaptured money goes back to the owner.
    try {
      await razorpay.payments.capture(authorized.id, authorized.amount, authorized.currency);
    } catch (error: any) {
      console.error("Subscription payment capture:", error?.error?.description || error?.message);
    }
    payments = await load();
  }
  const captured = payments.find((p) => p.status === "captured");
  if (!captured) return false;
  await settleSubscriptionInvoice(invoice, captured);
  return true;
}

/** The Razorpay order to pay this invoice with: the one it already has, or a new one. */
export async function orderForSubscriptionInvoice(invoice: any): Promise<{ id: string; amount: number }> {
  const razorpay = client();
  const amount = Math.round(Number(invoice.total_price) * 100);

  if (invoice.razorpay_orderId) {
    try {
      const existing = await razorpay.orders.fetch(invoice.razorpay_orderId);
      if (Number(existing.amount) === amount) return { id: existing.id, amount };
    } catch (error: any) {
      // 400 means this Razorpay account doesn't know the order, e.g. after moving from test to live keys.
      if (error?.statusCode !== 400) throw error;
    }
  }

  const order = await razorpay.orders.create({
    amount,
    currency: "INR",
    receipt: String(invoice.invoiceNumber || invoice._id).slice(0, 40),
    notes: { subscriptionInvoiceId: String(invoice._id), businessId: String(invoice.businessId), purpose: "Rentities subscription" },
  });
  // If Pay was pressed twice at once, only the first order is kept and both use it.
  const saved = await SubscriptionPaymentModel.findOneAndUpdate(
    { _id: invoice._id, razorpay_orderId: invoice.razorpay_orderId ?? null },
    { $set: { razorpay_orderId: order.id } },
    { new: true }
  );
  if (saved) return { id: order.id, amount };
  const current: any = await SubscriptionPaymentModel.findOne({ _id: invoice._id }).lean();
  if (!current?.razorpay_orderId) throw new Error("Subscription invoice changed while starting the payment");
  return { id: current.razorpay_orderId, amount };
}

/** Webhook backstop: settles the subscription invoice this captured payment belongs to, if any. */
export async function settleSubscriptionOrder(payment: { id: string; order_id: string }) {
  const invoice: any = await SubscriptionPaymentModel.findOne({ razorpay_orderId: payment.order_id }).lean();
  if (invoice) await settleSubscriptionInvoice(invoice, payment);
}
