"use client";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { ALL, FilterSelect, matches } from "@/components/admin/FilterSelect";
import { LeadStatus } from "@/utils/contants";
import { Button } from "@/components/ui/button";
import LeadForm from "./LeadForm";

export default function LeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [editData, setEditData] = useState(null);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const size = 10;

  const fetchLeads = async () => {
    try { const res = await apiFetch("/api/admin/lead"); const data = await res.json(); setLeads(Array.isArray(data) ? data : []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const filtered = leads.filter((l: any) =>
    `${l?.name || ""} ${l?.phone || ""}`.toLowerCase().includes(search.toLowerCase()) &&
    (statusFilter === ALL ? true : statusFilter === "none" ? !l?.status : matches(statusFilter, l?.status))
  );

  const totalPages = Math.ceil(filtered.length / size);
  const paginated = filtered.slice((page - 1) * size, page * size);

  if (loading) return <PageSkeleton rows={6} />;
  return (
    <div className="admin-page mb-10">
      <div className="mb-6 flex items-end justify-between"><div><p className="text-sm font-medium text-primary">Pipeline</p><h1 className="text-2xl font-bold text-foreground">Leads</h1><p className="mt-1 text-sm text-muted-foreground">Capture, qualify, and keep prospect conversations moving.</p></div><span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">{leads.length} total</span>
      </div>

   <div className="flex justify-between mb-4">
       {/* Search */}
      <input
        className="border px-3 py-2 rounded mb-4 w-full md:w-1/3"
        placeholder="Search leads..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
      />
         <Button
          onClick={() => {
            setEditData(null);
            setOpen(true);
          }}
        >
          + Add Lead
        </Button>
   </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={[...Object.values(LeadStatus), { value: "none", label: "No status" }]} />
      </div>

      {/* Table */}
      <div className="admin-table-shell">
        <table className="min-w-full border border-border rounded-lg">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Lead From</th>
              <th className="px-4 py-3">Assign</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Label</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>

          <tbody>
            {paginated.map((l) => (
              <tr key={l._id} className="border-b hover:bg-canvas">
                     <td className="px-4 py-3">
                    <p> {l?.name || "—"}</p>
                    <p className="text-xs"> {l?.countryCode || "—"}
                      {" " + l?.phone || "—"}</p>
                  </td>
                <td className="px-4 py-3">{l.lead_from || "—"}</td>
                <td className="px-4 py-3">{l.assign || "—"}</td>
                <td className="px-4 py-3">{l.status || "—"}</td>
                <td className="px-4 py-3">{l.label || "—"}</td>
                <td className="px-4 py-3">
                  <button className="px-3 py-1 bg-black text-white rounded text-sm" onClick={() => {
                    setEditData(l);
                    setOpen(true);
                  }}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>

        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-between mt-5">
          <button
            className="px-3 py-2 bg-muted rounded disabled:opacity-40"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>

          <span>Page {page} of {totalPages}</span>

          <button
            className="px-3 py-2 bg-muted rounded disabled:opacity-40"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}  {/* Form Modal */}
      <LeadForm
        open={open}
        onClose={() => setOpen(false)}
        editData={editData}
        refresh={fetchLeads}
      />
    </div>
  );
}
