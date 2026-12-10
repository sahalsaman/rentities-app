"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/ui/status-badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SubscritptionStatus } from "@/utils/contants";
import { DetailList } from "./DetailList";

/** View a business and edit its status, its plan's status, or remove its plan. */
export function BusinessEditDialog({ business, onClose, onSaved }: { business: any | null; onClose: () => void; onSaved: (b: any) => void }) {
  const [active, setActive] = useState("active");
  const [subStatus, setSubStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!business) return;
    setActive(business.disabled ? "disabled" : "active");
    setSubStatus(business.subscription?.status || "");
    setConfirmRemove(false);
  }, [business]);

  const patch = async (body: Record<string, unknown>, message: string) => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/business/${business._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message);
      onSaved(data);
      toast.success(message);
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "Could not update business");
    } finally {
      setSaving(false);
    }
  };

  const sub = business?.subscription;
  const owner = business?.owner;

  return (
    <Dialog open={!!business} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{business?.name}</DialogTitle>
        </DialogHeader>
        {business && (
          <div className="grid gap-4">
            <DetailList
              rows={[
                ["Owner", owner ? `${owner.firstName || ""} ${owner.lastName || ""}`.trim() : "—"],
                ["Phone", owner?.phone ? `${owner.countryCode || ""} ${owner.phone}` : "—"],
                ["Address", business.address],
                ["Plan", sub ? <StatusBadge status={sub.status} label={`${sub.plan} · ${sub.status}`} /> : "No plan"],
                ["Plan started", sub ? formatDate(sub.startDate) : "—"],
                ["Joined", formatDate(business.createdAt)],
              ]}
            />

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Business status</Label>
                <Select value={active} onValueChange={setActive}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Plan status</Label>
                <Select value={subStatus || undefined} onValueChange={setSubStatus} disabled={!sub}>
                  <SelectTrigger><SelectValue placeholder="No plan" /></SelectTrigger>
                  <SelectContent>
                    {Object.values(SubscritptionStatus).map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {sub && (
              <div className="rounded-xl border border-border p-3">
                <p className="text-sm font-medium">Remove plan</p>
                <p className="mb-2 text-xs text-muted-foreground">
                  The business stops being billed and has to start a plan again from its Subscription page.
                </p>
                {confirmRemove ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" loading={saving} onClick={() => patch({ removePlan: true }, "Plan removed")}>Yes, remove plan</Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>Keep</Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setConfirmRemove(true)}>Remove plan</Button>
                )}
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button
            loading={saving}
            onClick={() =>
              patch(
                { disabled: active === "disabled", ...(sub && subStatus ? { subscriptionStatus: subStatus } : {}) },
                "Business updated"
              )
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
