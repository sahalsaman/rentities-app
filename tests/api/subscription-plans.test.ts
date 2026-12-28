import { describe, expect, it, vi } from "vitest";
import PropertyModel from "@/models/Property";
import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import { PUT as changePlan } from "@/app/api/subscription/property-plan/route";
import { PUT as savePricing } from "@/app/api/admin/pricing/route";
import { extraFeatures, planContents } from "@/lib/plan-modules";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/SubscriptionPricing", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const Property = vi.mocked(PropertyModel) as any;
const Pricing = vi.mocked(SubscriptionPricingModel) as any;

const hotelPlans = {
  prices: [
    { propertyType: "Hotel", planId: "standard", name: "Standard", isDefault: true, unitPrice: 100 },
    { propertyType: "Hotel", planId: "premium", name: "Premium", unitPrice: 150 },
    { propertyType: "House", planId: "house-plus", name: "House plus", unitPrice: 80 },
  ],
};

describe("PUT /api/subscription/property-plan", () => {
  const businessId = oid();
  const propertyId = oid();
  const owner = signToken({ id: oid(), role: "Owner", businessId });
  const send = (body: unknown, token?: string) =>
    changePlan(makeRequest("/api/subscription/property-plan", { method: "PUT", token, body }));

  it("is for the owner only", async () => {
    expect((await send({ propertyId, planId: "premium" })).status).toBe(401);
    const manager = signToken({ id: oid(), role: "Manager", businessId });
    expect((await send({ propertyId, planId: "premium" }, manager)).status).toBe(403);
  });

  it("rejects a property of another business", async () => {
    Property.findOne.mockReturnValue(query(null));
    expect((await send({ propertyId, planId: "premium" }, owner)).status).toBe(404);
    expect(Property.findOne.mock.calls[0][0]).toMatchObject({ _id: propertyId, businessId });
  });

  it("rejects a plan of a different property type", async () => {
    Property.findOne.mockReturnValue(query({ _id: propertyId, category: "Hotel" }));
    Pricing.findOne.mockReturnValue(query(hotelPlans));
    expect((await send({ propertyId, planId: "house-plus" }, owner)).status).toBe(400);
    expect(Property.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("moves the property to the picked plan", async () => {
    Property.findOne.mockReturnValue(query({ _id: propertyId, category: "Hotel" }));
    Pricing.findOne.mockReturnValue(query(hotelPlans));
    Property.findOneAndUpdate.mockResolvedValue({});
    const res = await send({ propertyId, planId: "premium" }, owner);
    expect(res.status).toBe(200);
    expect(Property.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: propertyId, businessId },
      { $set: { subscriptionPlanId: "premium" } },
      { new: true }
    );
  });
});

describe("PUT /api/admin/pricing", () => {
  it("gives new plans ids and keeps one default per type", async () => {
    Pricing.findOneAndUpdate.mockResolvedValue({});
    Pricing.findOne.mockReturnValue(query(null));
    const admin = signToken({ id: oid(), role: "Admin" });
    const res = await savePricing(
      makeRequest("/api/admin/pricing", {
        method: "PUT",
        token: admin,
        body: {
          prices: [
            { propertyType: "Hotel", planId: "standard", name: "Standard", isDefault: true, unitPrice: 100 },
            { propertyType: "Hotel", planId: "", name: "Premium plus", isDefault: true, unitPrice: 150 },
            { propertyType: "Nope", name: "Ignored" },
          ],
        },
      })
    );
    expect(res.status).toBe(200);
    const saved = Pricing.findOneAndUpdate.mock.calls[0][1].$set.prices;
    expect(saved.map((p: any) => [p.propertyType, p.planId, p.isDefault])).toEqual([
      ["Hotel", "standard", true],
      ["Hotel", "premium-plus", false],
    ]);
  });

  it("saves modules and limits, and leaves plans without modules unset", async () => {
    Pricing.findOneAndUpdate.mockResolvedValue({});
    Pricing.findOne.mockReturnValue(query(null));
    const admin = signToken({ id: oid(), role: "Admin" });
    const res = await savePricing(
      makeRequest("/api/admin/pricing", {
        method: "PUT",
        token: admin,
        body: {
          prices: [
            {
              propertyType: "Hotel",
              name: "Standard",
              isDefault: true,
              // smsRentInvoice is not live yet and "nope" does not exist
              modules: ["announcements", "whatsappRentInvoice", "announcements", "smsRentInvoice", "nope"],
              maxTenants: "50",
              maxUnits: 0,
              maxProperties: "",
              features: ["Announcements", "Automated rent collection with reminders", "Priority support", "priority support"],
            },
            { propertyType: "Hotel", name: "Old", features: ["Announcements"] },
          ],
        },
      })
    );
    expect(res.status).toBe(200);
    const [standard, old] = Pricing.findOneAndUpdate.mock.calls.at(-1)[1].$set.prices;
    expect(standard).toMatchObject({
      modules: ["whatsappRentInvoice", "announcements"],
      maxTenants: 50,
      maxUnits: null,
      maxProperties: null,
      features: ["Priority support"],
    });
    expect(old).toMatchObject({ modules: null, features: ["Announcements"] });
  });
});

describe("plan contents", () => {
  it("lists limits, modules and extra features", () => {
    expect(
      planContents({ maxProperties: 1, maxUnits: 20, maxTenants: null, modules: ["whatsappRentInvoice", "analytics"], features: ["Priority support"] })
    ).toEqual([
      "Up to 1 property",
      "Up to 20 units per property",
      "Rent invoice reminder: WhatsApp message",
      "Advanced analytics dashboard",
      "Priority support",
    ]);
  });

  it("keeps extra features written in another script", () => {
    expect(extraFeatures(["മുൻഗണന", "സഹായം", "സഹായം"])).toEqual(["മുൻഗണന", "സഹായം"]);
  });
});
