import { StatusBadge } from "@/components/ui/status-badge"
import { formatDate, formatMoney } from "@/lib/format"
import { InvoiceStatus } from "@/utils/contants"

/** One tenant invoice: what it is, when it is due, amount and status. */
export function InvoiceRow({ invoice }: { invoice: any }) {
  const paid = invoice.status === InvoiceStatus.PAID
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="min-w-0">
        <p className="truncate font-semibold capitalize">{invoice.type || "Rent"}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {paid ? "Paid" : "Due"} {formatDate(invoice.dueDate || invoice.createdAt)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="font-bold">{formatMoney(invoice.amount)}</p>
        <StatusBadge status={invoice.status} />
      </div>
    </div>
  )
}
