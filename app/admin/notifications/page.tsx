"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Building, MessageSquareText, ReceiptText } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof Bell> = { business: Building, enquiry: MessageSquareText, invoice: ReceiptText };

function timeAgo(value: string) {
  const mins = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Platform events for the admin: new businesses, enquiries and monthly subscription invoices. */
export default function AdminNotificationsPage() {
  const [items, setItems] = useState<any[] | null>(null);

  const load = () =>
    apiFetch("/api/admin/notifications")
      .then((r) => r.json())
      .then((d) => setItems(d?.items || []))
      .catch(() => setItems([]));

  useEffect(() => {
    load();
  }, []);

  const markRead = async (body: { id?: string; all?: boolean }) => {
    await apiFetch("/api/admin/notifications", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setItems((list) => (list || []).map((n) => (body.all || n._id === body.id ? { ...n, read: true } : n)));
    window.dispatchEvent(new Event("admin-notifications-changed"));
  };

  if (!items) return <PageSkeleton rows={6} />;
  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={unread ? <Button size="sm" variant="outline" onClick={() => markRead({ all: true })}>Mark all read</Button> : null}
      />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="New businesses, enquiries and monthly invoices show up here." />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {items.map((n) => {
            const Icon = ICONS[n.type] || Bell;
            const body = (
              <div className={cn("flex gap-3 p-4", !n.read && "bg-muted/60")}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted"><Icon size={16} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className={cn("text-sm", !n.read ? "font-bold" : "font-medium")}>{n.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                  </span>
                  {n.message && <span className="mt-0.5 block text-sm text-muted-foreground">{n.message}</span>}
                </span>
                {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-foreground" aria-label="Unread" />}
              </div>
            );
            return (
              <li key={n._id}>
                {n.href ? (
                  <Link href={n.href} onClick={() => !n.read && markRead({ id: n._id })} className="block hover:bg-muted">{body}</Link>
                ) : (
                  <button className="block w-full text-left hover:bg-muted" onClick={() => !n.read && markRead({ id: n._id })}>{body}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
