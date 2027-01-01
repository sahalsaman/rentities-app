import { beforeEach, describe, expect, it, vi } from "vitest";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import BookingModel from "@/models/Booking";
import { BusinessModel } from "@/models/Business";
import { deleteFromCloudinary, uploadToCloudinary } from "@/utils/upload_image";
import * as propertyRoute from "@/app/api/property/route";
import * as unitRoute from "@/app/api/unit/route";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});
vi.mock("@/utils/upload_image", () => ({ uploadToCloudinary: vi.fn(), deleteFromCloudinary: vi.fn() }));

const Property = vi.mocked(PropertyModel) as any;
const Unit = vi.mocked(UnitModel) as any;
const Booking = vi.mocked(BookingModel) as any;
const Business = vi.mocked(BusinessModel) as any;

const businessId = oid();
const ownerToken = signToken({ id: oid(), role: "Owner", businessId });
const activeBusiness = { _id: businessId, subscription: { status: "free" } };

beforeEach(() => {
  Business.findById.mockResolvedValue(activeBusiness);
});

describe("/api/property", () => {
  it("requires a signed-in business user", async () => {
    expect((await propertyRoute.GET(makeRequest("/api/property"))).status).toBe(401);
    const tenant = signToken({ id: oid(), role: "User" });
    expect((await propertyRoute.GET(makeRequest("/api/property", { token: tenant }))).status).toBe(401);
    expect((await propertyRoute.POST(makeRequest("/api/property", { method: "POST", body: {} }))).status).toBe(401);
  });

  it("lists only the owner's live properties", async () => {
    Property.find.mockResolvedValue([{ name: "Green Villa" }]);
    const res = await propertyRoute.GET(makeRequest("/api/property?status=Active", { token: ownerToken }));
    expect(await res.json()).toEqual([{ name: "Green Villa" }]);
    expect(Property.find).toHaveBeenCalledWith({ businessId, deleted: false, disabled: false, status: "Active" });
  });

  it("lists only the properties a manager is assigned to", async () => {
    const managerId = oid();
    Property.find.mockResolvedValue([]);
    await propertyRoute.GET(makeRequest("/api/property", { token: signToken({ id: managerId, role: "Manager", businessId }) }));
    expect(Property.find).toHaveBeenCalledWith({ managers: managerId });
  });

  it("returns one property by id, scoped to the business", async () => {
    const propertyId = oid();
    Property.find.mockResolvedValue([{ _id: propertyId }]);
    const res = await propertyRoute.GET(makeRequest(`/api/property?propertyId=${propertyId}`, { token: ownerToken }));
    expect(await res.json()).toEqual({ _id: propertyId });
    expect(Property.find).toHaveBeenCalledWith(expect.objectContaining({ _id: propertyId, businessId }));
  });

  it("lets an admin see every property", async () => {
    Property.find.mockReturnValue(query([{ name: "A" }, { name: "B" }]));
    const res = await propertyRoute.GET(makeRequest("/api/property", { token: signToken({ id: oid(), role: "Admin" }) }));
    expect(await res.json()).toHaveLength(2);
  });

  it("blocks adding a property when the subscription has expired", async () => {
    Business.findById.mockResolvedValue({ subscription: { status: "expired" } });
    const res = await propertyRoute.POST(makeRequest("/api/property", { method: "POST", token: ownerToken, body: { name: "X" } }));
    expect(res.status).toBe(403);
    expect(Property.create).not.toHaveBeenCalled();
  });

  it("uploads new images and never saves the transport-only fields", async () => {
    vi.mocked(uploadToCloudinary)
      .mockResolvedValueOnce({ id: "p1", url: "https://img/1.jpg", delete_url: "p1" })
      .mockResolvedValueOnce(null); // a failed upload is skipped
    Property.create.mockImplementation(async (doc: any) => doc);

    const res = await propertyRoute.POST(
      makeRequest("/api/property", {
        method: "POST",
        token: ownerToken,
        body: { name: "Green Villa", new_images: ["data:a", "data:b"], existingImages: [], selctedSelfRecieveBankOrUpi: "" },
      })
    );

    expect(res.status).toBe(201);
    const saved = Property.create.mock.calls[0][0];
    expect(saved).toEqual({
      name: "Green Villa",
      businessId,
      images: [{ id: "p1", url: "https://img/1.jpg", delete_url: "p1" }],
    });
  });

  it("updates only allowed fields and deletes images that were removed", async () => {
    const id = oid();
    Property.findOne.mockResolvedValue({
      images: [
        { url: "https://img/keep.jpg", delete_url: "keep" },
        { url: "https://img/drop.jpg", delete_url: "drop" },
      ],
    });
    Property.findOneAndUpdate.mockResolvedValue({ _id: id });

    const res = await propertyRoute.PUT(
      makeRequest(`/api/property?id=${id}`, {
        method: "PUT",
        token: ownerToken,
        body: {
          name: "Renamed",
          businessId: oid(), // must be ignored
          subscriptionUnitPrice: 0, // admin-only, must be ignored
          existingImages: [{ url: "https://img/keep.jpg", delete_url: "keep" }],
        },
      })
    );

    expect(res.status).toBe(200);
    expect(deleteFromCloudinary).toHaveBeenCalledOnce();
    expect(deleteFromCloudinary).toHaveBeenCalledWith("drop");
    const [filter, update] = Property.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: id, businessId });
    expect(update).toEqual({ name: "Renamed", images: [{ url: "https://img/keep.jpg", delete_url: "keep" }] });
  });

  it("saves the Display on the site choice when a property is edited", async () => {
    const id = oid();
    Property.findOne.mockResolvedValue({ images: [] });
    Property.findOneAndUpdate.mockResolvedValue({ _id: id });
    await propertyRoute.PUT(makeRequest(`/api/property?id=${id}`, { method: "PUT", token: ownerToken, body: { displayOnSite: false } }));
    expect(Property.findOneAndUpdate.mock.calls[0][1]).toEqual({ displayOnSite: false });
  });

  it("saves the WhatsApp reminder switch and ignores reminders that aren't live yet", async () => {
    const id = oid();
    Property.findOne.mockResolvedValue({ images: [] });
    Property.findOneAndUpdate.mockReset().mockResolvedValue({ _id: id });
    await propertyRoute.PUT(
      makeRequest(`/api/property?id=${id}`, {
        method: "PUT",
        token: ownerToken,
        body: { reminderSettings: { whatsappRentInvoice: false, smsRentInvoice: true, other: 1 } },
      })
    );
    expect(Property.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: id, businessId });
    expect(Property.findOneAndUpdate.mock.calls[0][1]).toEqual({ "reminderSettings.whatsappRentInvoice": false });
  });

  it("returns 404 when updating another business's property", async () => {
    Property.findOne.mockResolvedValue(null);
    const res = await propertyRoute.PUT(makeRequest(`/api/property?id=${oid()}`, { method: "PUT", token: ownerToken, body: {} }));
    expect(res.status).toBe(404);
  });

  it("deletes only within the business", async () => {
    const id = oid();
    Property.findOneAndDelete.mockResolvedValue(null);
    expect((await propertyRoute.DELETE(makeRequest(`/api/property?id=${id}`, { method: "DELETE", token: ownerToken }))).status).toBe(404);
    expect(Property.findOneAndDelete).toHaveBeenCalledWith({ _id: id, businessId });
    expect((await propertyRoute.DELETE(makeRequest("/api/property", { method: "DELETE", token: ownerToken }))).status).toBe(400);
  });
});

