import { cn } from "@/lib/utils"

/** Page title row: title (and optional eyebrow/description) on the left, actions on the right. */
export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  className,
}: {
  title: React.ReactNode
  eyebrow?: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("mb-5 flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-0.5 truncate text-sm font-semibold text-primary">{eyebrow}</p>}
        <h1 className="truncate text-2xl font-bold tracking-tight text-foreground md:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
