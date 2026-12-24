import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import MandateModel from "@/models/AutopayMandate";
import ChargeModel from "@/models/AutopayCharge";
import PropertyModel from "@/models/Property";
import UserModel from "@/models/User";
import { notifyAdmin } from "@/lib/admin-notify";
import { bookingAutopay, checkoutSignatureMatches, createAutopaySetup, mandateMaxAmount, runAutopay, settleCharge } from "@/lib/autopay";
import { POST as razorpayWebhook } from "@/app/api/webhook/razerpay-invoice/route";
import { PUT as updateInvoice } from "@/app/api/invoice/route";
import { nextBillingDateAfter } from "@/utils/functions";
import { RentFrequency } from "@/utils/contants";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

const rzp = vi.hoisted(() => ({
  customers: { create: vi.fn(), fetchToken: vi.fn() },
  orders: { create: vi.fn(), fetchPayments: vi.fn() },
  payments: { fetch: vi.fn(), refund: vi.fn(), createRecurringPayment: vi.fn() },
}));
vi.mock("razorpay", () => ({ default: function () { return rzp; } }));
vi.mock("@/lib/admin-notify", () => ({ notifyAdmin: vi.fn() }));
vi.mock("@/models/Notification", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/AutopayMandate", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/AutopayCharge", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const [Booking, Invoice, Mandate, Charge, Property, User] = [BookingModel, InvoiceModel, MandateModel, ChargeModel, PropertyModel, UserModel].map((m) => vi.mocked(m) as any);
const booking = { _id: oid(), businessId: oid(), propertyId: oid(), userId: oid(), amount: 6500, frequency: "Month", status: "Checked-In" };
const online = { name: "Green Villa", is_paymentRecieveSelf: false };
const mandate = { ...booking, _id: oid(), bookingId: booking._id, status: "active", maxAmount: 9800, customerId: "cust_1", tokenId: "token_1" };
const invoice = { _id: oid(), invoiceId: "INV-1", amount: 6500, status: "Pending" };

beforeEach(() => {
  Mandate.findOne.mockReturnValue(query(null));
  User.findById.mockReturnValue(query({ firstName: "Asha", phone: "9876543210", countryCode: "+91" }));
});

describe("Autopay setup", () => {
  it("keeps ordinary rents under the no-PIN limit and never exceeds Razorpay's", () => {
    expect([6500, 12_000, 15_000, 20_000, 90_000].map(mandateMaxAmount)).toEqual([9800, 15_000, 15_000, 30_000, 99_999]);
  });

  it("is only for properties where Rentities collects rent", async () => {
    expect(await bookingAutopay(booking, online)).toMatchObject({ available: true, status: "off", maxAmount: 9800, approveEachTime: false });
    expect((await bookingAutopay(booking, { is_paymentRecieveSelf: true })).available).toBe(false);
    expect((await bookingAutopay({ ...booking, status: "Checked-Out" }, online)).available).toBe(false);
  });

  it("pays the oldest unpaid invoice in the approval step", async () => {
    Invoice.findOne.mockReturnValue(query(invoice));
    rzp.customers.create.mockResolvedValue({ id: "cust_1" });
    rzp.orders.create.mockResolvedValue({ id: "order_1" });
    const result: any = await createAutopaySetup({ firstName: "Asha", phone: "9876543210" }, booking, online);
    expect(result.checkout).toMatchObject({ orderId: "order_1", customerId: "cust_1", amount: 6500 });
    expect(rzp.orders.create.mock.calls[0][0]).toMatchObject({ amount: 650_000, method: "upi", token: { max_amount: 980_000, frequency: "as_presented" } });
  });

  it("checks the checkout signature", () => {
    const good = crypto.createHmac("sha256", "rzp_test_secret").update("order_1|pay_1").digest("hex");
    expect(checkoutSignatureMatches("order_1", "pay_1", good)).toBe(true);
    expect(checkoutSignatureMatches("order_2", "pay_1", good)).toBe(false);
  });
});

describe("daily Autopay job", () => {
  beforeEach(() => {
    Mandate.find.mockReturnValueOnce(query([])).mockReturnValueOnce(query([mandate]));
    Charge.find.mockReturnValue(query([]));
    Charge.exists.mockResolvedValue(null);
    Charge.create.mockResolvedValue({ _id: "charge_1" });
    Booking.findById.mockReturnValue(query(booking));
    Property.findById.mockReturnValue(query(online));
    Invoice.find.mockReturnValue(query([invoice]));
    Invoice.findOneAndUpdate.mockResolvedValue(invoice);
    rzp.orders.create.mockResolvedValue({ id: "order_2" });
  });

  it("requests a debit for a due invoice", async () => {
    rzp.payments.createRecurringPayment.mockResolvedValue({ razorpay_payment_id: "pay_2" });
    expect(await runAutopay()).toEqual({ charged: 1 });
    expect(rzp.payments.createRecurringPayment.mock.calls[0][0]).toMatchObject({ token: "token_1", customer_id: "cust_1", order_id: "order_2", amount: 650_000, recurring: true });
  });

  it("does nothing when another run already claimed the invoice", async () => {
    Invoice.findOneAndUpdate.mockResolvedValue(null);
    expect(await runAutopay()).toEqual({ charged: 0 });
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  it("does not charge while an earlier debit is unanswered, or after two failures", async () => {
    Charge.exists.mockResolvedValue({ _id: "x" });
    expect((await runAutopay()).charged).toBe(0);
    Charge.exists.mockResolvedValue(null);
    Mandate.find.mockReset().mockReturnValueOnce(query([])).mockReturnValueOnce(query([mandate]));
    Charge.find.mockReset().mockReturnValueOnce(query([])).mockReturnValue(query([{ createdAt: 0 }, { createdAt: 0 }]));
    expect((await runAutopay()).charged).toBe(0);
    expect(rzp.payments.createRecurringPayment).not.toHaveBeenCalled();
  });

  it("releases the invoice on a refusal but keeps waiting after a timeout", async () => {
    rzp.payments.createRecurringPayment.mockRejectedValueOnce({ statusCode: 400, error: { description: "Mandate cancelled" } });
    await runAutopay();
    expect(Charge.findOneAndUpdate.mock.calls[0][1]).toMatchObject({ status: "failed", reason: "Mandate cancelled" });

    Charge.findOneAndUpdate.mockClear();
    Mandate.find.mockReset().mockReturnValueOnce(query([])).mockReturnValueOnce(query([mandate]));
    rzp.payments.createRecurringPayment.mockRejectedValueOnce(new Error("timeout"));
    await runAutopay();
    expect(Charge.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe("Autopay results", () => {
  const charge = { _id: "charge_1", invoiceId: invoice._id, amount: 6500, status: "processing" };

  it("tells the admin when money arrives for an invoice that was already settled", async () => {
    Charge.findOne.mockReturnValue(query(charge));
    Charge.findOneAndUpdate.mockResolvedValue(charge);
    Invoice.findOneAndUpdate.mockResolvedValue(null);
    Invoice.findById.mockReturnValue(query({ invoiceId: "INV-1", paymentId: "pay_other" }));
    await settleCharge("order_2", { id: "pay_2", status: "captured" });
    expect(notifyAdmin).toHaveBeenCalledWith(expect.objectContaining({ title: "Rent may have been paid twice" }));
  });

  it("marks the invoice paid from a signed webhook", async () => {
    Charge.findOne.mockReturnValue(query(charge));
    Charge.findOneAndUpdate.mockResolvedValue(charge);
    Invoice.findOneAndUpdate.mockResolvedValue(invoice);
    const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_2", order_id: "order_2" } } } });
    const signature = crypto.createHmac("sha256", "rzp_webhook_secret").update(raw).digest("hex");
    const res = await razorpayWebhook(makeRequest("/x", { method: "POST", rawBody: raw, headers: { "x-razorpay-signature": signature } }));
    expect(res.status).toBe(200);
    expect(Invoice.findOneAndUpdate.mock.calls[0][1]).toMatchObject({ status: "Paid", balance: 0, paymentId: "pay_2" });
  });

  it("stops an owner marking an invoice paid while Autopay is collecting it", async () => {
    Invoice.exists.mockResolvedValue({ _id: invoice._id });
    const token = signToken({ id: oid(), role: "Owner", businessId: booking.businessId });
    const res = await updateInvoice(makeRequest(`/api/invoice?id=${invoice._id}`, { method: "PUT", token, body: { status: "Paid" } }));
    expect(res.status).toBe(409);
    expect(Invoice.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe("nextBillingDateAfter", () => {
  const next = (from: string, after: string, f = RentFrequency.MONTH) => nextBillingDateAfter(new Date(`${from}T00:00:00`), f, new Date(`${after}T12:00:00`)).toDateString();
  it("keeps the check-in day, shortens it in short months and skips past dates", () => {
    expect(next("2027-01-31", "2027-02-01")).toBe("Sun Feb 28 2027");
    expect(next("2027-01-31", "2027-02-28")).toBe("Wed Mar 31 2027");
    expect(next("2025-03-10", "2026-12-23")).toBe("Sun Jan 10 2027");
    expect(next("2026-12-20", "2026-12-28", RentFrequency.WEEK)).toBe("Sun Jan 03 2027");
  });
});
