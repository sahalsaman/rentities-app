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
import { SubscritptionStatus } from "@/utils/contants";

type PricingResponse = {
  pricing: {
    prices: { propertyType: string; unitPrice: number; description: string; features: string[]; trialDays: number; discount: number }[];
    currency: string;
  };
  estimate: { lines: any[]; total: number };
  subscription: any;
};

/** Owner's plan: price per unit for each property type, and what next month's invoice would be. */
export default function SubscriptionPlan() {
  const [data, setData] = useState<PricingResponse | null>(null);
  const [starting, setStarting] = useState(false);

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

  if (!data) return <PageSkeleton rows={6} />;

  const { pricing, estimate, subscription } = data;
  const currency = pricing.currency;
  const onTrial = subscription?.status === SubscritptionStatus.FREE;
  const paidTypes = pricing.prices.filter((p) => p.unitPrice > 0);
  const nextBill = subscription?.nextBillingDate;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Subscription"
        description="You pay each month for every unit you manage. The price depends on the property type."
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
          <SubscriptionInvoiceLines lines={estimate.lines} total={estimate.total} currency={currency} />
        </CardContent>
      </Card>

      <h2 className="mb-2 mt-6 text-base font-semibold">Price per unit, per month</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {(paidTypes.length ? paidTypes : pricing.prices).map((p) => (
          <Card key={p.propertyType} className="py-0">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{p.propertyType}</p>
                <p className="shrink-0 font-bold tabular-nums">{p.unitPrice > 0 ? formatMoney(p.unitPrice, currency) : "Free"}</p>
              </div>
              {(p.trialDays > 0 || p.discount > 0) && (
                <p className="mt-1 text-xs font-medium text-primary">
                  {[p.trialDays > 0 ? `${p.trialDays}-day free trial` : "", p.discount > 0 ? `${p.discount}% off` : ""].filter(Boolean).join(" · ")}
                </p>
              )}
              {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
              {p.features?.length > 0 && (
                <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">
                  {p.features.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {paidTypes.length > 0 && paidTypes.length < pricing.prices.length && (
        <p className="mt-2 text-xs text-muted-foreground">Property types not listed are free.</p>
      )}
    </PageContainer>
  );
}
