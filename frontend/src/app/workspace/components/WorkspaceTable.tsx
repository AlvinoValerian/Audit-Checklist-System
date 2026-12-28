"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  Filter,
  Plus,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ExternalLink,
  Building2,
} from "lucide-react";
import { Workspace } from "@/types/workspace";
import ActionButtons from "@/components/ui/ActionButtons";
import { AuthService, TenantQuotaSnapshot } from "@/lib/auth";
import SmartAuditPagination from "@/components/ui/SmartAuditPagination";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";

interface WorkspaceTableProps {
  workspaces: Workspace[];
  isLoading?: boolean;
  isWorkspaceLimitReached?: boolean;
  quota?: TenantQuotaSnapshot | null;
  onAdd?: () => void;
  onDetail?: (workspace: Workspace) => void;
  onEdit?: (workspace: Workspace) => void;
  onDelete?: (workspace: Workspace) => void;
}

export default function WorkspaceTable({
  workspaces,
  isLoading = false,
  isWorkspaceLimitReached = false,
  quota = null,
  onAdd,
  onDetail,
  onEdit,
  onDelete,
}: WorkspaceTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"Semua" | "Aktif" | "Nonaktif">("Semua");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(7);

  const isFiltered = Boolean(searchQuery.trim() || statusFilter !== "Semua");
  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("Semua");
    setCurrentPage(1);
  };

  // Filter Logic
  const filteredWorkspaces = useMemo(() => {
    return workspaces.filter((ws) => {
      const matchesSearch =
        ws.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (ws.companyName && ws.companyName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        ws.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        statusFilter === "Semua" ? true : ws.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [workspaces, searchQuery, statusFilter]);

  // Pagination Logic
  const totalPages = Math.ceil(filteredWorkspaces.length / itemsPerPage) || 1;
  const paginatedWorkspaces = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredWorkspaces.slice(start, start + itemsPerPage);
  }, [filteredWorkspaces, currentPage, itemsPerPage]);

  const startIndex = filteredWorkspaces.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  const endIndex = Math.min(currentPage * itemsPerPage, filteredWorkspaces.length);

  return (
    <div className="hm-app-card overflow-hidden">
      {/* Toolbar: Search, Filter & Add Workspace */}
      <div className="p-4 sm:p-5 border-b border-[var(--color-rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full sm:max-w-md">
          <Search className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Cari workspace atau perusahaan"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari workspace atau perusahaan..."
            className="hm-app-input w-full pl-9 pr-4 font-medium placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Filter Dropdown */}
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
              <span>{statusFilter === "Semua" ? "Filter" : statusFilter}</span>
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

          {/* Tambah Workspace Button */}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              disabled={isWorkspaceLimitReached}
              title={
                quota && !quota.unlimited && quota.maxWorkspaces !== null
                  ? isWorkspaceLimitReached
                    ? `Kuota workspace paket ${quota.planName} penuh (${quota.activeWorkspaces}/${quota.maxWorkspaces} aktif)`
                    : `Terpakai ${quota.activeWorkspaces}/${quota.maxWorkspaces} workspace aktif (${quota.planName})`
                  : isWorkspaceLimitReached
                  ? "Kuota workspace aktif sudah penuh"
                  : undefined
              }
              className="hm-app-btn hm-app-btn--primary shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Tambah Workspace</span>
              {quota && !quota.unlimited && quota.maxWorkspaces !== null && (
                <span
                  className={`hm-app-num ml-0.5 px-1.5 py-0.5 rounded text-[11px] font-semibold leading-none ${
                    isWorkspaceLimitReached
                      ? "bg-[var(--color-paper-2)] text-[var(--color-muted)]"
                      : "bg-white/15 text-[var(--color-board-type)]"
                  }`}
                >
                  {quota.activeWorkspaces}/{quota.maxWorkspaces}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="hm-app-table">
          <thead>
            <tr>
              <th className="px-5 py-3">Workspace</th>
              <th className="px-5 py-3">Total Toko</th>
              <th className="px-5 py-3 text-center">Deskripsi Operasional</th>
              <th className="px-5 py-3 text-center">Status</th>
              <th className="px-5 py-3">Tanggal Dibuat</th>
              <th className="px-5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {isLoading ? (
              <TableSkeleton rows={itemsPerPage} cols={6} hasThumbnail={true} />
            ) : paginatedWorkspaces.length === 0 ? (
              <EmptyStateTable
                colSpan={6}
                icon={<Building2 className="w-6 h-6 text-[var(--color-muted)] stroke-[1.8]" />}
                title={isFiltered ? "Tidak Ada Workspace Yang Cocok" : "Belum Ada Workspace Terdaftar"}
                description={
                  isFiltered
                    ? "Tidak ada data workspace yang sesuai dengan pencarian atau filter status yang dipilih."
                    : "Belum ada workspace perusahaan yang dibuat. Buat workspace baru sekarang."
                }
                isFiltered={isFiltered}
                onResetFilters={isFiltered ? handleResetFilters : undefined}
                onAction={isWorkspaceLimitReached ? undefined : onAdd}
                actionLabel="Buat Workspace Baru"
              />
            ) : (
              paginatedWorkspaces.map((ws) => {
                const isSoftDeleted = ws.status === "Nonaktif";
                return (
                  <tr key={ws.id} className="group">
                    {/* 1. Workspace */}
                    <td className={`relative px-5 py-3.5 ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[var(--color-accent)] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-[var(--radius-input)] bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isSoftDeleted ? (
                              <span
                                className="font-semibold text-[var(--color-muted)] text-xs sm:text-[13px] inline-flex items-center gap-1.5 cursor-not-allowed select-none"
                                title="Workspace ini dinonaktifkan - Sistem operasional diberhentikan"
                              >
                                <span className="line-through">{ws.name}</span>
                                <span className="hm-app-badge hm-app-badge--neutral">
                                  Nonaktif
                                </span>
                              </span>
                            ) : (
                              <Link
                                href={`/dashboard-monitoring?workspaceId=${ws.id}`}
                                onClick={() => {
                                  AuthService.setActiveWorkspace({
                                    id: ws.id,
                                    name: ws.name,
                                    companyName: ws.companyName || ws.name,
                                  });
                                }}
                                className="font-semibold text-[var(--color-ink)] text-xs sm:text-[13px] hover:text-[var(--color-accent)] transition-colors inline-flex items-center gap-1.5 group/link cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 rounded"
                                title={`Klik untuk masuk ke dashboard monitoring ${ws.name}`}
                              >
                                <span className="group-hover/link:underline">{ws.name}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-[var(--color-accent-mid)] opacity-75 group-hover/link:opacity-100 group-hover/link:translate-x-0.5 transition-transform shrink-0" />
                              </Link>
                            )}
                          </div>
                          {ws.companyName && (
                            <div className="text-xs text-[var(--color-muted)] mt-0.5 truncate">
                              {ws.companyName}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* 2. Total Toko */}
                    <td className={`px-5 py-3.5 ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <span className="hm-app-badge hm-app-badge--neutral hm-app-num">
                        {ws.storeCount} Toko
                      </span>
                    </td>

                    {/* 3. Deskripsi Operasional */}
                    <td className={`px-5 py-3.5 max-w-sm ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      <p
                        className="text-[var(--color-muted)] font-normal text-xs line-clamp-2 leading-relaxed"
                        title={ws.description}
                      >
                        {ws.description || "-"}
                      </p>
                    </td>

                    {/* 4. Status */}
                    <td className="px-5 py-3.5 text-center">
                      {ws.status === "Aktif" ? (
                        <span className="hm-app-badge hm-app-badge--success">
                          Aktif
                        </span>
                      ) : (
                        <span className="hm-app-badge hm-app-badge--error">
                          Nonaktif
                        </span>
                      )}
                    </td>

                    {/* 5. Tanggal Dibuat */}
                    <td className={`hm-app-num px-5 py-3.5 text-[var(--color-muted)] font-normal text-xs whitespace-nowrap ${isSoftDeleted ? "opacity-45 grayscale" : ""}`}>
                      {ws.createdAt}
                    </td>

                    {/* 6. Aksi */}
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <ActionButtons
                        alignRestoreWithDelete={false}
                        onView={() => onDetail?.(ws)}
                        onEdit={isSoftDeleted ? undefined : () => onEdit?.(ws)}
                        onDelete={isSoftDeleted ? undefined : () => onDelete?.(ws)}
                        onRestore={isSoftDeleted ? () => onDelete?.(ws) : undefined}
                        viewTitle="Lihat Detail & Masuk Workspace"
                        editTitle="Edit Workspace"
                        deleteTitle="Nonaktifkan Workspace"
                        restoreTitle="Aktifkan Kembali Workspace"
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
        totalItems={filteredWorkspaces.length}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={setItemsPerPage}
        pageSizeOptions={[7, 14, 21, 35]}
        itemName="workspace"
      />
    </div>
  );
}
