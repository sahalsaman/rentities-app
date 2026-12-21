import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import UserModel from "@/models/User";
import { BusinessModel } from "@/models/Business";
import { sendOTPText } from "@/utils/sendToWhatsApp";
import { notifyAdmin } from "@/lib/admin-notify";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as verifyOtp } from "@/app/api/auth/verify-otp/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { makeRequest, oid, query } from "../helpers/mocks";

vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Business", async () => {
  const { makeModel } = await import("../helpers/mocks");
  return { BusinessModel: makeModel(), SubscriptionPaymentModel: makeModel() };
});
vi.mock("@/utils/sendToWhatsApp", () => ({
  sendOTPText: vi.fn(async () => ({ success: true, messageId: "wamid.test" })),
  sendInvoiceToWhatsApp: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/lib/admin-notify", () => ({ notifyAdmin: vi.fn(async () => {}) }));

const User = vi.mocked(UserModel) as any;
const Business = vi.mocked(BusinessModel) as any;

// Each test logs in from its own IP so the in-memory rate limiter never carries over between tests.
let ipCounter = 0;
const loginRequest = (body: unknown) =>
  makeRequest("/api/auth/login", { method: "POST", body, headers: { "x-forwarded-for": `10.0.0.${++ipCounter}` } });

beforeEach(() => {
  vi.mocked(sendOTPText).mockResolvedValue({ success: true, messageId: "wamid.test" });
});

describe("POST /api/auth/login", () => {
  it.each([
    [{ countryCode: "+91" }, "Phone number is required"],
    [{ phone: "12ab", countryCode: "+91" }, "Phone number is required"],
    [{ phone: "9876543210" }, "Country code is required"],
    [{ phone: "9876543210", countryCode: "91" }, "Country code is required"],
  ])("rejects %j", async (body, message) => {
    const res = await login(loginRequest(body));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe(message);
  });

  it("sends an OTP over WhatsApp to an existing user and stores it with a 5-minute expiry", async () => {
    const user = { _id: oid(), firstName: "Asha", lastName: "Menon" };
    User.findOne.mockResolvedValue(user);
    User.findByIdAndUpdate.mockResolvedValue(user);

    const before = Date.now();
    const res = await login(loginRequest({ phone: "9876543210", countryCode: "+91" }));

    expect(res.status).toBe(201);
    const update = User.findByIdAndUpdate.mock.calls[0][1].$set;
    expect(update.otp).toMatch(/^\d{6}$/);
    expect(update.otpExpireTime.getTime() - before).toBeGreaterThanOrEqual(5 * 60 * 1000 - 50);
    expect(update.otpExpireTime.getTime() - before).toBeLessThanOrEqual(5 * 60 * 1000 + 1000);
    expect(sendOTPText).toHaveBeenCalledWith("+91", "9876543210", update.otp, "Asha Menon");
    // The code only goes out over WhatsApp; it is never echoed to the browser.
    expect((await res.json()).data).toEqual({ countryCode: "+91", phone: "9876543210" });
  });

  it("creates a tenant account for a new number", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (doc: any) => ({ _id: oid(), ...doc }));

    const res = await login(loginRequest({ phone: "9000000001", countryCode: "+91" }));

    expect(res.status).toBe(201);
    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ phone: "9000000001", countryCode: "+91", role: "User", profileCompleted: false })
    );
  });

  it.each([
    ["disabled", { disabled: true }],
    ["deleted", { deleted: true }],
  ])("refuses a %s account and sends nothing", async (_label, flags) => {
    User.findOne.mockResolvedValue({ _id: oid(), ...flags });
    const res = await login(loginRequest({ phone: "9876543210", countryCode: "+91" }));
    expect(res.status).toBe(403);
    expect(sendOTPText).not.toHaveBeenCalled();
  });

  it("sends a real WhatsApp OTP to the former test numbers too, and hides the code", async () => {
    User.findOne.mockResolvedValue({ _id: oid() });

    const res = await login(loginRequest({ phone: "8547929822", countryCode: "+91" }));

    expect(res.status).toBe(201);
    const otp = User.findByIdAndUpdate.mock.calls[0][1].$set.otp;
    expect(otp).not.toBe("109876");
    expect(sendOTPText).toHaveBeenCalledOnce();
    expect((await res.json()).data.otp).toBeUndefined();
  });

  it("returns 502 when WhatsApp fails", async () => {
    User.findOne.mockResolvedValue({ _id: oid() });
    vi.mocked(sendOTPText).mockResolvedValue({ success: false, error: "Template paused" } as any);

    const res = await login(loginRequest({ phone: "9876543210", countryCode: "+91" }));

    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.message).toBe("Unable to send OTP on WhatsApp. Please try again.");
    expect(json.data?.otp).toBeUndefined();
  });

  it("allows 5 OTP requests per number and IP in 15 minutes, then returns 429", async () => {
    User.findOne.mockResolvedValue({ _id: oid() });
    const send = () =>
      login(
        makeRequest("/api/auth/login", {
          method: "POST",
          body: { phone: "9111111111", countryCode: "+91" },
          headers: { "x-forwarded-for": "172.16.0.1" },
        })
      );
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(201);
    expect((await send()).status).toBe(429);
  });

  it("returns 500 when the database fails", async () => {
    User.findOne.mockRejectedValue(new Error("db down"));
    const res = await login(loginRequest({ phone: "9876543210", countryCode: "+91" }));
    expect(res.status).toBe(500);
  });
});

