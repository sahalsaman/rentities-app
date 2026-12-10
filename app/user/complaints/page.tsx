"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FormSelect } from "@/components/ui/form-select";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ComplaintRow, ComplaintSheet } from "@/components/complaints/complaint-sheet";
import { COMPLAINT_CATEGORIES, ComplaintStatus } from "@/utils/contants";
import UserLoading from "../loading";

const EMPTY_FORM = { category: "Maintenance", title: "", description: "" };

export default function TenantComplaints() {
  const [complaints, setComplaints] = useState<any[] | null>(null);
  const [hasBooking, setHasBooking] = useState(true);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/complaints").then((r) => (r.ok ? r.json() : [])),
      apiFetch("/api/user/portal").then((r) => (r.ok ? r.json() : null)),
    ]).then(([list, portal]) => {
      setComplaints(list);
      setHasBooking(!!portal?.booking);
    });
  }, []);

  if (!complaints) return <UserLoading />;

  const open = complaints.filter((c) => c.status !== ComplaintStatus.RESOLVED);
  const closed = complaints.filter((c) => c.status === ComplaintStatus.RESOLVED);
  const selected = complaints.find((c) => c._id === openId) || null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await apiFetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) return setError(json?.message || "Could not send your complaint. Try again.");
    setComplaints([json, ...(complaints || [])]);
    setForm(EMPTY_FORM);
    setCreating(false);
  }

  const replace = (updated: any) => setComplaints((list) => (list || []).map((c) => (c._id === updated._id ? updated : c)));

  const newButton = hasBooking ? (
    <Button size="sm" onClick={() => setCreating(true)}><Plus size={16} />New</Button>
  ) : null;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Complaints" description="Report an issue and follow the property team's replies." actions={newButton} />

      {complaints.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={hasBooking ? "No complaints yet" : "No property yet"}
          description={hasBooking ? "Something not working? Tell the property team and track it here." : "You can raise complaints once you're added to a property."}
          action={hasBooking ? <Button onClick={() => setCreating(true)}>Raise a complaint</Button> : undefined}
        />
      ) : (
        <div className="space-y-6">
          {open.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Open · {open.length}</h2>
              <div className="space-y-2">{open.map((c) => <ComplaintRow key={c._id} complaint={c} onClick={() => setOpenId(c._id)} />)}</div>
            </section>
          )}
          {closed.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Resolved</h2>
              <div className="space-y-2">{closed.map((c) => <ComplaintRow key={c._id} complaint={c} onClick={() => setOpenId(c._id)} />)}</div>
            </section>
          )}
        </div>
      )}

      <Dialog open={creating} onOpenChange={(v) => { setCreating(v); if (!v) setError(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Raise a complaint</DialogTitle>
            <DialogDescription>The property team gets notified and replies here.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="complaint-category">Category</Label>
              <FormSelect
                id="complaint-category"
                value={form.category}
                options={COMPLAINT_CATEGORIES.map((c) => ({ value: c, label: c }))}
                onValueChange={(category) => setForm({ ...form, category })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="complaint-title">What's wrong?</Label>
              <Input id="complaint-title" required maxLength={120} placeholder="e.g. Bathroom tap is leaking" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="complaint-description">Details</Label>
              <Textarea id="complaint-description" required maxLength={2000} placeholder="Where it is, since when, anything the team should know" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button type="submit" size="lg" block loading={saving}>Send complaint</Button>
          </form>
        </DialogContent>
      </Dialog>

      <ComplaintSheet complaint={selected} side="tenant" onClose={() => setOpenId(null)} onUpdated={replace} />
    </PageContainer>
  );
}
