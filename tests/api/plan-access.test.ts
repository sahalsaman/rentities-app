import { beforeEach, describe, expect, it, vi } from "vitest";
import BookingModel from "@/models/Booking";
import PropertyModel from "@/models/Property";
import SubscriptionPricingModel from "@/models/SubscriptionPricing";
import UnitModel from "@/models/Unit";
import { BusinessModel } from "@/models/Business";
import { GET as access } from "@/app/api/subscription/access/route";
import { PUT as changePlan } from "@/app/api/subscription/property-plan/route";
import { POST as addProperty } from "@/app/api/property/route";
import { POST as addUnit } from "@/app/api/unit/route";
import { PUT as updateBooking } from "@/app/api/booking/route";
import { moduleBlocked, planAllows, propertiesWithout, tenantLimitMessage, unitLimitMessage } from "@/lib/plan-access";
import { getPricing } from "@/lib/subscription-billing";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/SubscriptionPricing", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => ({ BusinessModel: (await import("../helpers/mocks")).makeModel(), SubscriptionPaymentModel: (await import("../helpers/mocks")).makeModel() }));

const [Booking, Property, Unit, Prices, Business] = [BookingModel, PropertyModel, UnitModel, SubscriptionPricingModel, BusinessModel].map((m) => vi.mocked(m) as any);

const businessId = oid();
const owner = signToken({ id: oid(), role: "Owner", businessId });
const basic = { _id: oid(), name: "Basic PG", category: "PG/Hostel" };
const pro = { _id: oid(), name: "Pro PG", category: "PG/Hostel", subscriptionPlanId: "pro" };
const house = { _id: oid(), name: "House", category: "House" }; // its plan has no modules set
let owned: any[];

beforeEach(() => {
  owned = [basic, pro];
  Prices.findOne.mockReturnValue(
    query({
      prices: [
        { propertyType: "PG/Hostel", planId: "basic", name: "Basic", isDefault: true, modules: ["digitalInvoices"], maxProperties: 1, maxUnits: 10, maxTenants: 5 },
        { propertyType: "PG/Hostel", planId: "pro", name: "Pro", modules: ["digitalInvoices", "analytics", "propertyWebPage"], maxProperties: 1 },
        { propertyType: "PG/Hostel", planId: "max", name: "Max", modules: ["analytics"] },
      ],
    })
  );
  Property.find.mockImplementation(() => query(owned));
  Property.findById.mockImplementation((id: string) => query([basic, pro, house].find((p) => p._id === String(id)) ?? null));
  Business.findById.mockResolvedValue({ subscription: { status: "active" } });
});

describe("modules", () => {
  it("follow the property's plan, and a plan that isn't set allows everything", async () => {
    const pricing = await getPricing();
    expect([basic, pro, house].map((p) => planAllows(pricing, p, "analytics"))).toEqual([false, true, true]);
  });

  it("are refused for the property, and open for the business when any property has them", async () => {
    const res = await moduleBlocked(businessId, basic._id, "analytics");
    expect(res?.status).toBe(403);
    expect((await res!.json()).message).toContain("Advanced analytics dashboard isn't part of your subscription plan");
    expect(await moduleBlocked(businessId, pro._id, "analytics")).toBeNull();
    expect(await moduleBlocked(businessId, null, "analytics")).toBeNull();
    expect((await moduleBlocked(businessId, null, "managerAccess"))?.status).toBe(403);
  });

  it("can't be opened with a property of another business", async () => {
    owned = [basic];
    expect((await moduleBlocked(businessId, pro._id, "analytics"))?.status).toBe(403);
    expect((await moduleBlocked(businessId, oid(), "analytics"))?.status).toBe(403);
  });

  it("are listed for the owner's screens", async () => {
    const get = async (id: string) => (await access(makeRequest(`/api/subscription/access?propertyId=${id}`, { token: owner }))).json();
    expect(await get(basic._id)).toEqual({ planName: "Basic", modules: ["digitalInvoices"], businessModules: expect.arrayContaining(["analytics"]) });
    owned = [basic, house];
    expect(await get(house._id)).toEqual({ planName: "Standard", modules: null, businessModules: null });
    expect((await access(makeRequest("/api/subscription/access"))).status).toBe(401);
  });

  it("find the properties to leave off the website", async () => {
    expect(await propertiesWithout("propertyWebPage")).toEqual([
      { category: "PG/Hostel", subscriptionPlanId: { $nin: ["pro", "max"] } },
      { category: "PG/Hostel", subscriptionPlanId: "max" },
    ]);
  });
});

describe("limits", () => {
  it("stop a new property once the default plan is full", async () => {
    const send = () => addProperty(makeRequest("/api/property", { method: "POST", token: owner, body: { name: "New", category: "PG/Hostel" } }));
    const res = await send();
    expect(res.status).toBe(403);
    expect((await res.json()).message).toBe("The Basic plan allows up to 1 property of this type, and you have 1. Change the plan to add more.");
    expect(Property.create).not.toHaveBeenCalled();
    owned = [pro];
    Property.create.mockResolvedValue({ _id: oid() });
    expect((await send()).status).toBe(201);
  });

  it("stop a property moving to a full plan", async () => {
    Property.findOne.mockReturnValue(query(basic));
    const move = (planId: string) => changePlan(makeRequest("/api/subscription/property-plan", { method: "PUT", token: owner, body: { propertyId: basic._id, planId } }));
    expect((await move("pro")).status).toBe(403);
    expect((await move("max")).status).toBe(200);
  });

  it("count the units being added together", async () => {
    Unit.countDocuments.mockResolvedValue(8);
    expect(await unitLimitMessage(basic._id, 2)).toBeNull();
    expect(await unitLimitMessage(pro._id, 500)).toBeNull();
    Property.exists.mockResolvedValue({ _id: basic._id });
    const res = await addUnit(makeRequest("/api/unit", { method: "POST", token: owner, body: { propertyId: basic._id, isMultipleUnit: true, numberOfUnits: 3 } }));
    expect(res.status).toBe(403);
    expect((await res.json()).message).toContain("you have 8. You can add 2 more.");
    expect(Unit.create).not.toHaveBeenCalled();
  });

  it("count current tenants, also when one who left is checked in again", async () => {
    Booking.countDocuments.mockResolvedValue(4);
    expect(await tenantLimitMessage(basic._id)).toBeNull();
    Booking.countDocuments.mockResolvedValue(5);
    const id = oid();
    Booking.findOne.mockReturnValue(query({ _id: id, status: "Checked-Out", propertyId: basic._id, unitId: {} }));
    const res = await updateBooking(makeRequest(`/api/booking?id=${id}`, { method: "PUT", token: owner, body: { status: "Checked-In" } }));
    expect(res.status).toBe(403);
    expect(Booking.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
