import { Badge } from "./badge"
import { statusLabel, statusTone } from "@/lib/status"

/** Status pill whose colour comes from lib/status.ts, e.g. <StatusBadge status={invoice.status} />. */
export function StatusBadge({ status, label, className }: { status?: string | null; label?: string; className?: string }) {
  return (
    <Badge variant={statusTone(status)} className={className}>
      {label ?? statusLabel(status)}
    </Badge>
  )
}
