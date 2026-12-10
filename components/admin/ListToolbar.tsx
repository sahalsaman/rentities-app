"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * One header row for admin lists: title and count on the left; filters, search and buttons on the right.
 * Wraps onto extra lines on narrow screens.
 */
export function ListToolbar({
  title,
  count,
  search,
  onSearch,
  searchPlaceholder = "Search...",
  children,
  actions,
}: {
  title: string;
  count?: number;
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode; // filters
  actions?: React.ReactNode; // buttons
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
      <div className="flex shrink-0 items-baseline gap-2 xl:mr-auto">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {count != null && <span className="text-sm font-medium text-muted-foreground">{count}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            className="h-10 pl-9!"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            aria-label={searchPlaceholder}
          />
        </div>
        {actions}
      </div>
    </div>
  );
}
