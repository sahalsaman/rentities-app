"use client";

import { useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import UserLoading from "../loading";

export default function Broadcasts() {
  const [items, setItems] = useState<any[] | null>(null);

  useEffect(() => {
    apiFetch("/api/user/broadcasts").then((r) => (r.ok ? r.json() : [])).then(setItems);
  }, []);

  if (!items) return <UserLoading />;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Broadcasts" description="Announcements from your property team." />
      {items.length === 0 ? (
        <EmptyState icon={Radio} title="No broadcasts yet" description="When your property team posts an announcement, you'll see it here." />
      ) : (
        <div className="space-y-3">
          {items.map((b) => {
            const from = b.createdBy ? `${b.createdBy.firstName || ""} ${b.createdBy.lastName || ""}`.trim() : "";
            return (
              <article key={b._id} className="rounded-2xl border border-border bg-card p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Radio size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold leading-snug">{b.title}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[from || "Property team", formatDate(b.createdAt)].join(" · ")}
                    </p>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm text-foreground">{b.message}</p>
                {b.attachments?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.attachments.map((url: string, i: number) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-primary">
                        Attachment {i + 1}
                      </a>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
