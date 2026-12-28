import { describe, expect, it, vi } from "vitest";
import AdminSeenModel from "@/models/AdminSeen";
import { BusinessModel, SubscriptionPaymentModel } from "@/models/Business";
import LeadModel from "@/models/Lead";
import PropertyModel from "@/models/Property";
import UserModel from "@/models/User";
import { GET, PUT } from "@/app/api/admin/new-items/route";
import { isNewSince, newestCreatedAt } from "@/lib/admin-new-items";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/AdminSeen", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Lead", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Property", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});

const Seen = vi.mocked(AdminSeenModel) as any;
const adminId = oid();
const admin = signToken({ id: adminId, role: "Admin" });
const url = "/api/admin/new-items";
const put = (body: unknown, token?: string) => PUT(makeRequest(url, { method: "PUT", token, body }));

describe("GET /api/admin/new-items", () => {
  it("is for admins only", async () => {
    expect((await GET(makeRequest(url))).status).toBe(403);
    const owner = signToken({ id: oid(), role: "Owner", businessId: oid() });
    expect((await GET(makeRequest(url, { token: owner }))).status).toBe(403);
  });

  it("counts records created after the admin last saw each list", async () => {
    const seenAt = new Date("2026-12-01");
    Seen.find.mockReturnValue(query([{ section: "leads", seenAt }]));
    const models = [BusinessModel, SubscriptionPaymentModel, PropertyModel, UserModel, LeadModel] as any[];
    models.forEach((m, i) => m.countDocuments.mockResolvedValue(i + 1));

    const res = await GET(makeRequest(url, { token: admin }));
    expect(await res.json()).toEqual({ counts: { business: 1, payments: 2, properties: 3, users: 4, enquiries: 5, leads: 5 } });
    expect(Seen.find).toHaveBeenCalledWith({ adminId });
    // Enquiries was never opened, so everything counts; leads only counts what came later.
    expect((LeadModel as any).countDocuments.mock.calls).toEqual([
      [{ createdAt: { $exists: true } }],
      [{ createdAt: { $gt: seenAt } }],
    ]);
    expect((UserModel as any).countDocuments).toHaveBeenCalledWith({ role: { $ne: "Admin" }, createdAt: { $exists: true } });
  });
});

describe("PUT /api/admin/new-items", () => {
  const seenAt = "2026-12-28T05:00:00.000Z";

  it("is for admins only", async () => {
    expect((await put({ section: "leads", seenAt })).status).toBe(403);
  });

  it("rejects an unknown list or a bad date", async () => {
    for (const body of [{ section: "nope", seenAt }, { section: "toString", seenAt }, { section: "leads" }, { section: "leads", seenAt: "x" }])
      expect((await put(body, admin)).status).toBe(400);
    expect(Seen.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("moves the mark forward only and returns the earlier one", async () => {
    Seen.findOneAndUpdate.mockReturnValueOnce(query(null));
    expect(await (await put({ section: "leads", seenAt }, admin)).json()).toEqual({ previousSeenAt: null });
    expect(Seen.findOneAndUpdate).toHaveBeenCalledWith(
      { adminId, section: "leads" },
      { $max: { seenAt: new Date(seenAt) } },
      { upsert: true, new: false }
    );
    Seen.findOneAndUpdate.mockReturnValueOnce(query({ seenAt: new Date(seenAt) }));
    expect(await (await put({ section: "leads", seenAt }, admin)).json()).toEqual({ previousSeenAt: seenAt });
  });
});

describe("new records in a list", () => {
  it("finds the newest record in any order", () => {
    expect(newestCreatedAt([{ createdAt: "2026-12-01" }, {}, { createdAt: "2026-12-03" }, { createdAt: "2026-12-02" }])).toBe("2026-12-03");
    expect(newestCreatedAt([{}])).toBeNull();
  });

  it("marks only records created after the last visit", () => {
    expect(isNewSince({ createdAt: "2026-12-02" }, "2026-12-01")).toBe(true);
    expect(isNewSince({ createdAt: "2026-12-01" }, "2026-12-01")).toBe(false);
    expect(isNewSince({ createdAt: "2026-12-01" }, null)).toBe(true);
    expect(isNewSince({}, null)).toBe(false);
  });
});
