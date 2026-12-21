import crypto from "crypto";
import UserModel from "@/models/User";
import { env } from "@/environment";

/** 18 random bytes → 24 URL-safe characters (144 bits): not guessable, not derived from the user id. */
export function generatePayToken() {
  return crypto.randomBytes(18).toString("base64url");
}

/** Pay tokens are always URL-safe base64; reject anything else before it reaches the database. */
export function isValidPayToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(token);
}

export function tenantPaymentUrl(token: string) {
  return `${String(env.SITE_URL).replace(/\/$/, "")}/user/${encodeURIComponent(token)}/payments`;
}

/**
 * Returns the tenant's pay token, creating it once if the user has none.
 * Accepts a populated user document or a bare id.
 */
export async function ensurePayToken(user: any): Promise<string | null> {
  if (!user) return null;
  if (typeof user === "object" && user.payToken) return user.payToken;
  const id = typeof user === "object" ? user._id : user;
  if (!id) return null;

  const existing: any = await UserModel.findById(id).select("payToken").lean();
  if (existing?.payToken) return existing.payToken;

  // Only set it if still empty, so two invoices sent at once can't overwrite each other's link.
  const updated: any = await UserModel.findOneAndUpdate(
    { _id: id, payToken: { $in: [null] } },
    { $set: { payToken: generatePayToken() } },
    { new: true }
  )
    .select("payToken")
    .lean();
  if (updated?.payToken) return updated.payToken;

  const again: any = await UserModel.findById(id).select("payToken").lean();
  return again?.payToken || null;
}

/** The link sent to tenants by WhatsApp and email. Falls back to the signed-in invoices page. */
export async function tenantPaymentLink(user: any) {
  try {
    const token = await ensurePayToken(user);
    if (token) return tenantPaymentUrl(token);
  } catch (error: any) {
    console.error("Could not create tenant pay token:", error?.message);
  }
  return `${String(env.APP_URL).replace(/\/$/, "")}/user/invoices`;
}

/** "+91 ••••••3210": enough for the tenant to recognise, not enough to contact them. */
export function maskPhone(countryCode?: string, phone?: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  const last = digits.slice(-4);
  const masked = `${"•".repeat(Math.max(digits.length - 4, 2))}${last}`;
  return [countryCode, masked].filter(Boolean).join(" ");
}
