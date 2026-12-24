import BookingModel from "@/models/Booking";
import ComplaintModel from "@/models/Complaint";
import ExpenseModel from "@/models/Expense";
import InvoiceModel from "@/models/Invoice";
import PropertyModel from "@/models/Property";
import UnitModel from "@/models/Unit";
import UserModel from "@/models/User";
import AutopayMandateModel from "@/models/AutopayMandate";
import { BusinessModel } from "@/models/Business";
import {
  BookingStatus, ComplaintStatus, InvoiceStatus, PropertyStatus, SubscritptionStatus, TransactionType, UnitStatus, UserRoles,
} from "@/utils/contants";
import { createBooking } from "@/lib/create-booking";
import { formatDate, formatMoney } from "@/lib/format";
import { sendInvoiceToWhatsApp } from "@/utils/sendToWhatsApp";
import { cleanText, indiaToday, parseAmount, parseDate, parseOwnerIntent, parsePhone, splitName, type TenantDraft } from "./parse";
import { claimSession, clearSession, getSession, setSession } from "./session";
import type { Actor, AssistantInput, AssistantReply } from "./types";

type Owner = Actor & { businessId: string };
/** Everything the person may see: an owner's whole business, or only a manager's properties. */
type Scope = { properties: any[]; filter: Record<string, any> };

const DUE = [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE];
const DAY = 86_400_000;
const REMIND_GAP = 20 * 60 * 60_000;
const YES_NO = (nonce: string, yes = "Yes, do it") => [{ id: `yes:${nonce}`, title: yes }, { id: "no", title: "Cancel" }];

const MENU: AssistantReply["list"] = {
  button: "See options",
  rows: [
    { id: "o:unpaid", title: "Who hasn't paid?", description: "Unpaid rent, tenant by tenant" },
    { id: "o:addTenant", title: "Add a tenant", description: "Book a room and send the first invoice" },
    { id: "o:remind", title: "Send reminders", description: "WhatsApp reminder to tenants who owe" },
    { id: "o:vacant", title: "Vacant units", description: "What you can rent out today" },
    { id: "o:collected", title: "Collected this month", description: "Money in and money still due" },
    { id: "o:complaints", title: "Open complaints" },
    { id: "o:leaving", title: "Who is leaving", description: "Check-outs in the next 30 days" },
    { id: "o:autopay", title: "UPI Autopay", description: "Tenants whose rent collects itself" },
  ],
};

export async function handleOwner(actor: Owner, input: AssistantInput): Promise<AssistantReply> {
  const business: any = await BusinessModel.findById(actor.businessId).select("name subscription disabled deleted").lean();
  if (!business || business.disabled || business.deleted) return { text: "This business account is not active. Please contact Rentities support." };
  if (business.subscription?.status === SubscritptionStatus.EXPIRED)
    return { text: "Your Rentities subscription has expired. Renew it in the app under Business, then message me again." };

  const scope = await loadScope(actor);
  const id = input.replyId || "";

  // Buttons and list rows
  if (id === "no") return cancel(actor);
  if (id.startsWith("yes:")) return confirm(actor, scope, id.slice(4));
  if (id.startsWith("unit:") || id === "date:today" || id === "rent:ok" || id === "advance:none") return continueAddTenant(actor, scope, { replyId: id });
  if (id.startsWith("paid:")) return askPaid(actor, scope, { invoiceId: id.slice(5), method: TransactionType.MANUAL });
  if (id.startsWith("remind:")) return askRemind(actor, scope, { bookingId: id.slice(7) });
  if (id.startsWith("undo:")) return undoExpense(actor, id.slice(5));

  const intent = id.startsWith("o:") ? menuIntent(id.slice(2)) : parseOwnerIntent(input.text || "");

  // While adding a tenant, a plain answer ("Asha", "6000") belongs to that flow; a clear command leaves it.
  const saidNo = /^(?:no|none)$/i.test(cleanText(input.text));
  if (!id && (intent.name === "lookup" || saidNo || /^\d/.test(cleanText(input.text)))) {
    const session = await getSession(actor);
    // "No" cancels, except as the answer to "How much is the advance?".
    if (session?.flow === "addTenant" && (!saidNo || session.data.asking === "advance")) return continueAddTenant(actor, scope, { text: input.text });
  }

  switch (intent.name) {
    case "cancel": return cancel(actor);
    case "unpaid": return unpaid(scope);
    case "vacant": return vacant(scope);
    case "collected": return collected(scope);
    case "complaints": return complaints(scope);
    case "leaving": return leaving(scope);
    case "autopay": return autopay(scope);
    case "addTenant": return nextTenantStep(actor, scope, intent.draft);
    case "remind": return askRemind(actor, scope, { who: intent.who });
    case "paid": return askPaid(actor, scope, intent);
    case "expense": return addExpense(actor, scope, intent);
    case "lookup": return lookup(scope, intent.who);
    default:
      return {
        text: `Hi ${actor.name}, I'm the Rentities assistant for *${business.name}*.\n\nAsk me things like:\n• who hasn't paid?\n• add tenant Asha 9876543210 room 101 rent 6000\n• Asha paid\n• expense 500 plumbing`,
        list: MENU,
      };
  }
}

