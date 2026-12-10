"use client";

import { useEffect, useState } from "react";
import { Phone, UsersRound } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, initials } from "@/lib/format";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import UserLoading from "../loading";

export default function CoGuests() {
  const [data, setData] = useState<{ unit: string | null; coGuests: any[] } | null>(null);

  useEffect(() => {
    apiFetch("/api/user/co-guests").then((r) => (r.ok ? r.json() : { unit: null, coGuests: [] })).then(setData);
  }, []);

  if (!data) return <UserLoading />;
  const { unit, coGuests } = data;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Co-guests"
        description={unit ? `People staying with you in Unit ${unit}.` : "People who share your unit."}
      />
      {coGuests.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={unit ? "Just you for now" : "No unit yet"}
          description={unit ? "No one else is booked into your unit at the moment." : "Co-guests show up once you're added to a unit."}
        />
      ) : (
        <div className="space-y-2">
          {coGuests.map((g) => {
            const name = `${g.firstName || ""} ${g.lastName || ""}`.trim() || "Guest";
            return (
              <div key={g._id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
                {g.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.image} alt="" className="size-11 shrink-0 rounded-2xl object-cover" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-sm font-bold text-primary">{initials(name)}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="truncate text-sm text-muted-foreground">{g.checkIn ? `Since ${formatDate(g.checkIn)}` : "Staying with you"}</p>
                </div>
                <StatusBadge status={g.status} className="hidden sm:inline-flex" />
                {g.phone && (
                  <a
                    href={`tel:${g.countryCode || ""}${g.phone}`}
                    aria-label={`Call ${name}`}
                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary transition-colors active:bg-primary/20"
                  >
                    <Phone size={18} />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
