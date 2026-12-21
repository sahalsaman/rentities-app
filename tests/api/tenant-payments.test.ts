import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import UserModel from "@/models/User";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import { SelfRecieveBankOrUpiModel } from "@/models/SelfRecieveBankOrUpi";
import { GET as getPage } from "@/app/api/public/tenant-payments/[token]/route";
import { POST as createOrder } from "@/app/api/public/tenant-payments/[token]/order/route";
import { POST as verifyPayment } from "@/app/api/public/tenant-payments/[token]/verify/route";
import { makeRequest, oid, query } from "../helpers/mocks";

const razorpay = vi.hoisted(() => ({ ordersCreate: vi.fn(), ordersFetch: vi.fn() }));

vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/SelfRecieveBankOrUpi", async () => ({
  SelfRecieveBankOrUpiModel: (await import("../helpers/mocks")).makeModel(),
}));
vi.mock("razorpay", () => ({
  default: vi.fn(function () {
    return { orders: { create: razorpay.ordersCreate, fetch: razorpay.ordersFetch } };
  }),
}));

const User = vi.mocked(UserModel) as any;
const Booking = vi.mocked(BookingModel) as any;
const Invoice = vi.mocked(InvoiceModel) as any;
const Property = vi.mocked(PropertyModel) as any;
const Unit = vi.mocked(UnitModel) as any;
const Account = vi.mocked(SelfRecieveBankOrUpiModel) as any;

const TOKEN = "PayTok_abcdefghij123456";
const ctx = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const tenant = { _id: oid(), firstName: "Asha", lastName: "Menon", countryCode: "+91", phone: "9876543210" };
const hmac = (data: string) => crypto.createHmac("sha256", "rzp_test_secret").update(data).digest("hex");

