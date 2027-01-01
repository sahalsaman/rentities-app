import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import UserModel from "@/models/User";
import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import { GET as tenantPortal } from "@/app/api/user/portal/route";
import * as whatsappWebhook from "@/app/api/webhook/whatsapp/route";
import { computeBusinessBill, getPricing } from "@/lib/subscription-billing";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Invoice", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/SubscriptionPricing", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const User = vi.mocked(UserModel) as any;
const Booking = vi.mocked(BookingModel) as any;
const Invoice = vi.mocked(InvoiceModel) as any;
const Property = vi.mocked(PropertyModel) as any;
const Unit = vi.mocked(UnitModel) as any;
const Pricing = vi.mocked(SubscriptionPricingModel) as any;

describe("GET /api/user/portal", () => {
  const tenantId = oid();
  const tenantToken = signToken({ id: tenantId, role: "User" });
  const open = (t?: string) => tenantPortal(makeRequest("/api/user/portal", { token: t }));

  it("is for tenants only", async () => {
    expect((await open()).status).toBe(401);
    expect((await open(signToken({ id: oid(), role: "Owner", businessId: oid() }))).status).toBe(401);
  });

  it("returns 404 for a disabled tenant", async () => {
    User.findById.mockReturnValue(query({ _id: tenantId, disabled: true }));
    expect((await open(tenantToken)).status).toBe(404);
  });

  it("returns the tenant, their latest booking and its invoices", async () => {
    const bookingId = oid();
    User.findById.mockReturnValue(query({ _id: tenantId, firstName: "Asha" }));
    Booking.findOne.mockReturnValue(query({ _id: bookingId, code: "AB12CD" }));
    Invoice.find.mockReturnValue(query([{ invoiceId: "INV-1" }]));

    const res = await open(tenantToken);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      user: { _id: tenantId, firstName: "Asha" },
      booking: { _id: bookingId, code: "AB12CD" },
      invoices: [{ invoiceId: "INV-1" }],
    });
    expect(Booking.findOne).toHaveBeenCalledWith({ userId: tenantId, disabled: false, deleted: false });
    expect(Invoice.find).toHaveBeenCalledWith({ bookingId, disabled: false, deleted: false });
  });

  it("returns no invoices when the tenant has no booking yet", async () => {
    User.findById.mockReturnValue(query({ _id: tenantId }));
    Booking.findOne.mockReturnValue(query(null));
    const body = await (await open(tenantToken)).json();
    expect(body.booking).toBeNull();
    expect(body.invoices).toEqual([]);
    expect(Invoice.find).not.toHaveBeenCalled();
  });
});

describe("/api/webhook/whatsapp", () => {
  it("answers Meta's verification challenge with the right token only", async () => {
    const ok = await whatsappWebhook.GET(
      makeRequest("/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=wa-verify-token&hub.challenge=12345")
    );
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("12345");

    const bad = await whatsappWebhook.GET(
      makeRequest("/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345")
    );
    expect(bad.status).toBe(403);
  });

  const deliver = (raw: string, signature?: string) =>
    whatsappWebhook.POST(
      makeRequest("/api/webhook/whatsapp", {
        method: "POST",
        rawBody: raw,
        headers: signature ? { "x-hub-signature-256": signature } : {},
      })
    );
  const sign = (raw: string) => `sha256=${crypto.createHmac("sha256", "wa-app-secret").update(raw).digest("hex")}`;

  it("rejects unsigned and wrongly signed deliveries", async () => {
    expect((await deliver("{}")).status).toBe(401);
    expect((await deliver("{}", `sha256=${"0".repeat(64)}`)).status).toBe(403);
  });

  it("accepts a signed WhatsApp Business delivery", async () => {
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const res = await deliver(raw, sign(raw));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
  });

  it("rejects other objects and bad JSON", async () => {
    const other = JSON.stringify({ object: "page" });
    expect((await deliver(other, sign(other))).status).toBe(404);
    expect((await deliver("not json", sign("not json"))).status).toBe(400);
  });
});

const noModules = { modules: null, maxProperties: null, maxUnits: null, maxTenants: null };