function menuIntent(name: string): any {
  if (name === "addTenant") return { name, draft: {} };
  if (name === "remind") return { name, who: "" };
  return { name };
}

async function cancel(actor: Owner): Promise<AssistantReply> {
  await clearSession(actor);
  return { text: "Okay, cancelled. Nothing was changed.", list: MENU };
}

async function loadScope(actor: Owner): Promise<Scope> {
  const filter: any = { businessId: actor.businessId, deleted: false, disabled: false };
  if (actor.role === UserRoles.MANAGER) filter.managers = actor.id;
  const properties: any[] = await PropertyModel.find(filter).select("name status is_paymentRecieveSelf").lean();
  return {
    properties,
    filter: { businessId: actor.businessId, propertyId: { $in: properties.map((p) => p._id) }, deleted: false },
  };
}

const propertyName = (scope: Scope, id: unknown) => scope.properties.find((p) => String(p._id) === String(id))?.name || "";
/** "101", or "101, Green Villa" when there is more than one property. */
const unitLabel = (scope: Scope, unitName?: string, propertyId?: unknown) =>
  [unitName || "Unit", scope.properties.length > 1 ? propertyName(scope, propertyId) : ""].filter(Boolean).join(", ");
const fullName = (u: any) => `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "Tenant";
const matches = (name: string, unit: string, who: string) => {
  const q = who.toLowerCase().replace(/^(?:room|unit|bed|flat|shop)\s+/, "").trim();
  return !!q && (unit.toLowerCase() === q || name.toLowerCase().split(" ").some((_, i, words) => words.slice(i).join(" ").startsWith(q)));
};

type Debt = { bookingId: string; user: any; name: string; unit: string; label: string; invoices: any[]; total: number; daysLate: number };

/** Unpaid invoices grouped by booking, longest overdue first. */
async function loadDebts(scope: Scope): Promise<Debt[]> {
  const invoices: any[] = await InvoiceModel.find({ ...scope.filter, disabled: false, status: { $in: DUE } })
    .populate({ path: "bookingId", select: "userId", populate: { path: "userId", select: "firstName lastName phone countryCode payToken" } })
    .populate({ path: "unitId", select: "name" })
    .sort({ dueDate: 1 })
    .lean();
  const byBooking = new Map<string, Debt>();
  for (const invoice of invoices) {
    if (!invoice.bookingId?.userId) continue;
    const bookingId = String(invoice.bookingId._id);
    const debt = byBooking.get(bookingId) || {
      bookingId,
      user: invoice.bookingId.userId,
      name: fullName(invoice.bookingId.userId),
      unit: String(invoice.unitId?.name || ""),
      label: unitLabel(scope, invoice.unitId?.name, invoice.propertyId),
      invoices: [],
      total: 0,
      daysLate: Math.floor((Date.now() - new Date(invoice.dueDate).getTime()) / DAY),
    };
    debt.invoices.push(invoice);
    debt.total += Number(invoice.amount || 0);
    byBooking.set(bookingId, debt);
  }
  return [...byBooking.values()];
}

const lateText = (days: number) => (days > 0 ? `${days} day${days === 1 ? "" : "s"} late` : "not due yet");

async function unpaid(scope: Scope): Promise<AssistantReply> {
  const debts = await loadDebts(scope);
  if (!debts.length) return { text: "Everyone has paid. Nothing is pending.", list: MENU };
  const total = debts.reduce((sum, d) => sum + d.total, 0);
  const lines = debts.slice(0, 15).map((d, i) => {
    const collecting = d.invoices.some((x) => x.autopayStatus === "processing") ? ", Autopay collecting" : "";
    return `${i + 1}. ${d.name} (${d.label}): ${formatMoney(d.total)}, ${lateText(d.daysLate)}${collecting}`;
  });
  if (debts.length > 15) lines.push(`…and ${debts.length - 15} more in the app`);
  return {
    text: `*${debts.length} ${debts.length === 1 ? "tenant owes" : "tenants owe"} ${formatMoney(total)}*\n\n${lines.join("\n")}\n\nWhen someone pays you, type their name and paid, like *${debts[0].user.firstName} paid*.`,
    buttons: [{ id: "o:remind", title: "Send reminders" }, { id: "o:collected", title: "This month" }],
  };
}

const vacantUnits = (scope: Scope): Promise<any[]> =>
  UnitModel.find({
    businessId: scope.filter.businessId,
    propertyId: { $in: scope.properties.filter((p) => p.status === PropertyStatus.ACTIVE).map((p) => p._id) },
    status: { $in: [UnitStatus.AVAILABLE, UnitStatus.PARTIALLY_BOOKED] },
    deleted: false,
    disabled: false,
  }).select("name type amount advanceAmount frequency noOfSlots currentBooking propertyId").sort({ name: 1 }).lean() as Promise<any[]>;

const freeSlots = (u: any) => Math.max(1, Number(u.noOfSlots || 1) - Number(u.currentBooking || 0));
const perPeriod = (u: any) => `${formatMoney(u.amount)}${u.frequency ? ` / ${String(u.frequency).toLowerCase()}` : ""}`;

async function vacant(scope: Scope): Promise<AssistantReply> {
  const units = await vacantUnits(scope);
  if (!units.length) return { text: "No vacant units. You're full.", list: MENU };
  const lines = units.slice(0, 25).map((u) => {
    const slots = Number(u.noOfSlots || 1) > 1 ? `, ${freeSlots(u)} of ${u.noOfSlots} free` : "";
    return `• ${unitLabel(scope, u.name, u.propertyId)}: ${perPeriod(u)}${slots}`;
  });
  if (units.length > 25) lines.push(`…and ${units.length - 25} more in the app`);
  return {
    text: `*${units.length} ${units.length === 1 ? "unit is" : "units are"} open*\n\n${lines.join("\n")}`,
    buttons: [{ id: "o:addTenant", title: "Add a tenant" }],
  };
}

async function collected(scope: Scope): Promise<AssistantReply> {
  const [year, month] = indiaToday().split("-").map(Number);
  // Midnight on the 1st in India.
  const start = new Date(Date.UTC(year, month - 1, 1) - 330 * 60_000);
  const [paid, debts] = await Promise.all([
    InvoiceModel.find({ ...scope.filter, status: InvoiceStatus.PAID, paidAt: { $gte: start } }).select("amount").lean() as Promise<any[]>,
    loadDebts(scope),
  ]);
  const total = paid.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const pending = debts.reduce((sum, d) => sum + d.total, 0);
  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  return {
    text: `*${monthName} so far*\n\nCollected: ${formatMoney(total)} from ${paid.length} payment${paid.length === 1 ? "" : "s"}\nStill unpaid: ${formatMoney(pending)} from ${debts.length} tenant${debts.length === 1 ? "" : "s"}`,
    buttons: [{ id: "o:unpaid", title: "Who hasn't paid?" }],
  };
}

async function complaints(scope: Scope): Promise<AssistantReply> {
  const open: any[] = await ComplaintModel.find({ ...scope.filter, status: { $ne: ComplaintStatus.RESOLVED } })
    .populate("userId", "firstName lastName").populate("unitId", "name").sort({ createdAt: 1 }).lean();
  if (!open.length) return { text: "No open complaints.", list: MENU };
  const lines = open.slice(0, 10).map((c) => `• ${c.title}\n  ${fullName(c.userId)} (${unitLabel(scope, c.unitId?.name, c.propertyId)}), ${formatDate(c.createdAt)}, ${c.status}`);
  if (open.length > 10) lines.push(`…and ${open.length - 10} more`);
  return { text: `*${open.length} open complaint${open.length === 1 ? "" : "s"}*\n\n${lines.join("\n")}\n\nReply to them in the app under Complaints.` };
}

async function leaving(scope: Scope): Promise<AssistantReply> {
  const bookings: any[] = await BookingModel.find({
    ...scope.filter, disabled: false, status: BookingStatus.CHECKED_IN,
    checkOut: { $gte: new Date(indiaToday()), $lte: new Date(Date.now() + 30 * DAY) },
  }).populate("userId", "firstName lastName").populate("unitId", "name").sort({ checkOut: 1 }).lean();
  if (!bookings.length) return { text: "Nobody has a check-out date in the next 30 days.", list: MENU };
  return {
    text: `*Leaving in the next 30 days*\n\n${bookings.slice(0, 20).map((b) => `• ${fullName(b.userId)} (${unitLabel(scope, b.unitId?.name, b.propertyId)}): ${formatDate(b.checkOut)}`).join("\n")}`,
    buttons: [{ id: "o:vacant", title: "Vacant units" }],
  };
}

async function autopay(scope: Scope): Promise<AssistantReply> {
  if (!scope.properties.some((p) => p.is_paymentRecieveSelf === false))
    return { text: "UPI Autopay works only for properties where Rentities collects rent online. Yours are paid straight to your own bank or UPI. Contact Rentities support to switch." };
  const [active, tenants] = await Promise.all([
    AutopayMandateModel.countDocuments({ businessId: scope.filter.businessId, propertyId: scope.filter.propertyId, status: "active" }),
    BookingModel.countDocuments({ ...scope.filter, disabled: false, status: BookingStatus.CHECKED_IN }),
  ]);
  return { text: `*${active} of ${tenants} tenants* are on UPI Autopay.\n\nTo invite someone, open their page in the app under Tenants and tap Share Autopay link.` };
}

async function lookup(scope: Scope, who: string): Promise<AssistantReply> {
  const unknown: AssistantReply = { text: "Sorry, I didn't understand that. Pick an option, or type a tenant's name or room number.", list: MENU };
  if (!who || who.split(" ").length > 4) return unknown;
  const bookings: any[] = await BookingModel.find({ ...scope.filter, disabled: false, status: { $ne: BookingStatus.CHECKED_OUT } })
    .populate("userId", "firstName lastName phone countryCode").populate("unitId", "name").lean();
  const found = bookings.filter((b) => matches(fullName(b.userId), String(b.unitId?.name || ""), who));
  if (!found.length) return unknown;
  const debts = new Map((await loadDebts(scope)).map((d) => [d.bookingId, d]));
  const blocks = found.slice(0, 5).map((b) => {
    const debt = debts.get(String(b._id));
    return `*${fullName(b.userId)}* (${unitLabel(scope, b.unitId?.name, b.propertyId)})\nPhone: ${b.userId?.countryCode || ""} ${b.userId?.phone || "not added"}\nRent: ${perPeriod(b)}\nSince: ${formatDate(b.checkIn)}\n${debt ? `Owes: ${formatMoney(debt.total)}, ${lateText(debt.daysLate)}` : "No dues"}`;
  });
  if (found.length > 5) blocks.push(`…and ${found.length - 5} more. Type the full name.`);
  const only = found.length === 1 ? debts.get(String(found[0]._id)) : undefined;
  return {
    text: blocks.join("\n\n"),
    ...(only ? { buttons: [{ id: `paid:${only.invoices[0]._id}`, title: "Mark paid" }, { id: `remind:${only.bookingId}`, title: "Send reminder" }] } : {}),
  };
}

/* ---------- Actions. Each one shows exactly what will happen and waits for Yes. ---------- */

async function confirm(actor: Owner, scope: Scope, nonce: string): Promise<AssistantReply> {
  const session = await claimSession(actor, nonce);
  if (session?.flow === "remind") return sendReminders(scope, session.data);
  if (session?.flow === "paid") return savePaid(scope, session.data);
  if (session?.flow === "addTenant") return saveTenant(actor, scope, session.data);
  return { text: "That button has expired or was already used. Please ask again.", list: MENU };
}

const remindable = (invoice: any) =>
  invoice.autopayStatus !== "processing" && !(invoice.lastReminderAt && Date.now() - new Date(invoice.lastReminderAt).getTime() < REMIND_GAP);

async function askRemind(actor: Owner, scope: Scope, target: { who?: string; bookingId?: string }): Promise<AssistantReply> {
  let debts = await loadDebts(scope);
  if (target.bookingId) debts = debts.filter((d) => d.bookingId === target.bookingId);
  else if (target.who) debts = debts.filter((d) => matches(d.name, d.unit, target.who!));
  if (!debts.length) return { text: target.who ? `I couldn't find unpaid rent for “${target.who}”.` : "Nobody owes anything right now." };

  const due = debts.filter((d) => d.invoices.some(remindable));
  if (!due.length) return { text: "They were already reminded in the last day, or Autopay is collecting the rent. Nothing to send." };
  const count = due.reduce((n, d) => n + d.invoices.filter(remindable).length, 0);
  const nonce = await setSession(actor, "remind", { bookingIds: due.map((d) => d.bookingId) });
  const names = due.slice(0, 10).map((d) => `• ${d.name} (${d.label}): ${formatMoney(d.total)}`).join("\n");
  const skipped = debts.length - due.length;
  return {
    text: `Send a WhatsApp reminder with a payment link to:\n\n${names}${due.length > 10 ? `\n…and ${due.length - 10} more` : ""}${count > due.length ? `\n\n${count} invoices in total, one message each.` : ""}${skipped ? `\n\n${skipped} skipped: reminded in the last day or on Autopay.` : ""}`,
    buttons: YES_NO(nonce, "Send"),
  };
}

