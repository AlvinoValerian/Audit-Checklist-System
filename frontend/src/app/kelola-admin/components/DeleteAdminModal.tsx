"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { AdminUser } from "@/types/admin";
import { Trash2, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface DeleteAdminModalProps {
  isOpen: boolean;
  admin: AdminUser | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function DeleteAdminModal({
  isOpen,
  admin,
  onClose,
  onConfirm,
  isSubmitting = false,
}: DeleteAdminModalProps) {
  if (!admin) return null;

  const isDeactivating = admin.status === "Aktif";

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isDeactivating ? "Konfirmasi Nonaktifkan Admin" : "Konfirmasi Aktifkan Admin"}
      subtitle={isDeactivating ? "Nonaktifkan Akun Pengguna (Soft Delete)" : "Aktifkan Kembali Akun Pengguna"}
      icon={
        isDeactivating ? (
          <Trash2 className="w-5 h-5 text-rose-500 stroke-[2]" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2]" />
        )
      }
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {isDeactivating ? (
          <>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              Apakah Anda yakin ingin menonaktifkan akun admin{" "}
              <strong className="font-semibold text-[var(--color-ink)]">{admin.fullName}</strong> (
              {admin.email})? Akses operasional admin ke workspace{" "}
              <strong className="font-semibold text-[var(--color-ink)]">
                {admin.workspaceName}
              </strong>{" "}
              akan dinonaktifkan sementara dan pengguna ini tidak dapat mengakses sistem
              hingga diaktifkan kembali.
            </p>

            {/* Warning Alert Box */}
            <div className="hm-app-well--warning p-3.5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs font-medium leading-relaxed">
                Tindakan ini adalah penonaktifan (soft delete) dan tidak menghapus
                data akun secara permanen. Anda dapat mengaktifkan kembali akun admin ini
                kapan saja.
              </p>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              Apakah Anda yakin ingin mengaktifkan kembali akun admin{" "}
              <strong className="font-semibold text-[var(--color-ink)]">{admin.fullName}</strong> (
              {admin.email})? Hak akses operasional admin ke workspace{" "}
              <strong className="font-semibold text-[var(--color-ink)]">
                {admin.workspaceName}
              </strong>{" "}
              akan dipulihkan.
            </p>

            {/* Info Alert Box */}
            <div className="hm-app-well--success p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs font-medium leading-relaxed">
                Akun admin ini akan kembali berstatus Aktif dan dapat login serta
                mengakses seluruh fitur operasional sistem.
              </p>
            </div>
          </>
        )}

        {/* Action Buttons */}
        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-5 py-2"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`hm-app-btn w-full sm:w-auto px-5 py-2 min-w-[190px] ${
              isDeactivating ? "hm-app-btn--danger" : "hm-app-btn--success"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{isDeactivating ? "Menonaktifkan..." : "Mengaktifkan..."}</span>
              </>
            ) : (
              <span>{isDeactivating ? "Ya, Nonaktifkan Admin" : "Ya, Aktifkan Admin"}</span>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
