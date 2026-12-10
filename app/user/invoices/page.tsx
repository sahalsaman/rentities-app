"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { InvoiceStatus } from "@/utils/contants";
import { formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceRow } from "@/components/tenant/invoice-row";
import UserLoading from "../loading";

const invoiceDate = (inv: any) => new Date(inv.dueDate || inv.createdAt);

export default function UserInvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch("/api/user/portal")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setInvoices(data.invoices || []))
      .catch(() => setInvoices([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <UserLoading />;

  // Newest first, grouped by month ("November 2027").
  const groups = [...invoices]
    .sort((a, b) => invoiceDate(b).getTime() - invoiceDate(a).getTime())
    .reduce<Record<string, any[]>>((acc, inv) => {
      const key = invoiceDate(inv).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      (acc[key] ??= []).push(inv);
      return acc;
    }, {});
  const dueTotal = invoices
    .filter((inv) => inv.status !== InvoiceStatus.PAID)
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Invoices"
        description={dueTotal > 0 ? `${formatMoney(dueTotal)} due` : invoices.length ? "Everything is paid" : undefined}
      />
      {!invoices.length ? (
        <EmptyState
          icon={FileText}
          title="No invoices yet"
          description="Invoices from your property will show up here."
          action={<Button onClick={() => router.push("/user/dashboard")}>Back to home</Button>}
        />
      ) : (
        <div className="space-y-6">
          {Object.entries(groups).map(([month, items]) => (
            <section key={month}>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{month}</h2>
              <div className="space-y-2">
                {items.map((inv) => <InvoiceRow key={inv._id} invoice={inv} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
