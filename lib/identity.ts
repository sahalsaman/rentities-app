/**
 * Aadhaar rules (UIDAI Offline Verification Regulations, 14A) don't let a business like ours collect or
 * store the Aadhaar number. Only the last 4 digits are ever kept or shown. Other IDs are kept as typed.
 */
export const isAadhaar = (type?: string | null) => /^a+dh?a+r$/i.test(String(type || "").replace(/\s|card/gi, ""));

export function safeIdNumber(type?: string | null, number?: string | null) {
  const value = String(number || "").trim();
  const digits = value.replace(/\D/g, "");
  // A bare 12-digit number is treated as Aadhaar whatever type was picked.
  const looksLikeAadhaar = digits.length === 12 && /^[\d\s-]+$/.test(value);
  if (!isAadhaar(type) && !looksLikeAadhaar) return value;
  return digits.length >= 4 ? `XXXX XXXX ${digits.slice(-4)}` : "";
}

/** Removes login secrets and any full Aadhaar number saved before this rule existed. */
export function safeUser<T extends Record<string, any>>(user: T): T {
  const { otp, otpExpireTime, password, ...rest } = user as any;
  if (rest.verificationIdCardNumber)
    rest.verificationIdCardNumber = safeIdNumber(rest.verificationIdCard, rest.verificationIdCardNumber);
  if (rest.kyc) {
    const { verificationId, ...kyc } = rest.kyc;
    rest.kyc = kyc;
  }
  return rest;
}
