"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { PageSkeleton } from "@/components/Loader";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubscriptionInvoiceLines } from "@/components/SubscriptionInvoiceLines";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SubscritptionStatus } from "@/utils/contants";
import { cn } from "@/lib/utils";
import { planContents, type PlanLimits } from "@/lib/plan-modules";

type Plan = PlanLimits & {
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
type Line = {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  planId: string;
  planName: string;
  unitPrice: number;
  units: number;
  amount: number;
  specialPrice?: boolean;
};
type PricingResponse = {
  pricing: { prices: Plan[]; currency: string };
  estimate: { lines: Line[]; total: number };
  subscription: any;
  canChangePlan?: boolean;
};

/** Owner's plan: what next month's invoice would be, and the subscription plan of each property. */
export default function SubscriptionPlan() {
  const [data, setData] = useState<PricingResponse | null>(null);
  const [starting, setStarting] = useState(false);
  // Property whose plan is being changed, and the plan picked for it (waiting for confirmation)
  const [changing, setChanging] = useState<Line | null>(null);
  const [picked, setPicked] = useState<Plan | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    apiFetch("/api/subscription/pricing")
      .then((res) => res.json())
      .then(setData)
      .catch(() => toast.error("Could not load your plan"));

  useEffect(() => {
    load();
  }, []);

  const startTrial = async () => {
    setStarting(true);
    try {
      const res = await apiFetch("/api/subscription", { method: "PUT" });
      if (!res.ok) throw new Error();
      toast.success("Your free trial has started");
      window.location.href = "/business/dashboard";
    } catch {
      toast.error("Could not start the trial");
    } finally {
      setStarting(false);
    }
  };

  const closeChange = () => {
    if (saving) return;
    setChanging(null);
    setPicked(null);
  };

  const confirmChange = async () => {
    if (!changing || !picked) return;
    setSaving(true);
    try {
      const res = await apiFetch("/api/subscription/property-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId: changing.propertyId, planId: picked.planId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.message);
      toast.success(`${changing.propertyName} is now on the ${picked.name} plan`);
      setChanging(null);
      setPicked(null);
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Could not change the plan");
    } finally {
      setSaving(false);
    }
  };

  if (!data) return <PageSkeleton rows={6} />;

  const { pricing, estimate, subscription, canChangePlan } = data;
  const currency = pricing.currency;
  const onTrial = subscription?.status === SubscritptionStatus.FREE;
  const nextBill = subscription?.nextBillingDate;
  const plansFor = (type: string) => pricing.prices.filter((p) => p.propertyType === type);
  const planPrice = (p: Plan) =>
    p.unitPrice > 0 ? `${formatMoney(p.unitPrice, currency)} / unit / month` : "Free";

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Subscription"
        description="You pay each month for every unit you manage. The price depends on each property's plan."
      />

      <Card className="mb-4 py-0">
        <CardContent className="p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Next month's estimate</p>
              <p className="text-3xl font-extrabold tabular-nums">{formatMoney(estimate.total, currency)}</p>
            </div>
            {subscription ? (
              <StatusBadge status={subscription.status} label={onTrial ? "Free" : undefined} />
            ) : null}
          </div>
          {subscription ? (
            <p className="mb-3 text-sm text-muted-foreground">
              {onTrial && subscription.trialEndsAt && new Date(subscription.trialEndsAt) > new Date()
                ? `Free until ${formatDate(subscription.trialEndsAt)}. Your first invoice comes after that.`
                : nextBill && new Date(nextBill) > new Date()
                  ? `Next invoice on ${formatDate(nextBill)}.`
                  : "Invoices are created at the start of each month."}
            </p>
          ) : (
            <div className="mb-3">
              <p className="mb-3 text-sm text-muted-foreground">
                Start your plan. No payment needed now; new properties get their type's free trial.
              </p>
              <Button block loading={starting} onClick={startTrial}>Start plan</Button>
            </div>
          )}
          <SubscriptionInvoiceLines
            lines={estimate.lines}
            total={estimate.total}
            currency={currency}
            renderAction={(line: any) => (
              <span className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground">
                  {line.planName || "Standard"} plan
                </span>
                {canChangePlan && line.propertyId && (
                  <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => setChanging(line)}>
                    Upgrade
                  </Button>
                )}
              </span>
            )}
          />
        </CardContent>
      </Card>

      <Dialog open={!!changing} onOpenChange={(open) => !open && closeChange()}>
        <DialogContent>
          {changing && !picked && (
            <>
              <DialogHeader>
                <DialogTitle>Change subscription</DialogTitle>
                <DialogDescription>
                  {changing.propertyName} · {changing.propertyType}
                </DialogDescription>
              </DialogHeader>
              <ul className="grid max-h-[60vh] gap-2 overflow-y-auto">
                {plansFor(changing.propertyType).map((plan) => {
                  const current = plan.planId === changing.planId;
                  return (
                    <li key={plan.planId}>
                      <button
                        type="button"
                        disabled={current}
                        onClick={() => setPicked(plan)}
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-colors",
                          current ? "cursor-default border-primary bg-primary/5" : "cursor-pointer border-border hover:border-foreground/40"
                        )}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-semibold">{plan.name}</span>
                          {current ? (
                            <span className="shrink-0 text-xs font-semibold text-primary">Current plan</span>
                          ) : (
                            <span className="shrink-0 text-sm font-bold tabular-nums">{planPrice(plan)}</span>
                          )}
                        </span>
                        {current && <span className="block text-sm font-bold tabular-nums">{planPrice(plan)}</span>}
                        {(plan.trialDays > 0 || plan.discount > 0) && (
                          <span className="mt-1 block text-xs font-medium text-primary">
                            {[plan.trialDays > 0 ? `${plan.trialDays} ${plan.trialDays === 1 ? "day" : "days"} free` : "", plan.discount > 0 ? `${plan.discount}% off` : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                        {plan.description && <span className="mt-1 block text-sm text-muted-foreground">{plan.description}</span>}
                        {planContents(plan).length > 0 && (
                          <span className="mt-1 block text-sm text-muted-foreground">
                            {planContents(plan).map((f, i) => (
                              <span key={i} className="block">• {f}</span>
                            ))}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {plansFor(changing.propertyType).length < 2 && (
                <p className="text-sm text-muted-foreground">There are no other plans for {changing.propertyType} yet.</p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={closeChange}>Close</Button>
              </DialogFooter>
            </>
          )}
          {changing && picked && (
            <>
              <DialogHeader>
                <DialogTitle>Switch to {picked.name}?</DialogTitle>
                <DialogDescription>
                  {changing.propertyName} moves from the {changing.planName || "Standard"} plan to the {picked.name} plan
                  ({planPrice(picked)}{picked.discount > 0 ? `, ${picked.discount}% off` : ""}). The new plan is used from
                  your next invoice.
                  {changing.specialPrice ? " This property has a special price, which stays in place." : ""}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" disabled={saving} onClick={() => setPicked(null)}>Back</Button>
                <Button loading={saving} onClick={confirmChange}>Confirm change</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
