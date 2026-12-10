"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Pencil } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { PageSkeleton } from "@/components/Loader";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type TypePrice = {
  propertyType: string;
  unitPrice: number;
  description: string;
  features: string[];
  trialDays: number;
  discount: number;
};
type Draft = Omit<TypePrice, "unitPrice" | "trialDays" | "discount" | "features"> & {
  unitPrice: string;
  trialDays: string;
  discount: string;
  features: string;
};

const toDraft = (p: TypePrice): Draft => ({
  ...p,
  unitPrice: String(p.unitPrice ?? 0),
  trialDays: String(p.trialDays ?? 0),
  discount: String(p.discount ?? 0),
  features: (p.features || []).join("\n"),
});
const fromDraft = (d: Draft): TypePrice => ({
  ...d,
  unitPrice: Number(d.unitPrice) || 0,
  trialDays: Number(d.trialDays) || 0,
  discount: Number(d.discount) || 0,
  features: d.features.split("\n").map((f) => f.trim()).filter(Boolean),
});

/** Admin sets, for each property type: price per unit, description, features, trial days and discount. */
export default function AdminPricingPage() {
  const [prices, setPrices] = useState<TypePrice[]>([]);
  const [currency, setCurrency] = useState("₹");
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/admin/pricing")
      .then((res) => res.json())
      .then((data) => {
        setPrices(data?.prices || []);
        setCurrency(data?.currency || "₹");
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const updated = fromDraft(draft);
    const next = prices.map((p) => (p.propertyType === updated.propertyType ? updated : p));
    try {
      const res = await apiFetch("/api/admin/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices: next }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPrices(data.prices);
      setDraft(null);
      toast.success(`${updated.propertyType} pricing saved`);
    } catch {
      toast.error("Could not save pricing");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof Draft) => ({
    value: draft?.[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft((d) => (d ? { ...d, [key]: e.target.value } : d)),
  });

  if (loading) return <PageSkeleton rows={8} />;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Subscriptions"
        title="Pricing"
        description="One card per property type. Businesses are billed monthly for each property: price per unit × units, less any discount."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {prices.map((p) => {
          const free = !(p.unitPrice > 0);
          return (
            <Card key={p.propertyType} className="py-0">
              <CardContent className="flex h-full flex-col p-4">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.propertyType}</p>
                    <p className="text-2xl font-extrabold tabular-nums">
                      {free ? "Free" : formatMoney(p.unitPrice, currency)}
                      {!free && <span className="ml-1 text-sm font-medium text-muted-foreground">/ unit / month</span>}
                    </p>
                  </div>
                  <Button size="icon" variant="outline" aria-label={`Edit ${p.propertyType}`} onClick={() => setDraft(toDraft(p))}>
                    <Pencil />
                  </Button>
                </div>

                {(p.trialDays > 0 || p.discount > 0) && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {p.trialDays > 0 && (
                      <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{p.trialDays}-day trial</span>
                    )}
                    {p.discount > 0 && (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-ink-foreground">{p.discount}% off</span>
                    )}
                  </div>
                )}

                <p className="text-sm text-muted-foreground">{p.description || "No description yet."}</p>

                {p.features.length > 0 && (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {p.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft?.propertyType}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="unitPrice">Price / unit ({currency})</Label>
                <Input id="unitPrice" type="number" min={0} inputMode="decimal" {...field("unitPrice")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="trialDays">Trial days</Label>
                <Input id="trialDays" type="number" min={0} inputMode="numeric" {...field("trialDays")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="discount">Discount %</Label>
                <Input id="discount" type="number" min={0} max={100} inputMode="decimal" {...field("discount")} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={2} {...field("description")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="features">Features (one per line)</Label>
              <Textarea id="features" rows={5} {...field("features")} />
            </div>
            <p className="text-xs text-muted-foreground">
              Trial days count from when a property is added; it is billed at {formatMoney(0, currency)} until then.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button loading={saving} onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
