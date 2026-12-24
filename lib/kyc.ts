import crypto from "crypto";
import { env } from "@/environment";

/**
 * Aadhaar e-KYC through DigiLocker, using Cashfree Secure ID. The tenant signs in to DigiLocker with the
 * OTP sent to their Aadhaar mobile and approves sharing. We never see or ask for the Aadhaar number.
 * https://www.cashfree.com/docs/api-reference/vrs/v2/digilocker/create-digilocker-url
 */
export const kycAvailable = () => Boolean(env.CASHFREE_VRS_CLIENT_ID && env.CASHFREE_VRS_CLIENT_SECRET);

// Sandbox answers are made up, so it has to be asked for by name.
const host = () =>
  env.CASHFREE_VRS_ENV === "sandbox" ? "https://sandbox.cashfree.com/verification" : "https://api.cashfree.com/verification";

function headers() {
  const result: Record<string, string> = {
    "x-client-id": env.CASHFREE_VRS_CLIENT_ID,
    "x-client-secret": env.CASHFREE_VRS_CLIENT_SECRET,
    "Content-Type": "application/json",
  };
  // Cashfree accepts calls from fixed IP addresses or signed with its public key. Vercel has no fixed address.
  if (env.CASHFREE_VRS_PUBLIC_KEY) {
    result["x-cf-signature"] = crypto
      .publicEncrypt(
        { key: String(env.CASHFREE_VRS_PUBLIC_KEY).replace(/\\n/g, "\n"), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha1" },
        Buffer.from(`${env.CASHFREE_VRS_CLIENT_ID}.${Math.floor(Date.now() / 1000)}`)
      )
      .toString("base64");
  }
  return result;
}

async function call(path: string, body?: unknown) {
  const response = await fetch(`${host()}${path}`, {
    method: body ? "POST" : "GET",
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Only the code is logged: the rest of an answer can hold personal details.
    const error: Error & { code?: string } = new Error(`Cashfree Secure ID ${response.status} ${data?.code || ""}`.trim());
    error.code = data?.code;
    throw error;
  }
  return { httpStatus: response.status, data };
}

/** Starts a check. The returned DigiLocker link works for 10 minutes. */
export async function startAadhaarCheck() {
  const verificationId = `kyc_${crypto.randomUUID()}`;
  const { data } = await call("/digilocker", {
    verification_id: verificationId,
    document_requested: ["AADHAAR"],
    redirect_url: `${env.APP_URL}/user/kyc`,
  });
  if (!data?.url) throw new Error("Cashfree Secure ID returned no link");
  return { verificationId, url: data.url as string };
}

export type AadhaarResult =
  | { state: "pending" }
  | { state: "failed"; reason: string }
  | { state: "verified"; nameOnId: string; last4: string };

/** Reads the result. Only the name and last 4 digits leave this function; the photo, address and birth date are dropped. */
export async function readAadhaarCheck(verificationId: string): Promise<AadhaarResult> {
  const query = `verification_id=${encodeURIComponent(verificationId)}`;
  const { data: check } = await call(`/digilocker?${query}`);
  if (check.status === "EXPIRED") return { state: "failed", reason: "The DigiLocker link expired. Please try again." };
  if (check.status === "CONSENT_DENIED") return { state: "failed", reason: "You didn't allow sharing in DigiLocker, so nothing was checked." };
  if (check.status !== "AUTHENTICATED") return { state: "pending" };

  const { httpStatus, data } = await call(`/digilocker/document/AADHAAR?${query}`);
  if (httpStatus === 202) return { state: "pending" };
  if (data.status === "AADHAAR_NOT_LINKED")
    return { state: "failed", reason: "Your DigiLocker account has no Aadhaar linked. Link it in DigiLocker and try again." };
  const last4 = String(data.uid || "").replace(/\D/g, "").slice(-4);
  if (data.status !== "SUCCESS" || !data.name || last4.length !== 4)
    return { state: "failed", reason: "DigiLocker didn't return your Aadhaar details. Please try again." };
  return { state: "verified", nameOnId: String(data.name), last4 };
}