async function sendReminders(scope: Scope, data: { bookingIds: string[] }): Promise<AssistantReply> {
  // Reload, so anyone who paid since the question was asked is left alone.
  const wanted = new Set(data.bookingIds);
  const jobs = (await loadDebts(scope)).filter((d) => wanted.has(d.bookingId))
    .flatMap((d) => d.invoices.filter(remindable).map((invoice) => ({ debt: d, invoice })));
  let sent = 0;
  const failed = new Set<string>();
  for (let i = 0; i < jobs.length; i += 10) {
    await Promise.all(jobs.slice(i, i + 10).map(async ({ debt, invoice }) => {
      const result = await sendInvoiceToWhatsApp({ userId: debt.user }, invoice.amount, invoice.invoiceId, invoice.dueDate);
      if (!result.success) return void failed.add(debt.name);
      sent += 1;
      await InvoiceModel.findByIdAndUpdate(invoice._id, { lastReminderAt: new Date() });
    }));
  }
  if (!jobs.length) return { text: "Nothing to send any more. They have paid or were already reminded." };
  return { text: `${sent} reminder${sent === 1 ? "" : "s"} sent.${failed.size ? `\n\nWhatsApp refused the message to: ${[...failed].join(", ")}. Please check their numbers.` : ""}` };
}

