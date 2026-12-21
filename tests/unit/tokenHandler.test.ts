import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { getTokenValue, setTokenValue } from "@/utils/tokenHandler";
import { makeRequest } from "../helpers/mocks";

describe("tokenHandler", () => {
  it("signs a token with the user id, role, business id and plan", () => {
    const token = setTokenValue({
      _id: "u1",
      role: "Owner",
      businessId: { _id: "b1", subscription: { plan: "per-unit" } },
    });
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
    expect(decoded).toMatchObject({ id: "u1", role: "Owner", businessId: "b1", subscriptionPlan: "per-unit" });
    // Seven-day expiry.
    expect(decoded.exp - decoded.iat).toBe(7 * 24 * 60 * 60);
  });

  it("accepts a plain business id and an empty one", () => {
    const withId: any = jwt.decode(setTokenValue({ _id: "u1", role: "Manager", businessId: "b2" }));
    expect(withId.businessId).toBe("b2");
    const without: any = jwt.decode(setTokenValue({ _id: "u2", role: "User" }));
    expect(without.businessId).toBe("");
  });

  it("reads the ARP_Token cookie from a request", () => {
    const token = setTokenValue({ _id: "u1", role: "User" });
    const request = makeRequest("/api/me", { headers: { cookie: `theme=dark; ARP_Token=${token}; other=1` } });
    expect(getTokenValue(request)).toMatchObject({ id: "u1", role: "User" });
  });

  it("returns null without a cookie", () => {
    expect(getTokenValue(makeRequest("/api/me"))).toBeNull();
  });

  it("returns null for a token signed with another secret", () => {
    const forged = jwt.sign({ id: "u1", role: "Admin" }, "not-the-secret");
    expect(getTokenValue(makeRequest("/api/me", { token: forged }))).toBeNull();
  });

  it("returns null for an expired token", () => {
    const expired = jwt.sign({ id: "u1", role: "User" }, process.env.JWT_SECRET!, { expiresIn: -10 });
    expect(getTokenValue(makeRequest("/api/me", { token: expired }))).toBeNull();
  });
});
