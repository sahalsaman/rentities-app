/** Admin lists that count new records, with the page that shows each one. Safe to import in the browser. */
export const ADMIN_SECTIONS = {
  business: "/admin/business",
  properties: "/admin/properties",
  users: "/admin/users",
  payments: "/admin/payments",
  enquiries: "/admin/enquiries",
  leads: "/admin/leads",
} as const;
export type AdminSection = keyof typeof ADMIN_SECTIONS;
export type NewItemCounts = Partial<Record<AdminSection, number>>;

/** Sent on window after a list is marked as seen, so the sidebar reloads its counts. */
export const NEW_ITEMS_EVENT = "admin-new-items-changed";

export const isAdminSection = (value: unknown): value is AdminSection =>
  typeof value === "string" && Object.hasOwn(ADMIN_SECTIONS, value);

type Dated = { createdAt?: string };

/** Creation time of the newest record, or null when none has one. */
export function newestCreatedAt(items: Dated[]): string | null {
  let newest: string | null = null;
  for (const { createdAt } of items) {
    if (createdAt && (!newest || new Date(createdAt) > new Date(newest))) newest = createdAt;
  }
  return newest;
}

/** `seenAt` is null when the admin has never opened the list: then every record is new. */
export function isNewSince(item: Dated, seenAt: string | null): boolean {
  if (!item.createdAt) return false;
  return !seenAt || new Date(item.createdAt) > new Date(seenAt);
}