async function askPaid(
  actor: Owner, scope: Scope, target: { who?: string; invoiceId?: string; amount?: number; method: string }
): Promise<AssistantReply> {
  const debts = await loadDebts(scope);
  let options = debts.flatMap((d) => d.invoices.map((invoice) => ({ d, invoice })));
  if (target.invoiceId) options = options.filter((o) => String(o.invoice._id) === target.invoiceId);
  else if (target.who) options = options.filter((o) => matches(o.d.name, o.d.unit, target.who!));
  if (!options.length) return { text: target.who ? `I couldn't find unpaid rent for “${target.who}”.` : "I couldn't find that unpaid invoice." };

  if (target.amount) {
    const exact = options.filter((o) => Number(o.invoice.amount) === target.amount);
    if (!exact.length)
      return { text: `No unpaid invoice of exactly ${formatMoney(target.amount)}. I found: ${options.slice(0, 5).map((o) => `${o.d.name} ${formatMoney(o.invoice.amount)}`).join(", ")}.\n\nPart payments can't be recorded yet.` };
    options = exact;
  }
  if (options.length > 1)
    return {
      text: `Which one was paid?${options.length > 10 ? "\n\nShowing the 10 oldest." : ""}`,
      list: {
        button: "Choose invoice",
        rows: options.slice(0, 10).map((o) => ({
          id: `paid:${o.invoice._id}`,
          title: `${o.d.name} ${formatMoney(o.invoice.amount)}`,
          description: `${o.d.label}, ${o.invoice.type}, due ${formatDate(o.invoice.dueDate)}`,
        })),
      },
    };

  const { d, invoice } = options[0];
  if (invoice.autopayStatus === "processing")
    return { text: `Autopay is already collecting ${formatMoney(invoice.amount)} from ${d.name}. Wait for the result, or they could pay twice.` };
  const nonce = await setSession(actor, "paid", { invoiceId: String(invoice._id), method: target.method, name: d.name });
  const how = target.method === TransactionType.MANUAL ? "" : ` by ${target.method}`;
  return {
    text: `Mark this as paid${how}?\n\n${d.name} (${d.label})\n${invoice.type}: *${formatMoney(invoice.amount)}*\nInvoice ${invoice.invoiceId}`,
    buttons: YES_NO(nonce, "Mark paid"),
  };
}

