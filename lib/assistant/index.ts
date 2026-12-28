import "@/models";
import { businessHasModule, propertyHasModule } from "@/lib/plan-access";
import BookingModel from "@/models/Booking";
import { UserRoles } from "@/utils/contants";
import { handleOwner } from "./owner";
import { handleTenant } from "./tenant";
import type { Actor, AssistantInput, AssistantReply } from "./types";

export type { Actor, AssistantInput, AssistantReply } from "./types";

/** Answers one message. The caller has already proved who the actor is (session cookie or WhatsApp number). */
export async function handleAssistantMessage(actor: Actor, input: AssistantInput): Promise<AssistantReply> {
  try {
    if ((actor.role === UserRoles.OWNER || actor.role === UserRoles.MANAGER) && actor.businessId) {
      if (!(await businessHasModule(actor.businessId, "assistant")))
        return { text: "The assistant isn't part of your subscription plan. The owner can change the plan in the Rentities app under Business." };
      return await handleOwner(actor as Actor & { businessId: string }, input);
    }
    if (actor.role === UserRoles.USER) {
      const booking: any = await BookingModel.findOne({ userId: actor.id, disabled: false, deleted: false }).sort({ createdAt: -1 }).select("propertyId").lean();
      if (booking && !(await propertyHasModule(booking.propertyId, "assistant")))
        return { text: "The assistant isn't available for your property. Please use the Rentities app or contact the owner." };
      return await handleTenant(actor, input);
    }
    return { text: "This account isn't linked to a rental business. Please use the Rentities website or app." };
  } catch (error: any) {
    console.error("Assistant error:", error?.message);
    return { text: "Something went wrong on our side. Please try again, or check the Rentities app before repeating an action." };
  }
}
