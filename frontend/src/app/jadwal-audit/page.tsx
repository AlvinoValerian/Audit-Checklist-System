"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Header from "@/components/layout/Header";
import {
  Loader2,
  Calendar as CalendarIcon,
  Check,
  Ban,
  Search,
  Filter,
  Plus,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Clock,
  Repeat,
  CalendarDays,
  FileCheck2,
  X,
  Building2,
} from "lucide-react";
import { ScheduleService, defaultSchedules, getWibDateParts, isScheduleInProgress, to24HourString, calculateDuration } from "@/services/schedule.service";
import { AuditSchedule, ScheduleStats, ScheduleStatus } from "@/types/schedule";
import { toast } from "sonner";
import ActionButtons from "@/components/ui/ActionButtons";
import AuditCalendarWidget from "./components/AuditCalendarWidget";
import { format, isSameDay } from "date-fns";

const CreateSchedulePanel = dynamic(() => import("./components/CreateSchedulePanel"), { ssr: false });
const DetailSchedule = dynamic(() => import("./components/DetailSchedule"), { ssr: false });
const DeleteScheduleModal = dynamic(() => import("./components/DeleteScheduleModal"), { ssr: false });
const ChecklistRequiredModal = dynamic(() => import("./components/ChecklistRequiredModal"), { ssr: false });
const RestoreScheduleModal = dynamic(() => import("./components/RestoreScheduleModal"), { ssr: false });
import { AuthService } from "@/lib/auth";
import SmartAuditPagination from "@/components/ui/SmartAuditPagination";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";
import { WorkspaceService } from "@/services/workspace.service";
import { Workspace } from "@/types/workspace";
import { useRealtimeEvents } from "@/hooks/useRealtime";