async function savePaid(scope: Scope, data: { invoiceId: string; method: string; name: string }): Promise<AssistantReply> {
  const updated: any = await InvoiceModel.findOneAndUpdate(
    { ...scope.filter, _id: data.invoiceId, status: { $in: DUE }, autopayStatus: { $ne: "processing" } },
    { status: InvoiceStatus.PAID, balance: 0, paidAt: new Date(), paymentGateway: data.method },
    { new: true }
  );
  if (!updated) return { text: "That invoice was already paid or has changed. Nothing was updated." };
  return { text: `Done. ${formatMoney(updated.amount)} from ${data.name} is marked paid.`, buttons: [{ id: "o:unpaid", title: "Who hasn't paid?" }] };
}

async function addExpense(actor: Owner, scope: Scope, intent: { amount?: number; title: string }): Promise<AssistantReply> {
  if (!intent.amount || !intent.title) return { text: "Type the amount and what it was for, like *expense 500 plumbing*." };
  const title = intent.title.charAt(0).toUpperCase() + intent.title.slice(1, 100);
  const propertyId = scope.properties.length === 1 ? scope.properties[0]._id : undefined;
  const expense: any = await ExpenseModel.create({ businessId: actor.businessId, propertyId, title, amount: intent.amount, note: "Added from the assistant" });
  return {
    text: `Expense saved: *${title}*, ${formatMoney(intent.amount)}.`,
    buttons: [{ id: `undo:${expense._id}`, title: "Undo" }],
  };
}

