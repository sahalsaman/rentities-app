"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { IBooking, IInvoice } from "@/app/types";
import InvoiceFormModal from "../../../../../components/InvoiceFormModal";
import InvoiceCard from "../../../../../components/InvoiceCard";
import { apiFetch } from "@/lib/api";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import { ArrowLeft, Edit, ReceiptText } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate, initials } from "@/lib/format";
import DeleteConfirmModal from "@/components/DeleteConfirmModal";
import { FullscreenLoader } from "@/components/Loader";
import BookingEditModal from "@/components/BookingEditModal";
import { TenantChecks } from "@/components/TenantChecks";

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { unitId } = useParams();
  const [booking, setBooking] = useState<IBooking | null>(null);
  const [invoices, setInvoices] = useState<IInvoice[]>([]);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [editInvoiceData, setEditInvoiceData] = useState<IInvoice | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [property, setProperty] = useState<any>(null);
  const id = localStorageServiceSelectedOptions.getItem()?.property?._id;
  const bookingId = Array.isArray(params?.bookingId)
    ? params.bookingId[0]
    : params?.bookingId;

  useEffect(() => {
    ftechBooking()
    fetchInvoices();

    const prop=localStorageServiceSelectedOptions.getItem().property
    setProperty(prop)
  }, [bookingId]);

  const ftechBooking = () => {
    if (!bookingId) {
      router.push("/business/bookings");
      return;
    }
    apiFetch(`/api/booking?bookingId=${bookingId}`)
      .then((res) => res.json())
      .then(setBooking);
  };

  const fetchInvoices = () => {
    if (!bookingId) return;
    apiFetch(`/api/invoice?bookingId=${bookingId}`)
      .then((res) => res.json())
      .then(setInvoices);
  };

  if (!booking) return <FullscreenLoader />;

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Unit", href: `/business/units/${unitId}` },
    { label: booking.userId?.firstName || "Enrolment", },
  ];

  const name = [booking.userId?.firstName, booking.userId?.lastName].filter(Boolean).join(" ");

  return (
    <PageContainer className="max-w-5xl">
      <button
        type="button"
        onClick={() => router.push(`/business/units/${unitId}`)}
        className="mb-4 flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={18} /> Unit
      </button>

      {/* Tenant summary */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
              {initials(name)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-foreground">{name || "Tenant"}</h1>
              <p className="truncate text-sm text-muted-foreground">
                {booking.userId?.countryCode} {booking.userId?.phone}
              </p>
              {booking.status && <StatusBadge status={booking.status} className="mt-1" />}
            </div>
          </div>
          <Button size="icon" variant="outline" onClick={() => setShowBookingModal(true)} aria-label="Edit booking">
            <Edit className="size-4" />
          </Button>
        </div>
        {(booking.checkIn || booking.checkOut) && (
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Check-in</dt>
              <dd className="font-semibold text-foreground">{booking.checkIn ? formatDate(booking.checkIn) : "Not set"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Check-out</dt>
              <dd className="font-semibold text-foreground">{booking.checkOut ? formatDate(booking.checkOut) : "Not set"}</dd>
            </div>
          </dl>
        )}
      </section>

      <TenantChecks booking={booking} />

      {/* Invoice List */}
      <h2 className="mb-3 mt-6 text-lg font-bold text-foreground">Invoices</h2>
      <div className="mb-6 flex flex-col gap-3">
        {invoices.length > 0 ? (
          invoices.map((invoice) => (
            <InvoiceCard
              key={invoice._id}
              invoice={invoice}
              onEdit={(i) => {
                setEditInvoiceData(i);
                setShowInvoiceModal(true);
              }}
              onDelete={() => {
                setShowDelete(true);
              }}
              property={property}
            />
          ))
        ) : (
          <EmptyState icon={ReceiptText} title="No invoices yet" description="Invoices for this booking show up here." />
        )}
      </div>

      {/* Booking Delete Dialog */}
      <DeleteConfirmModal
        open={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={() => {
          setShowDelete(false);
          window.location.href = `/business/units/${unitId}`;
        }}
        item={booking}
        type="booking"
      />


      {/* Invoice Modal */}
      <InvoiceFormModal
        open={showInvoiceModal}
        onClose={() => {
          setShowInvoiceModal(false);
          setEditInvoiceData(null);
        }}
        onSave={() => {
          setShowInvoiceModal(false);
          setEditInvoiceData(null);
          fetchInvoices();
        }}
        editData={editInvoiceData}
      />

      <BookingEditModal
        open={showBookingModal}
        onClose={() => {
          setShowBookingModal(false);
        }}
        onSave={() => {
          setShowBookingModal(false);
          ftechBooking()
        }}
        editData={booking}
      />
    </PageContainer>
  );
}
