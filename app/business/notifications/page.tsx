"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function Notifications() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    apiFetch("/api/notifications")
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d) ? d : []));
    apiFetch("/api/notifications", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
  }, []);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader eyebrow="Updates" title="Notifications" />
      <div className="space-y-3">
        {items.length ? (
          items.map((i) => (
            <a
              key={i._id}
              href={i.href || "#"}
              className="block rounded-2xl border border-border bg-card p-4 shadow-card transition hover:border-primary/40"
            >
              <p className="font-semibold text-foreground">{i.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{i.message}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {formatDate(i.createdAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </p>
            </a>
          ))
        ) : (
          <EmptyState icon={BellRing} title="You're all caught up" description="New bookings, payments and complaints show up here." />
        )}
      </div>
    </PageContainer>
  );
}
