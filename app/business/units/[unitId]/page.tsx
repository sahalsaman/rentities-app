"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { IUnit, IBooking } from "@/app/types";
import BookingCard from "../../../../components/BookingCard";
import BookingAddEditModal from "../../../../components/BookingFormModal";
import { apiFetch } from "@/lib/api";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import { ArrowLeft, CalendarDays, DoorOpen, Edit, Plus } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatMoney } from "@/lib/format";
import UnitAddEditModal from "@/components/UnitFormModal";
import DeleteConfirmModal from "@/components/DeleteConfirmModal";
import { FullscreenLoader } from "@/components/Loader";
import { UnitStatus } from "@/utils/contants";

export default function UnitDetailPage() {
  const { unitId } = useParams();
  const router = useRouter();
  const [unit, setUnit] = useState<IUnit | null>(null);
  const [bookings, setBookings] = useState<IBooking[]>([]);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [editBookingData, setEditBookingData] = useState<IBooking | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [showUnitModal, setShowUnitModal] = useState(false);
  const current_property = localStorageServiceSelectedOptions.getItem()?.property;


  useEffect(() => {
    if (!unitId || !current_property?._id) router.push(`/business/units`);
    fetchUnit()
    fetchBookings();
  }, [current_property?._id, unitId]);

  const fetchUnit = () => {
    apiFetch(`/api/unit?propertyId=${current_property?._id}&unitId=${unitId}`)
      .then(res => res.json())
      .then(setUnit);
  };

  const fetchBookings = () => {
    apiFetch(`/api/booking?propertyId=${current_property?._id}&unitId=${unitId}`)
      .then(res => res.json())
      .then(setBookings);
  };

  if (!unit) return <FullscreenLoader />;

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Units", href: `/business/units/${unitId}` },
    { label: unit.name || "Unit" },
  ];


  const canBook = unit.status === UnitStatus.AVAILABLE || unit.status === UnitStatus.PARTIALLY_BOOKED;
  const freeSlots = (unit?.noOfSlots ?? 0) - (unit?.currentBooking ?? 0);

  return (
    <PageContainer className="max-w-5xl">
      <button
        type="button"
        onClick={() => router.push("/business/units")}
        className="mb-4 flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={18} /> Units
      </button>

      {/* Unit summary */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-card md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
              <DoorOpen size={22} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-foreground">{unit?.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {unit?.status && <StatusBadge status={unit.status} />}
                {unit?.type && <Badge variant="neutral">{unit.type}</Badge>}
              </div>
            </div>
          </div>
          <Button size="icon" variant="outline" onClick={() => setShowUnitModal(true)} aria-label="Edit unit">
            <Edit className="size-4" />
          </Button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Rent</dt>
            <dd className="font-semibold text-foreground">
              {formatMoney(unit.amount, current_property?.currency)}
              {unit?.frequency && <span className="font-normal text-muted-foreground"> / {unit.frequency}</span>}
            </dd>
          </div>
          {unit?.advanceAmount && unit.advanceAmount > 0 ? (
            <div>
              <dt className="text-xs text-muted-foreground">Advance</dt>
              <dd className="font-semibold text-foreground">{formatMoney(unit.advanceAmount, current_property?.currency)}</dd>
            </div>
          ) : null}
          {unit?.noOfSlots > 1 && (
            <div>
              <dt className="text-xs text-muted-foreground">Free beds</dt>
              <dd className="font-semibold text-foreground">
                {freeSlots} of {unit.noOfSlots}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <div className="mb-3 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-foreground">Bookings</h2>
        {canBook && (
          <Button size="sm" onClick={() => setShowBookingModal(true)}>
            <Plus className="size-4" /> Add booking
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {bookings.length > 0 ? (
          bookings.map((booking) => <BookingCard key={booking._id} booking={booking} />)
        ) : (
          <EmptyState
            icon={CalendarDays}
            className="col-span-full"
            title="No bookings yet"
            description={canBook ? "Add a booking when a tenant takes this unit." : undefined}
          />
        )}
      </div>

      {/* Add Booking Modal */}
      <BookingAddEditModal
        open={showBookingModal}
        onClose={() => {
          setShowBookingModal(false);
          setEditBookingData(null);
        }}
        onSave={() => {
          setShowBookingModal(false);
          setEditBookingData(null);
          fetchUnit()
          fetchBookings();
        }}
        unitData={unit}
      />

      {/* Booking Delete Dialog */}
      <DeleteConfirmModal
        open={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={() => {
          setShowDelete(false);
          fetchBookings();
        }}
        item={unit}
      />


      {/* Unit Modals */}
      <UnitAddEditModal
        property={current_property}
        open={showUnitModal}
        onClose={() => {
          setShowUnitModal(false);
        }}
        onSave={() => {
          setShowUnitModal(false);
          fetchUnit();
        }}
        editData={unit}
      />

    </PageContainer>
  );
}
