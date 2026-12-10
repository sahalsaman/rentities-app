"use client";
import { Fragment, useState, useEffect } from "react";
import { SubscriptionInvoiceLines } from "@/components/SubscriptionInvoiceLines";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { ALL, FilterSelect, STATUS_OPTIONS, matches, recordStatus } from "@/components/admin/FilterSelect";

import { statusColorMap } from "@/utils/contants";

const INVOICE_STATUSES = ["Pending", "Paid", "Due", "Overdue", "Carry forwarded", "Cancelled"];

export default function PaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);
  const itemsPerPage = 10;

  const fetchPayments = async () => {
    try { const res = await apiFetch("/api/admin/payments"); const data = await res.json(); setPayments(data || []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const filteredOrgs = payments?.filter((payment: any) =>
    `${payment.businessId?.name || ""} ${payment.plan || ""} ${payment.invoiceNumber || ""}`.toLowerCase().includes(search.toLowerCase()) &&
    matches(statusFilter, payment.status || "Pending")
  );

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage);

  const paginatedOrgs = filteredOrgs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Payments" },
  ];

  if (loading) return <PageSkeleton rows={6} />;

  return (
    <div className="admin-page mb-10">
      <div className="mb-6 flex items-end justify-between"><div><p className="text-sm font-medium text-primary">Revenue</p><h1 className="text-2xl font-bold text-foreground">Subscription invoices</h1><p className="mt-1 text-sm text-muted-foreground">Monthly invoices for every business, property by property. Click a row to see its lines.</p></div><span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">{payments.length} total</span>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Search invoices..."
          className="border px-3 py-2 rounded w-full md:w-1/3"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setCurrentPage(1); }} options={INVOICE_STATUSES} />
      </div>

      {/* Table */}
      {paginatedOrgs.length === 0 ? (
        <p className="admin-empty">No invoices found.</p>
      ) : (
        <div className="admin-table-shell">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left">Business</th><th className="px-4 py-3 text-left">Billed for</th><th className="px-4 py-3 text-left">Amount</th><th className="px-4 py-3 text-left">Method</th><th className="px-4 py-3 text-left">Status</th><th className="px-4 py-3 text-left">Month</th>
              </tr>
            </thead>

            <tbody>
              {paginatedOrgs.map((payment) => (
                <Fragment key={payment._id}>
                <tr className="cursor-pointer border-b hover:bg-canvas transition" onClick={() => setOpenId(openId === payment._id ? null : payment._id)} aria-expanded={openId === payment._id}><td className="px-4 py-3 font-medium">{payment.businessId?.name || "—"}{payment.invoiceNumber ? <span className="block text-xs font-normal text-muted-foreground">{payment.invoiceNumber}</span> : null}</td><td className="px-4 py-3 capitalize">{payment.lines?.length ? `${payment.lines.length} ${payment.lines.length === 1 ? "property" : "properties"}` : payment.plan || "—"}</td><td className="px-4 py-3 font-semibold">₹{Number(payment.total_price || payment.plan_price || 0).toLocaleString("en-IN")}</td><td className="px-4 py-3 capitalize">{payment.paymentMethod || "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColorMap[payment.status ?? ""] || "bg-muted text-foreground"}`}>{payment.status || "Pending"}</span></td><td className="px-4 py-3">{payment.startDate ? new Date(payment.startDate).toLocaleDateString("en-IN") : "—"}</td>
                </tr>
                {openId === payment._id && payment.lines?.length ? (
                  <tr className="border-b bg-canvas"><td colSpan={6} className="px-4 py-3"><div className="max-w-xl"><SubscriptionInvoiceLines lines={payment.lines} total={payment.total_price} currency={payment.currency || "₹"} /></div></td></tr>
                ) : null}
                </Fragment>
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
    </div>
  );
}
