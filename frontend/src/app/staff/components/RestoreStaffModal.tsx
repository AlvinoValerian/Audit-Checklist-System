"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, Info, Loader2 } from "lucide-react";
import { StaffUser } from "@/types/staff";

interface RestoreStaffModalProps {
  isOpen: boolean;
  staff: StaffUser | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isSubmitting?: boolean;
}

export default function RestoreStaffModal({
  isOpen,
  staff,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreStaffModalProps) {
  if (!isOpen || !staff) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Konfirmasi Pengaktifan Kembali"
      subtitle="Pemulihan akun staf auditor agar aktif dan dapat ditugaskan kembali."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin mengaktifkan kembali akun staf{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{staff.fullName}</strong>? Staf
          akan kembali berstatus Aktif dan dapat ditugaskan ke jadwal audit baru.
        </p>

        {/* Details Box */}
        <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5 text-xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Nama Staff</span>
            <span className="font-semibold text-[var(--color-ink)]">{staff.fullName}</span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Email</span>
            <span className="font-semibold text-[var(--color-ink)]">{staff.email}</span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Posisi / Peran</span>
            <span className="hm-app-badge hm-app-badge--neutral">
              {staff.position}
            </span>
          </div>
          <div className="flex justify-between items-start gap-2">
            <span className="text-[var(--color-muted)]">Penempatan Toko</span>
            <div className="text-right">
              <div className="font-semibold text-[var(--color-ink)]">{staff.storeName}</div>
              <div className="text-[11px] text-[var(--color-muted)] mt-0.5">
                ({staff.storeLocation})
              </div>
            </div>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Status Akun</span>
            <span className="hm-app-badge hm-app-badge--success">
              Akan Diaktifkan
            </span>
          </div>
        </div>

        {/* Info Banner */}
        <div className="hm-app-well--success flex items-start gap-2.5 p-3.5 text-xs">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            Setelah dipulihkan, status staf akan kembali menjadi{" "}
            <strong>Aktif</strong> dan dapat menerima penugasan jadwal audit.
          </p>
        </div>

        {/* Footer */}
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
            className="hm-app-btn hm-app-btn--success w-full sm:w-auto px-5 min-w-[190px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Mengaktifkan...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Aktifkan Kembali Staff</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
