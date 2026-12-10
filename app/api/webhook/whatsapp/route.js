import crypto from "crypto";
import { NextResponse } from "next/server";

export async function GET(request) {
  const url = new URL(request.url);
  const valid = url.searchParams.get("hub.mode") === "subscribe"
    && url.searchParams.get("hub.verify_token") === process.env.WHATSAPP_API_WEBHOOK_TOKEN;
  return valid
    ? new NextResponse(url.searchParams.get("hub.challenge") || "", { status: 200 })
    : new NextResponse("Forbidden", { status: 403 });
}

export async function POST(request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const signature = request.headers.get("x-hub-signature-256");
  if (!appSecret || !signature?.startsWith("sha256=")) return new NextResponse("Unauthorized", { status: 401 });

  const rawBody = await request.text();
  const expected = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const valid = expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  if (!valid) return new NextResponse("Forbidden", { status: 403 });

  try {
    const body = JSON.parse(rawBody);
    if (body.object !== "whatsapp_business_account") return new NextResponse("No valid content", { status: 404 });
    // Deliberately do not log message contents, sender phone numbers, or full webhook payloads.
    return NextResponse.json({ success: true });
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }
}
