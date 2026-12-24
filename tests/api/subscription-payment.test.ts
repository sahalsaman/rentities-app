import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessModel, SubscriptionPaymentModel } from "@/models/Business";
import MandateModel from "@/models/AutopayMandate";
import ChargeModel from "@/models/AutopayCharge";
import UserModel from "@/models/User";
import { env } from "@/environment";
import { notifyAdmin } from "@/lib/admin-notify";
import { POST as startPayment } from "@/app/api/subscription/payments/[id]/order/route";
import { POST as verifyPayment } from "@/app/api/subscription/payments/[id]/verify/route";
import { POST as webhook } from "@/app/api/webhook/razerpay-invoice/route";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

const rzp = vi.hoisted(() => ({
  orders: { create: vi.fn(), fetch: vi.fn(), fetchPayments: vi.fn() },
  payments: { capture: vi.fn() },
}));
vi.mock("razorpay", () => ({ default: function () { return rzp; } }));
vi.mock("@/lib/admin-notify", () => ({ notifyAdmin: vi.fn() }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});
vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/AutopayMandate", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/AutopayCharge", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const [Business, Payment, Mandate, Charge, User] = [BusinessModel, SubscriptionPaymentModel, MandateModel, ChargeModel, UserModel].map((m) => vi.mocked(m) as any);

const businessId = oid();
const owner = signToken({ id: oid(), role: "Owner", businessId });
const invoice = { _id: oid(), businessId, invoiceNumber: "SUB-1", status: "Pending", total_price: 450.5, currency: "₹", startDate: "2027-01-01" };
const withOrder = { ...invoice, razorpay_orderId: "order_1" };
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const start = (token?: string, id = invoice._id) =>
  startPayment(makeRequest(`/api/subscription/payments/${id}/order`, { method: "POST", token }), params(id));
const sign = (order: string, payment: string) => crypto.createHmac("sha256", "rzp_test_secret").update(`${order}|${payment}`).digest("hex");
const verify = (body: unknown, token = owner) =>
  verifyPayment(makeRequest(`/api/subscription/payments/${invoice._id}/verify`, { method: "POST", token, body }), params(invoice._id));
const success = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: sign("order_1", "pay_1") };
const paidUpdates = () => Payment.findOneAndUpdate.mock.calls.filter((c: any) => c[1].$set.status === "Paid");

beforeEach(() => {
  vi.clearAllMocks();
  env.RAZORPAY_KEY_ID = "rzp_test_key";
  Business.findById.mockReturnValue(query({ name: "Green Villa" }));
  User.findById.mockReturnValue(query({ firstName: "Asha", phone: "9000000000", countryCode: "+91" }));
  Payment.findOne.mockReturnValue(query(invoice));
  Payment.findOneAndUpdate.mockResolvedValue({ ...invoice });
  Mandate.findOne.mockReturnValue(query(null));
  Charge.findOne.mockReturnValue(query(null));
  rzp.orders.create.mockResolvedValue({ id: "order_1", amount: 45050 });
  rzp.orders.fetchPayments.mockResolvedValue({ items: [] });
});

