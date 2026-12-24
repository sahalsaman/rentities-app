import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AgreementModel from "@/models/Agreement";
import BookingModel from "@/models/Booking";
import NotificationModel from "@/models/Notification";
import UserModel from "@/models/User";
import { env } from "@/environment";
import * as ownerAgreement from "@/app/api/agreement/route";
import * as tenantAgreement from "@/app/api/user/agreement/route";
import * as kycRoute from "@/app/api/user/kyc/route";
import { makeRequest, oid, query, signToken } from "../helpers/mocks";

vi.mock("@/models/Agreement", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Booking", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/Notification", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));
vi.mock("@/models/User", async () => ({ default: (await import("../helpers/mocks")).makeModel() }));

const Agreement = vi.mocked(AgreementModel) as any;
const Booking = vi.mocked(BookingModel) as any;
const Notification = vi.mocked(NotificationModel) as any;
const User = vi.mocked(UserModel) as any;

const businessId = oid();
let tenantId: string, bookingId: string, token: string, user: any;
const owner = signToken({ id: oid(), role: "Owner", businessId });

beforeEach(() => {
  vi.clearAllMocks();
  tenantId = oid();
  bookingId = oid();
  token = signToken({ id: tenantId, role: "User" });
  user = { _id: tenantId, firstName: "Asha", lastName: "M", countryCode: "+91", phone: "9876543210" };
  User.findById.mockImplementation(() => query(user));
  Booking.findOne.mockReturnValue(query({ _id: bookingId, businessId }));
  Notification.create.mockResolvedValue({});
});

describe("tenant accepts the agreement", () => {
  const agreementId = oid();
  const accept = (t: string | undefined = token) =>
    tenantAgreement.POST(makeRequest("/api/user/agreement", { method: "POST", token: t, body: { agreementId }, headers: { "x-forwarded-for": "10.0.0.1", "user-agent": "Phone" } }));

  it("is for tenants only", async () => {
    expect((await accept(owner)).status).toBe(401);
    expect(Agreement.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("records who accepted and tells the business", async () => {
    Agreement.findOneAndUpdate.mockResolvedValue({ _id: agreementId, status: "accepted", title: "Rental agreement", acceptedIp: "10.0.0.1" });
    const res = await accept();
    expect(res.status).toBe(200);
    expect((await res.json()).agreement).not.toHaveProperty("acceptedIp");
    const [filter, update] = Agreement.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: agreementId, bookingId, userId: tenantId, status: "pending" });
    expect(update.$set).toMatchObject({ status: "accepted", acceptedName: "Asha M", acceptedPhone: "+919876543210", acceptedIp: "10.0.0.1", acceptedDevice: "Phone" });
    expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({ businessId, title: "Asha M accepted the rental agreement" }));
  });

  it("shows the new version when the terms changed while the page was open", async () => {
    Agreement.findOneAndUpdate.mockResolvedValue(null);
    Agreement.findOne.mockReturnValue(query({ _id: oid(), status: "pending", version: 2 }));
    const res = await accept();
    expect(res.status).toBe(409);
    expect((await res.json()).agreement.version).toBe(2);
    expect(Notification.create).not.toHaveBeenCalled();
  });

  it("treats a second press as accepted, without a second notification", async () => {
    Agreement.findOneAndUpdate.mockResolvedValue(null);
    Agreement.findOne.mockReturnValue(query({ _id: agreementId, status: "accepted", version: 1 }));
    expect((await accept()).status).toBe(200);
    expect(Notification.create).not.toHaveBeenCalled();
  });
});

describe("owner sends an agreement", () => {
  const send = (t: string) => ownerAgreement.POST(makeRequest("/api/agreement", { method: "POST", token: t, body: { bookingId, noticeDays: 15 } }));

  it("is refused for tenants and for another business's booking", async () => {
    expect((await send(token)).status).toBe(401);
    Booking.findOne.mockReturnValue(query(null));
    expect((await send(owner)).status).toBe(404);
    Booking.exists.mockResolvedValue(null);
    expect((await ownerAgreement.GET(makeRequest(`/api/agreement?bookingId=${bookingId}`, { token: owner }))).status).toBe(404);
  });

  it("makes a new version, replaces the old one, and skips identical terms", async () => {
    Booking.findOne.mockReturnValue(query({ _id: bookingId, amount: 5000, frequency: "Month", status: "Checked-In", userId: user, propertyId: { name: "Villa" }, unitId: { name: "R1" }, businessId: { name: "Acme" } }));
    Agreement.findOne.mockReturnValue(query({ version: 1, textHash: "old" }));
    Agreement.create.mockImplementation(async (doc: any) => ({ _id: oid(), status: "pending", ...doc }));
    expect((await send(owner)).status).toBe(201);
    const created = Agreement.create.mock.calls[0][0];
    expect(created).toMatchObject({ businessId, bookingId, userId: tenantId, version: 2, noticeDays: 15 });
    expect(Agreement.updateMany).toHaveBeenCalledWith({ bookingId, version: { $lt: 2 }, status: { $ne: "replaced" } }, { $set: { status: "replaced" } });

    Agreement.findOne.mockReturnValue(query({ version: 2, textHash: created.textHash, status: "accepted" }));
    await send(owner);
    expect(Agreement.create).toHaveBeenCalledTimes(1);
  });
});

