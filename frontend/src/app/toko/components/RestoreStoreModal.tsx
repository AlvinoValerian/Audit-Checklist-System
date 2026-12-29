"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, Info, Loader2 } from "lucide-react";
import { StoreItem } from "@/types/toko";

interface RestoreStoreModalProps {
  isOpen: boolean;
  store: StoreItem | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function RestoreStoreModal({
  isOpen,
  store,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreStoreModalProps) {
  if (!isOpen || !store) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Konfirmasi Pengaktifan Kembali Toko"
      subtitle="Pemulihan unit toko agar aktif dan siap menerima penugasan audit checklist."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin mengaktifkan kembali toko{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{store.name}</strong>? Status
          toko akan kembali menjadi Aktif dan dapat dijadwalkan untuk audit checklist.
        </p>

        {/* Details Box */}
        <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5 text-xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Nama Toko</span>
            <span className="font-semibold text-[var(--color-ink)]">{store.name}</span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Kota / Wilayah</span>
            <span className="font-semibold text-[var(--color-ink)]">
              {store.city || "Jakarta Pusat"}
            </span>
          </div>
          <div className="flex justify-between items-start gap-4">
            <span className="text-[var(--color-muted)] shrink-0">Alamat</span>
            <span className="text-right font-medium text-[var(--color-ink)] line-clamp-2">
              {store.address}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Zona Waktu</span>
            <span className="font-medium text-[var(--color-ink)]">
              {store.timezone}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)]">Status Toko</span>
            <span className="hm-app-badge hm-app-badge--success">
              Akan Diaktifkan
            </span>
          </div>
        </div>

        {/* Info Banner */}
        <div className="hm-app-well--success flex items-start gap-2.5 p-3.5 text-xs">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            Setelah dipulihkan, status toko akan kembali menjadi{" "}
            <strong>Aktif</strong> dan dapat menerima penugasan jadwal audit operasional.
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
                <span>Ya, Aktifkan Kembali Toko</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
