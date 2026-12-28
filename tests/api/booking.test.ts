import { beforeEach, describe, expect, it, vi } from "vitest";
import BookingModel from "@/models/Booking";
import UnitModel from "@/models/Unit";
import InvoiceModel from "@/models/Invoice";
import UserModel from "@/models/User";
import NotificationModel from "@/models/Notification";
import { BusinessModel } from "@/models/Business";
import AgreementModel from "@/models/Agreement";
import PropertyModel from "@/models/Property";
import { sendInvoiceToWhatsApp } from "@/utils/sendToWhatsApp";
import * as bookingRoute from "@/app/api/booking/route";
import { POST as verifyTenant } from "@/app/api/booking/verify/route";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Notification", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Agreement", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});
vi.mock("@/utils/sendToWhatsApp", () => ({
  sendInvoiceToWhatsApp: vi.fn(async () => ({ success: true })),
  sendOTPText: vi.fn(),
}));

const Booking = vi.mocked(BookingModel) as any;
const Unit = vi.mocked(UnitModel) as any;
const Invoice = vi.mocked(InvoiceModel) as any;
const User = vi.mocked(UserModel) as any;
const Notification = vi.mocked(NotificationModel) as any;
const Business = vi.mocked(BusinessModel) as any;

const Agreement = vi.mocked(AgreementModel) as any;
const Property = vi.mocked(PropertyModel) as any;

const businessId = oid();
const token = signToken({ id: oid(), role: "Owner", businessId });

function unit(overrides: Record<string, any> = {}) {
  return {
    _id: oid(),
    businessId,
    status: "Available",
    frequency: "Month",
    noOfSlots: 1,
    currentBooking: 0,
    propertyId: { _id: oid(), name: "Green Villa", status: "Active" },
    ...overrides,
  };
}

