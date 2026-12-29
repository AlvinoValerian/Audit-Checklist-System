"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, AlertCircle } from "lucide-react";
import { StaffUser } from "@/types/staff";

interface DeleteStaffModalProps {
  isOpen: boolean;
  staff: StaffUser | null;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteStaffModal({
  isOpen,
  staff,
  onClose,
  onConfirm,
}: DeleteStaffModalProps) {
  if (!isOpen || !staff) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nonaktifkan / Hapus Staff"
      subtitle="Konfirmasi perubahan status penugasan staf."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin menonaktifkan akun staf{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{staff.fullName}</strong>?
          Staf tidak akan dapat mengakses workspace audit sampai diaktifkan kembali.
        </p>

        <div className="hm-app-well border border-[var(--color-rule)] p-3.5 text-xs space-y-2">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--color-muted)]">Nama Staff:</span>
            <span className="font-semibold text-[var(--color-ink)]">{staff.fullName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--color-muted)]">Email:</span>
            <span className="font-medium text-[var(--color-ink)]">{staff.email}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--color-muted)]">Penempatan:</span>
            <span className="font-medium text-[var(--color-ink)] text-right">
              {staff.storeName} ({staff.storeLocation})
            </span>
          </div>
        </div>

        <div className="hm-app-well--warning flex items-start gap-2.5 p-3 text-xs leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Anda dapat mengaktifkan kembali status staf ini sewaktu-waktu melalui tombol edit.
          </p>
        </div>

        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-4"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nonaktifkan Staff</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
