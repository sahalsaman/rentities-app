import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import InvoiceModel from "@/models/Invoice";
import BookingModel from "@/models/Booking";
import { sendInvoiceEmail } from "@/utils/sendInvoiceEmail";
import * as invoiceRoute from "@/app/api/invoice/route";
import { POST as emailInvoice } from "@/app/api/invoice/email/route";
import { POST as createOrder } from "@/app/api/invoice/payment/route";
import { POST as verifyPayment } from "@/app/api/invoice/payment/verify/route";
import { POST as razorpayWebhook } from "@/app/api/webhook/razerpay-invoice/route";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

const razorpay = vi.hoisted(() => ({ ordersCreate: vi.fn() }));

vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/utils/sendInvoiceEmail", () => ({ sendInvoiceEmail: vi.fn(), isEmailConfigured: vi.fn(() => true) }));
vi.mock("razorpay", () => ({
  default: vi.fn(function () {
    return { orders: { create: razorpay.ordersCreate } };
  }),
}));

const Invoice = vi.mocked(InvoiceModel) as any;
const Booking = vi.mocked(BookingModel) as any;

const businessId = oid();
const token = signToken({ id: oid(), role: "Owner", businessId });
const hmac = (secret: string, data: string) => crypto.createHmac("sha256", secret).update(data).digest("hex");

describe("/api/invoice", () => {
  it("requires a signed-in business user", async () => {
    expect((await invoiceRoute.GET(makeRequest("/api/invoice"))).status).toBe(401);
    expect((await invoiceRoute.PUT(makeRequest(`/api/invoice?id=${oid()}`, { method: "PUT", body: {} }))).status).toBe(401);
  });

  it("lists the business's invoices, filtered by booking", async () => {
    const bookingId = oid();
    Invoice.find.mockReturnValue(query([{ invoiceId: "INV-1" }]));
    const res = await invoiceRoute.GET(makeRequest(`/api/invoice?bookingId=${bookingId}`, { token }));
    expect(await res.json()).toEqual([{ invoiceId: "INV-1" }]);
    expect(Invoice.find).toHaveBeenCalledWith({ businessId, disabled: false, deleted: false, bookingId });
  });

  it("stamps paidAt when an invoice is marked paid, and never moves it to another business", async () => {
    const id = oid();
    Invoice.findOneAndUpdate.mockResolvedValue({ _id: id, status: "Paid" });
    const res = await invoiceRoute.PUT(
      makeRequest(`/api/invoice?id=${id}`, { method: "PUT", token, body: { status: "Paid", businessId: oid() } })
    );
    expect(res.status).toBe(200);
    const [filter, update] = Invoice.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: id, businessId });
    expect(update.businessId).toBeUndefined();
    expect(update.paidAt).toBeInstanceOf(Date);
  });

  it("does not stamp paidAt for other edits", async () => {
    Invoice.findOneAndUpdate.mockResolvedValue({});
    await invoiceRoute.PUT(makeRequest(`/api/invoice?id=${oid()}`, { method: "PUT", token, body: { amount: 500 } }));
    expect(Invoice.findOneAndUpdate.mock.calls[0][1]).toEqual({ amount: 500 });
  });

  it("returns 400 for a bad id and 404 for a missing invoice", async () => {
    expect((await invoiceRoute.PUT(makeRequest("/api/invoice?id=bad", { method: "PUT", token, body: {} }))).status).toBe(400);
    Invoice.findOneAndUpdate.mockResolvedValue(null);
    expect((await invoiceRoute.PUT(makeRequest(`/api/invoice?id=${oid()}`, { method: "PUT", token, body: {} }))).status).toBe(404);
    Invoice.findOneAndDelete.mockResolvedValue(null);
    expect((await invoiceRoute.DELETE(makeRequest(`/api/invoice?id=${oid()}`, { method: "DELETE", token }))).status).toBe(404);
  });
});

describe("POST /api/invoice/email", () => {
  const send = (id: string, t: string | null = token) =>
    emailInvoice(makeRequest(`/api/invoice/email?id=${id}`, { method: "POST", token: t ?? undefined }));

  it("is for owners and managers only", async () => {
    expect((await send(oid(), null)).status).toBe(401);
    expect((await send(oid(), signToken({ id: oid(), role: "User" }))).status).toBe(401);
  });

  it("rejects a bad id and a missing invoice", async () => {
    expect((await send("bad")).status).toBe(400);
    Invoice.findOne.mockReturnValue(query(null));
    expect((await send(oid())).status).toBe(404);
  });

  it("emails the invoice with a per-minute idempotency key", async () => {
    const id = oid();
    const invoice = { _id: id, invoiceId: "INV-1" };
    Invoice.findOne.mockReturnValue(query(invoice));
    vi.mocked(sendInvoiceEmail).mockResolvedValue({ success: true, id: "email_1", to: "asha@example.test" });

    const res = await send(id);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Invoice emailed to asha@example.test", id: "email_1" });
    expect(Invoice.findOne).toHaveBeenCalledWith({ _id: id, businessId, deleted: false });
    const [sentInvoice, options] = vi.mocked(sendInvoiceEmail).mock.calls[0];
    expect(sentInvoice).toBe(invoice);
    expect(options?.idempotencyKey).toMatch(new RegExp(`^invoice-email/${id}/\\d+$`));
  });

  it("passes through the email error status", async () => {
    Invoice.findOne.mockReturnValue(query({ _id: oid() }));
    vi.mocked(sendInvoiceEmail).mockResolvedValue({ success: false, status: 400, error: "This tenant has no email address." });
    const res = await send(oid());
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe("This tenant has no email address.");
  });
});

