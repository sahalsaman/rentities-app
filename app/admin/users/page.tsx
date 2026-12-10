"use client";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { PageSkeleton } from "@/components/Loader";
import { ALL, FilterSelect, STATUS_OPTIONS, matches, recordStatus } from "@/components/admin/FilterSelect";
import { UserRoles } from "@/utils/contants";

import { Button } from "@/components/ui/button";
import { UserDetailDialog } from "@/components/admin/UserDetailDialog";

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [selected, setSelected] = useState<any | null>(null);
  const itemsPerPage = 10;

  const fetchUsers = async () => {
    try { const res = await apiFetch("/api/admin/user"); const data = await res.json(); setUsers(data || []); } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const filteredOrgs = users?.filter((user: any) =>
    `${user?.firstName || ""} ${user?.lastName || ""} ${user?.phone || ""}`.toLowerCase().includes(search.toLowerCase()) &&
    matches(roleFilter, user?.role) &&
    matches(statusFilter, recordStatus(user))
  );

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage);

  const paginatedOrgs = filteredOrgs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const breadcrumbItems = [
    { label: "Home", href: "/owner" },
    { label: "Users" },
  ];

  if (loading) return <PageSkeleton rows={6} />;

  return (
    <div className="admin-page mb-10">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">People</p><h1 className="text-2xl font-bold text-foreground">Users</h1><p className="mt-1 text-sm text-muted-foreground">Manage owners, managers, and tenants in one place.</p></div>
        <input
          type="text"
          placeholder="Search user..."
          className="w-full sm:w-72"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <FilterSelect label="Role" value={roleFilter} onChange={(v) => { setRoleFilter(v); setCurrentPage(1); }} options={Object.values(UserRoles)} />
        <FilterSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setCurrentPage(1); }} options={STATUS_OPTIONS} />
      </div>

      {/* Table */}
      {paginatedOrgs.length === 0 ? (
        <p className="admin-empty">No users found.</p>
      ) : (
        <div className="admin-table-shell">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Address</th>
                <th className="px-4 py-3 text-left">Role</th>
                <th className="px-4 py-3 text-left">Email</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>

            <tbody>
              {paginatedOrgs.map((user) => (
                <tr key={user._id} className="border-b hover:bg-canvas transition">
                    <td className="px-4 py-3">
                    <p> {user?.firstName || "—"}
                      {" " + user?.lastName || "—"}</p>
                    <p className="text-xs"> {user?.countryCode || "—"}
                      {" " + user?.phone || "—"}</p>
                  </td>
                  <td className="px-4 py-3">{user.address || "—"}</td>
                  <td className="px-4 py-3">{user.role || "—"}</td>
                  <td className="px-4 py-3">{user.email || "—"}</td>

                  <td className="px-4 py-3">
                    {user.deleted ? (
                      <span className="text-danger font-medium">Deleted</span>
                    ) : user.disabled ? (
                      <span className="text-warning font-medium">Disabled</span>
                    ) : (
                      <span className="text-primary font-medium">Active</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <Button size="sm" variant="ink" onClick={() => setSelected(user)}>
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
      <UserDetailDialog user={selected} onClose={() => setSelected(null)} onSaved={(u) => setUsers((list) => list.map((x) => (x._id === u._id ? u : x)))} />
    </div>
  );
}
