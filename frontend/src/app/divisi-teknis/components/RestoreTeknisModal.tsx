"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, CheckCircle2, Loader2 } from "lucide-react";
import { TeknisUser } from "@/types/teknis";

interface RestoreTeknisModalProps {
  isOpen: boolean;
  user: TeknisUser | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function RestoreTeknisModal({
  isOpen,
  user,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreTeknisModalProps) {
  if (!isOpen || !user) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Aktifkan Kembali User Teknis"
      subtitle="Mengaktifkan kembali hak akses personil divisi teknis ke sistem."
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <p className="text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin mengaktifkan kembali akun teknis{" "}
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
            <span className="text-[var(--color-muted)]">Status Baru:</span>
            <span className="hm-app-badge hm-app-badge--success">Aktif (Dapat Login Kembali)</span>
          </div>
        </div>

        <div className="hm-app-well--success flex items-start gap-2.5 p-3 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Setelah diaktifkan kembali, user teknis ini dapat langsung login menggunakan email dan kata sandi yang telah terdaftar.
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
            className="hm-app-btn hm-app-btn--success w-full sm:w-auto px-5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Mengaktifkan...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Aktifkan Kembali</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
