"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const ALL = "all";

/** Compact dropdown filter for admin lists. "all" means no filter. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: (string | { value: string; label: string })[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-10 w-full sm:w-auto sm:min-w-40">
        <span className="mr-1 text-muted-foreground">{label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All</SelectItem>
        {options.map((o) => {
          const opt = typeof o === "string" ? { value: o, label: o } : o;
          return <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>;
        })}
      </SelectContent>
    </Select>
  );
}

/** Active / Disabled / Deleted, from the usual disabled and deleted flags. */
export const recordStatus = (r: any) => (r?.deleted ? "Deleted" : r?.disabled ? "Disabled" : "Active");
export const STATUS_OPTIONS = ["Active", "Disabled", "Deleted"];
export const matches = (filter: string, value?: string | null) =>
  filter === ALL || String(value ?? "").toLowerCase() === filter.toLowerCase();
