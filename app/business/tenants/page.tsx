"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, UserPlus, Users } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { formatDate, formatMoney, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import localStorage from "@/utils/localStorageHandler";
import { BookingStatus } from "@/utils/contants";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import BookingFormModal from "@/components/BookingFormModal";

type Tab = "Active" | "Bookings" | "Enquired" | "Alumni";

const tabs: Tab[] = ["Active", "Bookings", "Enquired", "Alumni"];

/** Which bookings each tab shows. */
const tabFilter: Record<Tab, (b: any) => boolean> = {
  Active: (b) => b.status === BookingStatus.CHECKED_IN,
  Bookings: (b) => b.status === BookingStatus.BOOKED,
  Enquired: () => false,
  Alumni: (b) => b.status === BookingStatus.CHECKED_OUT,
};

const emptyText: Record<Tab, { title: string; description: string }> = {
  Active: { title: "No active tenants", description: "Tenants who have checked in show up here." },
  Bookings: { title: "No bookings", description: "Booked tenants who have not checked in yet show up here." },
  Enquired: { title: "No enquiries", description: "People who enquired about a room show up here." },
  Alumni: { title: "No past tenants", description: "Tenants who have checked out show up here." },
};

export default function TenantsPage() {
  const router = useRouter();
  // Read the selected property after mount: local storage is not available on the server,
  // and reading it during render made the server and client HTML differ.
  const [property, setProperty] = useState<any>(null);
  useEffect(() => setProperty(localStorage.getItem()?.property || null), []);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("Active");
  const [open, setOpen] = useState(false);

  const load = () =>
    apiFetch(`/api/list?page=booking&propertyId=${property?._id}`)
      .then((r) => r.json())
      .then((d) => setBookings(Array.isArray(d) ? d : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));

  useEffect(() => {
    if (!property?._id) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property?._id]);

  const counts = useMemo(
    () => Object.fromEntries(tabs.map((t) => [t, bookings.filter(tabFilter[t]).length])) as Record<Tab, number>,
    [bookings]
  );
  const list = useMemo(() => bookings.filter(tabFilter[tab]), [bookings, tab]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow={property?.name || "Selected property"}
        title="Tenants"
        actions={
          <Button onClick={() => setOpen(true)}>
            <UserPlus size={17} />
            <span className="hidden sm:inline">Add enquiry</span>
            <span className="sm:hidden">Add</span>
          </Button>
        }
      />

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition",
              tab === t
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground ring-1 ring-border hover:bg-muted"
            )}
          >
            {t}
            {!loading && counts[t] > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs",
                  tab === t ? "bg-white/20" : "bg-muted text-muted-foreground"
                )}
              >
                {counts[t]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
        ) : list.length ? (
          list.map((b) => (
            <TenantCard
              key={b._id}
              booking={b}
              currency={property?.currency}
              showBookingDetails={tab === "Bookings"}
              onClick={() => router.push(`/business/tenants/${b._id}`)}
            />
          ))
        ) : (
          <EmptyState
            icon={Users}
            className="col-span-full"
            title={emptyText[tab].title}
            description={emptyText[tab].description}
          />
        )}
      </div>

      <BookingFormModal
        open={open}
        onClose={() => setOpen(false)}
        onSave={() => {
          setOpen(false);
          void load();
        }}
        property_data={property}
      />
    </PageContainer>
  );
}

function TenantCard({
  booking: b,
  currency,
  showBookingDetails,
  onClick,
}: {
  booking: any;
  currency?: string;
  showBookingDetails?: boolean;
  onClick: () => void;
}) {
  const name = [b.userId?.firstName, b.userId?.lastName].filter(Boolean).join(" ") || "Unnamed tenant";

  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-2xl border border-border bg-card p-4 text-left shadow-card transition hover:border-primary/40"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-foreground">{name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {b.userId?.countryCode} {b.userId?.phone}
          </p>
        </div>
        <ChevronRight size={18} className="shrink-0 text-muted-foreground transition group-hover:text-primary" />
      </div>

      {showBookingDetails && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Check-in</p>
            <p className="flex items-center gap-1 font-medium text-foreground">
              <CalendarDays size={14} className="text-muted-foreground" />
              {b.checkIn ? formatDate(b.checkIn) : "Not set"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Rent / advance</p>
            <p className="font-medium text-foreground">
              {formatMoney(b.amount, currency)}
              {b.advanceAmount ? (
                <span className="text-muted-foreground"> / {formatMoney(b.advanceAmount, currency)}</span>
              ) : null}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{b.code}</span>
        <StatusBadge status={b.status} />
      </div>
    </button>
  );
}
