"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, AlertCircle, Loader2 } from "lucide-react";
import { TeknisUser } from "@/types/teknis";

interface SoftDeleteTeknisModalProps {
  isOpen: boolean;
  user: TeknisUser | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function SoftDeleteTeknisModal({
  isOpen,
  user,
  onClose,
  onConfirm,
  isSubmitting = false,
}: SoftDeleteTeknisModalProps) {
  if (!isOpen || !user) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Nonaktifkan User Teknis"
      subtitle="Konfirmasi penonaktifan hak akses personil divisi teknis."
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <p className="text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin menonaktifkan akun teknis{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{user.fullName}</strong> ({user.email})?
        </p>

        <div className="hm-app-well border border-[var(--color-rule)] p-3.5 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Spesialisasi:</span>
            <span className="font-semibold text-[var(--color-ink)]">{user.specialization}</span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Workspace:</span>
            <span className="font-semibold text-[var(--color-ink)]">{user.workspaceName || "Pusat"}</span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Status Saat Ini:</span>
            <span className="hm-app-badge hm-app-badge--success">Aktif</span>
          </div>
        </div>

        <div className="hm-app-well--warning flex items-start gap-2.5 p-3 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Akun yang dinonaktifkan tidak akan dapat login ke sistem. Anda dapat mengaktifkannya kembali kapan saja melalui filter status.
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
            className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Menonaktifkan...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Nonaktifkan User</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
