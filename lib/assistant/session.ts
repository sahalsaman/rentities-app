import crypto from "crypto";
import AssistantSessionModel from "@/models/AssistantSession";
import type { Actor } from "./types";

const TTL_MS = 15 * 60_000;

export type Session = { flow: string; nonce: string; data: any };

const key = (actor: Actor) => ({ userId: actor.id, channel: actor.channel });

export async function getSession(actor: Actor): Promise<Session | null> {
  // MongoDB removes expired rows about once a minute, so the time is checked here too.
  return AssistantSessionModel.findOne({ ...key(actor), expiresAt: { $gt: new Date() } }).lean() as Promise<any>;
}

/** Replaces whatever the assistant was waiting for. Returns the nonce for confirm buttons. */
export async function setSession(actor: Actor, flow: string, data: unknown): Promise<string> {
  const nonce = crypto.randomBytes(6).toString("hex");
  await AssistantSessionModel.findOneAndUpdate(
    key(actor),
    { $set: { flow, data, nonce, expiresAt: new Date(Date.now() + TTL_MS) } },
    { upsert: true }
  );
  return nonce;
}

export async function clearSession(actor: Actor) {
  await AssistantSessionModel.findOneAndDelete(key(actor));
}

/** Takes the pending action exactly once: a double tap on Yes finds nothing the second time. */
export async function claimSession(actor: Actor, nonce: string): Promise<Session | null> {
  return AssistantSessionModel.findOneAndDelete({ ...key(actor), nonce, expiresAt: { $gt: new Date() } }).lean() as Promise<any>;
}
