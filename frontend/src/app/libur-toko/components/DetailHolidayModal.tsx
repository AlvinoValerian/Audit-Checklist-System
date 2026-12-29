import React, { useState, useEffect } from "react";
import { X, Store, Calendar, Clock, Info, Pencil, Loader2 } from "lucide-react";
import { Holiday, HolidayStatus } from "@/types/holiday";
import { ScheduleService } from "@/services/schedule.service";
import { AuditSchedule } from "@/types/schedule";

interface DetailHolidayModalProps {
  isOpen: boolean;
  holiday: Holiday | null;
  onClose: () => void;
  onEdit: () => void; 
}

export default function DetailHolidayModal({ isOpen, holiday, onClose, onEdit }: DetailHolidayModalProps) {
  const [storeSchedules, setStoreSchedules] = useState<AuditSchedule[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (holiday && isOpen) {
      setIsLoading(true);
      ScheduleService.fetchAll(holiday.workspaceId)
        .then((res) => {
          if (Array.isArray(res)) {
            setStoreSchedules(res.filter((s) => s.storeName === holiday.storeName && s.status !== "Dibatalkan"));
          }
        })
        .catch((e) => console.warn("Gagal memuat jadwal toko:", e))
        .finally(() => setIsLoading(false));
    }
  }, [holiday, isOpen]);

  if (!isOpen || !holiday) return null;

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formattedPeriod = holiday.startDate === holiday.endDate 
    ? formatDate(holiday.startDate)
    : `${formatDate(holiday.startDate)} - ${formatDate(holiday.endDate)}`;

  const isScheduleActiveOnDayName = (schedule: AuditSchedule, dayName: string): boolean => {
    if (schedule.recurrence === "Setiap Hari" || (schedule as any).repeat_time === "daily") {
      if (!schedule.selectedDays || schedule.selectedDays.length === 0 || schedule.selectedDays.length >= 7) {
        return true;
      }
      return schedule.selectedDays.includes(dayName);
    }
    if (Array.isArray(schedule.selectedDays) && schedule.selectedDays.length > 0) {
      return schedule.selectedDays.includes(dayName);
    }
    if (typeof (schedule as any).selectedDays === "string") {
      const arr = ((schedule as any).selectedDays as string).split(",").map((d) => d.trim()).filter(Boolean);
      if (arr.length > 0) return arr.includes(dayName);
    }
    return true;
  };

  const isScheduleActiveInRange = (schedule: AuditSchedule, startStr?: string, endStr?: string): boolean => {
    if (!startStr) return true;
    const eStr = endStr || startStr;
    const startParts = startStr.split("-").map(Number);
    const endParts = eStr.split("-").map(Number);
    const curr = new Date(startParts[0], startParts[1] - 1, startParts[2]);
    const end = new Date(endParts[0], endParts[1] - 1, endParts[2]);
    if (isNaN(curr.getTime()) || isNaN(end.getTime())) return true;

    const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const daysInRange = new Set<string>();
    let safety = 0;
    while (curr <= end && safety < 366) {
      daysInRange.add(dayNames[curr.getDay()]);
      curr.setDate(curr.getDate() + 1);
      safety++;
    }

    return Array.from(daysInRange).some((dayName) => isScheduleActiveOnDayName(schedule, dayName));
  };

  const matchingSchedules = storeSchedules.filter((s) => {
    if (!holiday.startDate) return true;
    return isScheduleActiveInRange(s, holiday.startDate, holiday.endDate);
  });

  const totalJadwal = matchingSchedules.length;
  const isFullLibur = holiday.liburType === "full" || !holiday.liburType;
  const diliburkanCount = isFullLibur
    ? totalJadwal
    : matchingSchedules.filter((s) => holiday.schedules?.includes(s.id)).length;
  const berjalanCount = Math.max(0, totalJadwal - diliburkanCount);

  const getStatusClass = (status: HolidayStatus) => {
    if (status === "Terjadwal") return "hm-app-badge--neutral";
    if (status === "Selesai") return "hm-app-badge--success";
    return "hm-app-badge--error";
  };

  return (
    <div
      className="hm-modal-backdrop"
      style={{ zIndex: 450 }}
      role="dialog"
      aria-modal="true"
      aria-label="Detail Libur Toko"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hm-modal-panel max-w-2xl">
        {/* Header Section */}
        <div className="hm-modal-head">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="hm-app-badge hm-app-badge--neutral">
                {holiday.liburType === "partial" ? "Libur Sebagian (Partial)" : "Libur Toko Penuh (Full)"}
              </span>
              <span className={`hm-app-badge ${getStatusClass(holiday.status)}`}>
                {holiday.status}
              </span>
            </div>
            <h2 className="hm-modal-title">Detail Libur Toko &amp; Pengecualian</h2>
            <p className="hm-modal-subtitle">
              Informasi lengkap penetapan hari libur operasional dan status jadwal audit cabang.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="hm-modal-body space-y-5">
          {/* Main Info Card */}
          <div className="hm-app-well border border-[var(--color-rule)] p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
              <div className="flex gap-3">
                <Store className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-0.5">Nama Toko</div>
                  <div className="text-sm font-semibold text-[var(--color-ink)]">{holiday.storeName}</div>
                  <div className="text-xs text-[var(--color-muted)] mt-0.5">{holiday.storeLocation}</div>
                </div>
              </div>

              <div className="flex gap-3">
                <Calendar className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-0.5">Periode Libur</div>
                  <div className="text-sm font-semibold text-[var(--color-ink)] hm-app-num">{formattedPeriod}</div>
                  <div className="text-xs text-[var(--color-muted)] mt-0.5 hm-app-num">
                    (Durasi: {holiday.durationDays} Hari Operasional)
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[var(--color-rule)]">
              <div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">Alasan Penetapan Libur</div>
                <p className="text-xs text-[var(--color-ink)] leading-relaxed font-medium break-words max-h-28 overflow-y-auto pr-1">{holiday.reason}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">Dibuat Oleh</div>
                <div className="text-xs font-semibold text-[var(--color-ink)] flex items-baseline gap-1">
                  {holiday.createdBy} <span className="font-normal text-[var(--color-muted)]">({holiday.creatorRole})</span>
                </div>
              </div>
            </div>
          </div>

          {/* Impact Summary */}
          <div>
            <div className="flex justify-between items-end mb-3">
              <h3 className="text-sm font-semibold text-[var(--color-ink)] font-[var(--font-display)]">Ringkasan Dampak Jadwal Toko</h3>
              <div className="text-xs text-[var(--color-muted)] hm-app-num">Periode {formattedPeriod}</div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3.5 text-center">
                <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1.5">Total Jadwal di Toko</div>
                <div className="hm-app-num text-xl font-semibold text-[var(--color-ink)]">{totalJadwal}</div>
              </div>
              <div className="hm-app-well--danger p-3.5 text-center">
                <div className="text-[11px] font-semibold mb-1.5">Jadwal Diliburkan</div>
                <div className="hm-app-num text-xl font-semibold">{diliburkanCount} Libur</div>
              </div>
              <div className="hm-app-well--success p-3.5 text-center">
                <div className="text-[11px] font-semibold mb-1.5">Tetap Berjalan</div>
                <div className="hm-app-num text-xl font-semibold">{berjalanCount} Berjalan</div>
              </div>
            </div>

            <div className="hm-app-well border border-[var(--color-rule)] flex items-center gap-2 px-4 py-3">
              <Info className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
              <p className="text-xs text-[var(--color-muted)] font-medium">
                {holiday.liburType === "partial"
                  ? "Sebagian jadwal audit dinonaktifkan sesuai pengecualian yang diatur."
                  : "Semua aktivitas jadwal audit di cabang ini dinonaktifkan sementara selama periode libur."}
              </p>
            </div>
          </div>

          {/* Schedule Status List */}
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-3 font-[var(--font-display)]">
              Status Jadwal Audit di Toko Ini
            </h3>
            <div className="border border-[var(--color-rule)] rounded-[var(--radius-input)] overflow-hidden divide-y divide-[var(--color-rule)]">
              {isLoading ? (
                <div className="p-6 text-center flex items-center justify-center gap-2 text-[var(--color-muted)] text-xs font-medium">
                  <Loader2 className="w-4 h-4 motion-safe:animate-spin text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Memuat jadwal toko…</span>
                </div>
              ) : matchingSchedules.length === 0 ? (
                <div className="p-6 text-center text-[var(--color-muted)] text-xs">
                  Tidak ada jadwal audit pada hari operasional periode libur ini.
                </div>
              ) : (
                matchingSchedules.map((schedule) => {
                  const isLibur = isFullLibur || holiday.schedules?.includes(schedule.id);
                  return (
                    <div key={schedule.id} className="p-3.5 flex items-center justify-between bg-[var(--color-paper)]">
                      <div className="flex items-center gap-3">
                        <Clock className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                        <div>
                          <div className="text-xs font-semibold text-[var(--color-ink)]">{schedule.scheduleName}</div>
                          <div className="text-[11px] text-[var(--color-muted)] hm-app-num">Waktu: {schedule.timeRange}</div>
                        </div>
                      </div>
                      {isLibur ? (
                        <span className="hm-app-badge hm-app-badge--error">Libur</span>
                      ) : (
                        <span className="hm-app-badge hm-app-badge--success">Berjalan</span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--color-rule)] flex justify-end items-center gap-2.5 bg-[var(--color-paper-2)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="hm-app-btn hm-app-btn--secondary px-5 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            Tutup
          </button>
          {holiday.status !== "Selesai" && holiday.status !== "Dibatalkan" && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit();
              }}
              className="hm-app-btn hm-app-btn--primary px-5 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Libur Toko</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
