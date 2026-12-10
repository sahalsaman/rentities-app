import type { BadgeTone } from "@/components/ui/badge"

/**
 * One place that decides how every status looks. Keys are matched case-insensitively,
 * so "Paid", "paid" and "PAID" all resolve the same way.
 *
 *  success  paid, active, available, checked-in
 *  warning  pending, due, partially booked, notice period, free trial
 *  danger   overdue, expired, cancelled, maintenance
 *  primary  booked
 *  neutral  everything else (draft, inactive, carry forwarded, checked-out)
 */
const TONES: Record<string, BadgeTone> = {
  // Invoices and payments
  paid: "success",
  pending: "warning",
  due: "warning",
  overdue: "danger",
  "carry forwarded": "neutral",
  credit: "success",
  debit: "danger",
  // Units
  available: "success",
  "partially booked": "warning",
  booked: "primary",
  maintenance: "danger",
  // Bookings
  "checked-in": "success",
  "checked-out": "neutral",
  notice: "warning",
  "notice period": "warning",
  // Properties, banks, businesses
  active: "success",
  inactive: "neutral",
  draft: "neutral",
  disabled: "neutral",
  // Subscriptions
  free: "warning",
  trial: "warning",
  expired: "danger",
  cancelled: "danger",
}

export function statusTone(status?: string | null): BadgeTone {
  if (!status) return "neutral"
  return TONES[String(status).trim().toLowerCase()] ?? "neutral"
}

/** Human label: "checked-in" -> "Checked-in", "free" -> "Free". */
export function statusLabel(status?: string | null): string {
  if (!status) return "Unknown"
  const s = String(status).trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}
