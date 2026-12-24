import { TransactionType } from "@/utils/contants";

/** Turns a chat message into an intent. Plain rules, no AI service: the same words always do the same thing. */

export type OwnerIntent =
  | { name: "menu" | "cancel" | "unpaid" | "vacant" | "collected" | "complaints" | "leaving" | "autopay" }
  | { name: "addTenant"; draft: TenantDraft }
  | { name: "remind"; who: string }
  | { name: "paid"; who: string; amount?: number; method: string }
  | { name: "expense"; amount?: number; title: string }
  | { name: "lookup"; who: string };

export type TenantIntent =
  | { name: "menu" | "cancel" | "due" | "autopay" | "contact" }
  | { name: "complaint"; text: string };

export type TenantDraft = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  unitName?: string;
  unitId?: string;
  unitLabel?: string;
  amount?: number;
  advanceAmount?: number;
  checkIn?: string; // YYYY-MM-DD
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE_WORDS = String.raw`today|tomorrow|yesterday|\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?(?:\s+\d{4})?`;
const CANCEL = /^(cancel|stop|no|exit|quit|venda|വേണ്ട)$/;
const MENU = /^(hi+|hello|hey|hai|menu|help|start|namaste|namaskaram|നമസ്കാരം|ഹായ്|സഹായം)$/;

export const cleanText = (text?: string) =>
  String(text || "").normalize("NFC").replace(/[\u200b-\u200f*_]/g, "").replace(/\s+/g, " ").trim();

