import type { ReactNode } from "react";
import { formatMoney } from "@/lib/format";

type Line = {
  propertyId?: string;
  propertyName: string;
  propertyType: string;
  planName?: string;
  unitPrice: number;
  units: number;
  amount: number;
  discount?: number;
  specialPrice?: boolean;
  trial?: boolean;
};

/** Property-wise lines of a subscription invoice: name | type | price x units | amount, then the total. */
export function SubscriptionInvoiceLines({
  lines = [],
  total,
  currency = "₹",
  renderAction,
}: {
  lines?: Line[];
  total: number;
  currency?: string;
  /** Extra content under a line's details, such as a button to change its plan */
  renderAction?: (line: Line) => ReactNode;
}) {
  if (!lines.length) return <p className="text-sm text-muted-foreground">No properties on this invoice.</p>;
  return (
    <div className="text-sm">
      <ul className="divide-y divide-border">
        {lines.map((line, i) => (
          <li key={i} className="flex items-start justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate font-medium text-foreground">{line.propertyName}</span>
              <span className="block text-xs text-muted-foreground">
                {line.propertyType}{line.planName && !renderAction ? ` · ${line.planName} plan` : ""} · {formatMoney(line.unitPrice, currency)} × {line.units} {line.units === 1 ? "unit" : "units"}
                {line.discount ? ` − ${line.discount}%` : ""}
                {line.specialPrice ? " · Special price" : ""}
                {line.trial ? " · Free trial" : ""}
              </span>
              {renderAction?.(line)}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{formatMoney(line.amount, currency)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex items-center justify-between border-t border-foreground/20 pt-2.5 font-bold">
        <span>Total</span>
        <span className="tabular-nums">{formatMoney(total, currency)}</span>
      </div>
    </div>
  );
}
