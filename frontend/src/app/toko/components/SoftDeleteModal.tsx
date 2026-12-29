"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, Info, Loader2 } from "lucide-react";
import { StoreItem } from "@/types/toko";

interface SoftDeleteModalProps {
  isOpen: boolean;
  store: StoreItem | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function SoftDeleteModal({
  isOpen,
  store,
  onClose,
  onConfirm,
  isSubmitting = false,
}: SoftDeleteModalProps) {
  if (!isOpen || !store) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Konfirmasi Nonaktifkan Toko"
      subtitle="Penonaktifan unit toko dari aktivitas operasional audit."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin menonaktifkan toko{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{store.name}</strong>? Toko
          yang dinonaktifkan tidak dapat menerima jadwal audit checklist baru,
          namun riwayat audit dan data temuan sebelumnya tetap tersimpan di sistem.
        </p>

        {/* Details Box */}
        <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5 text-xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Nama Toko</span>
            <span className="font-semibold text-[var(--color-ink)]">{store.name}</span>
          </div>
          <div className="flex justify-between items-start gap-4">
            <span className="text-[var(--color-muted)] shrink-0">Alamat</span>
            <span className="text-right font-medium text-[var(--color-ink)] line-clamp-2">
              {store.address}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Status Toko</span>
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
                <span>Ya, Nonaktifkan Toko</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
