"use client";

import { useEffect, useState } from "react";
import { ReceiptText } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { PageSkeleton } from "@/components/Loader";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubscriptionInvoiceLines } from "@/components/SubscriptionInvoiceLines";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Monthly subscription invoices of the business, each broken down by property. */
export default function SubscriptionInvoices() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/subscription/payments?year=${year}`)
      .then((res) => res.json())
      .then((data) => {
        const list = data?.data || [];
        setInvoices(list);
        setOpenId(list[0]?._id || null);
      })
      .catch((err) => console.error("Fetch Error:", err))
      .finally(() => setLoading(false));
  }, [year]);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Subscription invoices"
        actions={
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger aria-label="Year" className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Array.from({ length: 5 }).map((_, i) => {
                const y = new Date().getFullYear() - i;
                return <SelectItem key={y} value={String(y)}>{y}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        }
      />

      {loading ? (
        <PageSkeleton rows={4} />
      ) : invoices.length === 0 ? (
        <EmptyState icon={ReceiptText} title="No invoices yet" description="Your subscription invoice is created on the 1st of each month." />
      ) : (
        <div className="space-y-3">
          {invoices.map((invoice) => {
            const open = openId === invoice._id;
            const currency = invoice.currency || "₹";
            return (
              <Card key={invoice._id} className="py-0">
                <CardContent className="p-0">
                  <button
                    className="flex w-full items-center justify-between gap-3 p-4 text-left"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : invoice._id)}
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {formatDate(invoice.startDate, { month: "long", year: "numeric" })}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {invoice.invoiceNumber || `#${String(invoice._id).slice(-8)}`}
                        {invoice.dueDate ? ` · Due ${formatDate(invoice.dueDate)}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-bold tabular-nums">{formatMoney(invoice.total_price, currency)}</span>
                      <StatusBadge status={invoice.status || "Pending"} />
                    </span>
                  </button>
                  {open && (
                    <div className="border-t border-border px-4 pb-4 pt-1">
                      {invoice.lines?.length ? (
                        <SubscriptionInvoiceLines lines={invoice.lines} total={invoice.total_price} currency={currency} />
                      ) : (
                        <p className="pt-3 text-sm text-muted-foreground">
                          {invoice.no_of_booking || 0} bookings × {formatMoney(invoice.plan_price, currency)} ({invoice.plan} plan)
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
