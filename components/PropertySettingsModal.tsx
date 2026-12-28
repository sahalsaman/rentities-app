"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { IProperty } from "@/app/types";
import { usePlanAccess } from "@/hooks/use-plan-access";
import { apiFetch } from "@/lib/api";
import { PROPERTY_REMINDERS, whatsappRentInvoiceOn } from "@/lib/property-reminders";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Switch } from "./ui/switch";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  property: IProperty | null;
}

const GROUPS = [...new Set(PROPERTY_REMINDERS.map((r) => r.group))];

export default function PropertySettingsModal({ open, onClose, onSaved, property }: Props) {
  const [whatsappRentInvoice, setWhatsappRentInvoice] = useState(true);
  const [saving, setSaving] = useState(false);
  const planModules = usePlanAccess(property?._id)?.modules;
  const inPlan = (key: string) => !planModules || planModules.includes(key);

  useEffect(() => {
    if (open) setWhatsappRentInvoice(whatsappRentInvoiceOn(property));
  }, [open, property]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !property?._id) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/property?id=${property._id}`, {
        method: "PUT",
        body: JSON.stringify({ reminderSettings: { whatsappRentInvoice } }),
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error();
      toast.success("Settings saved");
      onSaved();
    } catch {
      toast.error("Couldn't save the settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reminder settings</DialogTitle>
          <DialogDescription>Choose what tenants of {property?.name || "this property"} receive automatically.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          {GROUPS.map((group) => (
            <fieldset key={group}>
              <legend className="mb-2 text-sm font-semibold">{group} reminder</legend>
              <div className="divide-y divide-border rounded-xl border border-border">
                {PROPERTY_REMINDERS.filter((r) => r.group === group).map(({ key, label, live }) => (
                  <label
                    key={key}
                    className={`flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm ${live ? "cursor-pointer" : "text-muted-foreground"}`}
                  >
                    <span className="flex items-center gap-2">
                      {label}
                      {!live && <Badge>Soon</Badge>}
                      {live && !inPlan(key) && <Badge>Not in your plan</Badge>}
                    </span>
                    <Switch
                      aria-label={`${group} reminder: ${label}`}
                      checked={live && inPlan(key) && whatsappRentInvoice}
                      onCheckedChange={setWhatsappRentInvoice}
                      disabled={!live || !inPlan(key) || saving}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" loading={saving}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
