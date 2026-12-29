"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, AlertCircle, Loader2 } from "lucide-react";
import { AuditSchedule } from "@/types/schedule";

interface DeleteScheduleModalProps {
  isOpen: boolean;
  schedule: AuditSchedule | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function DeleteScheduleModal({
  isOpen,
  schedule,
  onClose,
  onConfirm,
  isSubmitting = false,
}: DeleteScheduleModalProps) {
  if (!isOpen || !schedule) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Batalkan Jadwal Audit"
      subtitle="Pembatalan penugasan jadwal audit cabang."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <p className="text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin membatalkan jadwal audit{" "}
          <strong className="font-semibold text-[var(--color-ink)]">
            {schedule.scheduleName}
          </strong>{" "}
          di{" "}
          <strong className="font-semibold text-[var(--color-ink)]">
            {schedule.storeName}
          </strong>
          ? Status jadwal akan diubah menjadi dibatalkan.
        </p>

        <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Cabang Toko:</span>
            <span className="font-semibold text-[var(--color-ink)] text-right">
              {schedule.storeName} ({schedule.storeLocation})
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Waktu:</span>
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
            <span className="hm-app-badge hm-app-badge--error">
              Akan Dibatalkan
            </span>
          </div>
        </div>

        <div className="hm-app-well--warning flex items-start gap-2.5 p-3.5 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Jadwal yang dibatalkan dapat dipulihkan atau dijadwalkan ulang kapan saja melalui filter status.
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
            className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-4"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                <span>Membatalkan…</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Batalkan Jadwal</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