describe("subscription billing", () => {
  it("fills in every property type and clamps bad values", async () => {
    Pricing.findOne.mockReturnValue(
      query({
        currency: "₹",
        prices: [{ propertyType: "Hotel", unitPrice: -5, discount: 150, trialDays: 14, features: ["a", "", "b"] }],
      })
    );
    const pricing = await getPricing();
    const hotel = pricing.prices.find((p) => p.propertyType === "Hotel")!;
    expect(hotel).toEqual({
      propertyType: "Hotel",
      planId: "standard",
      name: "Standard",
      isDefault: true,
      unitPrice: 0,
      description: "",
      features: ["a", "b"],
      trialDays: 14,
      discount: 100,
      modules: null,
      maxProperties: null,
      maxUnits: null,
      maxTenants: null,
    });
    // A type with no saved plans gets Free, Standard and Pro, starting on Free
    expect(pricing.prices.filter((p) => p.propertyType === "House").map((p) => [p.planId, p.name, p.unitPrice, p.isDefault])).toEqual([
      ["free", "Free", 0, true],
      ["standard", "Standard", 29, false],
      ["pro", "Pro", 49, false],
    ]);
  });

  it("keeps several plans per type with one default listed first", async () => {
    Pricing.findOne.mockReturnValue(
      query({
        prices: [
          { propertyType: "Hotel", planId: "basic", name: "Basic", unitPrice: 50 },
          { propertyType: "Hotel", name: "Premium", unitPrice: 120, isDefault: true },
          { propertyType: "Hotel", name: "Premium", unitPrice: 150 },
        ],
      })
    );
    const hotel = (await getPricing()).prices.filter((p) => p.propertyType === "Hotel");
    expect(hotel.map((p) => [p.planId, p.name, p.isDefault])).toEqual([
      ["premium", "Premium", true],
      ["basic", "Basic", false],
      ["premium-2", "Premium", false],
    ]);
  });

  it("bills price x units, applies discounts and special prices, and skips properties in trial", async () => {
    const billingDate = new Date("2027-03-01T00:00:00Z");
    const pricing = {
      currency: "₹",
      prices: [
        { propertyType: "Hotel", planId: "standard", name: "Standard", isDefault: true, unitPrice: 100, discount: 10, trialDays: 0, description: "", features: [], ...noModules },
        { propertyType: "House", planId: "standard", name: "Standard", isDefault: true, unitPrice: 50, discount: 0, trialDays: 30, description: "", features: [], ...noModules },
      ],
    };
    const hotel = { _id: oid(), name: "Hotel A", category: "Hotel", createdAt: "2027-01-01" };
    const special = { _id: oid(), name: "Hotel B", category: "Hotel", createdAt: "2027-01-01", subscriptionUnitPrice: 40 };
    const newHouse = { _id: oid(), name: "House C", category: "House", createdAt: "2027-02-20" };
    Property.find.mockReturnValue(query([hotel, special, newHouse]));
    Unit.aggregate.mockResolvedValue([
      { _id: hotel._id, units: 5 },
      { _id: special._id, units: 3 },
      { _id: newHouse._id, units: 2 },
    ]);

    const bill = await computeBusinessBill(oid(), pricing, billingDate);

    expect(bill.lines.map((l) => [l.propertyName, l.unitPrice, l.units, l.discount, l.trial, l.amount])).toEqual([
      ["Hotel A", 100, 5, 10, false, 450],
      ["Hotel B", 40, 3, 0, false, 120],
      ["House C", 50, 2, 0, true, 0],
    ]);
    expect(bill.total).toBe(570);
  });

  it("bills each property on the plan it picked, or its type's default", async () => {
    const pricing = {
      currency: "₹",
      prices: [
        { propertyType: "Hotel", planId: "standard", name: "Standard", isDefault: true, unitPrice: 100, discount: 0, trialDays: 0, description: "", features: [], ...noModules },
        { propertyType: "Hotel", planId: "premium", name: "Premium", isDefault: false, unitPrice: 150, discount: 20, trialDays: 0, description: "", features: [], ...noModules },
      ],
    };
    const picked = { _id: oid(), name: "A", category: "Hotel", createdAt: "2027-01-01", subscriptionPlanId: "premium" };
    const none = { _id: oid(), name: "B", category: "Hotel", createdAt: "2027-01-01" };
    const removed = { _id: oid(), name: "C", category: "Hotel", createdAt: "2027-01-01", subscriptionPlanId: "gone" };
    Property.find.mockReturnValue(query([picked, none, removed]));
    Unit.aggregate.mockResolvedValue([picked, none, removed].map((p) => ({ _id: p._id, units: 2 })));

    const bill = await computeBusinessBill(oid(), pricing, new Date("2027-03-01T00:00:00Z"));
    expect(bill.lines.map((l) => [l.propertyName, l.planId, l.planName, l.amount])).toEqual([
      ["A", "premium", "Premium", 240],
      ["B", "standard", "Standard", 200],
      ["C", "standard", "Standard", 200],
    ]);
  });
});
