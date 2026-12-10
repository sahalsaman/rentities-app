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
  occupied: "primary",
  "partially occupied": "warning",
  reserved: "primary",
  confirmed: "primary",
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
  // Complaints
  open: "warning",
  "in progress": "primary",
  resolved: "success",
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

/** Plain class names for a tone, for places that cannot render <StatusBadge>. */
export const toneClass: Record<BadgeTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  solid: "bg-primary text-primary-foreground",
  outline: "border border-border text-foreground",
  default: "bg-primary text-primary-foreground",
  secondary: "bg-muted text-muted-foreground",
  destructive: "bg-danger-soft text-danger",
}
