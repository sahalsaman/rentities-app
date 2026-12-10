"use client";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { ALL, FilterSelect, STATUS_OPTIONS, matches, recordStatus } from "@/components/admin/FilterSelect";
import { SubscritptionStatus } from "@/utils/contants";

import { Button } from "@/components/ui/button";
import { BusinessEditDialog } from "@/components/admin/BusinessEditDialog";
import { statusColorMap } from "@/utils/contants";

export default function BusinesssPage() {
  const [businesss, setBusinesss] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [planFilter, setPlanFilter] = useState(ALL);
  const [selected, setSelected] = useState<any | null>(null);
  const itemsPerPage = 10;

  const fetchBusinesss = async () => {
    try { const res = await apiFetch("/api/business"); const data = await res.json(); setBusinesss(data || []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchBusinesss();
  }, []);

  const filteredOrgs = businesss?.filter((org: any) =>
    org.name?.toLowerCase().includes(search.toLowerCase()) &&
    matches(statusFilter, recordStatus(org)) &&
    (planFilter === ALL || (planFilter === "none" ? !org.subscription : matches(planFilter, org.subscription?.status)))
  );

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage);

  const paginatedOrgs = filteredOrgs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Businesss" },
  ];

  if (loading) return <PageSkeleton rows={6} />;

  return (
    <div className="admin-page mb-10">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-primary">Platform directory</p><h1 className="text-2xl font-bold text-foreground">Businesses</h1><p className="mt-1 text-sm text-muted-foreground">Review every workspace on your platform.</p></div><span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">{businesss.length} total</span>
        <input
          type="text"
          placeholder="Search business..."
          className="w-full sm:w-72"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setCurrentPage(1); }} options={STATUS_OPTIONS} />
        <FilterSelect label="Plan" value={planFilter} onChange={(v) => { setPlanFilter(v); setCurrentPage(1); }} options={[...Object.values(SubscritptionStatus).map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) })), { value: "none", label: "No plan" }]} />
      </div>

      {/* Table */}
      {paginatedOrgs.length === 0 ? (
        <p className="admin-empty">No businesss found.</p>
      ) : (
        <div className="admin-table-shell">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Owner</th>
                <th className="px-4 py-3 text-left">Plan & status</th>
                <th className="px-4 py-3 text-left">Bookings & Balance</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>

            <tbody>
              {paginatedOrgs.map((org) => (
                <tr key={org._id} className="border-b hover:bg-canvas transition">
                  <td className="px-4 py-3">
                    <p>{org.name}</p>
                    <p className="text-xs">{org.address || "—"}</p>
                  </td>

                  <td className="px-4 py-3">
                    <p> {org.owner?.firstName || "—"}
                      {" " + org.owner?.lastName || "—"}</p>
                    <p className="text-xs"> {org.owner?.countryCode || "—"}
                      {" " + org.owner?.phone || "—"}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="capitalize">{org.subscription?.plan || "No plan"}</p>
                    <div>  <span className={`px-2 py-1 rounded-md text-xs font-medium ${statusColorMap[org.subscription?.status ?? ""] || "bg-muted text-foreground"
                      }`}>
                      {org.subscription?.status}
                    </span>
                    </div>
                  </td>
                  <td className="px-4 py-3"></td>

                  <td className="px-4 py-3">
                    {org.deleted ? (
                      <span className="text-danger font-medium">Deleted</span>
                    ) : org.disabled ? (
                      <span className="text-warning font-medium">Disabled</span>
                    ) : (
                      <span className="text-primary font-medium">Active</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <Button size="sm" variant="ink" onClick={() => setSelected(org)}>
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
      <BusinessEditDialog
        business={selected}
        onClose={() => setSelected(null)}
        onSaved={(b) => setBusinesss((list) => list.map((x) => (x._id === b._id ? b : x)))}
      />
    </div>
  );
}
