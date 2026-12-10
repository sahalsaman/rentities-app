/** Shared display formatting so amounts and dates look the same everywhere. */

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 })

/** 10000 -> "₹10,000". Passes through the currency symbol when one is given. */
export function formatMoney(amount?: number | string | null, symbol = "₹"): string {
  const n = Number(amount ?? 0)
  return `${symbol}${inr.format(Number.isFinite(n) ? n : 0)}`
}

/** "2027-11-17" -> "17 Nov 2027". Returns "—" for empty or invalid input. */
export function formatDate(value?: string | number | Date | null, opts?: Intl.DateTimeFormatOptions): string {
  if (!value) return "—"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("en-IN", opts ?? { day: "numeric", month: "short", year: "numeric" })
}

/** "Shayan K" -> "SK". */
export function initials(name?: string | null, fallback = "?"): string {
  const out = String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
  return out || fallback
}