const normal = (text: string) => text.toLowerCase().replace(/[’`]/g, "'").replace(/[?!.]+$/g, "").trim();

/** "₹6,500" / "6500/-" / "6.5k" -> 6500. Undefined when it is not a positive amount. */
export function parseAmount(text?: string): number | undefined {
  const m = String(text || "").match(/^\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:\/-|rs|rupees)?\s*$/i);
  if (!m) return undefined;
  const value = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return Number.isFinite(value) && value > 0 && value <= 10_000_000 ? Math.round(value * 100) / 100 : undefined;
}

/** 10-digit Indian mobile number, with or without +91 or a leading 0. */
export function parsePhone(text?: string): string | undefined {
  const digits = String(text || "").replace(/[\s()+-]/g, "");
  return digits.match(/^(?:0|91)?([6-9]\d{9})$/)?.[1];
}

/** Today's date in India as YYYY-MM-DD. Servers run in UTC, which is a day behind until 5:30 AM. */
export function indiaToday(now = new Date()) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

function isoDate(year: number, month: number, day: number) {
  const d = new Date(Date.UTC(year, month, day));
  return d.getUTCMonth() === month && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : undefined;
}

/** "today", "1 Jan", "01/01/2027" (day first). Without a year, picks the date nearest to today. */
export function parseDate(text?: string, now = new Date()): string | undefined {
  const t = normal(cleanText(text));
  const today = indiaToday(now);
  const shift = { yesterday: -1, today: 0, innu: 0, ഇന്ന്: 0, tomorrow: 1, naale: 1, നാളെ: 1 }[t];
  if (shift !== undefined) return new Date(Date.parse(today) + shift * 86_400_000).toISOString().slice(0, 10);

  let day: number, month: number, yearText: string | undefined;
  const numeric = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/);
  const words = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?(?:\s+(\d{4}))?$/);
  if (numeric) [day, month, yearText] = [Number(numeric[1]), Number(numeric[2]) - 1, numeric[3]];
  else if (words) [day, month, yearText] = [Number(words[1]), MONTHS.indexOf(words[2].slice(0, 3)), words[3]];
  else return undefined;
  if (month < 0 || month > 11) return undefined;

  if (yearText) return isoDate(yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText), month, day);
  const thisYear = Number(today.slice(0, 4));
  return [thisYear - 1, thisYear, thisYear + 1]
    .map((year) => isoDate(year, month, day))
    .filter((d): d is string => !!d)
    .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0];
}

/** Reads whatever is present in "Asha Menon 9876543210 room 101 rent 6000 advance 10000 from 1 Jan". */
export function parseTenantDraft(text: string, now = new Date()): TenantDraft {
  let rest = ` ${cleanText(text)} `;
  const draft: TenantDraft = {};
  const take = (pattern: RegExp) => {
    const m = rest.match(pattern);
    if (m) rest = rest.replace(m[0], " , ");
    return m?.[1];
  };
  const money = String.raw`(?:is\s+|of\s+)?((?:₹|rs\.?)?\s*\d[\d,]*(?:\.\d+)?k?)(?:\/-)?(?=[\s,])`;

  draft.phone = parsePhone(take(/((?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5})(?!\d)/));
  const advance = take(new RegExp(String.raw`\b(?:advance|deposit)\s+${money}`, "i"));
  draft.advanceAmount = advance && /^\D*0+$/.test(advance.trim()) ? 0 : parseAmount(advance);
  draft.amount = parseAmount(take(new RegExp(String.raw`\brent\s+${money}`, "i")));
  draft.checkIn = parseDate(
    take(new RegExp(String.raw`\b(?:from|on|since|joining|check-?in)\s+(${DATE_WORDS})(?=[\s,])`, "i")),
    now
  );
  if (!draft.checkIn) draft.checkIn = parseDate(take(/\b(today|tomorrow|yesterday)(?=[\s,])/i), now);
  draft.unitName = take(/\b(?:room|unit|bed|flat|shop|office|hall)\s+(?:no\.?\s*)?([^\s,]+)/i);

  const name = rest.replace(/\b(?:in|to|for|at|phone|number|named?)\b/gi, " ").split(",")
    .map((part) => part.replace(/[^\p{L}\p{M}.' ]/gu, " ").replace(/\s+/g, " ").trim())
    .find((part) => /\p{L}/u.test(part));
  if (name) Object.assign(draft, splitName(name));
  return Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined));
}

export function splitName(name: string) {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { firstName: firstName.slice(0, 40), lastName: rest.join(" ").slice(0, 60) };
}

export function parseOwnerIntent(raw: string): OwnerIntent {
  const text = cleanText(raw);
  const t = normal(text);
  if (!t || MENU.test(t)) return { name: "menu" };
  if (CANCEL.test(t)) return { name: "cancel" };

  const add = text.match(/^(?:please\s+)?(?:add|new|register)\s+(?:a\s+)?(?:new\s+)?(?:tenant|guest|booking)\b[:,]?\s*(.*)$/i);
  if (add) return { name: "addTenant", draft: parseTenantDraft(add[1]) };

  const remind = t.match(/^(?:please\s+)?(?:send\s+(?:a\s+)?)?remind(?:ers?)?\b\s*(?:to\s+)?(.*)$/);
  if (remind) return { name: "remind", who: remind[1].replace(/\b(?:all|everyone|everybody)\b.*/, "").trim() };

  const expense = t.match(/^(?:add\s+)?(?:an?\s+)?(?:expenses?|spent|chelavu|ചെലവ്)(?![a-z])\s*(.*)$/);
  if (expense) {
    const m = expense[1].match(/(?:₹|rs\.?\s*)?\d[\d,]*(?:\.\d+)?k?(?:\/-)?/);
    const title = (m ? expense[1].replace(m[0], " ") : expense[1]).replace(/^\s*(?:on|for|of)\s+/, "").replace(/\s+/g, " ").trim();
    return { name: "expense", amount: parseAmount(m?.[0]), title };
  }

  if (/\b(?:who|which|anyone|list)\b.*\b(?:not|hasn'?t|haven'?t|didn'?t|isn'?t|yet)\b.*\b(?:paid|pay)\b/.test(t)
    || /\b(?:unpaid|pending|dues?|overdue|owes?|balance|baaki|baki|not paid)\b|ബാക്കി|കുടിശ്ശിക|അടച്ചിട്ടില്ല|തന്നിട്ടില്ല/.test(t))
    return { name: "unpaid" };

  // "Asha paid", "mark Asha paid 7500 cash", "received 7500 from Asha"
  const paid = t.match(/^(?:mark\s+)?(.+?)\s+(?:has\s+)?(?:as\s+)?paid\b\s*(.*)$/) || t.match(/^()(?:received|got)\s+(.+\bfrom\b.+)$/);
  if (paid && !/\b(?:who|which|how|what|everyone|all)\b/.test(paid[1])) {
    const from = paid[2].match(/\bfrom\s+(.+)$/)?.[1];
    const details = paid[2].replace(/\bfrom\s+.+$/, "");
    const words = `${from || ""} ${details}`;
    const method = /\b(?:upi|gpay|google pay|phonepe|paytm)\b/.test(words) ? TransactionType.UPI
      : /\b(?:bank|neft|imps|transfer)\b/.test(words) ? TransactionType.BANK : TransactionType.MANUAL;
    const who = (from || paid[1]).replace(/\b(?:by|in|via|through|upi|gpay|cash|bank|phonepe|paytm)\b.*/, "").trim();
    return { name: "paid", who, amount: parseAmount(details.match(/\d[\d,]*(?:\.\d+)?k?/)?.[0]), method };
  }

  if (/\b(?:vacant|vacanc(?:y|ies)|empty|available|free (?:rooms?|units?|beds?)|ozhivu)\b|ഒഴിവ്|ഒഴിഞ്ഞ/.test(t)) return { name: "vacant" };
  if (/\b(?:collected|collections?|received|income|earned|revenue|summary|report)\b|\bhow much\b|കിട്ടി|വരുമാനം/.test(t)) return { name: "collected" };
  if (/\b(?:complaints?|issues?)\b|പരാതി/.test(t)) return { name: "complaints" };
  if (/\b(?:leaving|vacating|check(?:ing)?[ -]?outs?|notice)\b/.test(t)) return { name: "leaving" };
  if (/\bauto[ -]?pay\b/.test(t)) return { name: "autopay" };
  return { name: "lookup", who: t.replace(/^(?:find|show|search|details? (?:of|for)|tenant)\s+/, "").trim() };
}

export function parseTenantIntent(raw: string): TenantIntent {
  const text = cleanText(raw);
  const t = normal(text);
  if (CANCEL.test(t)) return { name: "cancel" };
  const complaint = text.match(/^(?:complaints?|issue|problem|പരാതി)(?![a-z])[:,]?\s*(.*)$/i);
  if (complaint) return { name: "complaint", text: complaint[1].trim() };
  if (/\bauto[ -]?pay\b/.test(t)) return { name: "autopay" };
  if (/\b(?:pay|paid|rent|dues?|bill|invoices?|balance|pending|baki|link)\b|വാടക|ബാക്കി/.test(t)) return { name: "due" };
  if (/\b(?:owner|contact|call|manager|phone)\b/.test(t)) return { name: "contact" };
  return { name: "menu" };
}
