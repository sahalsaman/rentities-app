import { describe, expect, it } from "vitest";
import UserModel from "@/models/User";
import { safeIdNumber, safeUser } from "@/lib/identity";

describe("safeIdNumber", () => {
  it.each([
    ["Aadhar", "123456789012", "XXXX XXXX 9012"],
    ["Aadhaar Card", "1234 5678 9012", "XXXX XXXX 9012"],
    ["adhar", "9012", "XXXX XXXX 9012"],
    ["Passport", "123456789012", "XXXX XXXX 9012"],
    [undefined, "1234-5678-9012", "XXXX XXXX 9012"],
    ["Aadhar", "XXXX XXXX 9012", "XXXX XXXX 9012"],
    ["Aadhar", "12", ""],
    ["Passport", "M1234567", "M1234567"],
    ["DrivingLicense", "KL11 20230001234", "KL11 20230001234"],
    ["Passport", undefined, ""],
  ])("%s %s is kept as %s", (type, number, kept) => expect(safeIdNumber(type, number)).toBe(kept));
});

describe("user JSON", () => {
  const user = { firstName: "Asha", phone: "9876543210", otp: "123456", password: "x", verificationIdCard: "Aadhar", verificationIdCardNumber: "123456789012", kyc: { status: "verified", last4: "9012", verificationId: "kyc_1" } };
  it.each([
    ["plain objects", () => safeUser(user)],
    ["model documents", () => JSON.parse(JSON.stringify(new UserModel(user)))],
  ])("leaves the login code, password and full Aadhaar number out of %s", (_label, read) => {
    const json: any = read();
    expect(json).toMatchObject({ firstName: "Asha", verificationIdCardNumber: "XXXX XXXX 9012", kyc: { status: "verified", last4: "9012" } });
    for (const key of ["otp", "password"]) expect(json).not.toHaveProperty(key);
    expect(json.kyc).not.toHaveProperty("verificationId");
  });
});
