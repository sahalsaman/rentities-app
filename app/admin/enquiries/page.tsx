"use client";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { Button } from "@/components/ui/button";
import LeadForm from "../leads/LeadForm";
import { ALL, FilterSelect, matches } from "@/components/admin/FilterSelect";
import { LeadStatus } from "@/utils/contants";

export default function EnquiryPage() {
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [editData, setEditData] = useState<any>(null);
  const size = 10;

  const fetchEnquiries = async () => {
    try { const res = await apiFetch("/api/enquiry"); const data = await res.json(); setEnquiries(Array?.isArray(data) ? data : []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchEnquiries();
  }, []);

  const filtered = enquiries.filter((e: any) =>
    `${e?.name || ""} ${e?.phone || ""}`.toLowerCase().includes(search.toLowerCase()) &&
    (statusFilter === ALL ? true : statusFilter === "none" ? !e?.status : matches(statusFilter, e?.status))
  );

  const totalPages = Math.ceil(filtered.length / size);
  const paginated = filtered.slice((page - 1) * size, page * size);

  if (loading) return <PageSkeleton rows={6} />;
  return (
    <div className="admin-page mb-10">
      <div className="mb-6 flex items-end justify-between"><div><p className="text-sm font-medium text-primary">Inbox</p><h1 className="text-2xl font-bold text-foreground">Enquiries</h1><p className="mt-1 text-sm text-muted-foreground">Follow up on messages sent from the public site.</p></div><span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">{enquiries.length} total</span>
      </div>

      {/* Search */}
      <input
        className="border px-3 py-2 rounded mb-4 w-full md:w-1/3"
        placeholder="Search enquiries..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={[...Object.values(LeadStatus), { value: "none", label: "No status" }]} />
      </div>

      {/* Table */}
      <div className="admin-table-shell">
        <table className="min-w-full border border-border rounded-lg">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-left">Message</th>
              <th className="px-4 py-3 text-left">Actions</th>
            </tr>
          </thead>

          <tbody>
            {paginated.map((e:any) => (
              <tr key={e._id} className="border-b hover:bg-canvas">
                    <td className="px-4 py-3">
                    <p> {e?.name || "—"}</p>
                    <p className="text-xs"> {e?.countryCode || ""}
                      {" " + e?.phone || "—"}</p>
                  </td>
                <td className="px-4 py-3">{e.email || "—"}</td>
                <td className="px-4 py-3">{e.status}</td>
                <td className="px-4 py-3">{e.message}</td>
                <td className="px-4 py-3">
                  <Button size="sm" variant="ink" onClick={() => setEditData(e)}>
                    View
                  </Button>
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
      )}
      <LeadForm open={!!editData} onClose={() => setEditData(null)} editData={editData} refresh={fetchEnquiries} />
    </div>
  );
}