describe("GET /api/public/tenant-payments/:token", () => {
  it("404s on a malformed token without querying the database", async () => {
    const res = await getPage(makeRequest("/x"), ctx("bad token"));
    expect(res.status).toBe(404);
    expect(User.findOne).not.toHaveBeenCalled();
  });

  it("404s when no active tenant has the token", async () => {
    User.findOne.mockReturnValue(query(null));
    expect((await getPage(makeRequest("/x"), ctx())).status).toBe(404);
    expect(User.findOne.mock.calls[0][0]).toEqual({ payToken: TOKEN, role: "User", deleted: false, disabled: false });
  });

  it("returns name, masked phone, properties, invoices and the total due", async () => {
    const bookingId = oid(), propertyId = oid(), unitId = oid(), accountId = oid();
    User.findOne.mockReturnValue(query(tenant));
    Booking.find.mockReturnValue(query([{ _id: bookingId, propertyId, unitId, status: "Checked-In" }]));
    Property.find.mockReturnValue(
      query([{ _id: propertyId, name: "Green Villa", location: { city: "Kochi" }, is_paymentRecieveSelf: true, selctedSelfRecieveBankOrUpi: accountId }])
    );
    Unit.find.mockReturnValue(query([{ _id: unitId, name: "101" }]));
    Invoice.find.mockReturnValue(
      query([
        { _id: oid(), invoiceId: "INV-2", bookingId, amount: 7500, type: "Rent", status: "Overdue", dueDate: "2027-02-05" },
        { _id: oid(), invoiceId: "INV-3", bookingId, amount: 500, type: "Rent", status: "Pending", dueDate: "2027-03-05" },
        { _id: oid(), invoiceId: "INV-1", bookingId, amount: 7500, type: "Advance", status: "Paid", dueDate: "2027-01-05", paidAt: "2027-01-04" },
      ])
    );
    Account.find.mockReturnValue(query([{ _id: accountId, paymentRecieverOption: "UPI ID", accountHolderName: "Owner", value: "owner@upi" }]));

    const res = await getPage(makeRequest("/x"), ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const data = await res.json();
    expect(data.tenant).toEqual({ name: "Asha Menon", phone: "+91 ••••••3210" });
    expect(JSON.stringify(data)).not.toContain("9876543210");
    expect(data.totalDue).toBe(8000);
    expect(data.bookings[0]).toMatchObject({
      property: { name: "Green Villa", city: "Kochi" },
      unit: { name: "101" },
      paymentMode: "transfer",
      transferAccount: { type: "UPI ID", value: "owner@upi" },
    });
    expect(data.invoices.map((i: any) => [i.number, i.payable])).toEqual([["INV-2", true], ["INV-3", true], ["INV-1", false]]);
    expect(Booking.find.mock.calls[0][0]).toEqual({ userId: tenant._id, deleted: false, disabled: false });
  });
});

describe("POST /api/public/tenant-payments/:token/order", () => {
  const invoiceId = oid();
  const invoice = { _id: invoiceId, invoiceId: "INV-2", bookingId: oid(), propertyId: oid(), unitId: oid(), businessId: oid(), amount: 7500, type: "Rent", status: "Pending" };

  it("refuses an invoice that belongs to someone else", async () => {
    User.findOne.mockReturnValue(query(tenant));
    Invoice.findOne.mockReturnValue(query(invoice));
    Booking.findOne.mockReturnValue(query(null));
    const res = await createOrder(makeRequest("/x", { method: "POST", body: { invoiceId } }), ctx());
    expect(res.status).toBe(404);
    expect(Booking.findOne.mock.calls[0][0]).toMatchObject({ _id: invoice.bookingId, userId: tenant._id });
    expect(razorpay.ordersCreate).not.toHaveBeenCalled();
  });

  it("refuses an invoice that is already paid", async () => {
    User.findOne.mockReturnValue(query(tenant));
    Invoice.findOne.mockReturnValue(query({ ...invoice, status: "Paid" }));
    Booking.findOne.mockReturnValue(query({ _id: invoice.bookingId }));
    expect((await createOrder(makeRequest("/x", { method: "POST", body: { invoiceId } }), ctx())).status).toBe(409);
  });

  it("refuses online payment when the property collects by transfer", async () => {
    User.findOne.mockReturnValue(query(tenant));
    Invoice.findOne.mockReturnValue(query(invoice));
    Booking.findOne.mockReturnValue(query({ _id: invoice.bookingId }));
    Property.findById.mockReturnValue(query({ name: "Green Villa", is_paymentRecieveSelf: true }));
    expect((await createOrder(makeRequest("/x", { method: "POST", body: { invoiceId } }), ctx())).status).toBe(400);
  });

  it("creates a Razorpay order in paise, tagged with the invoice", async () => {
    User.findOne.mockReturnValue(query(tenant));
    Invoice.findOne.mockReturnValue(query(invoice));
    Booking.findOne.mockReturnValue(query({ _id: invoice.bookingId }));
    Property.findById.mockReturnValue(query({ name: "Green Villa", is_paymentRecieveSelf: false }));
    razorpay.ordersCreate.mockResolvedValue({ id: "order_1" });
    const res = await createOrder(makeRequest("/x", { method: "POST", body: { invoiceId } }), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ orderId: "order_1", key: "rzp_test_key", amount: 7500, invoiceId, name: "Green Villa" });
    const options = razorpay.ordersCreate.mock.calls[0][0];
    expect(options.amount).toBe(750000);
    expect(options.notes.invoiceId).toBe(invoiceId);
  });
});

describe("POST /api/public/tenant-payments/:token/verify", () => {
  const invoiceId = oid();
  const payment = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: hmac("order_1|pay_1"), invoiceId };

  function tenantOwnsInvoice(status = "Pending") {
    User.findOne.mockReturnValue(query(tenant));
    Invoice.findOne.mockReturnValue(query({ _id: invoiceId, bookingId: oid(), status }));
    Booking.findOne.mockReturnValue(query({ _id: oid() }));
  }

  it("rejects a bad signature", async () => {
    const res = await verifyPayment(makeRequest("/x", { method: "POST", body: { ...payment, razorpay_signature: "nope" } }), ctx());
    expect(res.status).toBe(400);
    expect(Invoice.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("rejects a real payment for a different invoice's order", async () => {
    tenantOwnsInvoice();
    razorpay.ordersFetch.mockResolvedValue({ notes: { invoiceId: oid() } });
    const res = await verifyPayment(makeRequest("/x", { method: "POST", body: payment }), ctx());
    expect(res.status).toBe(400);
    expect(Invoice.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("marks the invoice paid", async () => {
    tenantOwnsInvoice();
    razorpay.ordersFetch.mockResolvedValue({ notes: { invoiceId } });
    const res = await verifyPayment(makeRequest("/x", { method: "POST", body: payment }), ctx());
    expect(res.status).toBe(200);
    const [id, update] = Invoice.findByIdAndUpdate.mock.calls[0];
    expect(String(id)).toBe(invoiceId);
    expect(update).toMatchObject({ status: "Paid", paymentId: "pay_1", paymentGateway: "razorpay" });
  });
});
