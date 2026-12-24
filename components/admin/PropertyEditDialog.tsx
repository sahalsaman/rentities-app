"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DetailList } from "./DetailList";

/** View a property, set a special per-unit subscription price, choose how rent is collected, or disable it. */
export function PropertyEditDialog({
  property,
  planPrice,
  onClose,
  onSaved,
}: {
  property: any | null;
  planPrice?: { unitPrice: number; discount: number };
  onClose: () => void;
  onSaved: (p: any) => void;
}) {
  const [special, setSpecial] = useState("");
  const [active, setActive] = useState("active");
  const [collection, setCollection] = useState("owner");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!property) return;
    setSpecial(property.subscriptionUnitPrice != null ? String(property.subscriptionUnitPrice) : "");
    setActive(property.disabled ? "disabled" : "active");
    setCollection(property.is_paymentRecieveSelf === false ? "online" : "owner");
  }, [property]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/property/${property._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionUnitPrice: special.trim() === "" ? null : Number(special), disabled: active === "disabled", collectOnline: collection === "online" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message);
      onSaved(data);
      toast.success("Property updated");
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "Could not update property");
    } finally {
      setSaving(false);
    }
  };

  const location = property?.location || property || {};
  const plan = planPrice
    ? `${formatMoney(planPrice.unitPrice)} / unit${planPrice.discount ? ` − ${planPrice.discount}%` : ""}`
    : "—";

  return (
    <Dialog open={!!property} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{property?.name}</DialogTitle>
        </DialogHeader>
        {property && (
          <div className="grid gap-4">
            <DetailList
              rows={[
                ["Business", property.businessId?.name],
                ["Type", property.category],
                ["Address", [location.address, location.city, location.state].filter(Boolean).join(", ")],
                ["Plan price", plan],
                ["Added", formatDate(property.createdAt)],
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="special">Special price / unit (₹)</Label>
                <Input
                  id="special"
                  type="number"
                  min={0}
                  inputMode="decimal"
                  placeholder="Plan price"
                  value={special}
                  onChange={(e) => setSpecial(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Status</Label>
                <Select value={active} onValueChange={setActive}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              A special price replaces the plan price for this property, and the type discount does not apply. Leave it empty to use the plan price.
            </p>
            <div className="grid gap-1.5">
              <Label>Rent collection</Label>
              <Select value={collection} onValueChange={setCollection}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">Straight to the owner&apos;s bank or UPI</SelectItem>
                  <SelectItem value="online">Online through Razorpay (allows UPI Autopay)</SelectItem>
                </SelectContent>
              </Select>
              {collection === "online" && (
                <p className="text-xs text-warning">Rent lands in the Rentities Razorpay account. You must pay it out to the owner.</p>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button loading={saving} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
