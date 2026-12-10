"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

type TypePrice = { propertyType: string; unitPrice: number | string };

/** Admin sets the monthly subscription price per unit for each property type, and the trial length. */
export default function AdminPricingPage() {
  const [prices, setPrices] = useState<TypePrice[]>([]);
  const [trialDays, setTrialDays] = useState<number | string>(14);
  const [currency, setCurrency] = useState("₹");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/admin/pricing")
      .then((res) => res.json())
      .then((data) => {
        setPrices(data?.prices || []);
        setTrialDays(data?.trialDays ?? 14);
        setCurrency(data?.currency || "₹");
      })
      .finally(() => setLoading(false));
  }, []);

  const setPrice = (propertyType: string, unitPrice: string) =>
    setPrices((list) => list.map((p) => (p.propertyType === propertyType ? { ...p, unitPrice } : p)));

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiFetch("/api/admin/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices, trialDays }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPrices(data.prices);
      setTrialDays(data.trialDays);
      toast.success("Pricing saved");
    } catch {
      toast.error("Could not save pricing");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton rows={8} />;

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <PageHeader
        eyebrow="Subscriptions"
        title="Pricing"
        description="Monthly price per unit for each property type. Every business gets one invoice a month, one line per property."
      />

      <Card className="mb-4 py-0">
        <CardContent className="flex items-center justify-between gap-4 p-4">
          <div>
            <p className="font-semibold">Free trial</p>
            <p className="text-sm text-muted-foreground">Days before a new business gets its first invoice.</p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              className="w-24 text-right"
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              aria-label="Trial days"
            />
            <span className="text-sm text-muted-foreground">days</span>
          </div>
        </CardContent>
      </Card>

      <Card className="py-0">
        <CardContent className="divide-y divide-border p-0">
          {prices.map((p) => (
            <label key={p.propertyType} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.propertyType}</span>
                <span className="block text-xs text-muted-foreground">
                  {Number(p.unitPrice) > 0 ? "per unit / month" : "Free"}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">{currency}</span>
                <Input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  className="w-28 text-right"
                  value={p.unitPrice}
                  onChange={(e) => setPrice(p.propertyType, e.target.value)}
                  aria-label={`${p.propertyType} price per unit`}
                />
              </span>
            </label>
          ))}
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 p-4 backdrop-blur lg:static lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0">
        <Button block className="lg:w-auto" loading={saving} onClick={save}>
          Save pricing
        </Button>
      </div>
    </div>
  );
}
