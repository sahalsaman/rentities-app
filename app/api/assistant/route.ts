import { NextResponse } from "next/server";
import connectMongoDB from "@/lib/db";
import { handleAssistantMessage } from "@/lib/assistant";
import { findAppActor } from "@/lib/assistant/actor";
import { allowRateLimit, unauthorized } from "@/lib/security";
import { getTokenValue } from "@/utils/tokenHandler";

/** The same assistant as on WhatsApp, for the signed-in person. Body: { text } or { replyId }. */
export async function POST(request: Request) {
  const token: any = getTokenValue(request);
  if (!token?.id) return unauthorized();
  if (!allowRateLimit(`assistant:${token.id}`, 30, 60_000))
    return NextResponse.json({ message: "Too many messages. Please wait a minute." }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.slice(0, 1000) : undefined;
  const replyId = typeof body.replyId === "string" ? body.replyId.slice(0, 200) : undefined;

  await connectMongoDB();
  const actor = await findAppActor(token.id);
  if (!actor) return unauthorized();
  return NextResponse.json(await handleAssistantMessage(actor, { text, replyId }));
}
