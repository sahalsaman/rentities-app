"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCircle2, Circle, Plus } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import localStorage from "@/utils/localStorageHandler";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Reminders() {
  const [items, setItems] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [saving, setSaving] = useState(false);
  const property = localStorage.getItem()?.property;

  const load = () =>
    apiFetch(`/api/reminders?propertyId=${property?._id}`)
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d) ? d : []));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, dueAt, propertyId: property?._id }),
      });
      setOpen(false);
      setTitle("");
      setDueAt("");
      void load();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (i: any) => {
    await apiFetch(`/api/reminders?id=${i._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: !i.completed }),
    });
    void load();
  };

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        eyebrow="Stay on track"
        title="Reminders"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={17} /> Add<span className="hidden sm:inline"> reminder</span>
          </Button>
        }
      />

      <div className="space-y-3">
        {items.length ? (
          items.map((i) => (
            <button
              key={i._id}
              type="button"
              onClick={() => toggle(i)}
              className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card"
            >
              {i.completed ? (
                <CheckCircle2 className="shrink-0 text-success" />
              ) : (
                <Circle className="shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0">
                <p className={cn("font-semibold text-foreground", i.completed && "text-muted-foreground line-through")}>
                  {i.title}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatDate(i.dueAt, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </button>
          ))
        ) : (
          <EmptyState
            icon={Bell}
            title="No reminders yet"
            description="Add a reminder for rent follow-ups, repairs or anything else you need to remember."
          />
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New reminder</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reminder-title">Title</Label>
              <Input
                id="reminder-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Collect rent from unit 2"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reminder-due">Remind me on</Label>
              <Input
                id="reminder-due"
                required
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>
            <Button type="submit" block loading={saving}>
              Save reminder
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
