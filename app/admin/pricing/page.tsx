"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Pencil, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { PageSkeleton } from "@/components/Loader";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import PlanModulesFields from "@/components/admin/PlanModulesFields";
import { LIVE_MODULE_KEYS, PLAN_LIMITS, extraFeatures, normalizeLimits, planContents, type PlanLimitKey, type PlanLimits } from "@/lib/plan-modules";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type TypePrice = PlanLimits & {
  propertyType: string;
  planId: string;
  name: string;
  isDefault: boolean;
  unitPrice: number;
  description: string;
  features: string[];
  modules: string[] | null;
  trialDays: number;
  discount: number;
};
type Draft = Omit<TypePrice, "unitPrice" | "trialDays" | "discount" | "features" | "modules" | PlanLimitKey> & {
  unitPrice: string;
  trialDays: string;
  discount: string;
  features: string;
  modules: string[];
  limits: Record<PlanLimitKey, string>;
  // Index of the plan in `prices` being edited; -1 for a new plan
  index: number;
};

const toDraft = (p: TypePrice, index: number): Draft => ({
  ...p,
  index,
  unitPrice: String(p.unitPrice ?? 0),
  trialDays: String(p.trialDays ?? 0),
  discount: String(p.discount ?? 0),
  features: extraFeatures(p.features || []).join("\n"),
  // A plan whose modules were never set starts with everything on, which is what its owners have today
  modules: p.modules ?? LIVE_MODULE_KEYS,
  limits: Object.fromEntries(PLAN_LIMITS.map(({ key }) => [key, String(p[key] ?? "")])) as Record<PlanLimitKey, string>,
});
const fromDraft = ({ index: _index, limits, ...d }: Draft): TypePrice => ({
  ...d,
  ...normalizeLimits(limits),
  name: d.name.trim(),
  unitPrice: Number(d.unitPrice) || 0,
  trialDays: Number(d.trialDays) || 0,
  discount: Number(d.discount) || 0,
  features: d.features.split("\n").map((f) => f.trim()).filter(Boolean),
});

/**
 * Admin sets the plans of each property type: name, price per unit, description, features,
 * modules, limits, trial days, discount, and which plan is the default. Owners can move a property to any plan of its type.
 */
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

  // Sends the whole list; the server gives new plans ids and keeps one default per type
  const persist = async (next: TypePrice[], message: string) => {
    setSaving(true);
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
      toast.success(message);
    } catch {
      toast.error("Could not save pricing");
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    if (!draft) return;
    const updated = fromDraft(draft);
    // Making this plan the default takes the flag off the type's other plans
    let next = updated.isDefault
      ? prices.map((p) => (p.propertyType === updated.propertyType ? { ...p, isDefault: false } : p))
      : [...prices];
    if (draft.index >= 0) next[draft.index] = updated;
    else next.push(updated);
    persist(next, `${updated.propertyType}: ${updated.name || "plan"} saved`);
  };

  const remove = () => {
    if (!draft || draft.index < 0) return;
    persist(prices.filter((_, i) => i !== draft.index), `${draft.propertyType}: ${draft.name} removed`);
  };

  const newPlan = (propertyType: string) =>
    setDraft(
      toDraft(
        { propertyType, planId: "", name: "", isDefault: false, unitPrice: 0, description: "", features: [], modules: null, trialDays: 0, discount: 0, ...normalizeLimits({}) },
        -1
      )
    );

  const field = (key: "name" | "unitPrice" | "trialDays" | "discount" | "description" | "features") => ({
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
        description="Each property type has one or more plans. A property is billed on its type's default plan until the owner picks another: price per unit × units, less any discount."
      />

      {[...new Set(prices.map((p) => p.propertyType))].map((type) => (
        <section key={type} className="mb-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">{type}</h2>
            <Button size="sm" variant="outline" onClick={() => newPlan(type)}>
              <Plus /> Add plan
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {prices.map((p, index) => {
              if (p.propertyType !== type) return null;
              const free = !(p.unitPrice > 0);
              const contents = planContents(p);
              return (
                <Card key={`${type}-${p.planId || index}`} className="py-0">
                  <CardContent className="flex h-full flex-col p-4">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {p.name}
                          {p.isDefault && <span className="ml-2 text-xs font-medium text-muted-foreground">Default</span>}
                        </p>
                        <p className="text-2xl font-extrabold tabular-nums">
                          {free ? "Free" : formatMoney(p.unitPrice, currency)}
                          {!free && <span className="ml-1 text-sm font-medium text-muted-foreground">/ unit / month</span>}
                        </p>
                      </div>
                      <Button size="icon" variant="outline" aria-label={`Edit ${type} ${p.name}`} onClick={() => setDraft(toDraft(p, index))}>
                        <Pencil />
                      </Button>
                    </div>

                    {(p.trialDays > 0 || p.discount > 0) && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {p.trialDays > 0 && (
                          <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{p.trialDays} {p.trialDays === 1 ? "day" : "days"} free</span>
                        )}
                        {p.discount > 0 && (
                          <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-ink-foreground">{p.discount}% off</span>
                        )}
                      </div>
                    )}

                    <p className="text-sm text-muted-foreground">{p.description || "No description yet."}</p>

                    {contents.length > 0 && (
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {contents.map((f, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="mt-0.5 size-4 shrink-0" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!p.modules && <p className="mt-3 text-xs text-muted-foreground">Modules not set yet. Edit the plan to choose them.</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {draft?.propertyType} · {draft && draft.index < 0 ? "New plan" : draft?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="planName">Plan name</Label>
              <Input id="planName" placeholder="e.g. Standard, Premium" maxLength={60} {...field("name")} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="unitPrice">Price / unit ({currency})</Label>
                <Input id="unitPrice" type="number" min={0} inputMode="decimal" {...field("unitPrice")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="trialDays">Free days</Label>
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
            {draft && (
              <PlanModulesFields
                limits={draft.limits}
                modules={draft.modules}
                onLimitChange={(key, value) => setDraft((d) => (d ? { ...d, limits: { ...d.limits, [key]: value } } : d))}
                onModulesChange={(modules) => setDraft((d) => (d ? { ...d, modules } : d))}
              />
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="features">Extra features (one per line)</Label>
              <Textarea id="features" rows={3} placeholder="Anything not in the list above" {...field("features")} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="isDefault">Default plan for {draft?.propertyType}</Label>
              <Switch
                id="isDefault"
                checked={!!draft?.isDefault}
                onCheckedChange={(checked) => setDraft((d) => (d ? { ...d, isDefault: checked } : d))}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Properties that have not picked a plan are billed on the default plan. Free days count from when a property is added; it is billed at {formatMoney(0, currency)} until then.
            </p>
          </div>
          <DialogFooter>
            {draft && draft.index >= 0 && prices.filter((p) => p.propertyType === draft.propertyType).length > 1 && (
              <Button variant="danger" className="sm:mr-auto" disabled={saving} onClick={remove}>Remove plan</Button>
            )}
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button loading={saving} disabled={!draft?.name.trim()} onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
