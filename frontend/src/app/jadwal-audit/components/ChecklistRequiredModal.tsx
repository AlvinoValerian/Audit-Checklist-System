"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  AlertTriangle,
  FileCheck2,
  CheckCircle2,
  Store,
  ExternalLink,
  Clock,
  ArrowRight,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import { AuditSchedule } from "@/types/schedule";
import { TemplateService } from "@/services/template.service";
import { toast } from "sonner";

interface ChecklistRequiredModalProps {
  isOpen: boolean;
  schedule: AuditSchedule | null;
  onClose: () => void;
  onCompleteAndDeactivate: () => void;
  isSubmitting?: boolean;
}

export default function ChecklistRequiredModal({
  isOpen,
  schedule,
  onClose,
  onCompleteAndDeactivate,
  isSubmitting = false,
}: ChecklistRequiredModalProps) {
  const [isChecklistCompleted, setIsChecklistCompleted] = useState(false);
  const [completedItems, setCompletedItems] = useState<number[]>([]);

  useEffect(() => {
    if (isOpen) {
      setIsChecklistCompleted(false);
      setCompletedItems([]);
    }
  }, [isOpen, schedule?.id]);

  if (!isOpen || !schedule) return null;

  // Find linked template or use representative items
  const allTemplates = TemplateService.getAll(schedule.workspaceId);
  const linkedTemplate =
    allTemplates.find(
      (t) =>
        (schedule.templateId && (t.id === schedule.templateId || t.id.replace(/\D/g, "") === schedule.templateId.replace(/\D/g, ""))) ||
        (schedule.templateName && t.title.toLowerCase().trim() === schedule.templateName.toLowerCase().trim()) ||
        t.title.toLowerCase().includes(schedule.scheduleName.toLowerCase()) ||
        (t.category && schedule.scheduleName.toLowerCase().includes(t.category.toLowerCase()))
    ) || allTemplates[0];

  const sampleTasks = linkedTemplate?.items || [
    { id: "1", question: "Kesiapan mesin POS kasir & printer struk", category: "Kasir", required: true },
    { id: "2", question: "Kerapihan rak gondola dan kesesuaian planogram", category: "Display", required: true },
    { id: "3", question: "Kebersihan lantai, kaca etalase, dan toilet gerai", category: "Kebersihan", required: true },
    { id: "4", question: "Pemeriksaan label harga promo yang masih berlaku", category: "Labeling", required: true },
    { id: "5", question: "Pengecekan fasilitas APAR & jalur evakuasi toko", category: "K3", required: true },
  ];

  const toggleTask = (index: number) => {
    setCompletedItems((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const handleMarkAllComplete = () => {
    setCompletedItems(sampleTasks.map((_, i) => i));
    setIsChecklistCompleted(true);
    toast.success("Template checklist berhasil diselesaikan!");
  };

  const handleProceedDeactivate = () => {
    onCompleteAndDeactivate();
  };

  const allDone = isChecklistCompleted || completedItems.length === sampleTasks.length;

  return (
    <div
      className="hm-modal-backdrop"
      style={{ zIndex: 600 }}
      role="dialog"
      aria-modal="true"
      aria-label="Checklist Belum Selesai"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      {/* Modal Card */}
      <div className="hm-modal-panel max-w-lg">
        {/* Header */}
        <div className="hm-modal-head">
          <div className="pr-4">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="hm-modal-title">
                Checklist Belum Selesai
              </h2>
              <span className="hm-app-badge hm-app-badge--warning">
                Wajib Diselesaikan
              </span>
            </div>
            <p className="hm-modal-subtitle">
              Jadwal terhubung dengan modul checklist. Selesaikan butir checklist sebelum dapat menonaktifkan jadwal ini.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            type="button"
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="hm-modal-body space-y-4 text-xs">
          {/* Card Info Jadwal & Template */}
          <div className="hm-app-well border border-[var(--color-rule)] p-3.5 space-y-2.5">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[var(--color-muted)] font-medium">Jadwal Audit:</span>
              <span className="font-semibold text-[var(--color-ink)] text-right">
                {schedule.scheduleName}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="text-[var(--color-muted)] font-medium">Cabang Toko:</span>
              <span className="font-semibold text-[var(--color-ink)]">
                {schedule.storeName} ({schedule.storeLocation})
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="text-[var(--color-muted)] font-medium">Template Checklist:</span>
              <span className="font-semibold text-[var(--color-accent)]">
                {linkedTemplate?.title || schedule.scheduleName}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-[var(--color-rule)]">
              <span className="text-[var(--color-muted)] font-medium">Status Checklist:</span>
              <span
                className={`hm-app-badge hm-app-num ${
                  allDone ? "hm-app-badge--success" : "hm-app-badge--warning"
                }`}
              >
                {allDone
                  ? "Sudah Diselesaikan"
                  : `Dalam Proses (${completedItems.length}/${sampleTasks.length} butir terisi)`}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div>
            <div className="flex justify-between items-center mb-1.5 text-[11px]">
              <span className="text-[var(--color-muted)] font-medium">Progress Penyelesaian Checklist</span>
              <span className="hm-app-num font-semibold text-[var(--color-ink)]">
                {Math.round((completedItems.length / sampleTasks.length) * 100)}%
              </span>
            </div>
            <div className="w-full h-2 bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-full overflow-hidden">
              <div
                className={`h-full w-full origin-left transition-transform duration-200 motion-reduce:transition-none ${
                  allDone ? "bg-[var(--color-success)]" : "bg-[var(--color-warning)]"
                }`}
                style={{
                  transform: `scaleX(${completedItems.length / sampleTasks.length})`,
                }}
              />
            </div>
          </div>

          {/* Interactive Checklist Tasks Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--color-ink)] text-xs">
                Butir Checklist yang Perlu Diselesaikan:
              </span>
              {!allDone && (
                <button
                  type="button"
                  onClick={handleMarkAllComplete}
                  className="text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-2)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
                >
                  Tandai Semua Selesai
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {sampleTasks.map((task, idx) => {
                const checked = completedItems.includes(idx);
                return (
                  <label
                    key={task.id || idx}
                    className={`flex items-start gap-2.5 p-2.5 rounded-[var(--radius-input)] border text-xs cursor-pointer transition-colors ${
                      checked
                        ? "bg-[var(--color-success-bg)] border-[var(--color-success-rule)] text-[var(--color-ink)]"
                        : "bg-[var(--color-paper)] border-[var(--color-rule)] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-2)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTask(idx)}
                      className="mt-0.5 w-3.5 h-3.5 rounded accent-[var(--color-accent)] cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs ${checked ? "line-through text-[var(--color-muted)]" : "font-medium"}`}>
                        {task.question}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Alert Notice */}
          <div className="hm-app-well--warning flex items-start gap-2.5 p-3 text-xs leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Menonaktifkan jadwal tanpa menyelesaikan checklist akan mengakibatkan
              laporan audit menjadi tidak lengkap. Selesaikan seluruh butir di atas atau
              kunjungi halaman <strong>Template Checklist</strong>.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[var(--color-rule)] bg-[var(--color-paper-2)] flex flex-wrap justify-between items-center gap-2.5">
          <Link
            href="/template-checklist"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-2)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
          >
            <span>Buka Template Checklist</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--secondary px-4"
            >
              Batal
            </button>

            {allDone ? (
              <button
                type="button"
                onClick={handleProceedDeactivate}
                disabled={isSubmitting}
                className="hm-app-btn hm-app-btn--danger px-4"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Menonaktifkan...</span>
                  </>
                ) : (
                  <span>Checklist Selesai, Lanjutkan Nonaktifkan</span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleMarkAllComplete}
                className="hm-app-btn hm-app-btn--primary px-4"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Selesaikan Checklist Sekarang</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
