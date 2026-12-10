import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/** Lightweight protection for a single runtime. Use Redis/Upstash for multi-instance production rate limiting. */
export function allowRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function unauthorized() {
  return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
}

/**
 * Whether login/signup responses include the OTP so the screen can show it in a toast.
 * On outside production; on live only while SHOW_OTP_IN_TOAST=true (temporary testing aid).
 */
export function showOtpInToast() {
  return process.env.NODE_ENV !== "production" || process.env.SHOW_OTP_IN_TOAST === "true";
}
