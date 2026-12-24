"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import toast from "react-hot-toast";
import { ReceiptText } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { PageSkeleton } from "@/components/Loader";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubscriptionInvoiceLines } from "@/components/SubscriptionInvoiceLines";
import { SubscritptionPaymentStatus } from "@/utils/contants";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** The amount Razorpay will charge, with paise when there are any. */
const exactAmount = (amount: number, currency: string) =>
  `${currency}${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Monthly subscription invoices of the business, each broken down by property. The owner pays them here through Razorpay. */
export default function SubscriptionInvoices() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [openId, setOpenId] = useState<string | null>(null);

  const [payingId, setPayingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch(`/api/subscription/payments?year=${year}`);
    const list: any[] = (await res.json())?.data || [];
    setInvoices(list);
    return list;
  }, [year]);

  useEffect(() => {
    setLoading(true);
    load()
      .then((list) => setOpenId(list[0]?._id || null))
      .catch((err) => console.error("Fetch Error:", err))
      .finally(() => setLoading(false));
  }, [load]);

  async function confirmPayment(invoiceId: string, payment: any) {
    try {
      const res = await apiFetch(`/api/subscription/payments/${invoiceId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payment),
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.paid) toast.success("Payment received. Thank you!");
      else toast("Your payment is being confirmed. Check back in a few minutes.");
      await load();
    } catch {
      toast("Your payment is being confirmed. Check back in a few minutes.");
    } finally {
      setPayingId(null);
    }
  }

  async function pay(invoice: any) {
    setPayingId(invoice._id);
    try {
      const Checkout = (window as any).Razorpay;
      if (!Checkout) throw new Error("Secure payment is still loading. Please try again.");
      const res = await apiFetch(`/api/subscription/payments/${invoice._id}/order`, { method: "POST" });
      const order = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(order.message || "Payment could not be started.");
      if (order.paid) {
        toast.success("This invoice is already paid.");
        await load();
        setPayingId(null);
        return;
      }
      new Checkout({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Rentities",
        description: `Subscription ${order.invoiceNumber}`.trim(),
        prefill: order.prefill,
        theme: { color: "#1d4ed8" },
        handler: (payment: any) => void confirmPayment(invoice._id, payment),
        modal: { ondismiss: () => setPayingId(null) },
      }).open();
    } catch (error: any) {
      toast.error(error.message || "Payment could not be started.");
      setPayingId(null);
    }
  }

  return (
    <PageContainer className="max-w-3xl">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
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
            const paid = invoice.status === SubscritptionPaymentStatus.PAID;
            const payable = [SubscritptionPaymentStatus.PENDING, SubscritptionPaymentStatus.OVERDUE].includes(invoice.status) && invoice.total_price > 0;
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
                        {paid && invoice.paidAt
                          ? ` · Paid ${formatDate(invoice.paidAt)}`
                          : !paid && invoice.dueDate ? ` · Due ${formatDate(invoice.dueDate)}` : ""}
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
                  {payable && (
                    <div className="px-4 pb-4">
                      <Button block loading={payingId === invoice._id} disabled={!!payingId} onClick={() => pay(invoice)}>
                        Pay {exactAmount(invoice.total_price, currency)}
                      </Button>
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
