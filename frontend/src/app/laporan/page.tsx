"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Header from "@/components/layout/Header";
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Store,
  FileCheck,
  Eye,
  Download,
  X,
  Loader2,
  Building2,
  AlertCircle,
  Check,
} from "lucide-react";
import { ReportService } from "@/services/report.service";
import { TokoService } from "@/services/toko.service";
import { StoreItem } from "@/types/toko";
import DecryptedImage from "@/components/DecryptedImage";
import { AuditReportItem } from "@/types/report";
import { toast } from "sonner";
import { AuthService } from "@/lib/auth";
import { WorkspaceService } from "@/services/workspace.service";
import { Workspace } from "@/types/workspace";
import { useRealtimeEvents } from "@/hooks/useRealtime";
import SmartAuditPagination from "@/components/ui/SmartAuditPagination";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";

const DetailLaporanView = dynamic(() => import("./components/DetailLaporanView"), {
  ssr: false,
});

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const getCurrentMonthLabel = (): string => {
  const d = new Date();
  return `${INDONESIAN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const getPreviousMonthLabel = (): string => {
  const d = new Date();
  const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return `${INDONESIAN_MONTHS[prev.getMonth()]} ${prev.getFullYear()}`;
};

const parseMonthYear = (label?: string): { monthIndex: number; year: number; key: number } | null => {
  if (!label) return null;
  const parts = label.trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const mIdx = INDONESIAN_MONTHS.findIndex((m) => m.toLowerCase() === parts[0].toLowerCase());
  const yr = parseInt(parts[1], 10);
  if (mIdx === -1 || isNaN(yr)) return null;
  return { monthIndex: mIdx, year: yr, key: yr * 12 + mIdx };
};

const getLastNMonthsKeys = (n = 3): Set<number> => {
  const d = new Date();
  const keys = new Set<number>();
  for (let i = 0; i < n; i++) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
    keys.add(dt.getFullYear() * 12 + dt.getMonth());
  }
  return keys;
};

const PRESET_MONTH_OPTIONS = ["Bulan Ini", "Bulan Lalu", "3 Bulan Terakhir", "Semua Bulan"] as const;

const AUDIT_STATUS_OPTIONS = [
  {
    id: "Tidak Mengerjakan",
    label: "Tidak Mengerjakan",
    desc: "Lewat batas toleransi tanpa submit",
    badgeClass: "bg-rose-100 border-rose-300 text-rose-800",
    dotClass: "bg-rose-600",
  },
  {
    id: "Masalah",
    label: "Ada Masalah",
    desc: "Ditemukan butir tidak sesuai",
    badgeClass: "bg-amber-100 border-amber-300 text-amber-800",
    dotClass: "bg-amber-500",
  },
  {
    id: "Sesuai",
    label: "Sesuai SOP",
    desc: "Seluruh aspek audit memenuhi standar",
    badgeClass: "bg-emerald-100 border-emerald-300 text-emerald-800",
    dotClass: "bg-emerald-500",
  },
] as const;

export default function LaporanPage() {
  const [reports, setReports] = useState<AuditReportItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadingRowId, setDownloadingRowId] = useState<string | null>(null);
  const [isExportingAll, setIsExportingAll] = useState(false);

  // Workspace Switcher States
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>("");
  const [currentWorkspaceName, setCurrentWorkspaceName] = useState<string>("Workspace");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Filters State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStore, setSelectedStore] = useState<string>("Semua Toko");
  const [selectedSchedule, setSelectedSchedule] = useState<string>("Semua Jadwal");
  const [selectedYear, setSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState<string>("Bulan Ini");
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "Tidak Mengerjakan",
    "Masalah",
  ]);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  // Dynamic filter dropdown options
  const [storeOptions, setStoreOptions] = useState<string[]>(["Semua Toko"]);
  const [scheduleOptions, setScheduleOptions] = useState<string[]>(["Semua Jadwal"]);
  const [monthOptions, setMonthOptions] = useState<string[]>([...PRESET_MONTH_OPTIONS]);

  // Stores cache for resolving store picture in Toko column
  const [stores, setStores] = useState<StoreItem[]>([]);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Selected Report for Full Detail View
  const [selectedReportToView, setSelectedReportToView] = useState<AuditReportItem | null>(null);

  // Close Status Dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        statusDropdownRef.current &&
        !statusDropdownRef.current.contains(e.target as Node)
      ) {
        setIsStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Store photo lookup map based on storeName
  const storePhotoMap = useMemo(() => {
    const map = new Map<string, string>();
    stores.forEach((s) => {
      if (s.name && s.storePicture) {
        map.set(s.name.trim().toLowerCase(), s.storePicture);
      }
    });
    return map;
  }, [stores]);

  // Load Data from Backend
  const loadReportsData = useCallback(async (showLoading = true, customWsId?: string) => {
    if (showLoading) setIsLoading(true);

    try {
      const activeWs = AuthService.getActiveWorkspace();
      const wsId = customWsId !== undefined ? customWsId : (selectedWorkspaceId || activeWs?.id);

      const [liveReports, meta] = await Promise.all([
        ReportService.fetchAll({ workspaceId: wsId }),
        ReportService.fetchMeta(wsId),
      ]);

      if (Array.isArray(liveReports)) {
        setReports(liveReports);

        const dynamicStores = Array.from(new Set(["Semua Toko", ...(meta.stores || []), ...liveReports.map((r) => r.storeName)]));
        const dynamicSchedules = Array.from(new Set(["Semua Jadwal", ...(meta.schedules || []), ...liveReports.map((r) => r.scheduleName)]));

        const rawMonths = Array.from(new Set([...(meta.months || []), ...liveReports.map((r) => r.month)].filter(Boolean)));
        const presetSet = new Set<string>(PRESET_MONTH_OPTIONS);
        const cleanedMonths = rawMonths
          .filter((m) => !presetSet.has(m))
          .sort((a, b) => {
            const pa = parseMonthYear(a);
            const pb = parseMonthYear(b);
            return (pb?.key ?? 0) - (pa?.key ?? 0);
          });
        setMonthOptions([...PRESET_MONTH_OPTIONS, ...cleanedMonths]);

        setStoreOptions(dynamicStores);
        setScheduleOptions(dynamicSchedules);
      }

      // Load store data for store thumbnail in table
      TokoService.fetchAll(wsId).then(setStores).catch(() => {});
    } catch (err) {
      console.warn("Gagal memuat laporan audit dari backend:", err);
      const fallback = ReportService.getAll();
      setReports(fallback);
    } finally {
      setIsLoading(false);
    }
  }, [selectedWorkspaceId]);

  const loadReportsDataRef = useRef(loadReportsData);
  useEffect(() => {
    loadReportsDataRef.current = loadReportsData;
  }, [loadReportsData]);

  const selectedWsIdRef = useRef(selectedWorkspaceId);
  useEffect(() => {
    selectedWsIdRef.current = selectedWorkspaceId;
  }, [selectedWorkspaceId]);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      const user = AuthService.getCurrentUser();
      const activeWs = AuthService.getActiveWorkspace();
      const isSA = user?.role === "Super Admin";
      setIsSuperAdmin(isSA);

      let targetWsId = activeWs?.id || user?.workspaceId || "";
      let targetWsName = activeWs?.name || user?.workspaceName || "Workspace";

      if (isSA) {
        try {
          const wsList = await WorkspaceService.fetchAll();
          setWorkspaces(wsList);
          if (wsList.length > 0) {
            const matched = wsList.find((w) => w.id === targetWsId && w.status !== "Nonaktif");
            if (matched) {
              targetWsId = matched.id;
              targetWsName = matched.companyName || matched.name;
            } else {
              const firstActive = wsList.find((w) => w.status !== "Nonaktif") || wsList[0];
              targetWsId = firstActive.id;
              targetWsName = firstActive.companyName || firstActive.name;
              AuthService.setActiveWorkspace({
                id: firstActive.id,
                name: targetWsName,
              });
            }
          }
        } catch (err) {
          console.warn("Gagal memuat daftar workspace:", err);
        }
      }

      setSelectedWorkspaceId(targetWsId);
      setCurrentWorkspaceName(targetWsName);
      loadReportsDataRef.current(true, targetWsId);
    };

    init();

    const handleWsChange = () => {
      const activeWs = AuthService.getActiveWorkspace();
      if (activeWs?.id && activeWs.id !== selectedWsIdRef.current) {
        setSelectedWorkspaceId(activeWs.id);
        setCurrentWorkspaceName(activeWs.name);
        setSelectedStore("Semua Toko");
        setSelectedSchedule("Semua Jadwal");
        setSelectedYear(String(new Date().getFullYear()));
        setSelectedMonth("Bulan Ini");
        setSelectedStatuses(["Tidak Mengerjakan", "Masalah"]);
        setSearchTerm("");
        setCurrentPage(1);
        loadReportsDataRef.current(true, activeWs.id);
      }
    };

    window.addEventListener("workspace-changed", handleWsChange);
    return () => {
      window.removeEventListener("workspace-changed", handleWsChange);
    };
  }, []);

  const toggleStatus = (statusId: string) => {
    setSelectedStatuses((prev) => {
      const next = prev.includes(statusId)
        ? prev.filter((s) => s !== statusId)
        : [...prev, statusId];
      return next;
    });
    setCurrentPage(1);
  };

  const handleWorkspaceChange = async (newWsId: string) => {
    const chosen = workspaces.find((w) => w.id === newWsId);
    if (chosen?.status === "Nonaktif") {
      toast.error(`Workspace "${chosen.companyName || chosen.name}" sedang nonaktif dan tidak dapat dipilih.`);
      return;
    }

    setSelectedWorkspaceId(newWsId);
    setSelectedStore("Semua Toko");
    setSelectedSchedule("Semua Jadwal");
    setSelectedYear(String(new Date().getFullYear()));
    setSelectedMonth("Bulan Ini");
    setSelectedStatuses(["Tidak Mengerjakan", "Masalah"]);
    setSearchTerm("");
    setCurrentPage(1);

    if (chosen) {
      const name = chosen.companyName || chosen.name;
      setCurrentWorkspaceName(name);
      AuthService.setActiveWorkspace({ id: chosen.id, name });
      toast.info(`Menampilkan laporan untuk workspace "${name}"`);
    }
    await loadReportsData(true, newWsId);
  };

  // Realtime SSE Event Listener: auto-refresh data laporan saat staf submit audit
  useRealtimeEvents({
    workspaceId: selectedWorkspaceId,
    onAuditSubmitted: (data) => {
      loadReportsData(false, selectedWorkspaceId);
      toast.info(`Laporan audit baru masuk dari ${data.storeName || "staf"}!`);
    },
  });

  // Daftar tahun unik dari data laporan + tahun berjalan (terurut terbaru -> terlama)
  const yearOptions = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    monthOptions.forEach((m) => {
      const parsed = parseMonthYear(m);
      if (parsed) years.add(parsed.year);
    });
    return ["Semua Tahun", ...Array.from(years).sort((a, b) => b - a).map(String)];
  }, [monthOptions]);

  // Daftar bulan hanya untuk tahun yang dipilih (maks 12 item per tahun agar tidak panjang meski sudah 4+ tahun)
  const monthsForSelectedYear = useMemo(() => {
    const specificMonths = monthOptions.filter((m) => parseMonthYear(m) !== null);
    if (selectedYear === "Semua Tahun") {
      return specificMonths;
    }
    const targetYear = Number(selectedYear);
    return specificMonths.filter((m) => parseMonthYear(m)?.year === targetYear);
  }, [monthOptions, selectedYear]);

  const scrubberMonthOptions = useMemo(() => {
    return [...PRESET_MONTH_OPTIONS, ...monthsForSelectedYear];
  }, [monthsForSelectedYear]);

  const handleYearChange = (newYear: string) => {
    setSelectedYear(newYear);
    setCurrentPage(1);
    if (newYear !== "Semua Tahun") {
      const targetYear = Number(newYear);
      const parsedSelected = parseMonthYear(selectedMonth);
      if (
        selectedMonth === "Bulan Ini" ||
        selectedMonth === "Bulan Lalu" ||
        selectedMonth === "3 Bulan Terakhir" ||
        (parsedSelected && parsedSelected.year !== targetYear)
      ) {
        setSelectedMonth("Semua Bulan");
      }
    }
  };

  const handleMonthChange = (newMonth: string) => {
    setSelectedMonth(newMonth);
    setCurrentPage(1);
    if (newMonth === "Bulan Ini") {
      setSelectedYear(String(new Date().getFullYear()));
    } else if (newMonth === "Bulan Lalu") {
      const prevParsed = parseMonthYear(getPreviousMonthLabel());
      if (prevParsed) setSelectedYear(String(prevParsed.year));
    } else if (newMonth === "3 Bulan Terakhir") {
      const keys = getLastNMonthsKeys(3);
      const yearsSpan = new Set(Array.from(keys).map((k) => Math.floor(k / 12)));
      if (yearsSpan.size > 1) {
        setSelectedYear("Semua Tahun");
      }
    } else {
      const parsed = parseMonthYear(newMonth);
      if (parsed) {
        setSelectedYear(String(parsed.year));
      }
    }
  };

  // Filtered Reports
  const filteredReports = useMemo(() => {
    const currentMonthLabel = getCurrentMonthLabel().toLowerCase();
    const prevMonthLabel = getPreviousMonthLabel().toLowerCase();
    const last3Keys = getLastNMonthsKeys(3);

    return reports.filter((item) => {
      // 1. Search Query
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const match =
          item.storeName.toLowerCase().includes(q) ||
          item.storeLocation.toLowerCase().includes(q) ||
          item.auditorName.toLowerCase().includes(q) ||
          item.scheduleName.toLowerCase().includes(q);
        if (!match) return false;
      }

      // 2. Store Filter
      if (selectedStore !== "Semua Toko" && item.storeName !== selectedStore) {
        return false;
      }

      // 3. Schedule Filter
      if (selectedSchedule !== "Semua Jadwal" && item.scheduleName !== selectedSchedule) {
        return false;
      }

      // 4. Year & Month Filter
      if (selectedMonth === "Bulan Ini") {
        if (item.month.toLowerCase() !== currentMonthLabel) {
          return false;
        }
      } else if (selectedMonth === "Bulan Lalu") {
        if (item.month.toLowerCase() !== prevMonthLabel) {
          return false;
        }
      } else if (selectedMonth === "3 Bulan Terakhir") {
        const parsed = parseMonthYear(item.month);
        if (!parsed || !last3Keys.has(parsed.key)) {
          return false;
        }
      } else if (selectedMonth === "Semua Bulan") {
        if (selectedYear !== "Semua Tahun") {
          const parsed = parseMonthYear(item.month);
          if (!parsed || parsed.year !== Number(selectedYear)) {
            return false;
          }
        }
      } else if (item.month.toLowerCase() !== selectedMonth.toLowerCase()) {
        return false;
      }

      // 5. Status Filter (Multi-select Checkbox, Default: ["Tidak Mengerjakan", "Masalah"])
      if (selectedStatuses.length > 0 && selectedStatuses.length < AUDIT_STATUS_OPTIONS.length) {
        if (!selectedStatuses.includes(item.status)) {
          return false;
        }
      } else if (selectedStatuses.length === 0) {
        return false;
      }

      return true;
    });
  }, [reports, searchTerm, selectedStore, selectedSchedule, selectedYear, selectedMonth, selectedStatuses]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredReports.length / itemsPerPage) || 1;
  const paginatedReports = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredReports.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredReports, currentPage, itemsPerPage]);

  const totalFilteredCount = filteredReports.length;
  const startItem = totalFilteredCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalFilteredCount);

  // Reset Filters
  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedStore("Semua Toko");
    setSelectedSchedule("Semua Jadwal");
    setSelectedYear(String(new Date().getFullYear()));
    setSelectedMonth("Bulan Ini");
    setSelectedStatuses(["Tidak Mengerjakan", "Masalah"]);
    setCurrentPage(1);
    toast.info("Filter telah direset ke default (Bulan Ini, Tidak Mengerjakan & Masalah).");
  };

  // Export & View handlers
  const handleViewReport = async (row: AuditReportItem) => {
    setSelectedReportToView(row);
    if (row.status !== "Tidak Mengerjakan" && (!row.findings || row.findings.length === 0)) {
      try {
        const full = await ReportService.fetchById(row.id);
        if (full) {
          setSelectedReportToView(full);
        }
      } catch (err) {
        console.warn("Gagal memuat detail lengkap laporan:", err);
      }
    }
  };

  const handleExportAll = async () => {
    if (isExportingAll || filteredReports.length === 0) return;
    try {
      setIsExportingAll(true);
      const { exportAllFilteredReportsToZip } = await import("@/utils/reportExporter");
      await exportAllFilteredReportsToZip(filteredReports, currentWorkspaceName);
    } finally {
      setIsExportingAll(false);
    }
  };

  const handleExportExcel = async () => {
    const { exportReportsToExcel } = await import("@/utils/reportExporter");
    await exportReportsToExcel(filteredReports, currentWorkspaceName);
  };

  const handleExportSingle = async (item: AuditReportItem) => {
    if (downloadingRowId) return;
    try {
      setDownloadingRowId(item.id);
      const { exportSingleReport } = await import("@/utils/reportExporter");
      await exportSingleReport(item);
    } finally {
      setDownloadingRowId(null);
    }
  };

  // Active filter pills determination
  const hasActiveFilters =
    selectedYear !== "Semua Tahun" ||
    selectedMonth !== "Semua Bulan" ||
    (selectedStatuses.length > 0 && selectedStatuses.length < AUDIT_STATUS_OPTIONS.length) ||
    selectedStatuses.length === 0 ||
    selectedStore !== "Semua Toko" ||
    selectedSchedule !== "Semua Jadwal" ||
    searchTerm !== "";

  return (
    <DashboardLayout>
      {selectedReportToView ? (
        /* Detailed Report View */
        <DetailLaporanView
          report={selectedReportToView}
          onBack={() => setSelectedReportToView(null)}
        />
      ) : (
        /* Report Table List View */
        <>
          {/* Page Header with Workspace Switcher like in Jadwal Audit */}
          <Header
            title="Laporan Audit"
            subtitle={`Rekapitulasi dan evaluasi kepatuhan operasional checklist audit toko di ${currentWorkspaceName}.`}
            action={
              isSuperAdmin && workspaces.length > 0 ? (
                <div className="flex items-center gap-2 bg-[var(--color-paper)] px-3 py-1.5 rounded-[var(--radius-input)] border border-[var(--color-rule-2)]">
                  <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[var(--color-muted)] shrink-0">Workspace:</span>
                  <select
                    value={selectedWorkspaceId}
                    onChange={(e) => handleWorkspaceChange(e.target.value)}
                    aria-label="Pilih workspace"
                    className="bg-transparent text-[var(--color-ink)] text-xs font-semibold focus:outline-none cursor-pointer pr-1"
                  >
                    {workspaces.map((w) => {
                      const isInactive = w.status === "Nonaktif";
                      return (
                        <option
                          key={w.id}
                          value={w.id}
                          disabled={isInactive}
                          className={isInactive ? "text-[var(--color-muted)] bg-[var(--color-paper-2)] italic" : "text-[var(--color-ink)]"}
                        >
                          {w.companyName || w.name} {isInactive ? "(Nonaktif)" : `(${w.storeCount} Toko)`}
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : undefined
            }
          />

          {/* Main Container */}
          <div className="space-y-4">
            {/* Filter Toolbar Card */}
            <div className="hm-app-card p-4 sm:p-5 space-y-4">
              {/* Top Controls Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                {/* 1. Pencarian */}
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="hm-app-label">
                    Pencarian
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Cari toko, auditor, atau checklist..."
                      className="hm-app-input w-full pl-9 pr-3 py-2 text-xs font-medium"
                    />
                  </div>
                </div>

                {/* 2. Pilih Toko */}
                <div>
                  <label className="hm-app-label">
                    Pilih Toko
                  </label>
                  <div className="relative">
                    <select
                      value={selectedStore}
                      onChange={(e) => {
                        setSelectedStore(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="hm-app-select w-full pl-3 pr-8 py-2 text-xs font-medium appearance-none cursor-pointer"
                    >
                      {storeOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* 3. Nama Jadwal */}
                <div>
                  <label className="hm-app-label">
                    Nama Jadwal
                  </label>
                  <div className="relative">
                    <select
                      value={selectedSchedule}
                      onChange={(e) => {
                        setSelectedSchedule(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="hm-app-select w-full pl-3 pr-8 py-2 text-xs font-medium appearance-none cursor-pointer"
                    >
                      {scheduleOptions.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* 4. Filter Tahun Terpisah */}
                <div>
                  <label className="hm-app-label">
                    Tahun
                  </label>
                  <div className="relative">
                    <select
                      value={selectedYear}
                      onChange={(e) => handleYearChange(e.target.value)}
                      className="hm-app-select hm-app-num w-full pl-3 pr-8 py-2 text-xs font-medium appearance-none cursor-pointer"
                    >
                      {yearOptions.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* 5. Rentang Bulan */}
                <div>
                  <label className="hm-app-label">
                    Rentang Bulan
                  </label>
                  <div className="relative">
                    <select
                      value={selectedMonth}
                      onChange={(e) => handleMonthChange(e.target.value)}
                      className="hm-app-select w-full pl-3 pr-8 py-2 text-xs font-medium appearance-none cursor-pointer"
                    >
                      <optgroup label="Rentang Cepat">
                        <option value="Bulan Ini">Bulan Ini ({getCurrentMonthLabel()})</option>
                        <option value="Bulan Lalu">Bulan Lalu ({getPreviousMonthLabel()})</option>
                        <option value="3 Bulan Terakhir">3 Bulan Terakhir</option>
                        <option value="Semua Bulan">Semua Bulan</option>
                      </optgroup>
                      {monthsForSelectedYear.length > 0 && (
                        <optgroup label={selectedYear === "Semua Tahun" ? "Daftar Bulan" : `Bulan di ${selectedYear}`}>
                          {monthsForSelectedYear.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* 6. Status Audit (Multi-Select Checkbox) */}
                <div className="relative" ref={statusDropdownRef}>
                  <label className="hm-app-label">
                    Status Audit
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsStatusDropdownOpen((prev) => !prev)}
                    className="hm-app-select w-full flex items-center justify-between px-3 py-2 text-xs font-medium cursor-pointer text-left"
                  >
                    <div className="truncate pr-2">
                      {selectedStatuses.length === AUDIT_STATUS_OPTIONS.length ? (
                        <span className="text-[var(--color-ink)] font-semibold">Semua Status (3)</span>
                      ) : selectedStatuses.length === 0 ? (
                        <span className="text-[var(--color-error-ink)] font-semibold italic">0 Status Dipilih</span>
                      ) : (
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--color-accent)] text-[10px] font-semibold text-[var(--color-accent-ink)] shrink-0 hm-app-num">
                            {selectedStatuses.length}
                          </span>
                          <span className="font-semibold text-[var(--color-ink)] truncate">
                            {selectedStatuses.join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[var(--color-muted)] shrink-0 transition-transform duration-200 ${
                        isStatusDropdownOpen ? "rotate-180 text-[var(--color-accent)]" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isStatusDropdownOpen && (
                    <div className="hm-app-popover absolute right-0 mt-1.5 w-64 sm:w-72 max-w-[calc(100vw-2.5rem)] p-2.5 z-50">
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--color-rule)] px-1">
                        <span className="text-xs font-semibold text-[var(--color-ink)]">Filter Status Audit</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStatuses(["Tidak Mengerjakan", "Masalah", "Sesuai"]);
                              setCurrentPage(1);
                            }}
                            className="text-[11px] font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
                          >
                            Pilih Semua
                          </button>
                          <span className="text-[var(--color-rule-2)]">/</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStatuses([]);
                              setCurrentPage(1);
                            }}
                            className="text-[11px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                          >
                            Kosongkan
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {AUDIT_STATUS_OPTIONS.map((st) => {
                          const isChecked = selectedStatuses.includes(st.id);
                          return (
                            <div
                              key={st.id}
                              onClick={() => toggleStatus(st.id)}
                              className={`flex items-start gap-2.5 p-2 rounded-[var(--radius-input)] cursor-pointer transition-colors ${
                                isChecked
                                  ? "bg-[var(--color-paper-2)]"
                                  : "hover:bg-[var(--color-paper-2)] opacity-65 hover:opacity-100"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center transition-colors shrink-0 ${
                                  isChecked
                                    ? "bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-accent-ink)]"
                                    : "border-[var(--color-rule-2)] bg-[var(--color-paper)]"
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-semibold text-[var(--color-ink)] leading-tight">
                                    {st.label}
                                  </span>
                                  <span
                                    className={`inline-block w-2 h-2 rounded-full shrink-0 ${st.dotClass}`}
                                    title={st.label}
                                  />
                                </div>
                                <p className="text-[11px] text-[var(--color-muted)] mt-0.5 leading-snug">
                                  {st.desc}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-2 pt-2 border-t border-[var(--color-rule)] px-1 flex items-center justify-between text-[11px] text-[var(--color-muted)]">
                        <span>Bisa pilih lebih dari 1</span>
                        <button
                          type="button"
                          onClick={() => setIsStatusDropdownOpen(false)}
                          className="text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Filter Aktif & Action Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--color-rule)]">
                {/* Active Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[var(--color-muted)] font-medium">Filter Aktif:</span>

                  {selectedStatuses.length > 0 && selectedStatuses.length < AUDIT_STATUS_OPTIONS.length && (
                    selectedStatuses.map((st) => {
                      const badgeCls =
                        st === "Sesuai"
                          ? "hm-app-badge--success"
                          : st === "Masalah" || st === "Tidak Mengerjakan"
                          ? "hm-app-badge--error"
                          : "hm-app-badge--neutral";
                      return (
                        <span
                          key={st}
                          className={`hm-app-badge ${badgeCls}`}
                        >
                          Status: {st === "Masalah" ? "Ada Masalah" : st}
                          <button
                            type="button"
                            onClick={() => toggleStatus(st)}
                            className="ml-0.5 hover:opacity-75 cursor-pointer"
                            title={`Hapus filter status ${st}`}
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </span>
                      );
                    })
                  )}

                  {selectedStatuses.length === 0 && (
                    <span className="hm-app-badge hm-app-badge--error">
                      <AlertCircle className="w-3 h-3" aria-hidden="true" />
                      Status: 0 status dipilih
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStatuses(["Tidak Mengerjakan", "Masalah", "Sesuai"]);
                          setCurrentPage(1);
                        }}
                        className="underline ml-1 cursor-pointer font-semibold"
                      >
                        Pilih Semua
                      </button>
                    </span>
                  )}

                  {selectedYear !== "Semua Tahun" && (
                    <span className="hm-app-badge hm-app-badge--neutral hm-app-num">
                      Tahun: {selectedYear}
                      <button
                        type="button"
                        onClick={() => handleYearChange("Semua Tahun")}
                        className="ml-0.5 cursor-pointer"
                        title="Tampilkan Semua Tahun"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  {selectedMonth !== "Semua Bulan" && (
                    <span className="hm-app-badge hm-app-badge--neutral">
                      Rentang:{" "}
                      {selectedMonth === "Bulan Ini"
                        ? `Bulan Ini (${getCurrentMonthLabel()})`
                        : selectedMonth === "Bulan Lalu"
                        ? `Bulan Lalu (${getPreviousMonthLabel()})`
                        : selectedMonth}
                      <button
                        type="button"
                        onClick={() => handleMonthChange("Semua Bulan")}
                        className="ml-0.5 cursor-pointer"
                        title="Tampilkan Semua Bulan"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  {selectedStore !== "Semua Toko" && (
                    <span className="hm-app-badge hm-app-badge--neutral">
                      Toko: {selectedStore}
                      <button
                        type="button"
                        onClick={() => setSelectedStore("Semua Toko")}
                        className="ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  {selectedSchedule !== "Semua Jadwal" && (
                    <span className="hm-app-badge hm-app-badge--neutral">
                      Jadwal: {selectedSchedule}
                      <button
                        type="button"
                        onClick={() => setSelectedSchedule("Semua Jadwal")}
                        className="ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  {!hasActiveFilters && (
                    <span className="text-xs text-[var(--color-muted)] italic">Tidak ada filter aktif (menampilkan seluruh data)</span>
                  )}
                </div>

                {/* Right Buttons */}
                <div className="flex items-center gap-2.5 shrink-0">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] font-medium cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}

                  {filteredReports.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleExportAll}
                        disabled={isExportingAll}
                        className="hm-app-btn hm-app-btn--primary"
                        title="Unduh arsip ZIP berisi file-file PDF individual per gerai dan rekapitulasi Excel"
                      >
                        {isExportingAll ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Mengemas {filteredReports.length} PDF (ZIP)...</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hm-app-num">Ekspor ZIP ({filteredReports.length} PDF)</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportExcel}
                        className="hm-app-btn hm-app-btn--success"
                        title="Ekspor rekapitulasi seluruh data laporan ke file Microsoft Excel (.xlsx) berbentuk tabel rapi"
                      >
                        Excel (.xlsx)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Table Container */}
            <div className="hm-app-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="hm-app-table">
                  <thead>
                    <tr className="whitespace-nowrap">
                      <th className="px-5 py-3">Toko</th>
                      <th className="px-5 py-3">Nama Jadwal</th>
                      <th className="px-5 py-3 whitespace-nowrap">Staff Pelaksana</th>
                      <th className="px-5 py-3">Waktu Submit</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading ? (
                      <TableSkeleton rows={itemsPerPage} cols={6} hasThumbnail={true} />
                    ) : paginatedReports.length > 0 ? (
                      paginatedReports.map((row) => (
                        <tr key={row.id} className="group">
                          {/* Toko */}
                          <td className="relative px-5 py-3.5">
                            <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[var(--color-accent)] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="flex items-center gap-3 max-w-[220px]">
                              <div className="w-8 h-8 rounded-[var(--radius-input)] bg-[var(--color-accent-soft)] border border-[var(--color-rule)] flex items-center justify-center text-[var(--color-accent)] shrink-0 overflow-hidden relative">
                                {storePhotoMap.get(row.storeName.trim().toLowerCase()) ? (
                                  <DecryptedImage
                                    src={storePhotoMap.get(row.storeName.trim().toLowerCase())!}
                                    alt={row.storeName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Store className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--color-ink)] leading-tight">
                                  {row.storeName}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Nama Jadwal */}
                          <td className="px-5 py-3.5">
                            <div className="inline-flex items-start gap-2 px-3 py-1.5 rounded-[var(--radius-input)] bg-[var(--color-paper-2)] border border-[var(--color-rule)] text-xs text-[var(--color-ink)] max-w-[200px] leading-snug">
                              <FileCheck className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                              <span className="break-words">{row.scheduleName}</span>
                            </div>
                          </td>

                          {/* Staff Pelaksana */}
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            {row.status === "Tidak Mengerjakan" || !row.auditorName || row.auditorName === "-" ? (
                              <span className="text-xs font-medium text-[var(--color-muted)] italic">-</span>
                            ) : (
                              <>
                                <p className="text-xs font-semibold text-[var(--color-ink)] leading-tight">
                                  {row.auditorName}
                                </p>
                                <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                                  {row.auditorRole && row.auditorRole !== "-" ? row.auditorRole : ""}
                                </p>
                              </>
                            )}
                          </td>

                          {/* Waktu Submit */}
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <p className="text-xs font-semibold text-[var(--color-ink)] leading-tight hm-app-num">
                              {row.submitDate}
                            </p>
                            <p className="text-[11px] text-[var(--color-muted)] mt-0.5 hm-app-num">
                              {row.submitTime}
                            </p>
                          </td>

                          {/* Status & Priority */}
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            {row.status === "Tidak Mengerjakan" ? (
                              <div className="flex flex-col gap-1 items-start">
                                <span className="hm-app-badge hm-app-badge--error">
                                  <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>Tidak Mengerjakan</span>
                                </span>
                                <span className="hm-app-badge hm-app-badge--error">
                                  Tidak Patuh
                                </span>
                              </div>
                            ) : row.status === "Masalah" ? (
                              <div className="flex flex-col gap-1 items-start">
                                <span className="hm-app-badge hm-app-badge--error hm-app-num">
                                  Masalah ({row.issueCount})
                                </span>
                                <span className="hm-app-badge hm-app-badge--warning">
                                  Priority High
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-1 items-start">
                                <span className="hm-app-badge hm-app-badge--success">
                                  Sesuai
                                </span>
                                <span className="hm-app-badge hm-app-badge--neutral">
                                  Priority Low
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Action */}
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleViewReport(row)}
                                aria-label="Lihat Detail Laporan"
                                className="hm-app-icon-btn hm-app-icon-btn--ghost hm-app-icon-btn--accent"
                                title="Lihat Detail Laporan"
                              >
                                <Eye className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportSingle(row)}
                                disabled={downloadingRowId === row.id}
                                aria-label="Unduh Laporan PDF"
                                className="hm-app-icon-btn hm-app-icon-btn--ghost disabled:opacity-50"
                                title="Unduh Laporan PDF"
                              >
                                {downloadingRowId === row.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
                                ) : (
                                  <Download className="w-4 h-4" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyStateTable
                        colSpan={6}
                        title="Tidak Ada Laporan Audit Ditemukan"
                        description="Tidak ada laporan audit yang cocok dengan filter yang dipilih. Coba atur ulang kata kunci atau filter status."
                        onResetFilters={handleResetFilters}
                      />
                    )}
                  </tbody>
                </table>
              </div>

              {/* Smart Audit Pagination (Sliding Window, Clickable Jump Popover, Periode Audit Scrubber) */}
              {!isLoading && paginatedReports.length > 0 && (
                <SmartAuditPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={totalFilteredCount}
                  itemsPerPage={itemsPerPage}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={setItemsPerPage}
                  pageSizeOptions={[10, 25, 50, 100]}
                  itemName="laporan audit"
                  months={scrubberMonthOptions}
                  selectedMonth={selectedMonth}
                  onMonthChange={handleMonthChange}
                  currentMonthLabel={getCurrentMonthLabel()}
                />
              )}
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