describe("/api/unit", () => {
  const propertyId = oid();
  const unitDoc = (extra = {}) => ({ toObject: () => ({ _id: oid(), name: "101", ...extra }), _id: oid() });

  it("requires a valid propertyId", async () => {
    expect((await unitRoute.GET(makeRequest("/api/unit", { token: ownerToken }))).status).toBe(400);
    expect((await unitRoute.GET(makeRequest("/api/unit?propertyId=nope", { token: ownerToken }))).status).toBe(400);
  });

  it("lists units with their booking counts", async () => {
    Unit.find.mockResolvedValue([unitDoc(), unitDoc()]);
    Booking.countDocuments.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    const res = await unitRoute.GET(makeRequest(`/api/unit?propertyId=${propertyId}`, { token: ownerToken }));
    const body = await res.json();
    expect(body.map((u: any) => u.bookingsCount)).toEqual([2, 0]);
    expect(Unit.find).toHaveBeenCalledWith({ propertyId, businessId, disabled: false, deleted: false });
  });

  it("refuses to add a unit to a property of another business", async () => {
    Property.exists.mockResolvedValue(null);
    const res = await unitRoute.POST(makeRequest("/api/unit", { method: "POST", token: ownerToken, body: { propertyId, name: "1" } }));
    expect(res.status).toBe(404);
    expect(Unit.insertMany).not.toHaveBeenCalled();
  });

  it("blocks adding units when the subscription has expired", async () => {
    Business.findById.mockResolvedValue({ subscription: { status: "expired" } });
    const res = await unitRoute.POST(makeRequest("/api/unit", { method: "POST", token: ownerToken, body: { propertyId } }));
    expect(res.status).toBe(403);
  });

  const addUnits = (body: object) =>
    unitRoute.POST(makeRequest("/api/unit", { method: "POST", token: ownerToken, body: { propertyId, isMultipleUnit: true, ...body } }));

  it("creates several units with the same details, numbered from the starting room number", async () => {
    Property.exists.mockResolvedValue({ _id: propertyId });
    Unit.insertMany.mockImplementation(async (docs: any) => docs);
    Unit.find.mockReturnValue(query([]));
    const res = await addUnits({ numberOfUnits: 3, amount: 5000 });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(["1", "2", "3"].map((name) => ({ propertyId, amount: 5000, businessId, name })));

    expect((await (await addUnits({ numberOfUnits: 2, name: "101" })).json()).map((u: any) => u.name)).toEqual(["101", "102"]);
    expect((await addUnits({ numberOfUnits: 2, name: "G1" })).status).toBe(400);
  });

  it("refuses room numbers already used in the property and adds none of them", async () => {
    Property.exists.mockResolvedValue({ _id: propertyId });
    Unit.insertMany.mockClear();
    Unit.find.mockReturnValue(query([{ name: "2" }, { name: "10" }, { name: "G1" }, {}]));
    const res = await addUnits({ numberOfUnits: 3, name: "1" });
    expect(res.status).toBe(409);
    expect((await res.json()).message).toBe("Room 2 already exists in this property. You can start from 11.");
    expect((await addUnits({ name: "g1" })).status).toBe(409);
    expect(Unit.insertMany).not.toHaveBeenCalled();
  });

  it("refuses renaming a unit to a used room number, but not saving it unchanged", async () => {
    const id = oid();
    const put = (name: string) => unitRoute.PUT(makeRequest(`/api/unit?id=${id}`, { method: "PUT", token: ownerToken, body: { name } }));
    Unit.findOne.mockResolvedValue({ _id: id, propertyId, name: "3" });
    Unit.find.mockReturnValue(query([{ _id: id, name: "3" }, { _id: oid(), name: "4" }, { _id: oid(), name: "3" }]));
    Unit.findOneAndUpdate.mockReset().mockResolvedValue({ _id: id });
    expect((await put("4")).status).toBe(409);
    expect(Unit.findOneAndUpdate).not.toHaveBeenCalled();
    expect((await put("3")).status).toBe(200);
    Unit.findOne.mockReset();
  });

  it("refuses a number of units it can't create", async () => {
    Property.exists.mockResolvedValue({ _id: propertyId });
    Unit.insertMany.mockClear();
    for (const numberOfUnits of [0, -1, 1.5, "many", 101]) expect((await addUnits({ numberOfUnits })).status).toBe(400);
    expect(Unit.insertMany).not.toHaveBeenCalled();
  });

  it("creates a single unit", async () => {
    Property.exists.mockResolvedValue({ _id: propertyId });
    Unit.insertMany.mockImplementation(async (docs: any) => docs);
    Unit.find.mockReturnValue(query([]));
    const res = await unitRoute.POST(makeRequest("/api/unit", { method: "POST", token: ownerToken, body: { propertyId, name: "G1" } }));
    expect(await res.json()).toEqual([{ propertyId, name: "G1", businessId }]);
  });

  it("updates and deletes units only within the business", async () => {
    const id = oid();
    Unit.findOneAndUpdate.mockResolvedValue({ _id: id, name: "B" });
    await unitRoute.PUT(makeRequest(`/api/unit?id=${id}`, { method: "PUT", token: ownerToken, body: { name: "B" } }));
    expect(Unit.findOneAndUpdate).toHaveBeenCalledWith({ _id: id, businessId }, { name: "B" }, { new: true });
    await unitRoute.DELETE(makeRequest(`/api/unit?id=${id}`, { method: "DELETE", token: ownerToken }));
    expect(Unit.findOneAndDelete).toHaveBeenCalledWith({ _id: id, businessId });
  });
});
