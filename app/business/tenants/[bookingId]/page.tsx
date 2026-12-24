"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building2, CalendarDays, Phone, ReceiptText, Repeat, Share2 } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney, initials } from "@/lib/format";
import { PageContainer } from "@/components/layout/page-container";
import { TenantChecks } from "@/components/TenantChecks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function TenantDetail() {
  const { bookingId } = useParams();
  const router = useRouter();
  const [booking, setBooking] = useState<any>(null);
  const [unit, setUnit] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [autopay, setAutopay] = useState<any>(null);

  useEffect(() => {
    apiFetch(`/api/booking?bookingId=${bookingId}`)
      .then((r) => r.json())
      .then((b) => {
        setBooking(b);
        if (b?.unitId && b?.propertyId)
          apiFetch(`/api/unit?propertyId=${b.propertyId}&unitId=${b.unitId}`)
            .then((r) => r.json())
            .then(setUnit);
      });
    apiFetch(`/api/invoice?bookingId=${bookingId}`)
      .then((r) => r.json())
      .then((d) => setInvoices(Array.isArray(d) ? d : []));
    apiFetch(`/api/autopay?bookingId=${bookingId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setAutopay)
      .catch(() => setAutopay(null));
  }, [bookingId]);

  if (!booking)
    return (
      <PageContainer className="max-w-3xl space-y-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </PageContainer>
    );

  const tenant = booking.userId || {};
  const name = [tenant.firstName, tenant.lastName].filter(Boolean).join(" ") || "Tenant";
  const phone = tenant.phone ? `${tenant.countryCode || ""}${tenant.phone}` : "";

  // Opens the owner's own WhatsApp with the message ready, so nothing is sent until they press send.
  const autopayMessage = `Hi ${tenant.firstName || ""}, you can set up UPI Autopay for your rent here. You approve it once in your UPI app: ${autopay?.url}`;
  const shareAutopay = () =>
    window.open(`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(autopayMessage)}`, "_blank", "noopener");
  const autopayOn = autopay?.status === "active" || autopay?.status === "paused";

  return (
    <PageContainer className="max-w-3xl">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-4 flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={18} /> Tenants
      </button>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-raised">
        <div className="flex items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/20 text-lg font-bold">
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white/80">Tenant profile</p>
            <h1 className="truncate text-2xl font-bold">{name}</h1>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {phone ? (
            <a href={`tel:${phone}`} className="flex min-h-10 items-center gap-2 text-sm font-medium text-white/90">
              <Phone size={16} />
              {tenant.countryCode} {tenant.phone}
            </a>
          ) : (
            <span />
          )}
          <StatusBadge status={booking.status} className="bg-white text-primary" />
        </div>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <h2 className="flex items-center gap-2 font-bold text-foreground">
            <Building2 size={18} className="text-primary" /> Unit
          </h2>
          <p className="mt-3 font-semibold text-foreground">{unit?.name || "…"}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {unit?.type || "Unit"} · {unit?.floor || "Floor not set"}
          </p>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {formatMoney(unit?.amount || booking.amount || 0)}
            <span className="font-normal text-muted-foreground"> / {unit?.frequency || booking.frequency}</span>
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <h2 className="flex items-center gap-2 font-bold text-foreground">
            <CalendarDays size={18} className="text-primary" /> Stay
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Booking code</dt>
              <dd className="font-semibold text-foreground">{booking.code}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Check-in</dt>
              <dd className="font-semibold text-foreground">{formatDate(booking.checkIn)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Check-out</dt>
              <dd className="font-semibold text-foreground">{formatDate(booking.checkOut)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <TenantChecks booking={booking} />

      {autopay && (
        <section className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold text-foreground">
              <Repeat size={18} className="text-primary" /> UPI Autopay
            </h2>
            {autopayOn && (
              <Badge variant={autopay.status === "active" ? "success" : "warning"}>{autopay.status === "active" ? "On" : "Paused"}</Badge>
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {autopay.status === "active"
              ? `Rent up to ${formatMoney(autopay.maxAmount)} is collected automatically.`
              : autopay.status === "paused"
                ? "The tenant paused Autopay in their UPI app. Rent won't be collected until they resume it."
                : autopay.available
                  ? `The tenant approves once, then rent is collected automatically.${autopay.approveEachTime ? " Rent above ₹15,000 also needs their approval in the UPI app each time." : ""}`
                  : autopay.reason}
          </p>
          {autopay.available && phone && (
            <Button variant="secondary" className="mt-3" onClick={shareAutopay}><Share2 /> Share Autopay link</Button>
          )}
        </section>
      )}

      <section className="mt-4 rounded-2xl border border-border bg-card p-4 shadow-card">
        <h2 className="flex items-center gap-2 font-bold text-foreground">
          <ReceiptText size={18} className="text-primary" /> Invoices
        </h2>
        <div className="mt-3 divide-y divide-border">
          {invoices.length ? (
            invoices.map((i) => (
              <div key={i._id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{i.invoiceId}</p>
                  <p className="text-xs text-muted-foreground">Due {formatDate(i.dueDate)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <p className="font-bold text-foreground">{formatMoney(i.amount)}</p>
                  <StatusBadge status={i.status} />
                </div>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No invoices for this tenant yet.</p>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