async function undoExpense(actor: Owner, id: string): Promise<AssistantReply> {
  if (!/^[a-f\d]{24}$/i.test(id)) return { text: "I couldn't find that expense." };
  const removed = await ExpenseModel.findOneAndUpdate({ _id: id, businessId: actor.businessId, deleted: false }, { deleted: true });
  return { text: removed ? "Expense removed." : "That expense was already removed." };
}

/* ---------- Add tenant: asks only for what is missing ---------- */

async function continueAddTenant(actor: Owner, scope: Scope, input: AssistantInput): Promise<AssistantReply> {
  const session = await getSession(actor);
  if (session?.flow !== "addTenant") return { text: "That step has expired. Type *add tenant* to start again." };
  const draft: TenantDraft & { asking?: string } = session.data;
  const text = cleanText(input.text);
  const id = input.replyId || "";
  const retry = (message: string): AssistantReply => ({ text: `${message}\n\nType *cancel* to stop.` });

  if (id.startsWith("unit:")) Object.assign(draft, { unitId: id.slice(5), unitName: undefined });
  else if (id === "date:today") draft.checkIn = indiaToday();
  else if (id === "rent:ok") {
    const unit = (await vacantUnits(scope)).find((u) => String(u._id) === draft.unitId);
    if (unit?.amount) draft.amount = unit.amount;
  } else if (id === "advance:none") draft.advanceAmount = 0;
  else if (draft.asking === "name") {
    if (!/\p{L}{2}/u.test(text)) return retry("Please type the tenant's name.");
    Object.assign(draft, splitName(text));
  } else if (draft.asking === "phone") {
    draft.phone = parsePhone(text);
    if (!draft.phone) return retry("That doesn't look like a 10-digit mobile number. Please type it again.");
  } else if (draft.asking === "unit") draft.unitName = text.replace(/^(?:room|unit|bed|flat|shop)\s+/i, "");
  else if (draft.asking === "amount") {
    draft.amount = parseAmount(text);
    if (!draft.amount) return retry("Please type the rent as a number, like 6000.");
  } else if (draft.asking === "advance") {
    const none = /^(?:0|no|none|nil|illa)$/i.test(text);
    draft.advanceAmount = none ? 0 : parseAmount(text);
    if (draft.advanceAmount === undefined) return retry("Please type the advance as a number, or 0 for none.");
  } else if (draft.asking === "checkIn") {
    draft.checkIn = parseDate(text);
    if (!draft.checkIn) return retry("Please type the date like 1 Jan or 01/01/2027.");
  } else return retry("Please tap a button above.");
  return nextTenantStep(actor, scope, draft);
}

