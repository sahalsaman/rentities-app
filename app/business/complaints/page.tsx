"use client";

import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/Loader";
import { ComplaintRow, ComplaintSheet } from "@/components/complaints/complaint-sheet";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import { ComplaintStatus } from "@/utils/contants";
import { cn } from "@/lib/utils";

const FILTERS = ["Active", ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED, "All"] as const;
type Filter = (typeof FILTERS)[number];

export default function BusinessComplaints() {
  const [complaints, setComplaints] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<Filter>("Active");
  const [openId, setOpenId] = useState<string | null>(null);
  const property = localStorageServiceSelectedOptions.getItem()?.property;

  useEffect(() => {
    const query = property?._id ? `?propertyId=${property._id}` : "";
    apiFetch(`/api/complaints${query}`).then((r) => (r.ok ? r.json() : [])).then(setComplaints);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!complaints) return <PageSkeleton rows={5} />;

  const count = (f: Filter) =>
    f === "All" ? complaints.length
      : f === "Active" ? complaints.filter((c) => c.status !== ComplaintStatus.RESOLVED).length
        : complaints.filter((c) => c.status === f).length;
  const shown = complaints.filter((c) =>
    filter === "All" ? true : filter === "Active" ? c.status !== ComplaintStatus.RESOLVED : c.status === filter
  );
  const selected = complaints.find((c) => c._id === openId) || null;
  const replace = (updated: any) => setComplaints((list) => (list || []).map((c) => (c._id === updated._id ? updated : c)));

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        eyebrow={property?.name}
        title="Complaints"
        description="Issues raised by tenants. Reply and update the status so they know where things stand."
      />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0" role="tablist" aria-label="Filter complaints">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              filter === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            {f} <span className="opacity-70">{count(f)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={complaints.length ? "Nothing here" : "No complaints yet"}
          description={complaints.length ? "No complaints match this filter." : "When tenants raise an issue from their portal, it shows up here."}
        />
      ) : (
        <div className="space-y-2">
          {shown.map((c) => <ComplaintRow key={c._id} complaint={c} showTenant onClick={() => setOpenId(c._id)} />)}
        </div>
      )}

      <ComplaintSheet complaint={selected} side="business" onClose={() => setOpenId(null)} onUpdated={replace} />
    </PageContainer>
  );
}
