"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, Info, Loader2 } from "lucide-react";
import { StaffUser } from "@/types/staff";

interface SoftDeleteModalProps {
  isOpen: boolean;
  staff: StaffUser | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isSubmitting?: boolean;
}

export default function SoftDeleteModal({
  isOpen,
  staff,
  onClose,
  onConfirm,
  isSubmitting = false,
}: SoftDeleteModalProps) {
  if (!isOpen || !staff) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Konfirmasi Nonaktifkan Staff"
      subtitle="Penonaktifan akun staf auditor dari aktivitas operasional."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin menonaktifkan akun staf{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{staff.fullName}</strong>? Staf
          yang dinonaktifkan tidak dapat ditugaskan ke jadwal audit baru, namun
          riwayat audit sebelumnya tetap tersimpan.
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
            <span className="hm-app-badge hm-app-badge--error">
              Akan Dinonaktifkan
            </span>
          </div>
        </div>

        {/* Warning Banner */}
        <div className="hm-app-well--warning flex items-start gap-2.5 p-3.5 text-xs">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            Tindakan ini adalah <strong>soft delete</strong> dan dapat dipulihkan
            atau diaktifkan kembali oleh Admin kapan saja.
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
            className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-5 min-w-[170px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Menonaktifkan...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Nonaktifkan Staff</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
