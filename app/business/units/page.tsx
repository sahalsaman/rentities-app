"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IUnit } from "@/app/types";
import { apiFetch } from "@/lib/api";
import UnitCard from "@/components/UnitCard";
import localStorageServiceSelectedOptions from "@/utils/localStorageHandler";
import UnitAddEditModal from "@/components/UnitFormModal";
import { ChevronDown, DoorOpen, Plus } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function UnitListPage() {
  const [property, setProperty] = useState<any>(null);
  const [units, setUnits] = useState<IUnit[]>([]);
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [editUnitData, setEditUnitData] = useState<IUnit | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<IUnit | null>(null);
  const [openFloors, setOpenFloors] = useState<Record<string, boolean>>({});


  useEffect(() => {
    const syncProperty = () => setProperty(localStorageServiceSelectedOptions.getItem()?.property || null);
    syncProperty();
    const timer = window.setInterval(syncProperty, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (property?._id) fetchUnits();
  }, [property?._id]);


  const fetchUnits = () => {
    if (!property?._id) return;
    apiFetch(`/api/unit?propertyId=${property?._id}`)
      .then(async (res) => {
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      })
      .then(setUnits)
      .catch(() => setUnits([]));
  };

  const floors = Object.entries(
    units.reduce<Record<string, IUnit[]>>((groups, unit) => {
      const floor = unit.floor || "Ground";
      (groups[floor] ||= []).push(unit);
      return groups;
    }, {})
  ).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow={property?.name || "Selected property"}
        title="Units"
        actions={<Button onClick={() => setShowUnitModal(true)}><Plus /> Add unit</Button>}
      />

      {units.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No units or rooms yet"
          description="Add a unit or room to start accepting bookings."
          action={<Button onClick={() => setShowUnitModal(true)}><Plus /> Add unit</Button>}
        />
      ) : (
        <div className="space-y-3">
          {floors.map(([floor, floorUnits]) => {
            const isOpen = openFloors[floor] ?? true;
            return (
              <section key={floor} className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left"
                  onClick={() => setOpenFloors(prev => ({ ...prev, [floor]: !isOpen }))}
                >
                  <span className="font-semibold">{floor === "Ground" ? "Ground floor" : `Floor ${floor}`}</span>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    {floorUnits.length} {floorUnits.length === 1 ? "unit" : "units"}
                    <ChevronDown size={18} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </span>
                </button>
                {isOpen && (
                  <div className="grid grid-cols-2 gap-2 border-t border-border bg-canvas/60 p-2 sm:grid-cols-3 md:grid-cols-4 md:gap-3 md:p-3 xl:grid-cols-6">
                    {floorUnits.map(unit => (
                      <UnitCard
                        key={unit._id}
                        unit={unit}
                        property={property}
                        onEdit={(item) => { setEditUnitData(item); setShowUnitModal(true); }}
                        onDelete={() => fetchUnits()}
                        onBook={(item) => { setSelectedUnit(item); setShowBookingModal(true); }}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      <UnitAddEditModal
        property={property}
        open={showUnitModal}
        onClose={() => {
          setShowUnitModal(false);
        }}
        onSave={() => {
          setShowUnitModal(false);
          fetchUnits();
        }}
      />
    </PageContainer>
  );
}
