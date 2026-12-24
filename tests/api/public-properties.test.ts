import { describe, expect, it, vi } from "vitest";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import * as publicRoute from "@/app/api/public/route";
import { makeRequest, oid, query } from "../helpers/mocks";

vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Unit", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const Property = vi.mocked(PropertyModel) as any;
const Unit = vi.mocked(UnitModel) as any;

describe("/api/public properties", () => {
  it("lists only properties that are not hidden from the site", async () => {
    const id = oid();
    Property.find.mockReturnValue(query([{ _id: id, name: "Dorm A", category: "Dormitory" }]));
    Property.countDocuments.mockResolvedValue(1);
    Unit.aggregate.mockResolvedValue([{ _id: id, unit: { amount: 500 } }]);

    const res = await publicRoute.GET(makeRequest("/api/public?type=property&category=Dormitory"));

    expect((await res.json()).data).toHaveLength(1);
    // $ne: false keeps older records, which have no value, on the site.
    const filter = { deleted: false, disabled: false, displayOnSite: { $ne: false }, category: "Dormitory" };
    expect(Property.find.mock.calls[0][0]).toEqual(filter);
    expect(Property.countDocuments).toHaveBeenCalledWith(filter);
  });

  it("does not open a hidden property by its link", async () => {
    const id = oid();
    Property.findOne.mockResolvedValue(null);
    const res = await publicRoute.GET(makeRequest(`/api/public?type=property&id=${id}`));
    expect(await res.json()).toEqual({ message: "Property not found" });
    expect(Property.findOne.mock.calls[0][0]).toMatchObject({ _id: id, displayOnSite: { $ne: false } });
  });
});
