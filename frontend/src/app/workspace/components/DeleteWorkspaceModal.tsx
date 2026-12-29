"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Workspace } from "@/types/workspace";
import { Trash2, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface DeleteWorkspaceModalProps {
  isOpen: boolean;
  workspace: Workspace | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function DeleteWorkspaceModal({
  isOpen,
  workspace,
  onClose,
  onConfirm,
  isSubmitting = false,
}: DeleteWorkspaceModalProps) {
  if (!workspace) return null;

  const isDeactivating = workspace.status === "Aktif";

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={isDeactivating ? "Konfirmasi Nonaktifkan Workspace" : "Konfirmasi Aktifkan Workspace"}
      subtitle={isDeactivating ? "Hapus Sementara (Soft Delete)" : "Aktifkan Kembali Unit Kerja"}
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
              Apakah Anda yakin ingin menonaktifkan workspace{" "}
              <strong className="font-semibold text-[var(--color-ink)]">{workspace.name}</strong>? Data
              workspace dan toko terkait akan diarsipkan serta disembunyikan dari
              aktivitas operasional aktif, namun dapat dipulihkan kembali oleh Super
              Admin kapan saja.
            </p>

            {/* Warning Alert Box */}
            <div className="hm-app-well--warning p-3.5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs font-medium leading-relaxed">
                Tindakan ini adalah soft delete dan tidak menghapus data secara
                permanen. Anda dapat mengaktifkan kembali workspace ini kapan saja.
              </p>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              Apakah Anda yakin ingin mengaktifkan kembali workspace{" "}
              <strong className="font-semibold text-[var(--color-ink)]">{workspace.name}</strong>? Seluruh
              data unit kerja dan akses audit toko terkait akan dipulihkan ke status operasional aktif.
            </p>

            {/* Info Alert Box */}
            <div className="hm-app-well--success p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs font-medium leading-relaxed">
                Workspace ini akan kembali berstatus Aktif dan dapat diakses kembali untuk kegiatan audit.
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
            className={`hm-app-btn w-full sm:w-auto px-5 py-2 min-w-[200px] ${
              isDeactivating ? "hm-app-btn--danger" : "hm-app-btn--success"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{isDeactivating ? "Menonaktifkan..." : "Mengaktifkan..."}</span>
              </>
            ) : (
              <span>{isDeactivating ? "Ya, Nonaktifkan Workspace" : "Ya, Aktifkan Workspace"}</span>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
