import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Number tile for dashboards. Value first and large, label underneath. */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  onClick,
  className,
}: {
  label: string
  value: React.ReactNode
  icon?: LucideIcon
  hint?: React.ReactNode
  onClick?: () => void
  className?: string
}) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex items-start justify-between gap-2 rounded-2xl border border-border bg-card p-4 text-left shadow-card",
        onClick && "transition-colors hover:border-primary/40 active:bg-muted",
        className
      )}
    >
      <span className="min-w-0">
        <span className="block text-2xl font-bold tracking-tight text-foreground">{value}</span>
        <span className="block truncate text-sm text-muted-foreground">{label}</span>
        {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
      </span>
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <Icon size={18} />
        </span>
      )}
    </Comp>
  )
}
