import BookingModel from "@/models/Booking";
import InvoiceModel from "@/models/Invoice";
import ComplaintModel from "@/models/Complaint";
import Notification from "@/models/Notification";
import { InvoiceStatus } from "@/utils/contants";
import { formatDate, formatMoney } from "@/lib/format";
import { tenantPaymentLink } from "@/utils/tenantPaymentLink";
import { autopayUrlFor, bookingAutopay } from "@/lib/autopay";
import { parseTenantIntent } from "./parse";
import { claimSession, clearSession, setSession } from "./session";
import type { Actor, AssistantInput, AssistantReply } from "./types";

const MENU: AssistantReply["buttons"] = [
  { id: "t:due", title: "My rent" },
  { id: "t:autopay", title: "UPI Autopay" },
  { id: "t:contact", title: "Contact owner" },
];

export async function handleTenant(actor: Actor, input: AssistantInput): Promise<AssistantReply> {
  const confirm = input.replyId?.match(/^yes:(\w+)$/);
  if (confirm) return raiseComplaint(actor, confirm[1]);
  if (input.replyId === "no") {
    await clearSession(actor);
    return { text: "Okay, cancelled.", buttons: MENU };
  }

  const intent = input.replyId?.startsWith("t:")
    ? ({ name: input.replyId.slice(2) } as { name: string; text?: string })
    : (parseTenantIntent(input.text || "") as { name: string; text?: string });

  if (intent.name === "cancel") {
    await clearSession(actor);
    return { text: "Okay, cancelled.", buttons: MENU };
  }

  const booking = await latestBooking(actor);
  if (!booking) return { text: `Hi ${actor.name}. You're not added to a property on Rentities yet. Please ask your owner to add this number.` };

  if (intent.name === "due") return due(actor);
  if (intent.name === "contact") return contact(booking);
  if (intent.name === "autopay") return autopay(actor, booking);
  if (intent.name === "complaint") {
    if (!intent.text || intent.text.length < 4)
      return { text: "Tell me the problem in one message, for example: *complaint tap leaking in bathroom*" };
    const nonce = await setSession(actor, "complaint", { text: intent.text.slice(0, 2000), bookingId: String(booking._id) });
    return {
      text: `Send this complaint to ${booking.propertyId?.name || "your property"}?\n\n“${intent.text.slice(0, 500)}”`,
      buttons: [{ id: `yes:${nonce}`, title: "Send" }, { id: "no", title: "Cancel" }],
    };
  }
  return {
    text: `Hi ${actor.name}. I can help with your stay at *${booking.propertyId?.name || "your property"}*.\n\nTap an option, or type *complaint* followed by the problem.`,
    buttons: MENU,
  };
}

function latestBooking(actor: Actor): Promise<any> {
  return BookingModel.findOne({ userId: actor.id, disabled: false, deleted: false })
    .sort({ createdAt: -1 })
    .populate({
      path: "propertyId",
      select: "name businessId is_paymentRecieveSelf",
      populate: { path: "businessId", select: "owner", populate: { path: "owner", select: "firstName lastName phone countryCode" } },
    })
    .lean() as Promise<any>;
}

async function due(actor: Actor): Promise<AssistantReply> {
  const bookings: any[] = await BookingModel.find({ userId: actor.id, disabled: false, deleted: false }).select("_id").lean();
  const invoices: any[] = await InvoiceModel.find({
    bookingId: { $in: bookings.map((b) => b._id) },
    status: { $in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] },
    deleted: false,
    disabled: false,
  }).sort({ dueDate: 1 }).lean();
  if (!invoices.length) return { text: "You're all paid up. Nothing is due right now.", buttons: MENU };

  const lines = invoices.slice(0, 10).map((i) =>
    `• ${i.type} ${formatMoney(i.amount)}, due ${formatDate(i.dueDate)}${i.autopayStatus === "processing" ? " (Autopay is collecting this)" : ""}`
  );
  const payable = invoices.filter((i) => i.autopayStatus !== "processing");
  const total = invoices.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const link = payable.length ? `\n\nPay here: ${await tenantPaymentLink(actor.id)}` : "";
  return { text: `You have *${formatMoney(total)}* due.\n\n${lines.join("\n")}${link}` };
}

function contact(booking: any): AssistantReply {
  const owner = booking.propertyId?.businessId?.owner;
  if (!owner?.phone) return { text: "Your owner's contact number isn't available here. Please check the Rentities app." };
  return { text: `${`${owner.firstName || ""} ${owner.lastName || ""}`.trim() || "Your owner"}: ${owner.countryCode || ""} ${owner.phone}` };
}

async function autopay(actor: Actor, booking: any): Promise<AssistantReply> {
  const state = await bookingAutopay(booking, booking.propertyId);
  if (state.status === "active") return { text: `UPI Autopay is on. Rent up to ${formatMoney(state.maxAmount)} is collected by itself.\n\nManage it: ${await autopayUrlFor(actor.id)}` };
  if (!state.available) return { text: state.reason };
  return { text: `Set up UPI Autopay once and your rent is paid on time each month. Your bank tells you a day before every payment.\n\nSet it up: ${await autopayUrlFor(actor.id)}` };
}

async function raiseComplaint(actor: Actor, nonce: string): Promise<AssistantReply> {
  const session = await claimSession(actor, nonce);
  if (session?.flow !== "complaint") return { text: "That button has expired. Please send the complaint again." };
  const booking: any = await BookingModel.findOne({ _id: session.data.bookingId, userId: actor.id, deleted: false }).lean();
  if (!booking) return { text: "I couldn't find your booking. Please contact your owner." };
  const text: string = session.data.text;
  await ComplaintModel.create({
    businessId: booking.businessId,
    propertyId: booking.propertyId,
    unitId: booking.unitId,
    bookingId: booking._id,
    userId: actor.id,
    category: "Other",
    title: text.slice(0, 80),
    description: text,
  });
  await Notification.create({
    businessId: booking.businessId,
    title: `New complaint: ${text.slice(0, 80)}`,
    message: `${actor.name} · Other`,
    href: "/business/complaints",
  });
  return { text: "Sent. Your owner will see it in Rentities, and you can follow it in the app under Complaints." };
}