describe("POST /api/subscription/payments/[id]/order", () => {
  it("is for the owner only", async () => {
    expect((await start()).status).toBe(401);
    expect((await start(signToken({ id: oid(), role: "Manager", businessId }))).status).toBe(403);
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  it("only finds invoices of the owner's own business", async () => {
    Payment.findOne.mockReturnValue(query(null));
    expect((await start(owner)).status).toBe(404);
    expect(Payment.findOne).toHaveBeenCalledWith({ _id: invoice._id, businessId });
    expect((await start(owner, "bad-id")).status).toBe(404);
  });

  it("says so when Razorpay keys are missing", async () => {
    env.RAZORPAY_KEY_ID = "";
    expect((await start(owner)).status).toBe(503);
  });

  it("creates an order for the invoice amount in paise and remembers it", async () => {
    const res = await start(owner);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ key: "rzp_test_key", orderId: "order_1", amount: 45050, currency: "INR", prefill: { name: "Asha", contact: "+919000000000" } });
    expect(rzp.orders.create.mock.calls[0][0]).toMatchObject({ amount: 45050, currency: "INR", receipt: "SUB-1" });
    expect(Payment.findOneAndUpdate).toHaveBeenCalledWith({ _id: invoice._id, razorpay_orderId: null }, { $set: { razorpay_orderId: "order_1" } }, { new: true });
  });

  it("reuses the same order on the next try", async () => {
    Payment.findOne.mockReturnValue(query(withOrder));
    rzp.orders.fetch.mockResolvedValue({ id: "order_1", amount: 45050 });
    expect((await (await start(owner)).json()).orderId).toBe("order_1");
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  it("does not make a second order when Razorpay can't be reached", async () => {
    Payment.findOne.mockReturnValue(query(withOrder));
    rzp.orders.fetch.mockRejectedValue(Object.assign(new Error("down"), { statusCode: 502 }));
    expect((await start(owner)).status).toBe(500);
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  it("uses the other tab's order when Pay is pressed twice at once", async () => {
    Payment.findOne.mockReturnValueOnce(query(invoice)).mockReturnValue(query({ ...invoice, razorpay_orderId: "order_other" }));
    Payment.findOneAndUpdate.mockResolvedValue(null);
    expect((await (await start(owner)).json()).orderId).toBe("order_other");
  });

  it("settles instead of charging again when the order was already paid", async () => {
    Payment.findOne.mockReturnValue(query(withOrder));
    rzp.orders.fetchPayments.mockResolvedValue({ items: [{ id: "pay_1", status: "captured" }] });
    expect(await (await start(owner)).json()).toEqual({ paid: true });
    expect(paidUpdates()).toHaveLength(1);
    expect(rzp.orders.create).not.toHaveBeenCalled();
  });

  it("refuses a zero invoice", async () => {
    Payment.findOne.mockReturnValue(query({ ...invoice, total_price: 0 }));
    expect((await start(owner)).status).toBe(400);
  });
});

describe("POST /api/subscription/payments/[id]/verify", () => {
  beforeEach(() => Payment.findOne.mockReturnValue(query(withOrder)));

  it("rejects a wrong signature and another invoice's order", async () => {
    expect((await verify({ ...success, razorpay_signature: "x" })).status).toBe(400);
    const other = { razorpay_order_id: "order_2", razorpay_payment_id: "pay_1", razorpay_signature: sign("order_2", "pay_1") };
    expect((await verify(other)).status).toBe(400);
    expect(paidUpdates()).toHaveLength(0);
  });

  it("marks the invoice paid once the money is captured, and tells the admin", async () => {
    rzp.orders.fetchPayments.mockResolvedValue({ items: [{ id: "pay_0", status: "failed" }, { id: "pay_1", status: "captured" }] });
    expect(await (await verify(success)).json()).toEqual({ paid: true });
    expect(paidUpdates()[0][1].$set).toMatchObject({ status: "Paid", razorpay_paymentId: "pay_1" });
    expect(notifyAdmin).toHaveBeenCalledTimes(1);
  });

  it("captures a payment that was only authorized", async () => {
    rzp.orders.fetchPayments
      .mockResolvedValueOnce({ items: [{ id: "pay_1", status: "authorized", amount: 45050, currency: "INR" }] })
      .mockResolvedValue({ items: [{ id: "pay_1", status: "captured" }] });
    expect(await (await verify(success)).json()).toEqual({ paid: true });
    expect(rzp.payments.capture).toHaveBeenCalledWith("pay_1", 45050, "INR");
  });

  it("does not mark the invoice paid while the money is not captured", async () => {
    rzp.orders.fetchPayments.mockResolvedValue({ items: [{ id: "pay_1", status: "created" }] });
    expect(await (await verify(success)).json()).toEqual({ paid: false });
    expect(paidUpdates()).toHaveLength(0);
  });
});

describe("Razorpay webhook for subscription invoices", () => {
  const deliver = (event: string) => {
    const rawBody = JSON.stringify({ event, payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } } });
    const signature = crypto.createHmac("sha256", "rzp_webhook_secret").update(rawBody).digest("hex");
    return webhook(makeRequest("/api/webhook/razerpay-invoice", { method: "POST", rawBody, headers: { "x-razorpay-signature": signature } }));
  };

  it("settles the invoice of a captured order, and only then", async () => {
    Payment.findOne.mockReturnValue(query(withOrder));
    expect((await deliver("payment.failed")).status).toBe(200);
    expect(paidUpdates()).toHaveLength(0);
    expect((await deliver("payment.captured")).status).toBe(200);
    expect(Payment.findOne).toHaveBeenCalledWith({ razorpay_orderId: "order_1" });
    expect(paidUpdates()).toHaveLength(1);
  });

  it("tells the admin only once when the event is repeated", async () => {
    Payment.findOne.mockReturnValue(query(withOrder));
    Payment.findOneAndUpdate.mockResolvedValue(null);
    await deliver("payment.captured");
    expect(notifyAdmin).not.toHaveBeenCalled();
  });
});
