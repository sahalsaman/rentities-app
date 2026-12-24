import "@/models";
import { UserRoles } from "@/utils/contants";
import { handleOwner } from "./owner";
import { handleTenant } from "./tenant";
import type { Actor, AssistantInput, AssistantReply } from "./types";

export type { Actor, AssistantInput, AssistantReply } from "./types";

/** Answers one message. The caller has already proved who the actor is (session cookie or WhatsApp number). */
export async function handleAssistantMessage(actor: Actor, input: AssistantInput): Promise<AssistantReply> {
  try {
    if ((actor.role === UserRoles.OWNER || actor.role === UserRoles.MANAGER) && actor.businessId) {
      return await handleOwner(actor as Actor & { businessId: string }, input);
    }
    if (actor.role === UserRoles.USER) return await handleTenant(actor, input);
    return { text: "This account isn't linked to a rental business. Please use the Rentities website or app." };
  } catch (error: any) {
    console.error("Assistant error:", error?.message);
    return { text: "Something went wrong on our side. Please try again, or check the Rentities app before repeating an action." };
  }
}
