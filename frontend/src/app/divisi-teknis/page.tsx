"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/components/layout/DashboardLayout";
import FernlyBentoDashboard, {
  BentoKpiItem,
  BentoPillBarItem,
  getBentoInitials,
} from "@/components/bento/FernlyBentoDashboard";
import {
  Wrench,
  Plus,
  Search,
  Building2,
  Cpu,
  Phone,
  Zap,
  Brain,
  CreditCard,
  Settings,
  ExternalLink,
} from "lucide-react";
import { TeknisUser, TeknisStats as ITeknisStats } from "@/types/teknis";
import { Workspace } from "@/types/workspace";
import { TeknisService } from "@/services/teknis.service";
import { WorkspaceService } from "@/services/workspace.service";
import ActionButtons from "@/components/ui/ActionButtons";
import SmartAuditPagination from "@/components/ui/SmartAuditPagination";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";
import CreateTeknisModal from "./components/CreateTeknisModal";
import EditTeknisModal from "./components/EditTeknisModal";
import DetailTeknisModal from "./components/DetailTeknisModal";
import SoftDeleteTeknisModal from "./components/SoftDeleteTeknisModal";
import RestoreTeknisModal from "./components/RestoreTeknisModal";
import { toast } from "sonner";

export default function DivisiTeknisPage() {
  const router = useRouter();
  const [users, setUsers] = useState<TeknisUser[]>([]);
  const [stats, setStats] = useState<ITeknisStats>(TeknisService.getStats([]));
  const [isLoading, setIsLoading] = useState(true);

  // Workspace Switcher State
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId] = useState<string>("all");

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"Semua" | "Aktif" | "Nonaktif">("Semua");
  const [specializationFilter, setSpecializationFilter] = useState<string>("Semua");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(7);

  const isFiltered = Boolean(searchQuery.trim() || statusFilter !== "Semua" || specializationFilter !== "Semua");
  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("Semua");
    setSpecializationFilter("Semua");
    setCurrentPage(1);
  };

  // Modals State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  const [selectedUserToEdit, setSelectedUserToEdit] = useState<TeknisUser | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  const [selectedUserToView, setSelectedUserToView] = useState<TeknisUser | null>(null);

  const [selectedUserToDelete, setSelectedUserToDelete] = useState<TeknisUser | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  const [selectedUserToRestore, setSelectedUserToRestore] = useState<TeknisUser | null>(null);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [isSubmittingRestore, setIsSubmittingRestore] = useState(false);

  // Fetch Data Callback
  const loadData = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const data = await TeknisService.fetchAll(selectedWorkspaceId);
      setUsers(data);
      setStats(TeknisService.getStats(data));
    } catch (err) {
      console.warn("Gagal memuat data teknis:", err);
      const cached = TeknisService.getCache();
      setUsers(cached);
      setStats(TeknisService.getStats(cached));
    } finally {
      setIsLoading(false);
    }
  }, [selectedWorkspaceId]);

  // Initial Load
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const wsList = await WorkspaceService.fetchAll();
        if (active) setWorkspaces(wsList);
      } catch (e) {
        console.warn("Gagal memuat workspaces:", e);
      }

      if (active) {
        await loadData(false);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [loadData]);

  // Handle Create User Teknis
  const handleCreateTeknis = async (
    data: Omit<TeknisUser, "id" | "rawId" | "createdAt"> & { password?: string }
  ) => {
    setIsSubmittingCreate(true);
    try {
      await TeknisService.createAsync(data);
      toast.success(`User teknis "${data.fullName}" berhasil ditambahkan!`);
      await loadData(false);
      setIsCreateOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menambahkan user teknis.";
      toast.error(msg);
      throw err;
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  // Handle Edit User Teknis
  const handleEditTeknis = async (
    id: string,
    data: Partial<TeknisUser> & { password?: string }
  ) => {
    setIsSubmittingEdit(true);
    try {
      await TeknisService.updateAsync(id, data);
      toast.success(`Data user teknis berhasil diperbarui!`);
      await loadData(false);
      setIsEditOpen(false);
      setSelectedUserToEdit(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui user teknis.";
      toast.error(msg);
      throw err;
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Handle Soft Delete
  const handleConfirmDelete = async () => {
    if (!selectedUserToDelete) return;
    setIsSubmittingDelete(true);
    try {
      await TeknisService.deleteAsync(selectedUserToDelete.id);
      toast.success(`User teknis "${selectedUserToDelete.fullName}" berhasil dinonaktifkan.`);
      await loadData(false);
      setIsDeleteOpen(false);
      setSelectedUserToDelete(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menonaktifkan user teknis.";
      toast.error(msg);
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  // Handle Restore
  const handleConfirmRestore = async () => {
    if (!selectedUserToRestore) return;
    setIsSubmittingRestore(true);
    try {
      await TeknisService.restoreAsync(selectedUserToRestore.id);
      toast.success(`User teknis "${selectedUserToRestore.fullName}" berhasil diaktifkan kembali.`);
      await loadData(false);
      setIsRestoreOpen(false);
      setSelectedUserToRestore(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengaktifkan kembali user teknis.";
      toast.error(msg);
    } finally {
      setIsSubmittingRestore(false);
    }
  };

  // Filtered List
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // 1. Status Filter
      if (statusFilter !== "Semua" && u.status !== statusFilter) {
        return false;
      }

      // 2. Specialization Filter
      if (specializationFilter !== "Semua" && u.specialization !== specializationFilter) {
        return false;
      }

      // 3. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = u.fullName.toLowerCase().includes(q);
        const matchEmail = u.email.toLowerCase().includes(q);
        const matchPhone = (u.phone || "").toLowerCase().includes(q);
        const matchSpec = u.specialization.toLowerCase().includes(q);
        const matchWs = (u.workspaceName || "").toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchPhone && !matchSpec && !matchWs) {
          return false;
        }
      }

      return true;
    });
  }, [users, statusFilter, specializationFilter, searchQuery]);

  // Unique Specializations for filter dropdown
  const uniqueSpecializations = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.specialization) set.add(u.specialization);
    });
    return Array.from(set);
  }, [users]);

  // Pagination Logic
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredUsers.slice(start, start + itemsPerPage);
  }, [filteredUsers, currentPage, itemsPerPage]);

  const handleScrollToTable = () => {
    const el = document.getElementById("teknis-table-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Data Bento Dashboard khusus Divisi Teknis
  const teknisKpis: BentoKpiItem[] = useMemo(
    () => [
      {
        id: "teknis-total",
        title: "Total Personil Teknis",
        value: stats.total,
        badge: `${uniqueSpecializations.length} Bidang`,
        subtitle: "Lingkungan sandbox terisolasi",
        variant: "hero",
        onClick: handleScrollToTable,
        actionTitle: "Lihat daftar personil teknis",
      },
      {
        id: "teknis-active",
        title: "Personil Aktif",
        value: stats.active,
        badge: `${stats.activePercentage}%`,
        badgeTone: "emerald",
        subtitle: "Siap operasional sistem",
        onClick: () => {
          setStatusFilter("Aktif");
          setCurrentPage(1);
          handleScrollToTable();
        },
        actionTitle: "Filter personil aktif",
      },
      {
        id: "teknis-workspaces",
        title: "Workspace Sistem",
        value: workspaces.length,
        badge: "Multi-Tenant",
        badgeTone: "neutral",
        subtitle: "Unit kerja terpantau",
        onClick: () => router.push("/workspace"),
        actionTitle: "Lihat daftar workspace",
      },
      {
        id: "teknis-inactive",
        title: "Personil Nonaktif",
        value: stats.inactive,
        subtitle:
          stats.inactive > 0 ? "Arsip / dinonaktifkan" : "Semua personil aktif",
        onClick: () => {
          setStatusFilter("Nonaktif");
          setCurrentPage(1);
          handleScrollToTable();
        },
        actionTitle: "Filter personil nonaktif",
      },
    ],
    [stats, uniqueSpecializations.length, workspaces.length, router]
  );

  const teknisAnalyticsBars: BentoPillBarItem[] = useMemo(() => {
    const maxSlots = 7;
    const specCounts = new Map<string, number>();
    users.forEach((u) => {
      const key = u.specialization || "IT Support";
      specCounts.set(key, (specCounts.get(key) || 0) + 1);
    });

    const entries = Array.from(specCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxSlots);
    const maxCount = Math.max(1, ...entries.map(([, c]) => c));

    const bars: BentoPillBarItem[] = entries.map(([spec, count], idx) => {
      const ratio = count / maxCount;
      const heightPct = Math.max(38, Math.round(36 + ratio * 60));
      const shortLabel =
        spec.trim().split(/\s+/)[0]?.slice(0, 4).toUpperCase() || `S${idx + 1}`;
      const trimmedSpec = spec.length > 13 ? `${spec.slice(0, 13)}…` : spec;

      return {
        id: `spec-${spec}`,
        shortLabel,
        fullLabel: spec,
        valueLabel: `${trimmedSpec} · ${count} Org`,
        heightPct,
        variant: idx === 0 || ratio >= 0.75 ? "dark" : "mid",
        onClick: () => {
          setSpecializationFilter(spec);
          setCurrentPage(1);
          handleScrollToTable();
        },
      };
    });

    const placeholderHeights = [46, 62, 54, 70, 48, 58, 64];
    while (bars.length < maxSlots) {
      const slotIdx = bars.length;
      bars.push({
        id: `spec-slot-${slotIdx}`,
        shortLabel: `B${slotIdx + 1}`,
        fullLabel: "Slot Bidang",
        valueLabel: "Belum ada personil",
        heightPct: placeholderHeights[slotIdx % placeholderHeights.length],
        variant: "hatched",
      });
    }

    return bars;
  }, [users]);

  return (
    <DashboardLayout contentClassName="flex-1 overflow-y-auto bg-[#f4f6f6] p-3 sm:p-4 lg:p-5 w-full">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* 1. Reusable Fernly Bento Dashboard untuk Role Divisi Teknis */}
        <FernlyBentoDashboard
          title="Dashboard Divisi Teknis"
          subtitle="Manajemen personil IT & teknis, kontrol AI Knowledge, rekap pembayaran, serta sandbox infrastruktur Audit Pro."
          isLoading={isLoading}
          primaryAction={{
            label: "Tambah Personil",
            icon: <Plus className="w-4 h-4 stroke-[2.2]" />,
            onClick: () => setIsCreateOpen(true),
          }}
          secondaryAction={{
            label: "Sandbox SparkPay",
            icon: <Zap className="w-4 h-4 text-[#0c3a48]" />,
            onClick: () => router.push("/pengaturan?tab=sparkpay"),
          }}
          kpis={teknisKpis}
          analyticsTitle="Distribusi Spesialisasi Teknis"
          analyticsSubtitle="Klik batang bidang untuk menyaring tabel personil"
          analyticsBadge={`${stats.total} Personil`}
          analyticsBars={teknisAnalyticsBars}
          spotlight={{
            title: "Sandbox Internal",
            statusBadge: "Terisolasi",
            statusTone: "sky",
            headline: "SparkPay Snap.js",
            description:
              "Semua personil teknis terhubung dalam ruang kerja pengujian mandiri tanpa memengaruhi data tenant umum.",
            metaText: "Simulasi webhook & verifikasi langganan tersedia",
            ctaLabel: "Buka Sandbox SparkPay",
            ctaIcon: <Zap className="w-4 h-4 text-teal-200" />,
            onCtaClick: () => router.push("/pengaturan?tab=sparkpay"),
          }}
          quickList={{
            title: "Modul Sistem",
            actionLabel: "Pengaturan",
            onActionClick: () => router.push("/pengaturan"),
            emptyText: "Tidak ada modul tersedia.",
            items: [
              {
                id: "mod-rekap",
                title: "Rekap Pembayaran & ACC Demo",
                subtitle: "Verifikasi langganan & pengajuan demo user",
                icon: <CreditCard className="w-4 h-4" />,
                actionIcon: <ExternalLink className="w-3.5 h-3.5" />,
                actionTitle: "Buka Rekap Pembayaran",
                onItemClick: () => router.push("/rekap-pembayaran"),
                onActionClick: () => router.push("/rekap-pembayaran"),
              },
              {
                id: "mod-ai",
                title: "Aturan & Pengetahuan AI",
                subtitle: "Kelola prompt & knowledge base Tanya AI",
                icon: <Brain className="w-4 h-4" />,
                actionIcon: <ExternalLink className="w-3.5 h-3.5" />,
                actionTitle: "Buka AI Knowledge",
                onItemClick: () => router.push("/ai-knowledge"),
                onActionClick: () => router.push("/ai-knowledge"),
              },
              {
                id: "mod-settings",
                title: "Konfigurasi & Pengaturan",
                subtitle: "Pengaturan SparkPay, webhook & sistem",
                icon: <Settings className="w-4 h-4" />,
                actionIcon: <ExternalLink className="w-3.5 h-3.5" />,
                actionTitle: "Buka Pengaturan",
                onItemClick: () => router.push("/pengaturan"),
                onActionClick: () => router.push("/pengaturan"),
              },
              {
                id: "mod-workspace",
                title: "Monitoring Workspace",
                subtitle: `${workspaces.length} workspace terdata pada sistem`,
                icon: <Building2 className="w-4 h-4" />,
                actionIcon: <ExternalLink className="w-3.5 h-3.5" />,
                actionTitle: "Buka Workspaces",
                onItemClick: () => router.push("/workspace"),
                onActionClick: () => router.push("/workspace"),
              },
            ],
          }}
          people={{
            title: "Tim Divisi Teknis",
            actionLabel: "Tambah",
            onActionClick: () => setIsCreateOpen(true),
            emptyTitle: "Belum ada personil Divisi Teknis",
            emptyDescription:
              "Tambahkan personil IT & teknis untuk mengelola konfigurasi sistem.",
            items: users.slice(0, 4).map((u) => ({
              id: u.id,
              name: u.fullName,
              initials: getBentoInitials(u.fullName, "TK"),
              prefixText: "Bidang",
              highlightText: u.specialization || "IT Support",
              statusLabel: u.status,
              statusTone: u.status === "Aktif" ? "emerald" : "rose",
              onClick: () => setSelectedUserToView(u),
            })),
          }}
          gauge={{
            title: "Kesiapan Personil",
            detailText: `${stats.active}/${stats.total} personil aktif`,
            percentage: stats.activePercentage,
            centerLabel: "Personil Siaga",
            legends: ["Aktif", "Terdaftar", "Nonaktif"],
          }}
          darkClock={{
            title: "Kontrol Sistem (WIB)",
            roleBadge: "Divisi Teknis",
            roleBadgeIcon: <Cpu className="w-3 h-3" />,
            subtitle: `${stats.active} Teknis Aktif · ${workspaces.length} Workspace`,
            actions: [
              {
                icon: <CreditCard className="w-4 h-4 stroke-[2.2]" />,
                title: "Buka Rekap Pembayaran User",
                variant: "white",
                onClick: () => router.push("/rekap-pembayaran"),
              },
              {
                icon: <Brain className="w-4 h-4 stroke-[2.2]" />,
                title: "Buka Aturan & Pengetahuan AI",
                variant: "accent",
                onClick: () => router.push("/ai-knowledge"),
              },
            ],
          }}
        />

        {/* 2. Control Bar (Search, Filters & Add Button) */}
        <div
          id="teknis-table-section"
          className="hm-app-card scroll-mt-6 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama, email, nomor telepon, atau spesialisasi..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#f4f6f6] border border-[#e2e8ea] rounded-full text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#06232c]/15 focus:border-[#06232c]"
            />
          </div>

          {/* Filter Pills & Add Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-[#f4f6f6] p-1 rounded-full border border-[#e2e8ea]">
              {(["Semua", "Aktif", "Nonaktif"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-[#0b1f26] shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Specialization Filter Dropdown */}
            {uniqueSpecializations.length > 0 && (
              <select
                value={specializationFilter}
                onChange={(e) => {
                  setSpecializationFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3.5 py-2 rounded-full border border-[#cfd8da] bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#06232c]/15 cursor-pointer max-w-[180px]"
              >
                <option value="Semua">Semua Spesialisasi</option>
                {uniqueSpecializations.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            )}

            {/* Add User Teknis Button */}
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#06232c] hover:bg-[#0c3a48] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tambah User Teknis</span>
            </button>
          </div>
        </div>

        {/* 3. Main Data Table */}
        <div className="hm-app-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Personil Teknis</th>
                  <th className="py-3.5 px-4">Kontak</th>
                  <th className="py-3.5 px-4">Spesialisasi</th>
                  <th className="py-3.5 px-4">Lingkungan Kerja</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-center">Terdaftar</th>
                  <th className="py-3.5 px-4 text-right pr-6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <TableSkeleton rows={itemsPerPage} cols={7} hasThumbnail={true} />
                ) : paginatedUsers.length === 0 ? (
                  <EmptyStateTable
                    colSpan={7}
                    icon={<Wrench className="w-6 h-6 text-slate-400 stroke-[1.8]" />}
                    title={isFiltered ? "Tidak Ada Personil Teknis Yang Cocok" : "Tidak Ada Personil Divisi Teknis"}
                    description={
                      isFiltered
                        ? "Coba ubah kata kunci pencarian atau sesuaikan filter status dan spesialisasi."
                        : "Belum ada personil teknis yang terdaftar. Tambahkan user teknis pertama sekarang."
                    }
                    isFiltered={isFiltered}
                    onResetFilters={isFiltered ? handleResetFilters : undefined}
                    onAction={() => setIsCreateOpen(true)}
                    actionLabel="Tambah User Teknis"
                  />
                ) : (
                  paginatedUsers.map((user) => {
                    const isInactive = user.status === "Nonaktif";

                    return (
                      <tr
                        key={user.id}
                        className={`group hover:bg-slate-50/70 transition-colors ${
                          isInactive ? "bg-slate-50/40 opacity-75" : ""
                        }`}
                      >
                        {/* 1. Nama & Email */}
                        <td className="relative py-3.5 px-4">
                          <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#193f53] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-[#193f53] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                              {user.fullName.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 block truncate max-w-[200px]">
                                {user.fullName}
                              </span>
                              <span className="text-[11px] text-slate-400 block truncate max-w-[200px]">
                                {user.email}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 2. Kontak */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-medium">
                          <div className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{user.phone && user.phone !== "-" ? user.phone : "Tidak ada"}</span>
                          </div>
                        </td>

                        {/* 3. Spesialisasi Divisi */}
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold max-w-[220px]">
                            <Cpu className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span className="truncate">{user.specialization}</span>
                          </span>
                        </td>

                        {/* 4. Lingkungan Kerja */}
                        <td className="py-3.5 px-4">
                          <div className="inline-flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                            <Building2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span className="truncate max-w-[180px]">
                              Sandbox Internal Teknis
                            </span>
                          </div>
                        </td>

                        {/* 5. Status */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {user.status === "Aktif" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Nonaktif
                            </span>
                          )}
                        </td>

                        {/* 6. Terdaftar */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap text-slate-500 text-[11px]">
                          {user.createdAt || "-"}
                        </td>

                        {/* 7. Action Buttons */}
                        <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">
                          <ActionButtons
                            align="end"
                            onView={() => setSelectedUserToView(user)}
                            onEdit={
                              isInactive
                                ? undefined
                                : () => {
                                    setSelectedUserToEdit(user);
                                    setIsEditOpen(true);
                                  }
                            }
                            onDelete={
                              isInactive
                                ? undefined
                                : () => {
                                    setSelectedUserToDelete(user);
                                    setIsDeleteOpen(true);
                                  }
                            }
                            onRestore={
                              isInactive
                                ? () => {
                                    setSelectedUserToRestore(user);
                                    setIsRestoreOpen(true);
                                  }
                                : undefined
                            }
                            viewTitle="Lihat Detail User Teknis"
                            editTitle="Edit User Teknis"
                            deleteTitle="Nonaktifkan User Teknis"
                            restoreTitle="Aktifkan Kembali User Teknis"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer / Pagination */}
          <SmartAuditPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredUsers.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            pageSizeOptions={[8, 16, 24, 48]}
            itemName="user teknis"
          />
        </div>
      </div>

      {/* Modals */}
      <CreateTeknisModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateTeknis}
        workspaces={workspaces}
        isSubmitting={isSubmittingCreate}
      />

      <EditTeknisModal
        isOpen={isEditOpen}
        user={selectedUserToEdit}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedUserToEdit(null);
        }}
        onSubmit={handleEditTeknis}
        workspaces={workspaces}
        isSubmitting={isSubmittingEdit}
      />

      <DetailTeknisModal
        user={selectedUserToView}
        onClose={() => setSelectedUserToView(null)}
        onEdit={() => {
          const current = selectedUserToView;
          setSelectedUserToView(null);
          setSelectedUserToEdit(current);
          setIsEditOpen(true);
        }}
      />

      <SoftDeleteTeknisModal
        isOpen={isDeleteOpen}
        user={selectedUserToDelete}
        onClose={() => {
          setIsDeleteOpen(false);
          setSelectedUserToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        isSubmitting={isSubmittingDelete}
      />

      <RestoreTeknisModal
        isOpen={isRestoreOpen}
        user={selectedUserToRestore}
        onClose={() => {
          setIsRestoreOpen(false);
          setSelectedUserToRestore(null);
        }}
        onConfirm={handleConfirmRestore}
        isSubmitting={isSubmittingRestore}
      />
    </DashboardLayout>
  );
}
