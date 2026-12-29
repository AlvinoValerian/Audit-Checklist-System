"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, Info, Loader2 } from "lucide-react";
import { AuditSchedule } from "@/types/schedule";

interface RestoreScheduleModalProps {
  isOpen: boolean;
  schedule: AuditSchedule | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function RestoreScheduleModal({
  isOpen,
  schedule,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreScheduleModalProps) {
  if (!isOpen || !schedule) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Konfirmasi Pengaktifan Kembali Jadwal"
      subtitle="Pemulihan penugasan jadwal audit cabang di Workspace operasional."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <p className="text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin mengaktifkan kembali jadwal audit{" "}
          <strong className="font-semibold text-[var(--color-ink)]">
            {schedule.scheduleName}
          </strong>{" "}
          di{" "}
          <strong className="font-semibold text-[var(--color-ink)]">
            {schedule.storeName}
          </strong>
          ? Status jadwal akan diubah kembali menjadi{" "}
          <span className="font-semibold text-[var(--color-success-ink)]">Terjadwal</span>.
        </p>

        <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Nama Jadwal:</span>
            <span className="font-semibold text-[var(--color-ink)] text-right">
              {schedule.scheduleName}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Cabang Toko:</span>
            <span className="font-semibold text-[var(--color-ink)] text-right">
              {schedule.storeName} ({schedule.storeLocation})
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Waktu &amp; Frekuensi:</span>
            <span className="font-semibold text-[var(--color-ink)] hm-app-num">
              {schedule.timeRange} · {schedule.recurrence}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Auditor:</span>
            <span className="font-semibold text-[var(--color-ink)]">
              {schedule.auditorName || "-"}
            </span>
          </div>
          <div className="flex justify-between items-center pt-1.5 border-t border-[var(--color-rule)]">
            <span className="text-[var(--color-muted)] font-medium">Status Jadwal:</span>
            <span className="hm-app-badge hm-app-badge--success">
              Akan Diaktifkan (Terjadwal)
            </span>
          </div>
        </div>

        <div className="hm-app-well--success flex items-start gap-2.5 p-3.5 leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Setelah diaktifkan kembali, jadwal ini akan muncul pada kalender audit dan siap untuk dijalankan oleh auditor.
          </span>
        </div>

        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--success w-full sm:w-auto px-4"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Mengaktifkan...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Aktifkan Kembali Jadwal</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
