"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, ChevronRight, MapPin, MessageSquare, Radio, UserPlus, UsersRound } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { InvoiceStatus } from "@/utils/contants";
import { formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageContainer } from "@/components/layout/page-container";
import { AutopayCard } from "@/components/tenant/autopay-card";
import { SetupCards } from "@/components/tenant/setup-cards";
import { InvoiceRow } from "@/components/tenant/invoice-row";
import UserLoading from "../loading";

const QUICK_ACCESS = [
  { label: "Complaints", path: "/user/complaints", icon: MessageSquare },
  { label: "Co-guests", path: "/user/co-guests", icon: UsersRound },
  { label: "Events", path: "/user/events", icon: CalendarDays },
  { label: "Broadcasts", path: "/user/broadcasts", icon: Radio },
];

const PROFILE_FIELDS: [string, string][] = [
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["email", "Email"],
  ["address", "Address"],
];

export default function TenantDashboard() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/user/portal")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: any) => {
        setData(json);
        setForm(json?.user || {});
      });
  }, []);

  if (!data) return <UserLoading />;

  const user = data?.user;
  const booking = data?.booking;
  const invoices: any[] = data?.invoices || [];
  const due = invoices.filter((inv) => inv.status !== InvoiceStatus.PAID);
  const dueTotal = due.reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const recent = [...invoices]
    .sort((a, b) => new Date(b.dueDate || b.createdAt).getTime() - new Date(a.dueDate || a.createdAt).getTime())
    .slice(0, 3);
  const needsProfile = user?.firstName === "New user" && !user?.profileCompleted;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await apiFetch("/api/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setData({ ...data, user: { ...user, ...form, profileCompleted: true } });
    setSaving(false);
  }

  return (
    <PageContainer className="max-w-3xl space-y-5">
      {!booking ? (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <span className="grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary"><UserPlus size={22} /></span>
          <h1 className="mt-3 text-lg font-bold">Not added to a property yet?</h1>
          <p className="mt-1 text-sm text-muted-foreground">Send a request and the property team can add you.</p>
          <Button className="mt-4" onClick={() => router.push("/user/property?request=1")}>Send a request</Button>
        </section>
      ) : (
        <>
          <SetupCards />

          {/* What the tenant needs to know first: is anything due? */}
          {due.length > 0 ? (
            <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-raised">
              <p className="text-sm text-white/80">Amount due · {due.length} invoice{due.length > 1 ? "s" : ""}</p>
              <p className="mt-1 text-3xl font-bold tracking-tight">{formatMoney(dueTotal)}</p>
              <Button variant="outline" className="mt-4 border-0 bg-white text-primary hover:bg-white/90" onClick={() => router.push("/user/invoices")}>
                Pay now
              </Button>
            </section>
          ) : (
            <section className="flex items-center gap-4 rounded-2xl border border-success/20 bg-success-soft p-5">
              <CheckCircle2 className="shrink-0 text-success" size={28} />
              <div>
                <p className="font-bold text-success">You're all paid up</p>
                <p className="text-sm text-muted-foreground">No pending invoices right now.</p>
              </div>
            </section>
          )}

          <button
            onClick={() => router.push("/user/property")}
            className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors active:bg-muted"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary"><MapPin size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{booking?.propertyId?.name || "Your property"}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {booking?.unitId?.name ? `Unit ${booking.unitId.name}` : "View property details"}
              </span>
            </span>
            <ChevronRight className="text-muted-foreground" size={20} />
          </button>

          <AutopayCard />

          <section>
            <h2 className="mb-3 text-base font-bold">Quick access</h2>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_ACCESS.map(({ label, path, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => router.push(path)}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-1 py-3 shadow-card transition-colors active:bg-muted"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Icon size={20} /></span>
                  <span className="w-full truncate text-center text-xs font-medium">{label}</span>
                </button>
              ))}
            </div>
          </section>

          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold">Recent invoices</h2>
                <Button variant="link" size="sm" onClick={() => router.push("/user/invoices")}>See all</Button>
              </div>
              <div className="space-y-2">
                {recent.map((inv) => <InvoiceRow key={inv._id} invoice={inv} />)}
              </div>
            </section>
          )}
        </>
      )}

      {needsProfile && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 sm:place-items-center">
          <form onSubmit={saveProfile} className="w-full max-w-md rounded-t-3xl bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl">
            <h2 className="text-xl font-bold">Complete your profile</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your property team uses this to reach you.</p>
            <div className="mt-5 space-y-3">
              {PROFILE_FIELDS.map(([key, label]) => (
                <Input
                  key={key}
                  aria-label={label}
                  placeholder={label}
                  required={key === "firstName"}
                  value={form[key] || ""}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              ))}
            </div>
            <Button type="submit" size="lg" block loading={saving} className="mt-5">Save and continue</Button>
          </form>
        </div>
      )}
    </PageContainer>
  );
}
