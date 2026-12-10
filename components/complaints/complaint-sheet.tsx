"use client";

import { useState } from "react";
import { ChevronRight, MessageSquare } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/ui/status-badge";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ComplaintStatus } from "@/utils/contants";

const when = (value?: string) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

const fullName = (u: any) => (u ? `${u.firstName || ""} ${u.lastName || ""}`.trim() : "");

/** One complaint in a list: title, category, place, status and reply count. */
export function ComplaintRow({ complaint, showTenant, onClick }: { complaint: any; showTenant?: boolean; onClick: () => void }) {
  const replies = complaint.responses?.length || 0;
  const meta = [
    complaint.category,
    showTenant ? fullName(complaint.userId) : null,
    complaint.unitId?.name ? `Unit ${complaint.unitId.name}` : null,
    formatDate(complaint.createdAt),
  ].filter(Boolean);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors active:bg-muted"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary"><MessageSquare size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{complaint.title}</span>
        </span>
        <span className="block truncate text-sm text-muted-foreground">{meta.join(" · ")}</span>
        {replies > 0 && <span className="mt-0.5 block text-xs text-muted-foreground">{replies} repl{replies === 1 ? "y" : "ies"}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <StatusBadge status={complaint.status} />
        <ChevronRight className="text-muted-foreground" size={18} />
      </span>
    </button>
  );
}

/**
 * The conversation for one complaint, as a bottom sheet on phones.
 * `side="business"` lets owners and managers change the status; tenants can reply or mark it resolved.
 */
export function ComplaintSheet({
  complaint,
  side,
  onClose,
  onUpdated,
}: {
  complaint: any | null;
  side: "tenant" | "business";
  onClose: () => void;
  onUpdated: (complaint: any) => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function update(payload: { message?: string; status?: string }, key: string) {
    if (!complaint) return;
    setBusy(key);
    setError("");
    const res = await apiFetch(`/api/complaints?id=${complaint._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    setBusy(null);
    if (!res.ok) return setError(json?.message || "Something went wrong. Try again.");
    if (payload.message) setMessage("");
    onUpdated(json);
  }

  const isResolved = complaint?.status === ComplaintStatus.RESOLVED;
  const statuses = Object.values(ComplaintStatus);

  return (
    <Dialog open={!!complaint} onOpenChange={(open) => { if (!open) { setMessage(""); setError(""); onClose(); } }}>
      <DialogContent>
        {complaint && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <StatusBadge status={complaint.status} />
                <span className="text-xs text-muted-foreground">{complaint.category}</span>
              </div>
              <DialogTitle className="text-xl leading-tight">{complaint.title}</DialogTitle>
              <DialogDescription>
                {[
                  side === "business" ? fullName(complaint.userId) : null,
                  complaint.propertyId?.name,
                  complaint.unitId?.name ? `Unit ${complaint.unitId.name}` : null,
                  formatDate(complaint.createdAt),
                ].filter(Boolean).join(" · ")}
              </DialogDescription>
            </DialogHeader>

            {side === "business" && (
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Status">
                {statuses.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={complaint.status === s}
                    disabled={!!busy}
                    onClick={() => complaint.status !== s && update({ status: s }, s)}
                    className={cn(
                      "rounded-lg px-2 py-2 text-xs font-semibold transition-colors",
                      complaint.status === s ? "bg-card text-foreground shadow-card" : "text-muted-foreground"
                    )}
                  >
                    {busy === s ? "Saving…" : s}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3">
              <Bubble mine={side === "tenant"} author={side === "tenant" ? "You" : fullName(complaint.userId) || "Tenant"} time={complaint.createdAt}>
                {complaint.description}
              </Bubble>
              {(complaint.responses || []).map((r: any) => {
                const mine = side === "tenant" ? r.fromTenant : !r.fromTenant;
                const author = side === "tenant"
                  ? (r.fromTenant ? "You" : r.authorName || "Property team")
                  : (r.fromTenant ? fullName(complaint.userId) || "Tenant" : r.authorName || "Team");
                return <Bubble key={r._id} mine={mine} author={author} time={r.createdAt}>{r.message}</Bubble>;
              })}
              {side === "tenant" && !complaint.responses?.some((r: any) => !r.fromTenant) && (
                <p className="text-center text-xs text-muted-foreground">The property team has been notified and will reply here.</p>
              )}
            </div>

            <form
              onSubmit={(e) => { e.preventDefault(); if (message.trim()) update({ message }, "reply"); }}
              className="space-y-2"
            >
              <Textarea
                aria-label="Reply"
                placeholder={side === "tenant" && isResolved ? "Still an issue? Reply to reopen it" : "Write a reply"}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="min-h-20"
              />
              {error && <p className="text-sm text-danger">{error}</p>}
              <div className="flex gap-2">
                {side === "tenant" && !isResolved && (
                  <Button type="button" variant="outline" className="flex-1" loading={busy === ComplaintStatus.RESOLVED} onClick={() => update({ status: ComplaintStatus.RESOLVED }, ComplaintStatus.RESOLVED)}>
                    Mark resolved
                  </Button>
                )}
                <Button type="submit" className="flex-1" disabled={!message.trim()} loading={busy === "reply"}>Send reply</Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Bubble({ mine, author, time, children }: { mine: boolean; author: string; time?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
      <div className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted text-foreground")}>
        {children}
      </div>
      <span className="mt-1 px-1 text-[11px] text-muted-foreground">{author} · {when(time)}</span>
    </div>
  );
}
