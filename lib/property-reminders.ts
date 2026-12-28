/**
 * Reminder switches an owner can set for each property.
 * A reminder with `live: false` is shown as "Soon" and can't be switched on or saved. When one is built,
 * set `live` to true here and add its key to `reminderSettings` in models/Property.js.
 */
export const PROPERTY_REMINDERS = [
  { key: "whatsappRentInvoice", group: "Rent invoice", label: "WhatsApp message", live: true },
  { key: "callRentInvoice", group: "Rent invoice", label: "Phone call", live: false },
  { key: "smsRentInvoice", group: "Rent invoice", label: "SMS", live: false },
  { key: "emailRentInvoice", group: "Rent invoice", label: "Email", live: false },
  { key: "whatsappCheckout", group: "Checkout time", label: "WhatsApp message", live: false },
  { key: "callCheckout", group: "Checkout time", label: "Phone call", live: false },
  { key: "smsCheckout", group: "Checkout time", label: "SMS", live: false },
] as const;

/** Properties saved before this setting existed have no value, which counts as on. */
export function whatsappRentInvoiceOn(property: any): boolean {
  return property?.reminderSettings?.whatsappRentInvoice !== false;
}

/** Turns submitted switches into a database update that can only touch live reminders. */
export function reminderSettingsUpdate(input: any): Record<string, boolean> {
  const update: Record<string, boolean> = {};
  for (const { key, live } of PROPERTY_REMINDERS) {
    if (live && typeof input?.[key] === "boolean") update[`reminderSettings.${key}`] = input[key];
  }
  return update;
}
