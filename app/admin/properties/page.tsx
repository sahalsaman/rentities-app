"use client";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { NewChip } from "@/components/admin/NewChip";
import { useNewItems } from "@/components/admin/useNewItems";
import { ListToolbar } from "@/components/admin/ListToolbar";
import { ALL, FilterSelect, STATUS_OPTIONS, matches, recordStatus } from "@/components/admin/FilterSelect";
import { PropertyType } from "@/utils/contants";

import { Button } from "@/components/ui/button";
import { PropertyEditDialog } from "@/components/admin/PropertyEditDialog";

export default function PropertiesPage() {
  const [properties, setProperties] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [planFilter, setPlanFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [selected, setSelected] = useState<any | null>(null);
  const [pricing, setPricing] = useState<any[]>([]);
  useEffect(() => { apiFetch("/api/admin/pricing").then((r) => r.json()).then((d) => setPricing(d?.prices || [])).catch(() => {}); }, []);
  const itemsPerPage = 10;

  const isNew = useNewItems("properties", properties);

  const fetchProperties = async () => {
    try { const res = await apiFetch("/api/property"); const data = await res.json(); setProperties(data || []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  const planOf = (pro: any) =>
    pro.subscriptionUnitPrice != null ? "special" : ((pricing.find((p) => p.propertyType === pro.category && pro.subscriptionPlanId && p.planId === pro.subscriptionPlanId) ||
        pricing.find((p) => p.propertyType === pro.category))?.unitPrice || 0) > 0 ? "paid" : "free";
  const filteredOrgs = properties?.filter((pro: any) =>
    pro.name?.toLowerCase().includes(search.toLowerCase()) &&
    matches(typeFilter, pro.category) &&
    (planFilter === ALL || planOf(pro) === planFilter) &&
    matches(statusFilter, recordStatus(pro))
  );

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage);

  const paginatedOrgs = filteredOrgs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Properties" },
  ];

  if (loading) return <PageSkeleton rows={6} />;

  return (
    <div className="admin-page mb-10">
      <ListToolbar
        title="Properties"
        count={properties.length}
        search={search}
        onSearch={(v) => { setSearch(v); setCurrentPage(1); }}
        searchPlaceholder="Search properties..."
      >
          <FilterSelect label="Type" value={typeFilter} onChange={(v) => { setTypeFilter(v); setCurrentPage(1); }} options={Object.values(PropertyType)} />
          <FilterSelect label="Plan" value={planFilter} onChange={(v) => { setPlanFilter(v); setCurrentPage(1); }} options={[{ value: "paid", label: "Plan price" }, { value: "special", label: "Special price" }, { value: "free", label: "Free type" }]} />
          <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setCurrentPage(1); }} options={STATUS_OPTIONS} />
      </ListToolbar>

      {/* Table */}
      {paginatedOrgs.length === 0 ? (
        <p className="admin-empty">No properties found.</p>
      ) : (
        <div className="admin-table-shell">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left">No.</th>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Business</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>

            <tbody>
              {paginatedOrgs.map((pro, index) => (
                <tr key={pro._id} className="border-b hover:bg-canvas transition">
                  <td className="px-4 py-3 text-muted-foreground">{(currentPage - 1) * itemsPerPage + index + 1}</td>
                  <td className="px-4 py-3">
                    <p>{pro.name}<NewChip show={isNew(pro)} /></p>
                    <p className="text-xs">{pro?.address}</p>
                  </td>
                  <td className="px-4 py-3">{pro.category || "—"}{pro.subscriptionUnitPrice != null ? <span className="block text-xs text-muted-foreground">Special price ₹{pro.subscriptionUnitPrice}/unit</span> : null}</td>
                  <td className="px-4 py-3">{pro.businessId?.name || "—"}</td>

                  <td className="px-4 py-3">
                    {pro.deleted ? (
                      <span className="text-danger font-medium">Deleted</span>
                    ) : pro.disabled ? (
                      <span className="text-warning font-medium">Disabled</span>
                    ) : (
                      <span className="text-primary font-medium">Active</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <Button size="sm" variant="ink" onClick={() => setSelected(pro)}>
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-5">
          <button
            className="px-3 py-2 bg-muted rounded disabled:opacity-40"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => p - 1)}
          >
            Previous
          </button>

          <span className="font-medium">
            Page {currentPage} of {totalPages}
          </span>

          <button
            className="px-3 py-2 bg-muted rounded disabled:opacity-40"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
      <PropertyEditDialog
        property={selected}
        planPrice={
          pricing.find((p) => p.propertyType === selected?.category && selected?.subscriptionPlanId && p.planId === selected.subscriptionPlanId) ||
          pricing.find((p) => p.propertyType === selected?.category)
        }
        onClose={() => setSelected(null)}
        onSaved={(p) => setProperties((list) => list.map((x) => (x._id === p._id ? p : x)))}
      />
    </div>
  );
}
