"use client";

import { Building2, Users, Calendar, CalendarClock, BellRing, PlusIcon, BadgeDollarSign, QrCodeIcon, MessageSquareWarning, Share, MessageCircleMore, DoorOpen, ChartNoAxesCombined, ChevronRight, MessageCircle, type LucideIcon } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import BookingAddEditModal from "@/components/BookingFormModal";
import toast from "react-hot-toast";
import { PageContainer } from "@/components/layout/page-container";
import { StatCard } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/format";
import { usePlanAccess } from "@/hooks/use-plan-access";
import { app_config } from "@/app/app-config";


export default function OwnerDashboard() {
  const router = useRouter();
  const [qrOpen, setQrOpen] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [loader, setLoader] = useState(true);

  const [status, setStatus] = useState({
    total_units: 0,
    available_units: 0,
    enrollments: 0,
    totalInvoiceAmount: 0,
    totalReceivedAmount: 0,
    noticePeriod: 0
  });
  const current_property = localStorageServiceSelectedOptions.getItem()?.property
  const planAccess = usePlanAccess(current_property?._id);

  const setQRcodeUrl = () => {
    setQrUrl(`${app_config.PUBLIC_BASE_URL}/user/booking/${current_property?._id}`);
  }

  // Fetch status from backend API
  const fetchDashboardData = async (id?: any) => {
    const start = Date.now();
    if (!id) {
      setLoader(false);
      return;
    }

    setLoader(true);
    try {
      const res = await apiFetch(`/api/dashboard?prop=${id}`); // replace with your API route
      if (!res.ok) throw new Error("Failed to fetch dashboard status");
      const data = await res.json();
      setStatus({
        total_units: data.total_units,
        available_units: data.available_units,
        enrollments: data.enrollments,
        totalInvoiceAmount: data.totalInvoiceAmount,
        totalReceivedAmount: data.totalReceivedAmount,
        noticePeriod: data.noticePeriod || 0
      });
      setLoader(false);
    } catch (err) {
      console.error(err);
      setLoader(false);
    }
  };

  const fetchProperties = async () => {
    const res = await apiFetch("/api/property");
    const data = await res.json();
    if (data.length > 0) {
      fetchDashboardData(data[0]._id);
    };
  }

  useEffect(() => {
    fetchDashboardData(current_property?._id);
    if (!current_property?._id) {
      fetchProperties();
    }
  }, []);

  const openQR = () => {
    if (planAccess?.modules && !planAccess.modules.includes("checkInQr")) {
      toast.error("The QR code isn't part of this property's plan. Change the plan to use it.");
      return;
    }
    setQRcodeUrl();
    setQrOpen(true)
  }

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Check this out!",
          text: "Hey, take a look at this awesome page!",
          url: `${app_config.PUBLIC_BASE_URL}/user/booking/${current_property?._id}`,
        });
      } else {
        // fallback for desktop browsers
        alert("Sharing not supported in this browser.");
      }
    } catch (err) {
      console.error("Error sharing:", err);
    }
  };

  const quickActions: { title: string; path: string; icon: LucideIcon }[] = [
    { title: 'Book', path: 'BOOKING_FORM', icon: PlusIcon },
    { title: 'QR code', path: 'BOOKING_QR', icon: QrCodeIcon },
    { title: 'Calendar', path: '/business/calendar', icon: Calendar },
    { title: 'Analytics', path: '/business/analytics', icon: ChartNoAxesCombined },
    { title: 'Broadcast', path: '/business/announcement', icon: MessageCircleMore },
    { title: 'Complaints', path: '/business/complaints', icon: MessageSquareWarning },
    { title: 'Reminders', path: '/business/reminders', icon: BellRing },
    { title: 'Finance', path: '/business/finance', icon: BadgeDollarSign },
  ];

  const runAction = (path: string) =>
    path === "BOOKING_FORM" ? setShowBookingModal(true) : path === "BOOKING_QR" ? openQR() : router.push(path);

  const currency = current_property?.currency ?? "₹";
  const target = Number(status?.totalInvoiceAmount || 0);
  const received = Number(status?.totalReceivedAmount || 0);
  const collected = target > 0 ? Math.min(100, Math.round((received / target) * 100)) : 0;

  if (loader) {
    return (
      <PageContainer className="space-y-4">
        <Skeleton className="h-36 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
        <Skeleton className="h-40 rounded-2xl" />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <h1 className="mb-5 hidden text-[28px] font-bold tracking-tight lg:block">Dashboard</h1>

      {/* This month's collection: the one number an owner opens the app for. */}
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-raised">
        <p className="text-sm text-white/80">Collected this month</p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <p className="text-3xl font-bold tracking-tight">{formatMoney(received, currency)}</p>
          <p className="pb-1 text-sm text-white/80">of {formatMoney(target, currency)}</p>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-card/15" role="progressbar" aria-valuenow={collected} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-white" style={{ width: `${collected}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-white/80">{collected}% collected</span>
          <button onClick={() => router.push('/business/invoices')} className="font-semibold text-white underline-offset-4 hover:underline">
            View invoices
          </button>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total units" value={status?.total_units} icon={Building2} onClick={() => router.push('/business/units')} />
        <StatCard label="Available" value={status?.available_units} icon={DoorOpen} onClick={() => router.push('/business/units')} />
        <StatCard label="Tenants" value={status?.enrollments} icon={Users} onClick={() => router.push('/business/tenants')} />
        <StatCard label="On notice" value={status?.noticePeriod} icon={CalendarClock} onClick={() => router.push('/business/tenants')} />
      </div>

      <button
        onClick={() => router.push('/business/assistant')}
        className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-primary/40 active:bg-muted"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-success-soft text-success"><MessageCircle size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Ask the assistant</span>
          <span className="block truncate text-sm text-muted-foreground">Try “who hasn&apos;t paid?” or “add tenant”</span>
        </span>
        <ChevronRight className="text-muted-foreground" size={20} />
      </button>

      <section className="mt-6">
        <h2 className="mb-3 text-base font-bold">Quick actions</h2>
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-border bg-card p-3 shadow-card md:grid-cols-8">
          {quickActions.map(({ title, path, icon: Icon }) => (
            <button
              key={title}
              onClick={() => runAction(path)}
              className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center transition-colors hover:bg-muted active:bg-muted"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                <Icon size={22} />
              </span>
              <span className="w-full truncate text-xs font-medium text-foreground">{title}</span>
            </button>
          ))}
        </div>
      </section>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Booking QR code</DialogTitle>
            <DialogDescription>Tenants scan this to book a unit at {current_property?.name || "this property"}.</DialogDescription>
          </DialogHeader>
          <div className="mx-auto rounded-2xl border border-border bg-card p-4">
            <QRCodeCanvas value={qrUrl} size={240} bgColor="#ffffff" fgColor="#0e1726" level="H" />
          </div>
          <div className="grid gap-2">
            <Button block onClick={handleShare}><Share /> Share link</Button>
            <Button block variant="outline" onClick={() => setQrOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      <BookingAddEditModal
        open={showBookingModal}
        onClose={() => {
          setShowBookingModal(false);
        }}
        onSave={() => {
          setShowBookingModal(false);
        }}
      />
    </PageContainer>
  );
}