describe("Aadhaar e-KYC", () => {
  const start = (body: any = { consent: true }) => kycRoute.POST(makeRequest("/api/user/kyc", { method: "POST", token, body }));
  const status = () => kycRoute.GET(makeRequest("/api/user/kyc", { token }));
  const answers = (...list: [any, number?][]) => {
    const mock = vi.fn();
    for (const [data, code = 200] of list) mock.mockResolvedValueOnce(new Response(JSON.stringify(data), { status: code }));
    vi.stubGlobal("fetch", mock);
    return mock;
  };

  beforeEach(() => {
    Object.assign(env, { CASHFREE_VRS_CLIENT_ID: "cid", CASHFREE_VRS_CLIENT_SECRET: "secret", CASHFREE_VRS_PUBLIC_KEY: undefined, CASHFREE_VRS_ENV: undefined });
  });

  it("is off until the provider keys are set", async () => {
    env.CASHFREE_VRS_CLIENT_ID = "";
    expect((await start()).status).toBe(503);
    expect(await (await status()).json()).toMatchObject({ available: false, status: "none" });
  });

  it("needs consent, and is not run again for a verified tenant", async () => {
    expect((await start({})).status).toBe(400);
    user.kyc = { status: "verified" };
    expect((await start()).status).toBe(409);
  });

  it("opens DigiLocker with a signed request", async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    env.CASHFREE_VRS_PUBLIC_KEY = publicKey.export({ type: "spki", format: "pem" });
    const fetchMock = answers([{ url: "https://digilocker.example/x", status: "PENDING" }]);
    expect(await (await start()).json()).toEqual({ url: "https://digilocker.example/x" });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.cashfree.com/verification/digilocker");
    const sent = JSON.parse(options.body);
    expect(sent).toMatchObject({ document_requested: ["AADHAAR"], redirect_url: "https://app.example.test/user/kyc" });
    expect(sent.verification_id).toMatch(/^[\w.-]{1,50}$/);
    const signature = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha1" }, Buffer.from(options.headers["x-cf-signature"], "base64"));
    expect(signature.toString()).toMatch(/^cid\.\d{10}$/);
    expect(User.findByIdAndUpdate.mock.calls[0][1].$set.kyc).toMatchObject({ status: "pending", verificationId: sent.verification_id });
  });

  it("saves only the name and last 4 digits, and tells the business", async () => {
    user.kyc = { status: "pending", verificationId: "kyc_1", consentAt: new Date() };
    User.findOneAndUpdate.mockResolvedValue(user);
    answers([{ status: "AUTHENTICATED" }], [{ status: "SUCCESS", name: "Asha Menon", uid: "xxxxxxxx5678", dob: "02-02-1995", photo_link: "PHOTO", split_address: { house: "HOUSE" } }]);
    expect(await (await status()).json()).toMatchObject({ status: "verified", nameOnId: "Asha Menon", last4: "5678" });
    const [filter, update] = User.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({ "kyc.status": "pending", "kyc.verificationId": "kyc_1" });
    expect(JSON.stringify(update)).not.toMatch(/PHOTO|HOUSE|1995/);
    expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({ businessId, title: "Asha verified their Aadhaar" }));
  });

  it.each([
    ["still open", [[{ status: "PENDING" }]], "pending"],
    ["document not ready", [[{ status: "AUTHENTICATED" }], [{ code: "validation_pending" }, 202]], "pending"],
    ["provider error", [[{ code: "x" }, 500]], "pending"],
    ["link expired", [[{ status: "EXPIRED" }]], "failed"],
    ["sharing refused", [[{ status: "CONSENT_DENIED" }]], "failed"],
    ["no Aadhaar in DigiLocker", [[{ status: "AUTHENTICATED" }], [{ status: "AADHAAR_NOT_LINKED" }]], "failed"],
  ])("never verifies when: %s", async (_label, list, expected) => {
    user.kyc = { status: "pending", verificationId: "kyc_1" };
    answers(...(list as any));
    expect((await (await status()).json()).status).toBe(expected);
    expect(Notification.create).not.toHaveBeenCalled();
  });

  it("deletes everything when the tenant asks", async () => {
    user.kyc = { status: "verified", last4: "5678" };
    const res = await kycRoute.DELETE(makeRequest("/api/user/kyc", { method: "DELETE", token }));
    expect((await res.json()).status).toBe("none");
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(tenantId, { $unset: { kyc: 1, verificationIdCard: 1, verificationIdCardNumber: 1 } });
  });
});