async function nextTenantStep(actor: Owner, scope: Scope, draft: TenantDraft & { asking?: string }): Promise<AssistantReply> {
  const ask = async (asking: string, reply: AssistantReply) => {
    await setSession(actor, "addTenant", { ...draft, asking });
    return reply;
  };
  if (!draft.firstName) return ask("name", { text: "What is the tenant's name?\n\nYou can also send it all at once: *add tenant Asha 9876543210 room 101 rent 6000 advance 10000 from 1 Jan*" });
  if (!draft.phone) return ask("phone", { text: `What is ${draft.firstName}'s WhatsApp number?` });

  const units = await vacantUnits(scope);
  if (!units.length) {
    await clearSession(actor);
    return { text: "You have no vacant units right now, so I can't add a tenant. Add a unit in the app first." };
  }
  let unit = units.find((u) => String(u._id) === draft.unitId);
  let notice = "";
  if (!unit && draft.unitName) {
    const named = units.filter((u) => String(u.name || "").toLowerCase() === draft.unitName!.toLowerCase());
    if (named.length === 1) unit = named[0];
    else notice = named.length ? `More than one unit is called ${draft.unitName}. ` : `${draft.unitName} isn't vacant or doesn't exist. `;
  } else if (!unit && draft.unitId) notice = "That unit was just taken. ";
  if (!unit) {
    draft.unitId = undefined;
    return ask("unit", {
      text: `${notice}Which unit is ${draft.firstName} taking?${units.length > 10 ? "\n\nShowing 10. You can also type the unit's name." : ""}`,
      list: {
        button: "Vacant units",
        rows: units.slice(0, 10).map((u) => ({ id: `unit:${u._id}`, title: String(u.name || "Unit"), description: `${[propertyName(scope, u.propertyId), perPeriod(u)].filter(Boolean).join(", ")}` })),
      },
    });
  }
  Object.assign(draft, { unitId: String(unit._id), unitName: undefined, unitLabel: unitLabel(scope, unit.name, unit.propertyId) });

  if (!draft.amount)
    return ask("amount", {
      text: `What is the rent${unit.frequency ? ` per ${String(unit.frequency).toLowerCase()}` : ""}?`,
      ...(unit.amount ? { buttons: [{ id: "rent:ok", title: formatMoney(unit.amount) }] } : {}),
    });
  if (draft.advanceAmount === undefined)
    return ask("advance", {
      text: `How much is the advance?${unit.advanceAmount ? ` This unit's usual advance is ${formatMoney(unit.advanceAmount)}.` : ""}`,
      buttons: [{ id: "advance:none", title: "No advance" }],
    });
  if (!draft.checkIn) return ask("checkIn", { text: "From which date? Type it like *1 Jan*.", buttons: [{ id: "date:today", title: "Today" }] });

  const nonce = await setSession(actor, "addTenant", { ...draft, asking: "confirm" });
  const invoices = [draft.advanceAmount ? `advance ${formatMoney(draft.advanceAmount)}` : "", `first rent ${formatMoney(draft.amount)}`].filter(Boolean).join(" and ");
  return {
    text: `Please check:\n\nName: *${fullName(draft)}*\nWhatsApp: +91 ${draft.phone}\nUnit: ${draft.unitLabel}\nRent: ${formatMoney(draft.amount)}${unit.frequency ? ` / ${String(unit.frequency).toLowerCase()}` : ""}\nAdvance: ${formatMoney(draft.advanceAmount)}\nFrom: ${formatDate(draft.checkIn)}\n\nI'll book the unit and send ${draft.firstName} the invoice for ${invoices} on WhatsApp.`,
    buttons: YES_NO(nonce, "Add tenant"),
  };
}