describe("POST /api/booking", () => {
  const tenant = { _id: oid(), firstName: "Asha", phone: "9876543210", countryCode: "+91" };
  const book = (body: Record<string, any>) => bookingRoute.POST(makeRequest("/api/booking", { method: "POST", token, body }));

  beforeEach(() => {
    Business.findById.mockResolvedValue({ subscription: { status: "free" } });
    Booking.exists.mockResolvedValue(null);
    User.findById.mockResolvedValue(tenant);
    Booking.create.mockImplementation(async (doc: any) => ({ _id: oid(), ...doc }));
    Invoice.insertMany.mockImplementation(async (docs: any[]) => docs.map((d) => ({ _id: oid(), ...d })));
    Agreement.findOne.mockReturnValue(query(null));
    Agreement.create.mockImplementation(async (doc: any) => ({ _id: oid(), ...doc }));
  });

  it("issues a rental agreement with the booking's terms and asks the tenant to accept it", async () => {
    const u = unit({ name: "Room 4" });
    Unit.findById.mockReturnValue(query(u));
    await book({ unitId: u._id, userId: tenant._id, status: "Checked-In", checkIn: "2027-01-15", amount: 8000, advanceAmount: 16000, noticeDays: "45", otherTerms: "No smoking" });
    const saved = Agreement.create.mock.calls[0][0];
    expect(saved).toMatchObject({ businessId, userId: tenant._id, version: 1, noticeDays: 45 });
    const text = saved.clauses.map((c: any) => c.text).join("\n");
    for (const part of ["Room 4 at Green Villa", "15 January 2027", "₹8,000 for each month", "₹16,000", "at least 45 days", "No smoking"]) expect(text).toContain(part);
    expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({ userId: tenant._id, href: "/user/agreement" }));
  });

  it("still books when the agreement can't be saved", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));
    Agreement.create.mockRejectedValue(new Error("db down"));
    expect((await book({ unitId: u._id, userId: tenant._id, status: "Booked", amount: 8000 })).status).toBe(201);
    expect(Invoice.insertMany).toHaveBeenCalled();
  });

  it("requires a signed-in business user", async () => {
    const res = await bookingRoute.POST(makeRequest("/api/booking", { method: "POST", body: {} }));
    expect(res.status).toBe(401);
  });

  it("rejects an invalid unit id", async () => {
    expect((await book({ unitId: "bad" })).status).toBe(400);
  });

  it("does not book a unit of another business", async () => {
    const u = unit({ businessId: oid() });
    Unit.findById.mockReturnValue(query(u));
    expect((await book({ unitId: u._id })).status).toBe(404);
  });

  it.each([
    ["the property is not active", { propertyId: { _id: oid(), status: "Draft" } }, "Property not active state"],
    ["the property is disabled", { propertyId: { _id: oid(), status: "Active", disabled: true } }, /disabled/],
    ["the unit is already booked", { status: "Booked" }, "Unit already booked"],
    ["the unit is under maintenance", { status: "Maintenance" }, "Unit already booked"],
  ])("refuses when %s", async (_label, overrides, message) => {
    const u = unit(overrides);
    Unit.findById.mockReturnValue(query(u));
    const res = await book({ unitId: u._id, userId: tenant._id });
    expect(res.status).toBe(404);
    expect((await res.json()).message).toMatch(message);
    expect(Booking.create).not.toHaveBeenCalled();
  });

  it("refuses when the subscription has expired", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));
    Business.findById.mockResolvedValue({ subscription: { status: "expired" } });
    expect((await book({ unitId: u._id })).status).toBe(403);
  });

  it("returns 404 when the tenant does not exist", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));
    User.findById.mockResolvedValue(null);
    expect((await book({ unitId: u._id, userId: oid() })).status).toBe(404);
  });

  it("creates the booking, an advance and a rent invoice, sends both on WhatsApp, and marks the unit booked", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));

    const res = await book({
      unitId: u._id,
      userId: tenant._id,
      status: "Checked-In",
      checkIn: "2027-01-15T00:00:00Z",
      amount: 8000,
      advanceAmount: 16000,
    });

    expect(res.status).toBe(201);
    const booking = Booking.create.mock.calls[0][0];
    expect(booking.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(booking).toMatchObject({ propertyId: u.propertyId._id, businessId, frequency: "Month", userId: tenant._id });
    // Monthly rent: next bill one month after check-in.
    expect(new Date(booking.nextBillingDate).toISOString()).toBe("2027-02-15T00:00:00.000Z");

    const invoices = Invoice.insertMany.mock.calls[0][0];
    expect(invoices.map((i: any) => [i.invoiceId, i.type, i.amount, i.balance, i.status])).toEqual([
      [`INV-${booking.code}-01-ADV`, "Advance", 16000, 16000, "Pending"],
      [`INV-${booking.code}-02-RENT`, "Rent", 8000, 8000, "Pending"],
    ]);

    expect(sendInvoiceToWhatsApp).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendInvoiceToWhatsApp).mock.calls[0][0]).toEqual({ code: booking.code, userId: tenant });

    expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({ userId: tenant._id, title: "Booking confirmed" }));
    // The booking remembers its latest invoice.
    const created = await Invoice.insertMany.mock.results[0].value;
    expect(Booking.findByIdAndUpdate).toHaveBeenCalledWith(expect.anything(), { lastInvoiceId: created[1]._id });
    expect(Unit.findByIdAndUpdate).toHaveBeenCalledWith(
      u._id,
      expect.objectContaining({ $inc: { currentBooking: 1 }, status: "Booked" })
    );
  });

  it("skips the advance invoice when there is no advance", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));
    await book({ unitId: u._id, userId: tenant._id, status: "Booked", amount: 8000 });
    expect(Invoice.insertMany.mock.calls[0][0]).toHaveLength(1);
    expect(sendInvoiceToWhatsApp).toHaveBeenCalledOnce();
  });

  it("creates the invoices but sends no WhatsApp when the property's reminder is off", async () => {
    vi.mocked(sendInvoiceToWhatsApp).mockClear();
    Invoice.insertMany.mockClear();
    const u = unit({ propertyId: { _id: oid(), name: "Green Villa", status: "Active", reminderSettings: { whatsappRentInvoice: false } } });
    Unit.findById.mockReturnValue(query(u));
    expect((await book({ unitId: u._id, userId: tenant._id, status: "Booked", amount: 8000 })).status).toBe(201);
    expect(Invoice.insertMany).toHaveBeenCalledOnce();
    expect(sendInvoiceToWhatsApp).not.toHaveBeenCalled();
  });

  it("marks a shared unit partially booked until its last slot is taken", async () => {
    const u = unit({ noOfSlots: 3, currentBooking: 1, status: "Partially Booked" });
    Unit.findById.mockReturnValue(query(u));
    await book({ unitId: u._id, userId: tenant._id, status: "Booked", amount: 3000 });
    expect(Unit.findByIdAndUpdate.mock.calls[0][1].status).toBe("Partially Booked");

    const last = unit({ noOfSlots: 3, currentBooking: 2, status: "Partially Booked" });
    Unit.findById.mockReturnValue(query(last));
    await book({ unitId: last._id, userId: tenant._id, status: "Booked", amount: 3000 });
    expect(Unit.findByIdAndUpdate.mock.calls[1][1].status).toBe("Booked");
  });

  it("does not set a next billing date when the stay ends before it", async () => {
    const u = unit();
    Unit.findById.mockReturnValue(query(u));
    await book({
      unitId: u._id,
      userId: tenant._id,
      status: "Checked-In",
      checkIn: "2027-01-15T00:00:00Z",
      checkOut: "2027-01-20T00:00:00Z",
      amount: 8000,
    });
    expect(Booking.create.mock.calls[0][0].nextBillingDate).toBeUndefined();
  });
});