export default function JadwalAuditPage() {
  const [schedules, setSchedules] = useState<AuditSchedule[]>([]);
  const [stats, setStats] = useState<ScheduleStats>(ScheduleService.getStats([]));
  const [isLoading, setIsLoading] = useState(true);

  // Workspace Switcher States
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>("");
  const [currentWorkspaceName, setCurrentWorkspaceName] = useState<string>("Workspace");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Calendar Date Filter (null shows all 12 schedules, clicking date filters)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(false);

  // Modal & Panel States
  const [isSchedulePanelOpen, setIsSchedulePanelOpen] = useState(false);
  const [scheduleToEdit, setScheduleToEdit] = useState<AuditSchedule | null>(null);

  const [selectedScheduleToView, setSelectedScheduleToView] = useState<AuditSchedule | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [scheduleToDelete, setScheduleToDelete] = useState<AuditSchedule | null>(null);

  // Pop up Relasi: Template Checklist Wajib Selesai Sebelum Nonaktifkan Jadwal
  const [isChecklistRequiredOpen, setIsChecklistRequiredOpen] = useState(false);
  const [scheduleForChecklist, setScheduleForChecklist] = useState<AuditSchedule | null>(null);

  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);
  const [isSubmittingChecklist, setIsSubmittingChecklist] = useState(false);

  // Restore Modal State
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [scheduleToRestore, setScheduleToRestore] = useState<AuditSchedule | null>(null);
  const [isSubmittingRestore, setIsSubmittingRestore] = useState(false);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<"Semua" | ScheduleStatus>("Semua");
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(7);

  const isFiltered = Boolean(searchTerm.trim() || filterStatus !== "Semua" || selectedDate);
  const handleResetFilters = () => {
    setSearchTerm("");
    setFilterStatus("Semua");
    setSelectedDate(null);
    setCurrentPage(1);
  };

  const refreshData = useCallback(async (showLoading = false, customWsId?: string) => {
    if (showLoading) setIsLoading(true);
    try {
      const activeWs = AuthService.getActiveWorkspace();
      const wsId = customWsId !== undefined ? customWsId : (selectedWorkspaceId || activeWs?.id);
      const liveList = await ScheduleService.fetchAll(wsId);
      if (Array.isArray(liveList)) {
        setSchedules(liveList);
        setStats(ScheduleService.getStats(liveList));
        return;
      }
    } catch (err) {
      console.warn("Gagal memuat jadwal dari backend, menggunakan cache:", err);
    } finally {
      setIsLoading(false);
    }

    const list = ScheduleService.getAll();
    setSchedules(list);
    setStats(ScheduleService.getStats(list));
    setIsLoading(false);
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
      refreshData(true, targetWsId);
    };

    init();

    // Backup fallback interval (60s) jika SSE reconnect
    const interval = setInterval(() => {
      refreshData(false);
    }, 60000);

    return () => clearInterval(interval);
  }, [refreshData]);

  // Realtime SSE Event Listener: auto-update seketika saat staf submit atau jadwal berubah
  useRealtimeEvents({
    workspaceId: selectedWorkspaceId,
    onScheduleUpdated: () => {
      refreshData(false);
    },
    onAuditSubmitted: (data) => {
      refreshData(false);
      toast.info(`Laporan audit baru masuk dari ${data.storeName || "staf"}!`);
    },
  });

  const handleWorkspaceChange = async (newWsId: string) => {
    const chosen = workspaces.find((w) => w.id === newWsId);
    if (chosen?.status === "Nonaktif") {
      toast.error(`Workspace "${chosen.companyName || chosen.name}" sedang nonaktif dan tidak dapat dipilih.`);
      return;
    }

    setSelectedWorkspaceId(newWsId);
    if (chosen) {
      const name = chosen.companyName || chosen.name;
      setCurrentWorkspaceName(name);
      AuthService.setActiveWorkspace({ id: chosen.id, name });
      toast.info(`Menampilkan jadwal untuk workspace "${name}"`);
    }
    await refreshData(true, newWsId);
  };

  // Handlers
  const handleOpenCreate = () => {
    setScheduleToEdit(null);
    setIsSchedulePanelOpen(true);
  };

  const handleOpenEdit = (schedule: AuditSchedule) => {
    if (isScheduleInProgress(schedule)) {
      toast.error(
        `Jadwal "${schedule.scheduleName}" sedang berlangsung saat ini (${schedule.timeRange || ""}). Tidak dapat diedit selama audit sedang berjalan.`
      );
      return;
    }
    setScheduleToEdit(schedule);
    setIsSchedulePanelOpen(true);
  };

  const handleSaveSchedule = async (
    scheduleData: Omit<AuditSchedule, "id"> | Array<Omit<AuditSchedule, "id">>
  ) => {
    setIsSubmittingSchedule(true);
    try {
      if (scheduleToEdit && !Array.isArray(scheduleData)) {
        await ScheduleService.updateAsync(scheduleToEdit.id, scheduleData);
        toast.success(`Jadwal untuk "${scheduleData.storeName}" berhasil diperbarui!`);
      } else if (Array.isArray(scheduleData)) {
        await ScheduleService.createBatchAsync(scheduleData);
        if (scheduleData.length === 1) {
          toast.success(`Jadwal audit untuk "${scheduleData[0].storeName}" berhasil dibuat!`);
        } else {
          toast.success(`${scheduleData.length} jadwal audit cabang berhasil dibuat!`);
        }
      } else {
        await ScheduleService.createAsync(scheduleData);
        toast.success(`Jadwal audit untuk "${scheduleData.storeName}" berhasil dibuat!`);
      }
      // Berikan durasi loading minimal 500ms agar animasi spinner terlihat jelas dan halus
      await new Promise((resolve) => setTimeout(resolve, 500));
      setIsSchedulePanelOpen(false);
      setScheduleToEdit(null);
      refreshData(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menyimpan jadwal audit ke database. Pastikan server backend aktif.";
      toast.error(msg);
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleUpdateSchedule = async (scheduleId: string, updatedData: Partial<AuditSchedule>) => {
    try {
      await ScheduleService.updateAsync(scheduleId, updatedData);
      toast.success("Jadwal audit berhasil diperbarui!");
      setSelectedScheduleToView(null);
      refreshData(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui jadwal audit di server.";
      toast.error(msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (scheduleToDelete) {
      setIsSubmittingDelete(true);
      const { dateStr: todayStr } = getWibDateParts(new Date());
      try {
        await ScheduleService.updateAsync(scheduleToDelete.id, {
          status: "Dibatalkan",
          deletedAt: todayStr,
        });
        toast.success(`Jadwal untuk "${scheduleToDelete.storeName}" telah dibatalkan.`);
        setIsDeleteModalOpen(false);
        setScheduleToDelete(null);
        refreshData(false);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Gagal membatalkan jadwal audit di server.";
        toast.error(msg);
      } finally {
        setIsSubmittingDelete(false);
      }
    }
  };

  const handleCompleteAndDeactivate = async () => {
    if (scheduleForChecklist) {
      setIsSubmittingChecklist(true);
      const { dateStr: todayStr } = getWibDateParts(new Date());
      try {
        await ScheduleService.updateAsync(scheduleForChecklist.id, {
          status: "Dibatalkan",
          deletedAt: todayStr,
        });
        toast.success(
          `Template checklist telah diselesaikan & jadwal "${scheduleForChecklist.storeName}" berhasil dinonaktifkan!`
        );
        setIsChecklistRequiredOpen(false);
        setScheduleForChecklist(null);
        refreshData(false);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Gagal menonaktifkan jadwal audit di server.";
        toast.error(msg);
      } finally {
        setIsSubmittingChecklist(false);
      }
    }
  };

  const handleConfirmRestore = async () => {
    if (scheduleToRestore) {
      setIsSubmittingRestore(true);
      try {
        await ScheduleService.updateAsync(scheduleToRestore.id, {
          status: "Terjadwal",
          deletedAt: null,
        });
        toast.success(`Jadwal untuk "${scheduleToRestore.storeName}" diaktifkan kembali.`);
        setIsRestoreModalOpen(false);
        setScheduleToRestore(null);
        refreshData(false);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Gagal mengaktifkan kembali jadwal";
        toast.error(msg);
      } finally {
        setIsSubmittingRestore(false);
      }
    }
  };

  // Contextual schedules based on selectedDate filter:
  // Jika memfilter tanggal masa depan (besok dsb), jadwal berulang aktif berstatus "Terjadwal".
  // Jika memfilter tanggal masa lalu, jadwal berstatus "Selesai".
  const contextualSchedules = useMemo(() => {
    if (!selectedDate) return schedules;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const targetDate = new Date(selectedDate);
    targetDate.setHours(0, 0, 0, 0);

    const diffDays = Math.round((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    return schedules.map((s) => {
      if (s.status === "Dibatalkan") return s;

      if (diffDays > 0) {
        // Masa Depan (Besok s/d 7 hari ke depan): status otomatis "Terjadwal"
        return { ...s, status: "Terjadwal" as const };
      } else if (diffDays < 0) {
        // Masa Lalu: status otomatis "Selesai"
        return { ...s, status: "Selesai" as const };
      }
      return s; // Hari ini: gunakan status realtime hari ini
    });
  }, [schedules, selectedDate]);

  // Filter Logic
  const filteredSchedules = useMemo(() => {
    return contextualSchedules.filter((schedule) => {
      const matchesSearch =
        schedule.storeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        schedule.storeLocation.toLowerCase().includes(searchTerm.toLowerCase()) ||
        schedule.scheduleName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (Array.isArray(schedule.selectedStores) &&
          schedule.selectedStores.some((s) =>
            s.toLowerCase().includes(searchTerm.toLowerCase())
          )) ||
        (schedule.auditorName && schedule.auditorName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesStatus =
        filterStatus === "Semua" ? true : schedule.status === filterStatus;

      // Date match if selectedDate is set
      let matchesDate = true;
      if (selectedDate) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const targetDate = new Date(selectedDate);
        targetDate.setHours(0, 0, 0, 0);

        const diffDays = Math.round((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        // BATASAN 1 MINGGU: Jika tanggal lebih dari 1 minggu ke depan (> 7 hari), tidak ada jadwal
        if (diffDays > 7) {
          return false;
        }

        const selectedDateStr = format(selectedDate, "yyyy-MM-dd");
        const dayOfWeekShort = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][selectedDate.getDay()];

        if (diffDays < 0) {
          // Masa lalu: hanya tampilkan jadwal yang memang tercatat pada tanggal tersebut
          matchesDate = schedule.date === selectedDateStr;
        } else {
          // Hari ini (0) s/d 7 hari ke depan (dalam batas 1 minggu):
          const withinRange =
            (!schedule.date || selectedDateStr >= schedule.date) &&
            (!schedule.endDate ||
              schedule.endDate <= schedule.date ||
              selectedDateStr <= schedule.endDate);

          if (!withinRange) {
            matchesDate = false;
          } else if (schedule.recurrence === "Setiap Hari") {
            matchesDate = true;
          } else if (schedule.recurrence === "Hari Tertentu") {
            matchesDate =
              !Array.isArray(schedule.selectedDays) ||
              schedule.selectedDays.length === 0 ||
              schedule.selectedDays.includes(dayOfWeekShort);
          } else {
            matchesDate = schedule.date === selectedDateStr;
          }
        }
      }

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [contextualSchedules, searchTerm, filterStatus, selectedDate]);

  // Pagination Logic
  const totalPages = Math.ceil(filteredSchedules.length / itemsPerPage) || 1;
  const paginatedSchedules = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredSchedules.slice(start, start + itemsPerPage);
  }, [filteredSchedules, currentPage, itemsPerPage]);

  const startIndex = filteredSchedules.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  const endIndex = Math.min(currentPage * itemsPerPage, filteredSchedules.length);

  // Helper: Cek apakah jadwal terjadwal aktif pada hari ini (WIB)
  const isScheduleRunningToday = (schedule: AuditSchedule) => {
    if (schedule.isHolidayToday || schedule.status === "Dibatalkan" || schedule.deletedAt) {
      return false;
    }
    const { dateStr: todayStr, dayOfWeekShort } = getWibDateParts(new Date());
    if (schedule.date && schedule.date > todayStr) return false;
    if (schedule.endDate && (!schedule.date || schedule.endDate > schedule.date) && schedule.endDate < todayStr) {
      return false;
    }

    if (schedule.recurrence === "Setiap Hari") {
      return true;
    }
    if (schedule.recurrence === "Hari Tertentu") {
      return (
        !Array.isArray(schedule.selectedDays) ||
        schedule.selectedDays.length === 0 ||
        schedule.selectedDays.includes(dayOfWeekShort)
      );
    }
    return schedule.date === todayStr;
  };

  return (
    <DashboardLayout>
      <Header
        title="Jadwal Audit"
        subtitle={`Kelola dan pantau jadwal audit untuk cabang di ${currentWorkspaceName}.`}
        action={
          isSuperAdmin && workspaces.length > 1 ? (
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="text-xs font-semibold text-slate-600 shrink-0">Workspace:</span>
              <select
                value={selectedWorkspaceId}
                onChange={(e) => handleWorkspaceChange(e.target.value)}
                className="bg-transparent text-slate-800 text-xs font-bold focus:outline-none cursor-pointer pr-1"
              >
                {workspaces.map((w) => {
                  const isInactive = w.status === "Nonaktif";
                  return (
                    <option
                      key={w.id}
                      value={w.id}
                      disabled={isInactive}
                      className={isInactive ? "text-slate-400 bg-slate-100 italic" : "text-slate-800"}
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

      {/* Stats and Calendar Section */}
      <div className="flex flex-col lg:flex-row gap-5 mb-8 items-start">
        {/* 3 Metric Cards Container */}
        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 transition-[grid-template-columns] duration-300 ease-out">
          {/* Card 1: Total Jadwal */}
          <div className="hm-app-card relative overflow-hidden p-3.5 sm:p-4 flex flex-col justify-between min-h-[118px]">
            <div className="flex items-center justify-between relative z-10 gap-2">
              <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight truncate">
                Total Jadwal
              </span>
              <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
                <CalendarIcon className="w-3.5 h-3.5 stroke-[2.2]" />
              </div>
            </div>

            <div className="mt-2.5 relative z-10">
              <div className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] tracking-tight leading-none">
                {stats.total}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                <span className="hm-app-badge hm-app-badge--neutral shrink-0">
                  Bulan Ini
                </span>
                <span className="truncate" title="Semua jadwal bulan ini">
                  Semua jadwal bulan ini
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Jadwal Aktif */}
          <div className="hm-app-card relative overflow-hidden p-3.5 sm:p-4 flex flex-col justify-between min-h-[118px]">
            <div className="flex items-center justify-between relative z-10 gap-2">
              <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight truncate">
                Jadwal Aktif
              </span>
              <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
            </div>

            <div className="mt-2.5 relative z-10">
              <div className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] tracking-tight leading-none">
                {stats.active}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                <span className="hm-app-badge hm-app-badge--success hm-app-num shrink-0">
                  <TrendingUp className="w-2.5 h-2.5 stroke-[2.5] shrink-0" />
                  <span>{stats.activePercentage}% aktif</span>
                </span>
                <span className="truncate" title={`${stats.active} dari ${stats.total} jadwal berjalan aktif`}>
                  {stats.active} dari {stats.total} aktif
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Jadwal Nonaktif */}
          <div className="hm-app-card relative overflow-hidden p-3.5 sm:p-4 flex flex-col justify-between min-h-[118px]">
            <div className="flex items-center justify-between relative z-10 gap-2">
              <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight truncate">
                Jadwal Nonaktif
              </span>
              <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
                <Ban className="w-3.5 h-3.5 stroke-[2.2]" />
              </div>
            </div>

            <div className="mt-2.5 relative z-10">
              <div className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] tracking-tight leading-none">
                {stats.inactive}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                <span className="hm-app-badge hm-app-badge--error hm-app-num shrink-0">
                  {stats.total > 0 ? 100 - stats.activePercentage : 0}% nonaktif
                </span>
                <span className="truncate" title="Dibatalkan / Ditunda">
                  Dibatalkan / Ditunda
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: CALENDAR WIDGET CONTAINER */}
        <AuditCalendarWidget
          schedules={schedules}
          selectedDate={selectedDate}
          isExpanded={isCalendarExpanded}
          onExpandedChange={(expanded) => {
            setIsCalendarExpanded(expanded);
            if (!expanded) {
              setSelectedDate(null);
              setCurrentPage(1);
            }
          }}
          onSelectDate={(date) => {
            setSelectedDate(date);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Main Table Container Card */}
      <div className="hm-app-card overflow-hidden">
        {/* Toolbar: Search, Filter & Add Schedule */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative w-full sm:max-w-md">
            <Search className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari toko atau auditor..."
              className="hm-app-input w-full pl-9 pr-3 py-2 text-xs font-medium"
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
                  filterStatus !== "Semua" || selectedDate
                    ? "text-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                    : ""
                }`}
              >
                <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {filterStatus === "Semua"
                    ? selectedDate
                      ? format(selectedDate, "d MMM")
                      : "Filter"
                    : filterStatus}
                </span>
              </button>

              {isFilterOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setIsFilterOpen(false)}
                  />
                  <div className="hm-app-popover absolute right-0 mt-2 w-44 py-1.5 z-20 overflow-hidden">
                    <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--color-muted)] border-b border-[var(--color-rule)]">
                      Status Jadwal
                    </div>
                    {(["Semua", "Terjadwal", "Sedang Berjalan", "Selesai", "Dibatalkan"] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setFilterStatus(status);
                          setIsFilterOpen(false);
                          setCurrentPage(1);
                        }}
                        className={`hm-app-row w-full text-left px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                          filterStatus === status
                            ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold"
                            : "text-[var(--color-ink-2)]"
                        }`}
                      >
                        {status}
                      </button>
                    ))}

                    {selectedDate && (
                      <div className="pt-1 mt-1 border-t border-[var(--color-rule)]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(null);
                            setIsFilterOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-1.5 text-xs font-medium text-[var(--color-error-ink)] hover:bg-[var(--color-error-bg)] cursor-pointer"
                        >
                          Hapus Filter Tanggal
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Tambah Jadwal Button */}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="hm-app-btn hm-app-btn--primary shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat Jadwal Audit</span>
            </button>
          </div>
        </div>

        {/* Active Date Filter Banner */}
        {selectedDate && (
          <div className="px-4 py-2.5 bg-[var(--color-accent-soft)] border-b border-[var(--color-rule)] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[var(--color-ink)]">
              <CalendarIcon className="w-3.5 h-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>
                Menampilkan jadwal audit pada:{" "}
                <strong className="font-semibold hm-app-num">{format(selectedDate, "d MMMM yyyy")}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null);
                setCurrentPage(1);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-error-ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Filter Tanggal
            </button>
          </div>
        )}

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="hm-app-table">
            <thead>
              <tr>
                <th className="py-3 px-4 sm:px-6 w-[28%] min-w-[190px]">Nama Toko</th>
                <th className="py-3 px-4 w-[28%] min-w-[190px]">Nama Jadwal</th>
                <th className="py-3 px-4 w-[14%] whitespace-nowrap">Waktu</th>
                <th className="py-3 px-4 w-[14%] whitespace-nowrap">Pengulangan</th>
                <th className="py-3 px-4 text-center w-[10%] whitespace-nowrap">Status</th>
                <th className="py-3 px-4 sm:px-6 text-center w-[6%] whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium text-[var(--color-ink-2)]">
              {isLoading ? (
                <TableSkeleton rows={itemsPerPage} cols={6} hasThumbnail={false} />
              ) : paginatedSchedules.length === 0 ? (
                <EmptyStateTable
                  colSpan={6}
                  icon={<CalendarIcon className="w-6 h-6 text-[var(--color-muted)] stroke-[1.8]" />}
                  title={isFiltered ? "Tidak Ada Jadwal Yang Cocok" : `Tidak Ada Jadwal di ${currentWorkspaceName}`}
                  description={
                    isFiltered
                      ? "Coba sesuaikan kata kunci pencarian, filter status, atau tanggal terpilih."
                      : "Belum ada jadwal audit yang dibuat untuk workspace ini. Buat jadwal audit baru sekarang."
                  }
                  isFiltered={isFiltered}
                  onResetFilters={isFiltered ? handleResetFilters : undefined}
                  onAction={handleOpenCreate}
                  actionLabel="Buat Jadwal Baru"
                />
              ) : (
                paginatedSchedules.map((schedule) => {
                  const isCancelled = schedule.status === "Dibatalkan";

                  return (
                    <tr
                      key={schedule.id}
                      className="group"
                    >
                      {/* NAMA TOKO */}
                      <td className={`relative py-3.5 px-4 sm:px-6 ${isCancelled ? "opacity-55" : ""}`}>
                        <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[var(--color-accent)] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--color-ink)] leading-snug">
                            {schedule.storeName}
                          </div>
                          <div className="text-[11px] text-[var(--color-muted)] font-normal leading-snug mt-0.5">
                            {schedule.storeLocation}
                          </div>
                        </div>
                      </td>

                      {/* NAMA JADWAL */}
                      <td className={`py-3.5 px-4 ${isCancelled ? "opacity-55" : ""}`}>
                        <span className="hm-app-badge hm-app-badge--neutral max-w-[260px] sm:max-w-[300px]">
                          <FileCheck2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{schedule.scheduleName}</span>
                        </span>
                      </td>

                      {/* WAKTU (Format 24 Jam & Durasi) */}
                      <td className={`py-3.5 px-4 whitespace-nowrap text-[var(--color-muted)] ${isCancelled ? "opacity-55" : ""}`}>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)] hm-app-num">
                            <Clock className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                            <span>
                              {to24HourString(schedule.startTime)} - {to24HourString(schedule.endTime)} WIB
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--color-muted)] font-normal pl-5 hm-app-num">
                            Durasi: {schedule.duration || calculateDuration(schedule.startTime, schedule.endTime, schedule.timeRange)}
                          </span>
                        </div>
                      </td>

                      {/* PENGULANGAN */}
                      <td className={`py-3.5 px-4 whitespace-nowrap ${isCancelled ? "opacity-55" : ""}`}>
                        {schedule.recurrence === "Setiap Hari" ? (
                          <span className="hm-app-badge hm-app-badge--neutral">
                            <Repeat className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Setiap Hari</span>
                          </span>
                        ) : (
                          <span className="hm-app-badge hm-app-badge--neutral">
                            <CalendarDays className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Hari Tertentu</span>
                          </span>
                        )}
                      </td>

                      {/* STATUS */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {schedule.status === "Sedang Berjalan" ? (
                          <span className="hm-app-badge hm-app-badge--warning" title="Audit sedang berlangsung atau belum selesai dikerjakan staf">
                            Sedang Berjalan
                          </span>
                        ) : schedule.status === "Terjadwal" ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            <span
                              className="hm-app-badge hm-app-badge--neutral"
                              title={
                                schedule.isHolidayToday
                                  ? `Toko sedang libur hari ini: ${schedule.holidayReason || "Libur Operasional"}`
                                  : undefined
                              }
                            >
                              Terjadwal
                            </span>
                            {schedule.isHolidayToday && (
                              <span
                                className="hm-app-badge hm-app-badge--warning"
                                title={schedule.holidayReason || "Toko sedang libur hari ini"}
                              >
                                Toko Libur
                              </span>
                            )}
                          </div>
                        ) : schedule.status === "Selesai" ? (
                          <span className="hm-app-badge hm-app-badge--success">
                            <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                            Selesai
                          </span>
                        ) : (
                          <span className="hm-app-badge hm-app-badge--error">
                            <Ban className="w-3 h-3" aria-hidden="true" />
                            Dibatalkan
                          </span>
                        )}
                      </td>

                      {/* ACTION */}
                      <td className="py-3.5 px-4 sm:px-6 text-center whitespace-nowrap">
                        <ActionButtons
                          align="center"
                          alignRestoreWithDelete={true}
                          hasViewSlot={true}
                          onView={
                            isCancelled
                              ? undefined
                              : () => {
                                  setSelectedScheduleToView(schedule);
                                }
                          }
                          onEdit={
                            isCancelled
                              ? undefined
                              : () => {
                                  handleOpenEdit(schedule);
                                }
                          }
                          onDelete={
                            isCancelled
                              ? undefined
                              : () => {
                                  if (isScheduleInProgress(schedule)) {
                                    toast.error(
                                      `Jadwal "${schedule.scheduleName}" sedang berlangsung saat ini (${schedule.timeRange || ""}). Tidak dapat dibatalkan atau dinonaktifkan selama audit sedang berjalan.`
                                    );
                                    return;
                                  }
                                  // Aturan Soft Delete:
                                  // Jadwal status "Terjadwal" yang jatuh pada hari ini (tanggal tersebut)
                                  // dan belum selesai wajib diselesaikan terlebih dahulu (ChecklistRequiredModal).
                                  // Namun jika di luar tanggal tersebut (misal jadwal masa depan atau bukan hari ini),
                                  // maka diperbolehkan langsung di-soft delete (DeleteScheduleModal).
                                  const runningToday = isScheduleRunningToday(schedule);
                                  if (schedule.status === "Terjadwal" && runningToday) {
                                    setScheduleForChecklist(schedule);
                                    setIsChecklistRequiredOpen(true);
                                  } else {
                                    setScheduleToDelete(schedule);
                                    setIsDeleteModalOpen(true);
                                  }
                                }
                          }
                          onRestore={
                            isCancelled
                              ? () => {
                                  setScheduleToRestore(schedule);
                                  setIsRestoreModalOpen(true);
                                }
                              : undefined
                          }
                          viewTitle="Lihat Detail Jadwal"
                          editTitle="Edit Jadwal"
                          deleteTitle="Batalkan Jadwal"
                          restoreTitle="Aktifkan Kembali Jadwal"
                          editDisabled={!isCancelled && isScheduleInProgress(schedule)}
                          editDisabledTitle="Jadwal sedang berlangsung saat ini. Tidak dapat diedit selama audit berjalan."
                          deleteDisabled={!isCancelled && isScheduleInProgress(schedule)}
                          deleteDisabledTitle="Jadwal sedang berlangsung saat ini. Tidak dapat dibatalkan atau dinonaktifkan selama audit berjalan."
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer & Pagination */}
        <SmartAuditPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredSchedules.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          pageSizeOptions={[7, 14, 21, 35]}
          itemName="jadwal"
        />
      </div>

      {/* Side Panels & Modals */}
      <CreateSchedulePanel
        key={`${selectedWorkspaceId}-${scheduleToEdit?.id || "create"}`}
        isOpen={isSchedulePanelOpen}
        schedule={scheduleToEdit}
        workspaceId={selectedWorkspaceId}
        workspaceName={currentWorkspaceName}
        onClose={() => {
          setIsSchedulePanelOpen(false);
          setScheduleToEdit(null);
        }}
        onSubmit={handleSaveSchedule}
        isSubmitting={isSubmittingSchedule}
      />

      <DeleteScheduleModal
        isOpen={isDeleteModalOpen}
        schedule={scheduleToDelete}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setScheduleToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        isSubmitting={isSubmittingDelete}
      />

      {/* Pop up Relasi: Template Checklist Wajib Selesai Sebelum Nonaktifkan Jadwal */}
      <ChecklistRequiredModal
        isOpen={isChecklistRequiredOpen}
        schedule={scheduleForChecklist}
        onClose={() => {
          setIsChecklistRequiredOpen(false);
          setScheduleForChecklist(null);
        }}
        onCompleteAndDeactivate={handleCompleteAndDeactivate}
        isSubmitting={isSubmittingChecklist}
      />

      {/* Restore Schedule Modal */}
      <RestoreScheduleModal
        isOpen={isRestoreModalOpen}
        schedule={scheduleToRestore}
        onClose={() => {
          setIsRestoreModalOpen(false);
          setScheduleToRestore(null);
        }}
        onConfirm={handleConfirmRestore}
        isSubmitting={isSubmittingRestore}
      />

      {selectedScheduleToView && (
        <DetailSchedule
          key={selectedScheduleToView.id}
          schedule={selectedScheduleToView}
          onBack={() => {
            setSelectedScheduleToView(null);
          }}
          onEdit={() => {
            const current = selectedScheduleToView;
            setSelectedScheduleToView(null);
            handleOpenEdit(current);
          }}
          onSubmit={(updatedData) => handleUpdateSchedule(selectedScheduleToView.id, updatedData)}
        />
      )}
    </DashboardLayout>
  );
}
