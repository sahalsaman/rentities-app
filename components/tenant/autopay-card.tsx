"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Repeat } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/format";

/** Autopay entry point on the tenant home. Shows nothing when Autopay can't be used for this stay. */
export function AutopayCard() {
  const [state, setState] = useState<any>(null);

  useEffect(() => {
    apiFetch("/api/autopay")
      .then((res) => (res.ok ? res.json() : null))
      .then(setState)
      .catch(() => setState(null));
  }, []);

  if (!state?.url) return null;
  const line =
    state.status === "active" ? `On, for rent up to ${formatMoney(state.maxAmount)}`
      : state.status === "paused" ? "Paused. Resume it in your UPI app"
        : "Approve once and never miss a rent date";

  return (
    <a
      href={state.url}
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors active:bg-muted"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-success-soft text-success"><Repeat size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">UPI Autopay</span>
        <span className="block text-sm text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="text-muted-foreground" size={20} />
    </a>
  );
}
