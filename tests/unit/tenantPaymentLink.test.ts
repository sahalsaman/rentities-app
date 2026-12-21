import { describe, expect, it, vi } from "vitest";
import UserModel from "@/models/User";
import {
  ensurePayToken,
  generatePayToken,
  isValidPayToken,
  maskPhone,
  tenantPaymentLink,
  tenantPaymentUrl,
} from "@/utils/tenantPaymentLink";
import { oid, query } from "../helpers/mocks";

vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
const User = vi.mocked(UserModel) as any;

describe("pay tokens", () => {
  it("are 24 URL-safe characters and different every time", () => {
    const a = generatePayToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(generatePayToken()).not.toBe(a);
    expect(isValidPayToken(a)).toBe(true);
  });

  it("rejects anything that isn't a token", () => {
    for (const bad of [undefined, "", "short", "has space in it here!!!", { $ne: null }, "a".repeat(65)]) {
      expect(isValidPayToken(bad)).toBe(false);
    }
  });

  it("builds the website payment URL", () => {
    expect(tenantPaymentUrl("abc")).toBe("https://site.example.test/user/abc/payments");
  });
});

describe("ensurePayToken", () => {
  it("reuses a token already on the populated user without touching the database", async () => {
    expect(await ensurePayToken({ _id: oid(), payToken: "existing" })).toBe("existing");
    expect(User.findById).not.toHaveBeenCalled();
  });

  it("returns the stored token when the populated user didn't include it", async () => {
    User.findById.mockReturnValue(query({ payToken: "stored" }));
    expect(await ensurePayToken({ _id: oid() })).toBe("stored");
    expect(User.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("creates one only if the user still has none", async () => {
    const id = oid();
    User.findById.mockReturnValue(query(null));
    User.findOneAndUpdate.mockReturnValue(query({ payToken: "fresh" }));
    expect(await ensurePayToken(id)).toBe("fresh");
    const [filter, update] = User.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: id, payToken: { $in: [null] } });
    expect(update.$set.payToken).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });

  it("uses the token another request just saved when it loses the race", async () => {
    User.findById.mockReturnValueOnce(query(null)).mockReturnValueOnce(query({ payToken: "winner" }));
    User.findOneAndUpdate.mockReturnValue(query(null));
    expect(await ensurePayToken(oid())).toBe("winner");
  });
});

describe("tenantPaymentLink", () => {
  it("falls back to the signed-in invoices page if the token can't be created", async () => {
    User.findById.mockImplementation(() => {
      throw new Error("db down");
    });
    expect(await tenantPaymentLink({ _id: oid() })).toBe("https://app.example.test/user/invoices");
  });
});

describe("maskPhone", () => {
  it("shows only the last four digits", () => {
    expect(maskPhone("+91", "98765 43210")).toBe("+91 ••••••3210");
    expect(maskPhone(undefined, "1234")).toBe("••1234");
    expect(maskPhone("+91", "")).toBe("");
  });
});