describe("POST /api/invoice/payment (Razorpay order from the WhatsApp link)", () => {
  const invoice = {
    _id: oid(),
    invoiceId: "INV-AB12CD-02-RENT",
    amount: 7500,
    bookingId: oid(),
    businessId,
    propertyId: oid(),
    unitId: oid(),
  };
  const pay = (body: unknown) => createOrder(makeRequest("/api/invoice/payment", { method: "POST", body }));

  it("returns 404 for an unknown invoice", async () => {
    Invoice.findById.mockResolvedValue(null);
    expect((await pay({ invoiceId: oid(), bookingCode: "AB12CD" })).status).toBe(404);
  });

  it("refuses an invoice that does not belong to the booking code", async () => {
    Invoice.findById.mockResolvedValue(invoice);
    Booking.findOne.mockResolvedValue(null);
    const res = await pay({ invoiceId: invoice._id, bookingCode: "WRONG1" });
    expect(res.status).toBe(403);
    expect(Booking.findOne).toHaveBeenCalledWith({ _id: invoice.bookingId, code: "WRONG1", disabled: false, deleted: false });
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
  });

  it("creates an order for the invoice amount in paise", async () => {
    Invoice.findById.mockResolvedValue(invoice);
    Booking.findOne.mockResolvedValue({ _id: invoice.bookingId });
    razorpay.ordersCreate.mockResolvedValue({ id: "order_123" });

    const res = await pay({ invoiceId: invoice._id, bookingCode: "AB12CD" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ orderId: "order_123", key: "rzp_test_key", amount: 7500, invoiceId: invoice._id });
    expect(razorpay.ordersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 750000, currency: "INR", receipt: "INV-AB12CD-02-RENT" })
    );
  });
});

describe("POST /api/invoice/payment/verify", () => {
  const verify = (body: unknown) => verifyPayment(makeRequest("/api/invoice/payment/verify", { method: "POST", body }));

  it("rejects a forged signature and changes nothing", async () => {
    const res = await verify({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "forged", invoiceId: oid() });
    expect(res.status).toBe(400);
    expect(Invoice.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("marks the invoice paid when Razorpay's signature checks out", async () => {
    const invoiceId = oid();
    const signature = hmac("rzp_test_secret", "order_1|pay_1");
    const res = await verify({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: signature, invoiceId });
    expect(res.status).toBe(200);
    expect(Invoice.findByIdAndUpdate).toHaveBeenCalledWith(
      invoiceId,
      expect.objectContaining({ status: "Paid", paymentId: "pay_1", paymentGateway: "razorpay", paidAt: expect.any(Date) })
    );
  });
});

describe("POST /api/webhook/razerpay-invoice", () => {
  const deliver = (raw: string, signature?: string) =>
    razorpayWebhook(
      makeRequest("/api/webhook/razerpay-invoice", {
        method: "POST",
        rawBody: raw,
        headers: signature ? { "x-razorpay-signature": signature } : {},
      })
    );

  it("rejects a delivery without a signature", async () => {
    expect((await deliver("{}")).status).toBe(400);
  });

  it("rejects a delivery with a wrong signature", async () => {
    expect((await deliver("{}", "nope")).status).toBe(403);
    expect(Invoice.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("ignores other events", async () => {
    const raw = JSON.stringify({ event: "payment.captured", payload: {} });
    const res = await deliver(raw, hmac("rzp_webhook_secret", raw));
    expect(res.status).toBe(200);
    expect(Invoice.findOneAndUpdate).not.toHaveBeenCalled();
  });

  // Known bug: Razorpay puts notes under payload.payment_link.entity.notes and the payment under
  // payload.payment.entity, but the handler reads top-level `notes` and `payment`. A real
  // payment_link.paid delivery crashes with 500 and the invoice is never marked paid.
  // This test fails today (so it is marked `fails`); remove `.fails` once the handler is fixed.
  it.fails("marks the invoice paid for a real payment_link.paid delivery", async () => {
    const raw = JSON.stringify({
      entity: "event",
      event: "payment_link.paid",
      payload: {
        payment_link: { entity: { id: "plink_1", receipt: "INV-AB12CD-02-RENT", notes: { businessId } } },
        payment: { entity: { id: "pay_1", amount: 750000 } },
      },
    });
    const res = await deliver(raw, hmac("rzp_webhook_secret", raw));
    expect(res.status).toBe(200);
    expect(Invoice.findOneAndUpdate).toHaveBeenCalledWith(
      { invoiceId: "INV-AB12CD-02-RENT", businessId },
      expect.objectContaining({ status: "Paid", balance: 0, paymentId: "pay_1" })
    );
  });
});
