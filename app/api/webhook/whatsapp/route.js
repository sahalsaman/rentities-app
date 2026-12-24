import crypto from "crypto";
import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import WhatsAppMessageModel from "@/models/WhatsAppMessage";
import { handleAssistantMessage } from "@/lib/assistant";
import { findWhatsAppActor } from "@/lib/assistant/actor";
import { allowRateLimit } from "@/lib/security";
import { sendAssistantReply } from "@/utils/sendToWhatsApp";
import { env } from "@/environment";

export async function GET(request) {
  const url = new URL(request.url);
  const token = process.env.WHATSAPP_API_WEBHOOK_TOKEN;
  const valid = url.searchParams.get("hub.mode") === "subscribe"
    && Boolean(token) && url.searchParams.get("hub.verify_token") === token;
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

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }
  if (body.object !== "whatsapp_business_account") return new NextResponse("No valid content", { status: 404 });

  // Deliberately do not log message contents, sender phone numbers, or full webhook payloads.
  const values = (body.entry || []).flatMap((entry) => entry.changes || [])
    .filter((change) => change.field === "messages" && change.value?.metadata?.phone_number_id === env.WHATSAPP_PHONE_NUMBER_ID)
    .map((change) => change.value);
  if (values.length) {
    await connectMongoDB();
    for (const value of values) {
      for (const status of value.statuses || []) await guard(() => saveStatus(status));
      for (const message of value.messages || []) await guard(() => answer(message));
    }
  }
  return NextResponse.json({ success: true });
}

/** One bad item must not make Meta redeliver the whole batch. */
async function guard(work) {
  try {
    await work();
  } catch (error) {
    console.error("WhatsApp webhook item failed:", error?.message);
  }
}

const TIME_FIELD = { sent: "sentAt", delivered: "deliveredAt", read: "readAt", failed: "failedAt" };

/** Keeps Meta's delivery result for messages we sent, including why one was dropped. */
async function saveStatus(status) {
  const field = TIME_FIELD[status.status];
  if (!status.id || !field) return;
  const error = status.errors?.[0];
  if (error) console.error("WhatsApp delivery failed:", error.code, error.title);
  await WhatsAppMessageModel.updateOne(
    { waMessageId: status.id },
    {
      $setOnInsert: { direction: "out", phoneLast4: String(status.recipient_id || "").slice(-4) },
      $set: {
        [field]: new Date(Number(status.timestamp) * 1000 || Date.now()),
        ...(error ? { errorCode: error.code, errorMessage: String(error.error_data?.details || error.title || "").slice(0, 300) } : {}),
      },
    },
    { upsert: true }
  );
}

async function answer(message) {
  if (!message?.id || !message.from) return;
  const input = message.type === "text" ? { text: message.text?.body }
    : message.type === "interactive" ? { replyId: message.interactive?.button_reply?.id || message.interactive?.list_reply?.id }
      : null;
  // Reactions, stickers and similar need no answer.
  if (!input && !["image", "audio", "video", "document", "voice"].includes(message.type)) return;

  // Meta redelivers webhooks. The unique message id makes sure an action never runs twice.
  try {
    await WhatsAppMessageModel.create({ waMessageId: message.id, direction: "in", phoneLast4: String(message.from).slice(-4) });
  } catch (error) {
    if (error?.code === 11000) return;
    throw error;
  }
  if (!allowRateLimit(`wa:${message.from}`, 20, 60_000)) return;

  const actor = await findWhatsAppActor(message.from);
  if (!actor) {
    // Replies cost money, so a number we don't know gets one answer a day.
    if (!allowRateLimit(`wa-unknown:${message.from}`, 1, 24 * 60 * 60_000)) return;
    await sendAssistantReply(message.from, {
      text: `Hi, this is Rentities. This number isn't registered yet.\n\nIf you own or manage rentals, start free at ${env.APP_URL}/auth/signup\nIf you're a tenant, ask your owner to add this number.`,
    });
    return;
  }
  const reply = input ? await handleAssistantMessage(actor, input)
    : { text: "I can only read text messages for now. Type *hi* to see what I can do." };
  await sendAssistantReply(message.from, reply);
}
