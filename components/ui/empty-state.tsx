import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Friendly placeholder for empty lists: icon, one line of title, one line of help, optional action. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed border-input bg-card px-6 py-10 text-center", className)}>
      {Icon && (
        <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
          <Icon size={22} />
        </span>
      )}
      <p className="font-semibold text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
