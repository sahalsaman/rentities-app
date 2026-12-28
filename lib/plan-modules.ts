import { PROPERTY_REMINDERS } from "./property-reminders";

/**
 * What a subscription plan can include. The admin ticks these for each plan under Admin > Pricing and owners
 * see them when they compare plans. The rent invoice and checkout reminders come from lib/property-reminders.ts,
 * so a reminder that goes live there can be ticked here too.
 *
 * lib/plan-access.ts enforces these on the server, and app/business/layout.tsx locks the pages in MODULE_PAGES.
 */
export type PlanModule = { key: string; group: string; label: string; live: boolean };

export const PLAN_LIMITS = [
  { key: "maxProperties", module: "Property management", label: "Max properties", noun: "properties", one: "property", scope: "of this type", hint: "of this type, per owner" },
  { key: "maxUnits", module: "Unit management", label: "Max units", noun: "units", one: "unit", scope: "in this property", hint: "in each property" },
  { key: "maxTenants", module: "Tenant management", label: "Max tenants", noun: "tenants", one: "tenant", scope: "in this property", hint: "current tenants in each property" },
] as const;
export type PlanLimitKey = (typeof PLAN_LIMITS)[number]["key"];
/** null means no limit. */
export type PlanLimits = Record<PlanLimitKey, number | null>;

export const PLAN_MODULES: PlanModule[] = [
  ...PROPERTY_REMINDERS.map(({ key, group, label, live }) => ({ key, group: `${group} reminder`, label, live })),
  ...[
    { key: "digitalInvoices", group: "Rent and accounts", label: "Digital invoices" },
    { key: "automaticRentCollection", group: "Rent and accounts", label: "Automatic rent collection (UPI Autopay)" },
    { key: "duesAndSettlements", group: "Rent and accounts", label: "Track dues & settlements" },
    { key: "accounting", group: "Rent and accounts", label: "Digital accounting with profit & loss" },
    { key: "analytics", group: "Rent and accounts", label: "Advanced analytics dashboard" },
    { key: "bookingCalendar", group: "Tenants and property", label: "Booking calendar" },
    { key: "checkInQr", group: "Tenants and property", label: "Tenant check-in / check-out QR code" },
    { key: "tenantIdCheck", group: "Tenants and property", label: "Tenant ID check" },
    { key: "rentalAgreement", group: "Tenants and property", label: "Digital rental agreement" },
    { key: "complaints", group: "Tenants and property", label: "Tenant complaints" },
    { key: "announcements", group: "Tenants and property", label: "Announcements" },
    { key: "propertyWebPage", group: "Tenants and property", label: "Individual property web page" },
    { key: "managerAccess", group: "Team and tools", label: "Manager control access" },
    { key: "ownerReminders", group: "Team and tools", label: "Owner's own reminders" },
    { key: "assistant", group: "Team and tools", label: "WhatsApp and in-app assistant" },
  ].map((m) => ({ ...m, live: true })),
];

export const PLAN_MODULE_GROUPS = [...new Set(PLAN_MODULES.map((m) => m.group))];
export const LIVE_MODULE_KEYS = PLAN_MODULES.filter((m) => m.live).map((m) => m.key);

/** Owner pages that belong to a module. Business-wide ones open when any property's plan has the module. */
export const MODULE_PAGES: { path: string; module: string; businessWide?: boolean }[] = [
  { path: "/business/invoices", module: "digitalInvoices" },
  { path: "/business/payments", module: "duesAndSettlements" },
  { path: "/business/finance", module: "accounting" },
  { path: "/business/analytics", module: "analytics" },
  { path: "/business/calendar", module: "bookingCalendar" },
  { path: "/business/complaints", module: "complaints" },
  { path: "/business/announcement", module: "announcements" },
  { path: "/business/reminders", module: "ownerReminders" },
  { path: "/business/managers", module: "managerAccess", businessWide: true },
  { path: "/business/assistant", module: "assistant", businessWide: true },
];

export function moduleLabel(key: string): string {
  const found = PLAN_MODULES.find((m) => m.key === key);
  if (!found) return key;
  return found.group.endsWith("reminder") ? `${found.group}: ${found.label}` : found.label;
}

/** Known, live modules only, in list order and without repeats. null means the admin has not set this plan's modules. */
export function normalizeModules(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  return LIVE_MODULE_KEYS.filter((key) => input.includes(key));
}

/** Whole numbers from 1 up; anything else means no limit. */
export function normalizeLimits(input: any): PlanLimits {
  const limit = (value: unknown) => {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  return {
    maxProperties: limit(input?.maxProperties),
    maxUnits: limit(input?.maxUnits),
    maxTenants: limit(input?.maxTenants),
  };
}

const plain = (text: string) => text.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
const MODULE_TEXTS = new Set(
  [
    ...PLAN_MODULES.filter((m) => !m.group.endsWith("reminder")).map((m) => m.label),
    ...PLAN_LIMITS.map((l) => l.module),
    // Older wordings of the invoice, reminder and rent collection modules
    "Automated rent collection",
    "Automated rent collection with reminders",
    "Automated rent collection reminders",
    "Invoice send and due reminder",
  ].map(plain)
);

/** Drops repeated feature lines, and lines that only name a module, since modules have their own switches. */
export function extraFeatures(features: string[]): string[] {
  const seen = new Set(MODULE_TEXTS);
  return features.filter((f) => {
    const text = plain(f);
    // Text in another script has no plain form, so compare it as written
    const id = text || f.trim();
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

type PlanContents = PlanLimits & { modules: string[] | null; features: string[] };

/** The lines shown for a plan: its limits, its modules, then any extra features. */
export function planContents(plan: PlanContents): string[] {
  const limits = PLAN_LIMITS.filter((l) => plan[l.key]).map((l) => {
    const max = plan[l.key] as number;
    return `Up to ${max} ${max === 1 ? l.one : l.noun}${l.key === "maxProperties" ? "" : " per property"}`;
  });
  const modules = PLAN_MODULES.filter((m) => plan.modules?.includes(m.key)).map((m) => moduleLabel(m.key));
  return [...limits, ...modules, ...plan.features];
}
