"use client";

import React, { useState, useMemo } from "react";
import {
  Search,
  Filter,
  Plus,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { AdminUser } from "@/types/admin";
import { Workspace } from "@/types/workspace";
import ActionButtons from "@/components/ui/ActionButtons";
import SmartAuditPagination from "@/components/ui/SmartAuditPagination";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";

interface AdminTableProps {
  admins: AdminUser[];
  workspaces?: Workspace[];
  isLoading?: boolean;
  onAdd?: () => void;
  onEdit?: (admin: AdminUser) => void;
  onDelete?: (admin: AdminUser) => void;
  onToggleStatus?: (admin: AdminUser) => void;
}

export default function AdminTable({
  admins,
  workspaces,
  isLoading = false,
  onAdd,
  onEdit,
  onDelete,
  onToggleStatus,
}: AdminTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("Semua");
  const [statusFilter, setStatusFilter] = useState<"Semua" | "Aktif" | "Nonaktif">("Semua");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isWorkspaceFilterOpen, setIsWorkspaceFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(7);

  const isFiltered = Boolean(searchQuery.trim() || workspaceFilter !== "Semua" || statusFilter !== "Semua");
  const handleResetFilters = () => {
    setSearchQuery("");
    setWorkspaceFilter("Semua");
    setStatusFilter("Semua");
    setCurrentPage(1);
  };

  const workspaceOptions = useMemo(() => {
    const set = new Set<string>();
    if (workspaces && workspaces.length > 0) {
      workspaces.forEach((w) => {
        if (w.name) set.add(w.name);
      });
    }
    admins.forEach((a) => {
      if (a.workspaceName) set.add(a.workspaceName);
    });
    return Array.from(set);
  }, [admins, workspaces]);

  // Filter Logic
  const filteredAdmins = useMemo(() => {
    return admins.filter((adm) => {
      const matchesSearch =
        adm.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        adm.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        adm.workspaceName.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesWorkspace =
        workspaceFilter === "Semua" ? true : adm.workspaceName === workspaceFilter;

      const matchesStatus =
        statusFilter === "Semua" ? true : adm.status === statusFilter;

      return matchesSearch && matchesWorkspace && matchesStatus;
    });
  }, [admins, searchQuery, workspaceFilter, statusFilter]);

  // Pagination Logic
  const totalPages = Math.ceil(filteredAdmins.length / itemsPerPage) || 1;
  const paginatedAdmins = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAdmins.slice(start, start + itemsPerPage);
  }, [filteredAdmins, currentPage, itemsPerPage]);

  const startIndex = filteredAdmins.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  const endIndex = Math.min(currentPage * itemsPerPage, filteredAdmins.length);

  return (
    <div className="hm-app-card overflow-hidden">
      {/* Toolbar: Search, Filters & Add Admin */}
      <div className="p-3.5 sm:p-4 border-b border-[var(--color-rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full sm:max-w-md">
          <Search className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Cari nama admin atau workspace"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari nama admin atau workspace..."
            className="hm-app-input w-full pl-9 pr-3 font-medium placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Workspace Filter Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsWorkspaceFilterOpen(!isWorkspaceFilterOpen)}
              className={`hm-app-btn hm-app-btn--secondary ${
                workspaceFilter !== "Semua"
                  ? "text-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                  : ""
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span className="max-w-[120px] truncate">{workspaceFilter === "Semua" ? "Workspace" : workspaceFilter}</span>
            </button>

            {isWorkspaceFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsWorkspaceFilterOpen(false)}
                />
                <div className="hm-app-popover absolute right-0 mt-2 w-48 py-1.5 z-20 overflow-hidden max-h-60 overflow-y-auto">
                  {["Semua", ...workspaceOptions].map((ws) => (
                    <button
                      key={ws}
                      type="button"
                      onClick={() => {
                        setWorkspaceFilter(ws);
                        setIsWorkspaceFilterOpen(false);
                        setCurrentPage(1);
                      }}
                      className={`hm-app-row w-full text-left px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                        workspaceFilter === ws
                          ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold"
                          : "text-[var(--color-ink-2)]"
                      }`}
                    >
                      {ws === "Semua" ? "Semua Workspace" : ws}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Status Filter Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`hm-app-btn hm-app-btn--secondary ${
                statusFilter !== "Semua"
                  ? "text-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                  : ""
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>{statusFilter === "Semua" ? "Status" : statusFilter}</span>
            </button>

            {isFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsFilterOpen(false)}
                />
                <div className="hm-app-popover absolute right-0 mt-2 w-40 py-1.5 z-20 overflow-hidden">
                  {(["Semua", "Aktif", "Nonaktif"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => {
                        setStatusFilter(status);
                        setIsFilterOpen(false);
                        setCurrentPage(1);
                      }}
                      className={`hm-app-row w-full text-left px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                        statusFilter === status
                          ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold"
                          : "text-[var(--color-ink-2)]"
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Tambah Admin Button */}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="hm-app-btn hm-app-btn--primary shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Tambah Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="hm-app-table">
          <thead>
            <tr>
              <th className="px-5 py-3">Nama Admin</th>
              <th className="px-5 py-3">Workspace</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3 text-center">Status</th>
              <th className="px-5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {isLoading ? (
              <TableSkeleton rows={itemsPerPage} cols={6} hasThumbnail={false} />
            ) : paginatedAdmins.length === 0 ? (
              <EmptyStateTable
                colSpan={6}
                title={isFiltered ? "Tidak Ada Admin Yang Cocok" : "Belum Ada Admin Terdaftar"}
                description={
                  isFiltered
                    ? "Tidak ada data admin yang sesuai dengan kata kunci atau filter yang dipilih."
                    : "Belum ada admin yang terdaftar pada sistem. Tambahkan admin baru sekarang."
                }
                isFiltered={isFiltered}
                onResetFilters={isFiltered ? handleResetFilters : undefined}
                onAction={onAdd}
                actionLabel="Tambah Admin Baru"
              />
            ) : (
              paginatedAdmins.map((adm) => {
                const isSoftDeleted = adm.status === "Nonaktif";
                const isSuperAdmin = adm.role === "Super Admin";
                return (
                  <tr key={adm.id} className="group">
                    {/* 1. Nama Admin */}
                    <td className={`relative px-5 py-3.5 ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[var(--color-accent)] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                      <span className="font-semibold text-[var(--color-ink)] text-xs sm:text-[13px]">
                        {adm.fullName}
                      </span>
                    </td>

                    {/* 2. Workspace */}
                    <td className={`px-5 py-3.5 ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <div className="font-semibold text-[var(--color-ink)] text-xs leading-tight">
                        {adm.workspaceName}
                      </div>
                    </td>

                    {/* 3. Email */}
                    <td className={`px-5 py-3.5 text-[var(--color-muted)] font-normal text-xs ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      {adm.email}
                    </td>

                    {/* 4. Role */}
                    <td className={`px-5 py-3.5 ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="hm-app-badge hm-app-badge--neutral">
                          {adm.role}
                        </span>
                        {adm.isSystemTeknis && (
                          <span className="hm-app-badge hm-app-badge--neutral">
                            Sistem Teknis
                          </span>
                        )}
                        {adm.isManualSuperAdmin && (
                          <span className="hm-app-badge hm-app-badge--warning">
                            Manual Teknis
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 5. Status */}
                    <td className="px-5 py-3.5 text-center">
                      {adm.status === "Aktif" ? (
                        <span className="hm-app-badge hm-app-badge--success">
                          Aktif
                        </span>
                      ) : (
                        <span className="hm-app-badge hm-app-badge--error">
                          Nonaktif
                        </span>
                      )}
                    </td>

                    {/* 6. Aksi */}
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <ActionButtons
                        onEdit={isSoftDeleted ? undefined : () => onEdit?.(adm)}
                        onDelete={isSoftDeleted || isSuperAdmin ? undefined : () => (onToggleStatus || onDelete)?.(adm)}
                        onRestore={isSoftDeleted && !isSuperAdmin ? () => (onToggleStatus || onDelete)?.(adm) : undefined}
                        editTitle="Edit Admin"
                        deleteTitle="Nonaktifkan Admin"
                        restoreTitle="Aktifkan Kembali Admin"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <SmartAuditPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredAdmins.length}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={setItemsPerPage}
        pageSizeOptions={[7, 14, 21, 35]}
        itemName="admin"
      />
    </div>
  );
}
