"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export type NavItem = { title: string; path: string; icon: LucideIcon }

/** True when the current path is this item or one of its sub-pages. */
export function isActivePath(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(path + "/")
}

/** Fixed bottom navigation for phones. Hidden from lg up, where the top bar shows the same items. */
export function MobileTabBar({ items }: { items: NavItem[] }) {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Main"
      className="tabbar-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-2 pt-2 shadow-bar backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex max-w-md justify-center gap-1">
        {items.map(({ title, path, icon: Icon }) => {
          const active = isActivePath(pathname, path)
          return (
            <Link
              key={path}
              href={path}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 max-w-[4rem] flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-colors",
                active ? "bg-primary-soft text-primary" : "text-muted-foreground active:bg-muted"
              )}
            >
              <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
              <span className="max-w-full truncate">{title}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

/** Horizontal top-bar links for desktop. */
export function DesktopNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      {items.map(({ title, path, icon: Icon }) => {
        const active = isActivePath(pathname, path)
        return (
          <Link
            key={path}
            href={path}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon size={17} />
            {title}
          </Link>
        )
      })}
    </nav>
  )
}
