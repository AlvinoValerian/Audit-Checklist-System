"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, CheckCircle2, Loader2 } from "lucide-react";
import { TemplateItem } from "@/types/template";

interface RestoreTemplateModalProps {
  isOpen: boolean;
  template: TemplateItem | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function RestoreTemplateModal({
  isOpen,
  template,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreTemplateModalProps) {
  if (!isOpen || !template) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Aktifkan Kembali Template"
      subtitle="Template ini akan kembali aktif dan dapat dipilih untuk jadwal penugasan audit."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="hm-app-well border border-[var(--color-rule)] p-3.5 space-y-2 text-xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Nama Template:</span>
            <span className="font-semibold text-[var(--color-ink)] text-right truncate max-w-[260px]">
              {template.title}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Kategori:</span>
            <span className="font-semibold text-[var(--color-ink)]">
              {template.category || "Operasional"}
            </span>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-[var(--color-muted)] font-medium">Status Sebelumnya:</span>
            <span className="hm-app-badge hm-app-badge--error">
              {template.status}
            </span>
          </div>
        </div>

        <div className="hm-app-well--success flex items-start gap-2.5 p-3 text-xs leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Seluruh butir pertanyaan checklist yang tersimpan di dalam template ini akan langsung tersedia untuk auditor toko.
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
