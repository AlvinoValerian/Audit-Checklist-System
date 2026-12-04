import React, { useState, useEffect, useMemo } from "react";
import {
  CalendarOff,
  Settings2,
  AlertTriangle,
  ShieldAlert,
  Calendar,
  Clock,
  Store,
  Check,
  Info,
  XCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Search,
  X,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { HolidayService } from "@/services/holiday.service";
import { TokoService } from "@/services/toko.service";
import { ScheduleService } from "@/services/schedule.service";
import { AuthService } from "@/lib/auth";
import { Holiday } from "@/types/holiday";
import { AuditSchedule } from "@/types/schedule";

interface CreateHolidayViewProps {
  initialData?: Holiday | null;
  onBack: () => void;
  onSave: (data: any) => Promise<void> | void;
  workspaceId?: string;
  workspaceName?: string;
}

const MAX_REASON_LENGTH = 150;
const QUICK_REASON_CHIPS = [
  "Hari Raya / Libur Nasional",
  "Renovasi Gerai",
  "Stock Opname",
  "Kendala Listrik / Air",
] as const;

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const DAY_NORMALIZE_MAP: Record<string, string> = {
  min: "Min",
  minggu: "Min",
  sen: "Sen",
  senin: "Sen",
  sel: "Sel",
  selasa: "Sel",
  rab: "Rab",
  rabu: "Rab",
  kam: "Kam",
  kamis: "Kam",
  jum: "Jum",
  jumat: "Jum",
  "jum'at": "Jum",
  sab: "Sab",
  sabtu: "Sab",
};

function normalizeDayToken(day?: string): string {
  const raw = String(day || "").trim();
  if (!raw) return "";
  return DAY_NORMALIZE_MAP[raw.toLowerCase()] || raw;
}

function normalizeSchedId(id?: string): string {
  return String(id || "").trim().replace(/^sch-/, "");
}
const MONTH_NAMES = [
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

function cleanDate(d?: string): string {
  return d ? d.substring(0, 10) : "";
}

function formatYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatShortIdDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isSameHolidayRecord(h: Holiday, target?: Holiday | null): boolean {
  if (!target) return false;
  return (
    String(h.id) === String(target.id) ||
    Boolean(h.holidayId && String(h.holidayId) === String(target.id)) ||
    Boolean(target.holidayId && String(h.id) === String(target.holidayId))
  );
}

export default function CreateHolidayView({
  initialData,
  onBack,
  onSave,
  workspaceId,
}: CreateHolidayViewProps) {
  // Default "full" untuk tambah baru agar ringkas & sesuai kasus paling umum
  const [liburType, setLiburType] = useState<"full" | "partial">(
    initialData?.liburType || "full"
  );
  const [selectedSchedules, setSelectedSchedules] = useState<string[]>(
    initialData?.schedules || []
  );

  // Multi-store target state
  const [selectedStores, setSelectedStores] = useState<string[]>(() =>
    initialData?.storeName ? [initialData.storeName] : []
  );
  const [storeOptions, setStoreOptions] = useState<{ id?: string; name: string; location: string }[]>([]);
  const [storeSearch, setStoreSearch] = useState("");
  const [isStoreDropdownOpen, setIsStoreDropdownOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [startDate, setStartDate] = useState(cleanDate(initialData?.startDate));
  const [endDate, setEndDate] = useState(
    cleanDate(initialData?.endDate || initialData?.startDate)
  );
  const [reason, setReason] = useState(initialData?.reason || "");
  const [existingHolidays, setExistingHolidays] = useState<Holiday[]>([]);
  const [allWorkspaceSchedules, setAllWorkspaceSchedules] = useState<AuditSchedule[]>([]);
  const [isLoadingSchedules, setIsLoadingSchedules] = useState<boolean>(true);

  useEffect(() => {
    if (initialData) {
      setLiburType(initialData.liburType || "full");
      setSelectedSchedules(initialData.schedules || []);
      if (initialData.storeName) setSelectedStores([initialData.storeName]);
      setStartDate(cleanDate(initialData.startDate));
      setEndDate(cleanDate(initialData.endDate || initialData.startDate));
      setReason(initialData.reason || "");
    }
  }, [initialData]);

  // Load toko, daftar libur eksisting, dan jadwal audit workspace
  useEffect(() => {
    const loadDynamicData = async () => {
      const activeWs = AuthService.getActiveWorkspace();
      const targetWs = workspaceId || activeWs?.id;

      try {
        const liveHolidays = await HolidayService.fetchAll(targetWs);
        setExistingHolidays(liveHolidays);
      } catch {
        setExistingHolidays(HolidayService.getAll());
      }

      try {
        const liveStores = await TokoService.fetchAll(targetWs);
        if (Array.isArray(liveStores)) {
          const seen = new Set<string>();
          const unique: { id?: string; name: string; location: string }[] = [];
          for (const s of liveStores) {
            const name = (s.name || s.storeName || "").trim();
            if (name && !seen.has(name.toLowerCase())) {
              seen.add(name.toLowerCase());
              unique.push({
                id: s.id,
                name,
                location: s.city || s.address || "Lokasi Toko",
              });
            }
          }
          if (initialData?.storeName && !unique.some((u) => u.name === initialData.storeName)) {
            unique.unshift({
              name: initialData.storeName,
              location: initialData.storeLocation || "Lokasi Toko",
            });
          }
          setStoreOptions(unique);
          if (unique.length === 1 && !initialData) {
            setSelectedStores((prev) => (prev.length === 0 ? [unique[0].name] : prev));
          }
        }
      } catch (err) {
        console.warn("Gagal memuat toko dinamis:", err);
      }

      try {
        setIsLoadingSchedules(true);
        const liveSchedules = await ScheduleService.fetchAll(targetWs);
        if (Array.isArray(liveSchedules)) {
          setAllWorkspaceSchedules(liveSchedules.filter((s) => s.status !== "Dibatalkan"));
        }
      } catch (err) {
        console.warn("Gagal memuat jadwal audit toko:", err);
      } finally {
        setIsLoadingSchedules(false);
      }
    };

    loadDynamicData();
  }, [initialData, workspaceId]);

  const toggleStore = (storeName: string) => {
    if (initialData) {
      setSelectedStores([storeName]);
      setIsStoreDropdownOpen(false);
      return;
    }
    setSelectedStores((prev) =>
      prev.includes(storeName) ? prev.filter((s) => s !== storeName) : [...prev, storeName]
    );
  };

  const removeStore = (storeName: string) => {
    setSelectedStores((prev) => prev.filter((s) => s !== storeName));
  };

  const allSelected = storeOptions.length > 0 && selectedStores.length === storeOptions.length;

  const toggleAllStores = () => {
    if (allSelected) {
      setSelectedStores([]);
    } else {
      setSelectedStores(storeOptions.map((s) => s.name));
    }
  };

  const filteredStores = storeOptions.filter(
    (s) =>
      s.name.toLowerCase().includes(storeSearch.toLowerCase()) ||
      s.location.toLowerCase().includes(storeSearch.toLowerCase())
  );

  // Deteksi bentrok jadwal libur untuk cabang dan rentang tanggal terpilih
  const conflictingHolidays = useMemo(() => {
    if (selectedStores.length === 0 || !startDate) return [];
    const sEnd = endDate || startDate;
    return existingHolidays.filter((h) => {
      if (h.status === "Dibatalkan") return false;
      if (isSameHolidayRecord(h, initialData)) return false;
      if (!selectedStores.includes(h.storeName)) return false;
      const hStart = cleanDate(h.startDate);
      const hEnd = cleanDate(h.endDate) || hStart;
      return startDate <= hEnd && sEnd >= hStart;
    });
  }, [existingHolidays, selectedStores, startDate, endDate, initialData]);

  const isFullConflict = conflictingHolidays.some((h) => h.liburType === "full" || !h.liburType);
  const takenScheduleSet = useMemo(
    () =>
      new Set(
        conflictingHolidays
          .filter((h) => h.liburType === "partial")
          .flatMap((h) => h.schedules || [])
          .map((id) => normalizeSchedId(id))
      ),
    [conflictingHolidays]
  );
  const isScheduleTaken = (id: string) => takenScheduleSet.has(normalizeSchedId(id));

  const today = new Date();
  const todayStr = formatYmd(today);
  const tomorrowStr = formatYmd(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  );

  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    if (initialData?.startDate) {
      const d = new Date(initialData.startDate);
      if (!isNaN(d.getTime())) return new Date(d.getFullYear(), d.getMonth(), 1);
    }
    return new Date();
  });

  const cYear = calendarMonth.getFullYear();
  const cMonth = calendarMonth.getMonth();
  const firstDay = new Date(cYear, cMonth, 1).getDay();
  const daysInMonth = new Date(cYear, cMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(cYear, cMonth, 0).getDate();

  const prevMonthDays = Array.from({ length: firstDay }).map(
    (_, i) => daysInPrevMonth - firstDay + 1 + i
  );
  const currentMonthDays = Array.from({ length: daysInMonth }).map((_, i) => i + 1);
  const totalGridCells = firstDay + daysInMonth;
  const nextMonthDaysCount = totalGridCells % 7 === 0 ? 0 : 7 - (totalGridCells % 7);
  const nextMonthDays = Array.from({ length: nextMonthDaysCount }).map((_, i) => i + 1);

  const isScheduleActiveOnDayName = (schedule: AuditSchedule, dayName: string): boolean => {
    const repeatTime = String((schedule as any).repeat_time || "").toLowerCase();
    const rec = String(schedule.recurrence || "").toLowerCase();

    if (rec === "setiap hari" || repeatTime === "daily") {
      return true;
    }

    let rawDays: string[] = [];
    const sd = (schedule as any).selectedDays;
    if (Array.isArray(sd)) {
      rawDays = sd;
    } else if (typeof sd === "string" && sd.trim()) {
      try {
        const parsed = JSON.parse(sd);
        if (Array.isArray(parsed)) rawDays = parsed;
      } catch {
        rawDays = sd.split(",");
      }
    }

    const normalizedDays = rawDays.map((d) => normalizeDayToken(d)).filter(Boolean);
    if (normalizedDays.length > 0) {
      return normalizedDays.includes(dayName);
    }
    return true;
  };

  const isScheduleActiveOnDate = (schedule: AuditSchedule, dateStr: string): boolean => {
    if (!dateStr) return true;
    const parts = dateStr.split("-").map(Number);
    if (parts.length < 3 || parts.some(isNaN)) return true;

    const repeatTime = String((schedule as any).repeat_time || "").toLowerCase();
    const rec = String(schedule.recurrence || "").toLowerCase();
    const isRecurring =
      rec === "setiap hari" ||
      rec === "hari tertentu" ||
      repeatTime === "daily" ||
      repeatTime === "custom" ||
      repeatTime === "weekly";
    const sStart = cleanDate(schedule.date);
    const sEnd = cleanDate(schedule.endDate);

    if (sStart && dateStr < sStart) return false;
    if (sEnd && (!isRecurring || !sStart || sEnd > sStart) && dateStr > sEnd) return false;
    if (!isRecurring && sStart && (!sEnd || sEnd === sStart)) {
      return dateStr === sStart;
    }

    const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    return isScheduleActiveOnDayName(schedule, DAY_NAMES[dateObj.getDay()]);
  };

  const isScheduleActiveInRange = (
    schedule: AuditSchedule,
    startStr?: string,
    endStr?: string
  ): boolean => {
    if (!startStr) return true;
    const eStr = endStr || startStr;
    const sp = startStr.split("-").map(Number);
    const ep = eStr.split("-").map(Number);
    const curr = new Date(sp[0], sp[1] - 1, sp[2]);
    const end = new Date(ep[0], ep[1] - 1, ep[2]);
    if (isNaN(curr.getTime()) || isNaN(end.getTime())) return true;

    let safety = 0;
    while (curr <= end && safety < 366) {
      if (isScheduleActiveOnDate(schedule, formatYmd(curr))) {
        return true;
      }
      curr.setDate(curr.getDate() + 1);
      safety++;
    }
    return false;
  };

  const selectedStoreSchedules = useMemo(() => {
    return allWorkspaceSchedules.filter((s) => {
      if (selectedStores.length > 0 && !selectedStores.includes(s.storeName)) {
        return false;
      }
      return true;
    });
  }, [allWorkspaceSchedules, selectedStores]);

  const isDateNonOperational = (dateStr: string): boolean => {
    if (selectedStores.length === 0) return false;
    if (selectedStoreSchedules.length === 0) return false;
    return !selectedStoreSchedules.some((s) => isScheduleActiveOnDate(s, dateStr));
  };

  // Helper penentu status jadwal audit hari ini: "completed" | "finished" | "running" | "upcoming"
  const getScheduleStatusToday = (schedule: {
    timeRange?: string;
    time?: string;
    startTime?: string;
    endTime?: string;
    isCompletedToday?: boolean;
    status?: string;
  }): "completed" | "finished" | "running" | "upcoming" => {
    if (schedule.isCompletedToday) {
      return "completed";
    }

    let startStr = schedule.startTime;
    let endStr = schedule.endTime;
    const timeRange = schedule.timeRange || schedule.time;
    if ((!startStr || !endStr) && timeRange) {
      const parts = timeRange.replace(/\b(WIB|WITA|WIT)\b/gi, "").split("-");
      if (parts.length >= 2) {
        if (!startStr) startStr = parts[0].trim();
        if (!endStr) endStr = parts[1].trim();
      }
    }

    if (!startStr && !endStr) {
      if (schedule.status === "Selesai") return "finished";
      return schedule.status === "Sedang Berjalan" ? "running" : "upcoming";
    }

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    let startMinutes: number | null = null;
    let endMinutes: number | null = null;

    if (startStr) {
      const cleanStart = startStr.replace(/\./g, ":").replace(/[^\d:]/g, "");
      const [sH, sM] = cleanStart.split(":").map(Number);
      if (!isNaN(sH)) startMinutes = sH * 60 + (isNaN(sM) ? 0 : sM);
    }
    if (endStr) {
      const cleanEnd = endStr.replace(/\./g, ":").replace(/[^\d:]/g, "");
      const [eH, eM] = cleanEnd.split(":").map(Number);
      if (!isNaN(eH)) endMinutes = eH * 60 + (isNaN(eM) ? 0 : eM);
    }

    if (startMinutes !== null) {
      if (endMinutes !== null) {
        if (endMinutes >= startMinutes) {
          if (currentMinutes > endMinutes) return "finished";
          if (currentMinutes >= startMinutes) return "running";
        } else {
          if (currentMinutes > endMinutes && currentMinutes < startMinutes) return "finished";
          if (currentMinutes >= startMinutes || currentMinutes <= endMinutes) return "running";
        }
      } else if (currentMinutes >= startMinutes) {
        return "running";
      }
    }
    return "upcoming";
  };

  const todayActiveSchedules = selectedStoreSchedules.filter((s) =>
    isScheduleActiveOnDate(s, todayStr)
  );
  const todayTotalCount = todayActiveSchedules.length;
  const todayUnavailableCount = todayActiveSchedules.filter((s) => {
    const st = getScheduleStatusToday(s);
    return st === "completed" || st === "finished" || st === "running";
  }).length;

  const isAllPassedOrRunningToday =
    todayTotalCount > 0 && todayUnavailableCount >= todayTotalCount;
  const isPartialPassedOrRunningToday =
    todayTotalCount > 0 && todayUnavailableCount > 0 && todayUnavailableCount < todayTotalCount;
  const hasPassedOrRunningScheduleToday =
    isAllPassedOrRunningToday || isPartialPassedOrRunningToday;

  const schedules = selectedStoreSchedules
    .filter((s) => (!startDate ? true : isScheduleActiveInRange(s, startDate, endDate)))
    .map((s) => {
      let startStr = s.startTime;
      let endStr = s.endTime;
      if ((!startStr || !endStr) && s.timeRange) {
        const parts = s.timeRange.replace(/\b(WIB|WITA|WIT)\b/gi, "").split("-");
        if (parts.length >= 2) {
          if (!startStr) startStr = parts[0].trim();
          if (!endStr) endStr = parts[1].trim();
        }
      }
      return {
        id: s.id,
        name: s.scheduleName,
        time: s.timeRange,
        desc: s.templateName || "Checklist Operasional",
        startTime: startStr || s.timeRange.split(" - ")[0],
        endTime: endStr,
        storeName: s.storeName,
        recurrence: s.recurrence,
        selectedDays: s.selectedDays,
        isCompletedToday: s.isCompletedToday,
        status: s.status,
      };
    });

  const unavailableScheduleIds = schedules
    .filter((schedule) => {
      if (isScheduleTaken(schedule.id)) return true;
      if (!initialData && startDate && startDate === todayStr) {
        const st = getScheduleStatusToday(schedule);
        if (st === "completed" || st === "finished" || st === "running") {
          return true;
        }
      }
      return false;
    })
    .map((s) => s.id);

  const visibleScheduleIdSet = new Set(schedules.map((s) => s.id));
  const activeSelectedRaw =
    liburType === "full"
      ? schedules.map((s) => s.id)
      : selectedSchedules.filter((id) =>
          isLoadingSchedules ? true : visibleScheduleIdSet.has(id)
        );
  const activeSelected = activeSelectedRaw.filter((id) => !unavailableScheduleIds.includes(id));

  const totalSchedulesCount = schedules.length;
  const diliburkanCount =
    selectedStores.length === 0 || startDate === "" ? 0 : activeSelected.length;
  const berjalanCount =
    selectedStores.length === 0 || startDate === ""
      ? 0
      : Math.max(0, totalSchedulesCount - diliburkanCount - unavailableScheduleIds.length);

  const initialStartDateClean = cleanDate(initialData?.startDate);
  const isDateInPast = Boolean(
    startDate &&
      startDate < todayStr &&
      (!initialData || startDate !== initialStartDateClean)
  );
  const isEndBeforeStart = Boolean(startDate && endDate && endDate < startDate);
  const isTodayAllShiftsPassed = Boolean(
    !initialData &&
      startDate === todayStr &&
      (!endDate || endDate === todayStr) &&
      totalSchedulesCount > 0 &&
      unavailableScheduleIds.length >= totalSchedulesCount
  );
  const hasNoAvailableSchedules = Boolean(
    liburType === "partial" &&
      (initialData && isLoadingSchedules
        ? selectedSchedules.length === 0
        : activeSelected.length === 0)
  );

  const durationDaysComputed = useMemo(() => {
    if (!startDate || !endDate || endDate < startDate) return 0;
    const sp = startDate.split("-").map(Number);
    const ep = endDate.split("-").map(Number);
    const s = new Date(sp[0], sp[1] - 1, sp[2]);
    const e = new Date(ep[0], ep[1] - 1, ep[2]);
    return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  }, [startDate, endDate]);

  const handleCalendarDateClick = (dateStr: string) => {
    if (selectedStores.length === 0) return;
    if (dateStr < todayStr) return;
    if (isDateNonOperational(dateStr)) return;

    if (!startDate || (startDate && endDate && startDate !== endDate)) {
      setStartDate(dateStr);
      setEndDate(dateStr);
    } else if (startDate && (!endDate || startDate === endDate)) {
      if (dateStr < startDate) {
        setStartDate(dateStr);
        setEndDate(startDate);
      } else {
        setEndDate(dateStr);
      }
    }
  };

  const applyQuickDatePreset = (targetDateStr: string) => {
    if (selectedStores.length === 0) {
      toast.info("Pilih cabang toko terlebih dahulu.");
      return;
    }
    if (isDateNonOperational(targetDateStr)) {
      toast.warning("Tidak ada jadwal audit operasional pada tanggal tersebut.");
      return;
    }
    setStartDate(targetDateStr);
    setEndDate(targetDateStr);
    const parts = targetDateStr.split("-").map(Number);
    if (parts.length === 3) {
      setCalendarMonth(new Date(parts[0], parts[1] - 1, 1));
    }
  };

  const toggleSchedule = (id: string) => {
    if (unavailableScheduleIds.includes(id)) return;
    setSelectedSchedules((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleSelectAllSchedules = () => {
    const selectableIds = schedules
      .filter((s) => !unavailableScheduleIds.includes(s.id))
      .map((s) => s.id);
    setSelectedSchedules(selectableIds);
  };

  const handleSaveClick = async () => {
    if (selectedStores.length === 0 || !startDate || !endDate || !reason.trim()) {
      toast.error("Mohon pilih toko, periode tanggal, dan isi alasan libur.");
      return;
    }
    if (reason.length > MAX_REASON_LENGTH) {
      toast.error(`Alasan tidak boleh melebihi ${MAX_REASON_LENGTH} karakter.`);
      return;
    }
    if (!initialData && startDate < todayStr) {
      toast.error("Tanggal mulai libur tidak boleh menggunakan tanggal yang sudah terlewat.");
      return;
    }
    if (initialData && startDate < todayStr && startDate !== initialStartDateClean) {
      toast.error("Tanggal mulai libur tidak boleh diubah ke tanggal yang sudah terlewat.");
      return;
    }
    if (endDate < startDate) {
      toast.error("Tanggal selesai libur tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (isFullConflict) {
      toast.error("Toko sudah diliburkan penuh pada rentang tanggal ini.");
      return;
    }
    if (isTodayAllShiftsPassed) {
      toast.error("Seluruh jadwal audit toko hari ini sedang berjalan atau sudah terlewat jam operasionalnya.");
      return;
    }
    if (
      !initialData &&
      liburType === "partial" &&
      startDate === todayStr &&
      (!endDate || endDate === todayStr) &&
      activeSelected.length === 0 &&
      selectedSchedules.length > 0
    ) {
      toast.error("Jadwal audit yang dipilih sedang berjalan atau sudah terlewat jam operasionalnya untuk hari ini.");
      return;
    }
    if (liburType === "partial" && activeSelected.length === 0) {
      toast.error("Pilih minimal satu jadwal audit untuk libur parsial.");
      return;
    }

    if (liburType === "partial" && selectedStores.length > 1) {
      const storeMissingSchedule = selectedStores.find((storeName) => {
        const hasStoreSchedules = schedules.some((s) => s.storeName === storeName);
        if (!hasStoreSchedules) return false;
        return !schedules.some(
          (s) => s.storeName === storeName && activeSelected.includes(s.id)
        );
      });
      if (storeMissingSchedule) {
        toast.error(
          `Pilih minimal satu jadwal audit untuk "${storeMissingSchedule}" atau hapus toko tersebut dari target.`
        );
        return;
      }
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const durationDays = Math.max(
      1,
      Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    const currentUser = AuthService.getCurrentUser();
    const activeWs = AuthService.getActiveWorkspace();
    const targetWs = workspaceId || activeWs?.id;
    const loggedInName = currentUser?.fullName || currentUser?.email || "Admin";
    const loggedInRole = currentUser?.role || "Admin";

    const items = selectedStores.map((storeName) => {
      const storeObj = storeOptions.find((s) => s.name === storeName);
      const storeScheduleIds = schedules
        .filter((s) => s.storeName === storeName && activeSelected.includes(s.id))
        .map((s) => s.id);
      return {
        storeId: storeObj?.id,
        workspaceId: targetWs,
        storeName,
        storeLocation: storeObj?.location || initialData?.storeLocation || "Lokasi Toko",
        startDate,
        endDate,
        durationDays,
        reason: reason.trim(),
        createdBy: initialData?.createdBy || loggedInName,
        creatorRole: initialData?.creatorRole || loggedInRole,
        status: initialData?.status || "Terjadwal",
        liburType: liburType || "full",
        schedules: storeScheduleIds,
      };
    });

    setIsSubmitting(true);
    try {
      if (initialData) {
        await onSave(items[0]);
      } else {
        await onSave(items);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSaveDisabled =
    isSubmitting ||
    isFullConflict ||
    selectedStores.length === 0 ||
    !startDate ||
    !endDate ||
    !reason.trim() ||
    reason.length > MAX_REASON_LENGTH ||
    isDateInPast ||
    isEndBeforeStart ||
    isTodayAllShiftsPassed ||
    hasNoAvailableSchedules;

  const canInteractCalendar = selectedStores.length > 0;

  return (
    <div className="pb-10">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 mb-1">
            <button onClick={onBack} className="hover:text-[#193f53] transition-colors cursor-pointer">
              Libur Toko & Pengecualian
            </button>
            <span>/</span>
            <span className="text-slate-900 font-semibold">
              {initialData ? "Edit Libur Toko" : "Tambah Libur Toko"}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            {initialData ? "Perbarui Jadwal Libur Toko" : "Atur Libur Operasional Gerai"}
          </h1>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
          <span>Kembali ke Daftar</span>
        </button>
      </div>

      {/* Main 2-Column Compact Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Toko Target, Alasan, dan Cakupan Tipe + Jadwal */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card 1: Toko Target & Alasan Libur */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
            {/* Target Store Multi-Select */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Toko / Cabang Target <span className="text-red-500">*</span>
                </label>
                {!initialData && storeOptions.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllStores}
                    className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {allSelected ? "Hapus Semua" : `Pilih Semua (${storeOptions.length})`}
                  </button>
                )}
              </div>

              {selectedStores.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {selectedStores.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-md text-[11px] font-semibold"
                    >
                      {name.replace("Cabang ", "")}
                      {!initialData && (
                        <button
                          type="button"
                          onClick={() => removeStore(name)}
                          className="text-sky-400 hover:text-sky-600 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}

              <div className="relative">
                <div className="w-full flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus-within:ring-2 focus-within:ring-[#193f53]/20 focus-within:border-[#193f53] transition-all">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={storeSearch}
                    onFocus={() => setIsStoreDropdownOpen(true)}
                    onChange={(e) => {
                      setStoreSearch(e.target.value);
                      setIsStoreDropdownOpen(true);
                    }}
                    placeholder="Cari atau pilih satu/beberapa cabang toko..."
                    className="flex-1 bg-transparent outline-none text-slate-800 placeholder:text-slate-400 text-xs"
                  />
                  {storeSearch && (
                    <button
                      type="button"
                      onClick={() => setStoreSearch("")}
                      className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      title="Hapus pencarian"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsStoreDropdownOpen((v) => !v)}
                    className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Buka daftar toko"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isStoreDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {isStoreDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setIsStoreDropdownOpen(false)}
                    />
                    <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden max-h-56 overflow-y-auto">
                      <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>Daftar Toko ({filteredStores.length})</span>
                        {selectedStores.length > 0 && (
                          <span className="text-sky-600 font-bold">
                            {selectedStores.length} terpilih
                          </span>
                        )}
                      </div>

                      {!initialData && (
                        <label className="flex items-center gap-3 px-3.5 py-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleAllStores}
                            className="w-3.5 h-3.5 rounded accent-[#193f53] cursor-pointer"
                          />
                          <span className="text-xs font-semibold text-slate-700 flex-1">
                            Pilih Semua Toko ({storeOptions.length})
                          </span>
                          {allSelected && <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                        </label>
                      )}

                      {filteredStores.length === 0 ? (
                        <div className="py-5 text-center text-xs text-slate-400">
                          Tidak ada toko yang cocok dengan &quot;{storeSearch}&quot;
                        </div>
                      ) : (
                        filteredStores.map((store) => {
                          const checked = selectedStores.includes(store.name);
                          return (
                            <label
                              key={store.name}
                              onClick={(e) => {
                                e.preventDefault();
                                toggleStore(store.name);
                              }}
                              className="flex items-center gap-3 px-3.5 py-2 hover:bg-slate-50 cursor-pointer transition-colors"
                            >
                              <input
                                type={initialData ? "radio" : "checkbox"}
                                name="holidayStoreSelection"
                                checked={checked}
                                onChange={() => {}}
                                className="w-3.5 h-3.5 rounded accent-[#193f53] cursor-pointer"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-800 truncate">
                                  {store.name}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {store.location}
                                </p>
                              </div>
                              {checked && <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Alasan Libur + Quick Chips */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Alasan Libur / Keterangan <span className="text-red-500">*</span>
                </label>
                <span
                  className={`text-[10px] font-semibold ${
                    reason.length >= MAX_REASON_LENGTH
                      ? "text-rose-500"
                      : reason.length >= MAX_REASON_LENGTH * 0.8
                      ? "text-amber-600"
                      : "text-slate-400"
                  }`}
                >
                  {reason.length}/{MAX_REASON_LENGTH}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_REASON_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setReason(chip)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                      reason.trim() === chip
                        ? "bg-[#193f53] text-white border-[#193f53]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                maxLength={MAX_REASON_LENGTH}
                value={reason}
                onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON_LENGTH))}
                placeholder={`Contoh: Renovasi area dapur / Libur Nasional (maks ${MAX_REASON_LENGTH} karakter)...`}
                className={`w-full px-3.5 py-2 bg-white border rounded-lg text-xs font-medium focus:outline-none focus:ring-2 transition-all resize-none ${
                  reason.length >= MAX_REASON_LENGTH
                    ? "border-amber-300 focus:ring-amber-500/20 focus:border-amber-500"
                    : "border-slate-200 focus:ring-[#193f53]/20 focus:border-[#193f53]"
                }`}
              />
            </div>
          </div>

          {/* Card 2: Cakupan Libur (Tipe Libur Menyatu dengan Jadwal Tersedia) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Cakupan &amp; Jadwal Audit Terdampak
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Pilih apakah seluruh jadwal diliburkan penuh atau hanya shift tertentu.
                </p>
              </div>

              {/* Segmented Toggle Tipe Libur langsung di header jadwal */}
              <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0">
                <button
                  type="button"
                  onClick={() => setLiburType("full")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    liburType === "full"
                      ? "bg-orange-500 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <CalendarOff className="w-3.5 h-3.5" />
                  <span>Libur Penuh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLiburType("partial")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    liburType === "partial"
                      ? "bg-[#193f53] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Jadwal Tertentu</span>
                </button>
              </div>
            </div>

            {selectedStores.length === 0 || !startDate ? (
              <div className="py-6 px-4 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/70">
                <Store className="w-6 h-6 text-slate-300 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-700">
                  Pilih Cabang Toko &amp; Tanggal di Peta Libur
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Daftar jadwal audit operasional cabang pada tanggal tersebut akan tampil otomatis di sini.
                </p>
              </div>
            ) : (
              <>
                {/* Status / Conflict Alerts */}
                {isFullConflict && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-red-50/70 border-red-200 text-red-800">
                    <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold">Toko Sudah Diliburkan Penuh</p>
                      <p className="text-[11px] opacity-90">
                        Salah satu toko terpilih sudah memiliki libur penuh (Full) pada rentang tanggal ini.
                      </p>
                    </div>
                  </div>
                )}

                {isTodayAllShiftsPassed && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-amber-50/80 border-amber-200 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold">Seluruh Shift Hari Ini Sudah Berjalan / Terlewat</p>
                      <p className="text-[11px] opacity-90">
                        Jadwal yang sedang atau sudah berjalan hari ini tidak dapat diliburkan. Pilih tanggal besok atau setelahnya.
                      </p>
                    </div>
                  </div>
                )}

                {!isTodayAllShiftsPassed &&
                  hasNoAvailableSchedules &&
                  liburType === "partial" &&
                  startDate === todayStr &&
                  (!endDate || endDate === todayStr) && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-amber-50/80 border-amber-200 text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold">Pilih Minimal 1 Shift yang Belum Berjalan</p>
                        <p className="text-[11px] opacity-90">
                          Jadwal yang sedang berjalan atau sudah terlewat hari ini tidak dapat diliburkan secara parsial.
                        </p>
                      </div>
                    </div>
                  )}

                {/* Tampilan Libur Penuh: Selalu tampilkan daftar jadwal dengan status libur */}
                {!isFullConflict && liburType === "full" && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 p-3 rounded-xl border bg-orange-50/50 border-orange-200 text-orange-900">
                      <CalendarOff className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold">
                          Mode Libur Penuh: {diliburkanCount} dari {totalSchedulesCount} jadwal otomatis diliburkan
                        </p>
                        <p className="text-[11px] opacity-85">
                          Seluruh jadwal aktif pada periode ini otomatis dinonaktifkan untuk auditor.
                        </p>
                      </div>
                    </div>

                    {isLoadingSchedules ? (
                      <div className="p-6 text-center border border-slate-200 rounded-xl bg-slate-50 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#193f53]" />
                        <span className="text-xs text-slate-500 font-medium">
                          Memuat jadwal audit...
                        </span>
                      </div>
                    ) : schedules.length === 0 ? (
                      <div className="p-5 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/80">
                        <Clock className="w-5 h-5 text-slate-300 mx-auto mb-1.5" />
                        <p className="text-xs font-semibold text-slate-700">
                          Tidak ada jadwal audit aktif pada tanggal yang dipilih
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {schedules.map((schedule) => {
                          const isTaken = isScheduleTaken(schedule.id);
                          const isUnavailable = unavailableScheduleIds.includes(schedule.id);
                          const schedStatus =
                            startDate === todayStr ? getScheduleStatusToday(schedule) : "upcoming";
                          const isRunning = schedStatus === "running";
                          return (
                            <div
                              key={schedule.id}
                              className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-xs ${
                                isUnavailable
                                  ? "border-slate-200 bg-slate-50 opacity-65"
                                  : "border-red-200 bg-red-50/35"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                    isUnavailable
                                      ? "bg-slate-200 text-slate-500"
                                      : "bg-red-100 text-red-600"
                                  }`}
                                >
                                  <CalendarOff className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-bold text-slate-900 truncate">
                                      {schedule.name}
                                    </p>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                        isUnavailable
                                          ? "bg-slate-200 text-slate-600"
                                          : "bg-red-100 text-red-700"
                                      }`}
                                    >
                                      {isTaken
                                        ? "SUDAH DILIBURKAN"
                                        : isRunning
                                        ? "SEDANG BERJALAN"
                                        : schedStatus === "completed"
                                        ? "SUDAH SELESAI"
                                        : isUnavailable
                                        ? "SUDAH TERLEWAT"
                                        : "DILIBURKAN"}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    {selectedStores.length > 1 ? `${schedule.storeName} • ` : ""}
                                    {schedule.time} • {schedule.desc}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Tampilan Jadwal Tertentu (Partial): Daftar Checkbox Interaktif */}
                {!isFullConflict && liburType === "partial" && (
                  <div className="space-y-2.5">
                    {isLoadingSchedules ? (
                      <div className="p-6 text-center border border-slate-200 rounded-xl bg-slate-50 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#193f53]" />
                        <span className="text-xs text-slate-500 font-medium">
                          Memuat jadwal audit...
                        </span>
                      </div>
                    ) : schedules.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/80">
                        <Clock className="w-6 h-6 text-slate-300 mx-auto mb-1.5" />
                        <p className="text-xs font-semibold text-slate-700">
                          Tidak ada jadwal audit aktif pada tanggal yang dipilih
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500 font-medium">
                            Centang jadwal yang ingin diliburkan ({activeSelected.length} dipilih):
                          </span>
                          <div className="flex items-center gap-2.5 font-semibold shrink-0 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={handleSelectAllSchedules}
                              className="text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedSchedules([])}
                              className="text-rose-600 hover:text-rose-700 cursor-pointer whitespace-nowrap"
                            >
                              Hapus Semua
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {schedules.map((schedule) => {
                            const isTaken = isScheduleTaken(schedule.id);
                            const isUnavailable = unavailableScheduleIds.includes(schedule.id);
                            const schedStatus =
                              startDate === todayStr
                                ? getScheduleStatusToday(schedule)
                                : "upcoming";
                            const isRunning = schedStatus === "running";
                            const isLibur = isUnavailable || activeSelected.includes(schedule.id);

                            return (
                              <div
                                key={schedule.id}
                                onClick={() => !isUnavailable && toggleSchedule(schedule.id)}
                                className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                                  !isUnavailable ? "cursor-pointer" : "cursor-not-allowed"
                                } ${
                                  isUnavailable
                                    ? "border-slate-200 bg-slate-50 opacity-60 grayscale"
                                    : isLibur
                                    ? "border-red-200 bg-red-50/35"
                                    : "border-slate-200 bg-white hover:border-slate-300"
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div
                                    className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      isLibur && !isUnavailable
                                        ? "bg-red-500 border-red-500 text-white"
                                        : "border-slate-300 bg-white"
                                    }`}
                                  >
                                    {isLibur && !isUnavailable && <Check className="w-3 h-3" />}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <h4 className="text-xs font-bold text-slate-900 truncate">
                                        {schedule.name}
                                      </h4>
                                      {isUnavailable ? (
                                        <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-slate-200 text-slate-600">
                                          {isTaken
                                            ? "SUDAH DILIBURKAN"
                                            : isRunning
                                            ? "SEDANG BERJALAN"
                                            : schedStatus === "completed"
                                            ? "SUDAH SELESAI"
                                            : "SUDAH TERLEWAT"}
                                        </span>
                                      ) : (
                                        <span
                                          className={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded ${
                                            isLibur
                                              ? "bg-red-100 text-red-600"
                                              : "bg-emerald-100 text-emerald-700"
                                          }`}
                                        >
                                          {isLibur ? "DILIBURKAN" : "TETAP BERJALAN"}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                      {selectedStores.length > 1 ? `${schedule.storeName} • ` : ""}
                                      {schedule.time} • {schedule.desc}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Peta Libur + Ringkasan Dampak & Tombol Simpan */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 3: Peta Libur (Pemilih Tanggal Utama + Indikator Status Operasional) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Peta Libur &amp; Pilih Tanggal <span className="text-red-500">*</span>
                </h2>
                <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                  {canInteractCalendar
                    ? "Klik tanggal mulai lalu tanggal selesai pada kalender."
                    : "Pilih toko target di kiri untuk mengaktifkan kalender."}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => applyQuickDatePreset(todayStr)}
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                    startDate === todayStr && endDate === todayStr
                      ? "bg-[#193f53] text-white border-[#193f53]"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickDatePreset(tomorrowStr)}
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                    startDate === tomorrowStr && endDate === tomorrowStr
                      ? "bg-[#193f53] text-white border-[#193f53]"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Besok
                </button>
                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate("");
                      setEndDate("");
                    }}
                    className="whitespace-nowrap shrink-0 px-2 py-1 rounded-md text-[10px] font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Reset tanggal"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Compact Range Display + Optional Fast Date Inputs */}
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <span className="text-[9px] font-bold text-slate-400 uppercase block mb-0.5">
                  Mulai
                </span>
                <input
                  type="date"
                  disabled={!canInteractCalendar}
                  min={initialData ? undefined : todayStr}
                  value={startDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStartDate(val);
                    if (!val) {
                      setEndDate("");
                      return;
                    }
                    const d = new Date(val);
                    if (!isNaN(d.getTime())) {
                      setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                    }
                    if (!endDate || val > endDate) setEndDate(val);
                  }}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#193f53]/20 focus:border-[#193f53] disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>
              <div className="relative">
                <span className="text-[9px] font-bold text-slate-400 uppercase block mb-0.5">
                  Selesai
                </span>
                <input
                  type="date"
                  disabled={!canInteractCalendar}
                  min={startDate || todayStr}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#193f53]/20 focus:border-[#193f53] disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {(isDateInPast || isEndBeforeStart) && (
              <p className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                {isDateInPast
                  ? "Tanggal mulai tidak boleh di masa lampau."
                  : "Tanggal selesai tidak boleh lebih awal dari tanggal mulai."}
              </p>
            )}

            {/* Calendar Month Navigation */}
            <div className="p-3 bg-slate-50/90 border border-slate-200 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                <span className="text-[11px] font-bold text-slate-800">
                  {MONTH_NAMES[cMonth]} {cYear}
                </span>
                <div className="flex items-center bg-white border border-slate-200 rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date(cYear, cMonth - 1, 1))}
                    className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors cursor-pointer"
                    title="Bulan Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date(cYear, cMonth + 1, 1))}
                    className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors cursor-pointer"
                    title="Bulan Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {DAY_NAMES.map((d, idx) => (
                  <div
                    key={d}
                    className={`text-[9px] font-bold py-0.5 ${
                      idx === 0 ? "text-red-500" : "text-slate-500"
                    }`}
                  >
                    {d}
                  </div>
                ))}

                {prevMonthDays.map((d, i) => (
                  <div
                    key={`prev-${i}`}
                    className="h-8 rounded-lg bg-slate-100/40 text-slate-300 flex items-center justify-center text-[10px] cursor-not-allowed"
                  >
                    {d}
                  </div>
                ))}

                {currentMonthDays.map((d) => {
                  const dateStr = `${cYear}-${String(cMonth + 1).padStart(2, "0")}-${String(
                    d
                  ).padStart(2, "0")}`;
                  const holidaysOnDate = existingHolidays.filter((h) => {
                    if (selectedStores.length === 0) return false;
                    if (h.status === "Dibatalkan") return false;
                    if (isSameHolidayRecord(h, initialData)) return false;
                    if (!selectedStores.includes(h.storeName)) return false;
                    const hStart = cleanDate(h.startDate);
                    const hEnd = cleanDate(h.endDate) || hStart;
                    return dateStr >= hStart && dateStr <= hEnd;
                  });

                  const isFullHoliday = holidaysOnDate.some(
                    (h) => h.liburType === "full" || !h.liburType
                  );
                  const isPartialHoliday =
                    !isFullHoliday && holidaysOnDate.some((h) => h.liburType === "partial");

                  const isNonOperational = isDateNonOperational(dateStr);
                  const isPast = dateStr < todayStr;
                  const isToday = dateStr === todayStr;
                  const isSelectedStart = startDate === dateStr;
                  const isSelectedEnd = endDate === dateStr;
                  const isInRange = Boolean(
                    startDate && endDate && dateStr >= startDate && dateStr <= endDate
                  );

                  let cellCls =
                    "bg-white text-slate-700 hover:bg-blue-50/70 hover:border-blue-300 hover:text-blue-700 border-slate-200 cursor-pointer shadow-2xs";

                  if (!canInteractCalendar) {
                    cellCls =
                      "bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-60";
                  } else if (isPast) {
                    cellCls = "bg-slate-100/60 text-slate-300 border-slate-100 cursor-not-allowed";
                  } else if (isNonOperational) {
                    cellCls =
                      "bg-slate-100/70 text-slate-300/80 border-slate-200/50 cursor-not-allowed select-none";
                  } else if (isFullHoliday) {
                    cellCls =
                      "bg-red-500 text-white font-bold border-red-600 shadow-xs hover:bg-red-600 cursor-pointer";
                    if (isInRange) cellCls += " ring-2 ring-blue-600 ring-offset-1";
                  } else if (isPartialHoliday) {
                    cellCls =
                      "bg-amber-300 text-amber-950 font-bold border-amber-400 shadow-xs hover:bg-amber-400 cursor-pointer";
                    if (isInRange) cellCls += " ring-2 ring-blue-600 ring-offset-1";
                  } else if (isToday && isAllPassedOrRunningToday) {
                    cellCls =
                      "bg-emerald-600 text-white font-bold border-emerald-700 shadow-xs hover:bg-emerald-700 cursor-pointer";
                    if (isInRange) cellCls += " ring-2 ring-[#193f53] ring-offset-1";
                  } else if (isToday && isPartialPassedOrRunningToday) {
                    cellCls =
                      "bg-emerald-300 text-emerald-950 font-bold border-emerald-400 shadow-xs hover:bg-emerald-400 cursor-pointer";
                    if (isInRange) cellCls += " ring-2 ring-[#193f53] ring-offset-1";
                  } else if (isInRange) {
                    if (isSelectedStart || isSelectedEnd) {
                      cellCls =
                        "bg-[#193f53] text-white font-bold border-[#193f53] shadow-xs cursor-pointer";
                    } else {
                      cellCls =
                        "bg-blue-100/80 text-blue-900 font-semibold border-blue-200 cursor-pointer";
                    }
                  } else if (isToday) {
                    cellCls =
                      "bg-white text-blue-700 font-bold border-blue-400 ring-1 ring-blue-400 cursor-pointer";
                  }

                  const holidayReasonTooltip = holidaysOnDate
                    .map(
                      (h) =>
                        `${h.liburType === "partial" ? "Libur Sebagian" : "Libur Penuh"} (${
                          h.storeName
                        }): ${h.reason || "-"}`
                    )
                    .join("\n");

                  const tooltipText = !canInteractCalendar
                    ? "Pilih cabang toko terlebih dahulu"
                    : isPast
                    ? "Tanggal sudah terlewat"
                    : isNonOperational
                    ? "Tidak ada jadwal audit pada hari ini"
                    : holidayReasonTooltip
                    ? holidayReasonTooltip
                    : isToday && isAllPassedOrRunningToday
                    ? "Semua jadwal hari ini sedang berjalan atau telah selesai/terlewat (tidak dapat diliburkan)"
                    : isToday && isPartialPassedOrRunningToday
                    ? "Sebagian jadwal hari ini sedang berjalan atau telah selesai/terlewat"
                    : undefined;

                  return (
                    <button
                      type="button"
                      key={d}
                      disabled={!canInteractCalendar || isPast || isNonOperational}
                      onClick={() => handleCalendarDateClick(dateStr)}
                      title={tooltipText}
                      className={`h-8 rounded-lg border flex flex-col items-center justify-center relative transition-all text-[11px] ${cellCls}`}
                    >
                      <span>{d}</span>
                      {isToday &&
                        !hasPassedOrRunningScheduleToday &&
                        !isNonOperational &&
                        !isInRange &&
                        !isFullHoliday &&
                        !isPartialHoliday && (
                          <span className="w-1 h-1 rounded-full bg-blue-600 absolute bottom-0.5" />
                        )}
                    </button>
                  );
                })}

                {nextMonthDays.map((d, i) => (
                  <div
                    key={`next-${i}`}
                    className="h-8 rounded-lg bg-slate-100/40 text-slate-300 flex items-center justify-center text-[10px] cursor-not-allowed"
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* Legend Ringkas */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2 border-t border-slate-200 text-[9.5px] text-slate-500">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-[#193f53]" /> Terpilih
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-red-500" /> Libur Penuh
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-amber-400" /> Libur Sebagian
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-emerald-600" /> Shift Selesai/Berjalan
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-emerald-300 border border-emerald-400" /> Berjalan Sebagian
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="w-2 h-2 rounded bg-slate-200 border border-slate-300" /> Non-Aktif
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Ringkasan Dampak & Tombol Aksi */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#193f53]" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Ringkasan Dampak
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                  liburType === "full"
                    ? "bg-orange-100 text-orange-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                {liburType === "full" ? "LIBUR PENUH" : "JADWAL TERTENTU"}
              </span>
            </div>

            <div className="px-5 py-3.5 bg-slate-50/50 border-b border-slate-100 space-y-2 text-[11px]">
              <div className="flex justify-between items-center gap-2">
                <span className="text-slate-500">Toko Target</span>
                <span className="font-bold text-slate-900 text-right truncate">
                  {selectedStores.length === 0
                    ? "Belum dipilih"
                    : selectedStores.length === 1
                    ? selectedStores[0]
                    : `${selectedStores.length} Cabang Dipilih`}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-slate-500">Periode Libur</span>
                <span className="font-bold text-slate-900 text-right">
                  {!startDate
                    ? "Belum dipilih"
                    : startDate === endDate || !endDate
                    ? `${formatShortIdDate(startDate)} (1 Hari)`
                    : `${formatShortIdDate(startDate)} - ${formatShortIdDate(
                        endDate
                      )} (${durationDaysComputed} Hari)`}
                </span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex justify-between items-end">
                <div className="text-center flex-1">
                  <div className="text-2xl font-extrabold text-red-500 leading-none mb-1">
                    {diliburkanCount}
                  </div>
                  <div className="text-[10px] font-semibold text-red-600">Jadwal Diliburkan</div>
                </div>
                <div className="w-px h-9 bg-slate-200 mx-2" />
                <div className="text-center flex-1">
                  <div className="text-2xl font-extrabold text-emerald-500 leading-none mb-1">
                    {berjalanCount}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-600">Tetap Berjalan</div>
                </div>
              </div>

              <div>
                <div className="w-full h-1.5 rounded-full flex overflow-hidden mb-1.5 bg-slate-100">
                  <div
                    className="h-full bg-red-500 transition-all duration-500"
                    style={{
                      width: `${
                        (diliburkanCount / (totalSchedulesCount > 0 ? totalSchedulesCount : 1)) *
                        100
                      }%`,
                    }}
                  />
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{
                      width: `${
                        (berjalanCount / (totalSchedulesCount > 0 ? totalSchedulesCount : 1)) * 100
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[9px] font-bold text-slate-400">
                  <span className={diliburkanCount > 0 ? "text-red-500" : ""}>
                    {Math.round(
                      (diliburkanCount / (totalSchedulesCount > 0 ? totalSchedulesCount : 1)) * 100
                    )}
                    % Diliburkan
                  </span>
                  <span className={berjalanCount > 0 ? "text-emerald-500" : ""}>
                    {Math.round(
                      (berjalanCount / (totalSchedulesCount > 0 ? totalSchedulesCount : 1)) * 100
                    )}
                    % Berjalan
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-100 flex items-start gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-[10px] text-amber-800 leading-relaxed">
                  Jadwal yang diliburkan akan otomatis membebaskan auditor pada periode ini dan tercatat di log.
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onBack}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveClick}
                  disabled={isSaveDisabled}
                  className={`flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                    isSaveDisabled
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                      : "bg-[#193f53] hover:bg-[#143343] active:scale-[0.99] text-white cursor-pointer"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {initialData
                          ? "Simpan Perubahan"
                          : selectedStores.length > 1
                          ? `Simpan Libur (${selectedStores.length} Toko)`
                          : "Simpan Libur Toko"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