describe("GET /api/booking", () => {
  it("lists the business's bookings with filters", async () => {
    const propertyId = oid();
    Booking.find.mockReturnValue(query([{ code: "AB12CD" }]));
    const res = await bookingRoute.GET(makeRequest(`/api/booking?propertyId=${propertyId}`, { token }));
    expect(await res.json()).toEqual([{ code: "AB12CD" }]);
    expect(Booking.find).toHaveBeenCalledWith({ businessId, disabled: false, deleted: false, propertyId });
  });

  it("rejects invalid filter ids", async () => {
    expect((await bookingRoute.GET(makeRequest("/api/booking?unitId=bad", { token }))).status).toBe(400);
  });
});

describe("PUT /api/booking", () => {
  it("frees a single-slot unit on check-out", async () => {
    const id = oid();
    const u = unit({ status: "Booked", currentBooking: 1 });
    Booking.findOne.mockReturnValue(query({ _id: id, unitId: u }));
    Booking.findOneAndUpdate.mockResolvedValue({ _id: id, unitId: u._id, status: "Checked-Out" });

    const res = await bookingRoute.PUT(
      makeRequest(`/api/booking?id=${id}`, { method: "PUT", token, body: { status: "Checked-Out" } })
    );

    expect(res.status).toBe(200);
    expect(Unit.findByIdAndUpdate).toHaveBeenCalledWith(u._id, {
      status: "Available",
      $inc: { currentBooking: -1 },
      $pull: { Bookings: id },
    });
  });

  it.each([
    ["the rent changes", { amount: 9000 }, 1],
    ["only the check-out date is set", { checkOut: "2027-06-01" }, 0],
  ])("handles the agreement when %s", async (_label, change, versions) => {
    const id = oid();
    const before = { _id: id, businessId, amount: 8000, advanceAmount: 0, checkIn: "2027-01-15", status: "Checked-In", frequency: "Month" };
    Booking.findOne.mockReturnValue(query({ ...before, unitId: unit() }));
    Booking.findOneAndUpdate.mockResolvedValue({ ...before, ...change });
    Property.findById.mockResolvedValue({ name: "Green Villa" });
    Business.findById.mockResolvedValue({ name: "Acme" });
    User.findById.mockResolvedValue({ _id: oid(), firstName: "Asha" });
    Agreement.create.mockReset().mockImplementation(async (doc: any) => doc);
    Agreement.findOne.mockReturnValue(query({ version: 1, status: "accepted", noticeDays: 60, otherTerms: "No smoking" }));
    const res = await bookingRoute.PUT(makeRequest(`/api/booking?id=${id}`, { method: "PUT", token, body: { status: "Checked-In", checkIn: "2027-01-15", ...change } }));
    expect(res.status).toBe(200);
    expect(Agreement.create).toHaveBeenCalledTimes(versions);
    if (versions) expect(Agreement.create.mock.calls[0][0]).toMatchObject({ version: 2, noticeDays: 60, otherTerms: "No smoking" });
  });

  it("returns 404 for a booking of another business", async () => {
    Booking.findOne.mockReturnValue(query(null));
    const res = await bookingRoute.PUT(makeRequest(`/api/booking?id=${oid()}`, { method: "PUT", token, body: {} }));
    expect(res.status).toBe(404);
  });
});

describe("POST /api/booking/verify (find or add tenant)", () => {
  it("returns the existing tenant for a known phone number", async () => {
    const existing = { _id: oid(), firstName: "Asha", lastName: "M" };
    User.findOne.mockResolvedValue(existing);
    const res = await verifyTenant(makeRequest("/api/booking/verify", { method: "POST", token, body: { phone: "9876543210" } }));
    expect(res.status).toBe(200);
    expect((await res.json()).user).toEqual(existing);
    expect(User.create).not.toHaveBeenCalled();
  });

  it("creates a new tenant with sensible defaults", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (doc: any) => doc);
    const res = await verifyTenant(makeRequest("/api/booking/verify", { method: "POST", token, body: { phone: "9000000000" } }));
    expect(res.status).toBe(201);
    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: "Tenant", countryCode: "+91", role: "User", profileCompleted: true })
    );
  });

  it("saves only the last 4 digits of an Aadhaar number", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockReset().mockImplementation(async (doc: any) => doc);
    await verifyTenant(makeRequest("/api/booking/verify", { method: "POST", token, body: { phone: "9000000001", verificationIdCard: "Aadhar", verificationIdCardNumber: "1234 5678 9012" } }));
    expect(User.create.mock.calls[0][0].verificationIdCardNumber).toBe("XXXX XXXX 9012");
  });

  it("requires a phone number", async () => {
    const res = await verifyTenant(makeRequest("/api/booking/verify", { method: "POST", token, body: {} }));
    expect(res.status).toBe(400);
  });
});
