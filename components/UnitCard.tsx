"use client";

import { IProperty, IUnit } from "@/app/types";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface UnitCardProps {
  unit: IUnit;
  property: IProperty;
  onEdit: (unit: IUnit) => void;
  onDelete: (id: string) => void;
  onBook: (unit: IUnit) => void;
}

/** Unit tile: name, status, bed occupancy and rent. Tapping opens the unit. */
export default function UnitCard({ unit, property }: UnitCardProps) {
  const router = useRouter();
  const slots = Number(unit.noOfSlots || 1);
  const taken = Math.min(slots, Number(unit?.currentBooking ?? 0));
  const pct = Math.round((taken / slots) * 100);

  return (
    <button
      type="button"
      onClick={() => router.push(`/business/units/${unit._id}`)}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 active:bg-muted"
    >
      <div className="flex flex-col items-start gap-1.5">
        <span className="w-full truncate text-lg font-bold leading-tight">{unit.name}</span>
        <StatusBadge status={unit.status} />
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
          <span>{slots > 1 ? `${taken} of ${slots} beds` : taken ? "Occupied" : "Vacant"}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", pct >= 100 ? "bg-primary" : "bg-success")} style={{ width: `${pct}%` }} />
        </div>
      </div>
      <span className="text-sm font-semibold">
        {formatMoney(unit.amount, property?.currency || "₹")}
        <span className="font-normal text-muted-foreground"> / month</span>
      </span>
    </button>
  );
}