describe("POST /api/auth/verify-otp", () => {
  const verify = (body: unknown) => verifyOtp(makeRequest("/api/auth/verify-otp", { method: "POST", body }));
  const inFiveMinutes = () => new Date(Date.now() + 5 * 60 * 1000);

  it("returns 404 for an unknown number", async () => {
    User.findOne.mockResolvedValue(null);
    expect((await verify({ phone: "1", countryCode: "+91", otp: "123456" })).status).toBe(404);
  });

  it.each([
    ["disabled", { disabled: true }],
    ["deleted", { deleted: true }],
  ])("refuses a %s account", async (_label, flags) => {
    User.findOne.mockResolvedValue({ _id: oid(), otp: "123456", otpExpireTime: inFiveMinutes(), ...flags });
    expect((await verify({ phone: "1", countryCode: "+91", otp: "123456" })).status).toBe(403);
  });

  it("rejects an expired OTP", async () => {
    User.findOne.mockResolvedValue({ _id: oid(), otp: "123456", otpExpireTime: new Date(Date.now() - 1000) });
    const res = await verify({ phone: "1", countryCode: "+91", otp: "123456" });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe("OTP Expired");
  });

  it("rejects a wrong OTP", async () => {
    User.findOne.mockResolvedValue({ _id: oid(), otp: "123456", otpExpireTime: inFiveMinutes() });
    const res = await verify({ phone: "1", countryCode: "+91", otp: "654321" });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe("Invalid OTP");
  });

  it("logs an owner in: sets the ARP_Token cookie and clears the OTP", async () => {
    const userId = oid();
    const businessId = oid();
    User.findOne.mockResolvedValue({
      _id: userId,
      role: "Owner",
      businessId,
      otp: "123456",
      otpExpireTime: inFiveMinutes(),
    });
    Business.findById.mockResolvedValue({ _id: businessId, subscription: { plan: "per-unit" } });

    const res = await verify({ phone: "9876543210", countryCode: "+91", otp: "123456" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Login successful", role: "Owner" });
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/ARP_Token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=604800/);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toMatch(/Secure/i);

    const token = cookie.match(/ARP_Token=([^;]+)/)![1];
    expect(jwt.verify(token, process.env.JWT_SECRET!)).toMatchObject({
      id: userId,
      role: "Owner",
      businessId,
      subscriptionPlan: "per-unit",
    });
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(userId, {
      $unset: { otp: 1, otpExpireTime: 1 },
      $set: { otpVerified: true },
    });
  });

  it("marks the cookie Secure behind an https proxy", async () => {
    User.findOne.mockResolvedValue({ _id: oid(), role: "User", otp: "123456", otpExpireTime: inFiveMinutes() });
    const res = await verifyOtp(
      makeRequest("/api/auth/verify-otp", {
        method: "POST",
        body: { phone: "1", countryCode: "+91", otp: "123456" },
        headers: { "x-forwarded-proto": "https" },
      })
    );
    expect(res.headers.get("set-cookie")).toMatch(/Secure/i);
  });

  it("no longer accepts the old fixed OTP for the test numbers", async () => {
    User.findOne.mockResolvedValue({ _id: oid(), role: "User", otp: "555555", otpExpireTime: inFiveMinutes() });
    const res = await verify({ phone: "9947929822", countryCode: "+91", otp: "109876" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/signup", () => {
  const body = { phone: "9876543210", countryCode: "+91", name: "Rahul", lastName: "K", businessName: "Green Stays" };
  const register = (b: unknown) => signup(makeRequest("/api/auth/signup", { method: "POST", body: b }));

  it.each([
    ["name", "User Name is required"],
    ["phone", "Phone number is required"],
    ["countryCode", "Country code is required"],
    ["businessName", "Business Name is required"],
  ])("requires %s", async (field, message) => {
    const res = await register({ ...body, [field]: "" });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe(message);
  });

  it("returns 409 for a number that is already registered", async () => {
    User.findOne.mockResolvedValue({ _id: oid() });
    expect((await register(body)).status).toBe(409);
    expect(User.create).not.toHaveBeenCalled();
  });

  it("creates the owner and the business, tells the admin, and sends the OTP", async () => {
    const userId = oid();
    const businessId = oid();
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (doc: any) => ({ _id: userId, ...doc }));
    Business.create.mockResolvedValue({ _id: businessId });

    const res = await register(body);

    expect(res.status).toBe(201);
    const created = User.create.mock.calls[0][0];
    expect(created).toMatchObject({ firstName: "Rahul", lastName: "K", phone: "9876543210", role: "Owner" });
    expect(created.otp).toMatch(/^\d{6}$/);
    expect(Business.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Green Stays",
        owner: userId,
        subscription: expect.objectContaining({ plan: "per-unit", status: "free", billingCycle: "monthly" }),
      })
    );
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(userId, { businessId });
    expect(notifyAdmin).toHaveBeenCalledWith(expect.objectContaining({ type: "business", title: "New business signed up" }));
    expect(sendOTPText).toHaveBeenCalledWith("+91", "9876543210", created.otp, "Rahul K");
    expect((await res.json()).data.otp).toBeUndefined();
  });

  it("returns 502 when the signup OTP can't be sent on WhatsApp", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (doc: any) => ({ _id: oid(), ...doc }));
    Business.create.mockResolvedValue({ _id: oid() });
    vi.mocked(sendOTPText).mockResolvedValue({ success: false, error: "Template paused" } as any);
    expect((await register(body)).status).toBe(502);
  });
});