async function saveTenant(actor: Owner, scope: Scope, draft: TenantDraft & { asking?: string }): Promise<AssistantReply> {
  if (draft.asking !== "confirm") return { text: "That step has expired. Type *add tenant* to start again." };
  // The unit must still be vacant and inside this person's properties (managers don't see all of them).
  if (!(await vacantUnits(scope)).some((u) => String(u._id) === draft.unitId))
    return { text: `${draft.unitLabel} was just taken. Type *add tenant* to pick another unit.` };

  let tenant: any = await UserModel.findOne({ phone: draft.phone });
  if (tenant && (tenant.role !== UserRoles.USER || tenant.deleted || tenant.disabled))
    return { text: `+91 ${draft.phone} can't be added as a tenant because it belongs to another kind of Rentities account. Please use a different number.` };
  tenant ||= await UserModel.create({
    firstName: draft.firstName, lastName: draft.lastName || "", phone: draft.phone, countryCode: "+91", role: UserRoles.USER, profileCompleted: true,
  });

  const result: any = await createBooking(actor.businessId, {
    unitId: draft.unitId, userId: tenant._id, checkIn: draft.checkIn, amount: draft.amount, advanceAmount: draft.advanceAmount, status: BookingStatus.CHECKED_IN,
  });
  if (result.status !== 201) return { text: `I couldn't add the tenant: ${result.body.message}.` };
  return { text: `Done. ${fullName(draft)} is now in ${draft.unitLabel}.\n\nBooking code: *${result.body.booking.code}*`, buttons: [{ id: "o:vacant", title: "Vacant units" }] };
}
