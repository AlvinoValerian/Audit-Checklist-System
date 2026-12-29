"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import {
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Calendar,
  Store,
  Clock,
  Ban,
  CheckCheck,
} from "lucide-react";
import { TemplateItem } from "@/types/template";
import { AuditSchedule } from "@/types/schedule";
import { isScheduleInProgress } from "@/services/schedule.service";

interface SoftDeleteModalProps {
  isOpen: boolean;
  template: TemplateItem | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
  connectedSchedules?: AuditSchedule[];
  onDeactivateSchedule?: (schedule: AuditSchedule) => void;
  deactivatingScheduleId?: string | null;
  workspaceName?: string;
}

export default function SoftDeleteModal({
  isOpen,
  template,
  onClose,
  onConfirm,
  isSubmitting = false,
  connectedSchedules = [],
  onDeactivateSchedule,
  deactivatingScheduleId = null,
  workspaceName = "Workspace Ini",
}: SoftDeleteModalProps) {
  if (!isOpen || !template) return null;

  const totalTasks =
    template.itemsCount ||
    (template.categories
      ? template.categories.reduce((acc, c) => acc + c.tasks.length, 0)
      : template.items?.length || 10);

  const hasConnectedSchedules = connectedSchedules.length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={
        hasConnectedSchedules
          ? "Wajib Nonaktifkan Jadwal Terkait Terlebih Dahulu"
          : "Konfirmasi Nonaktifkan Template"
      }
      subtitle={`Penonaktifan template SOP operasional pada ${workspaceName}.`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        {hasConnectedSchedules ? (
          <>
            <div className="hm-app-well--warning p-3.5 sm:p-4 leading-relaxed space-y-1">
              <div className="flex items-center gap-2 font-semibold text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Template Masih Terhubung ke Jadwal Audit Aktif</span>
              </div>
              <p className="text-[11px] pl-6">
                Template checklist ini tidak dapat dinonaktifkan secara langsung karena masih digunakan oleh{" "}
                <strong>{connectedSchedules.length} jadwal audit aktif</strong>. Harap nonaktifkan setiap jadwal di bawah ini terlebih dahulu.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-[var(--color-ink)] text-xs flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                  Jadwal Audit yang Masih Aktif ({connectedSchedules.length})
                </span>
                <span className="text-[11px] text-[var(--color-muted)]">
                  Klik tombol untuk menonaktifkan
                </span>
              </div>

              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {connectedSchedules.map((sch) => {
                  const isDeactivating = deactivatingScheduleId === sch.id;
                  const isPending = sch.status === "Terjadwal";
                  const inProgress = isScheduleInProgress(sch);

                  return (
                    <div
                      key={sch.id}
                      className="p-3 rounded-[var(--radius-input)] border border-[var(--color-rule)] bg-[var(--color-paper-2)] hover:bg-[var(--color-paper)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--color-ink)] text-xs truncate max-w-[220px]">
                            {sch.scheduleName}
                          </span>
                          <span
                            className={`hm-app-badge ${
                              inProgress
                                ? "hm-app-badge--error"
                                : isPending
                                ? "hm-app-badge--warning"
                                : "hm-app-badge--neutral"
                            }`}
                          >
                            {inProgress ? "Sedang Berjalan (Audit Aktif)" : isPending ? "Belum Selesai (Terjadwal)" : "Selesai"}
                          </span>
                        </div>

                        <div className="text-[11px] text-[var(--color-muted)] mt-1 flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1">
                            <Store className="w-3 h-3" aria-hidden="true" />
                            {sch.storeName}
                          </span>
                          <span className="flex items-center gap-1 hm-app-num">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            {sch.date} ({sch.timeRange})
                          </span>
                        </div>

                        <p className="text-[11px] text-[var(--color-muted)] mt-1">
                          {inProgress
                            ? "Jadwal sedang berlangsung di jam & hari ini. Tidak dapat dinonaktifkan selama sesi audit."
                            : isPending
                            ? "Jadwal belum selesai. Wajib menyelesaikan checklist audit terlebih dahulu."
                            : "Audit telah selesai. Dapat langsung dinonaktifkan."}
                        </p>
                      </div>

                      {isPending ? (
                        <button
                          type="button"
                          onClick={() => onDeactivateSchedule && onDeactivateSchedule(sch)}
                          disabled={isDeactivating || isSubmitting}
                          className="hm-app-btn hm-app-btn--success hm-app-btn--sm shrink-0"
                          title="Buka form untuk menyelesaikan checklist jadwal ini"
                        >
                          <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Selesaikan Checklist</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onDeactivateSchedule && onDeactivateSchedule(sch)}
                          disabled={isDeactivating || isSubmitting}
                          className="hm-app-btn hm-app-btn--danger hm-app-btn--sm shrink-0"
                          title="Nonaktifkan jadwal yang sudah selesai ini"
                        >
                          {isDeactivating ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                              <span>Memproses…</span>
                            </>
                          ) : (
                            <>
                              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Nonaktifkan Jadwal</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="hm-app-well--success p-3 sm:p-3.5 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-semibold">Semua Jadwal Terkait Telah Dinonaktifkan</span>
                <p className="text-[11px] mt-0.5">
                  Tidak ada jadwal audit aktif yang saat ini menggunakan template ini. Anda kini dapat melanjutkan penonaktifan template.
                </p>
              </div>
            </div>

            <p className="text-[var(--color-muted)] leading-relaxed">
              Apakah Anda yakin ingin menonaktifkan template{" "}
              <strong className="font-semibold text-[var(--color-ink)]">{template.title}</strong>? Template yang dinonaktifkan tidak akan dapat dipilih untuk jadwal audit baru, namun riwayat laporan audit sebelumnya tetap tersimpan.
            </p>

            {/* Key-Value Details Box */}
            <div className="hm-app-well border border-[var(--color-rule)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex justify-between items-center gap-2">
                <span className="text-[var(--color-muted)] font-medium">Nama Template:</span>
                <span className="font-semibold text-[var(--color-ink)] text-right truncate max-w-[260px]">
                  {template.title}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[var(--color-muted)] font-medium">Dibuat Oleh:</span>
                <span className="font-semibold text-[var(--color-ink)]">
                  {template.createdBy || "Hendra Wijaya"}{" "}
                  <span className="text-[var(--color-muted)] font-normal">
                    ({template.creatorRole || "Admin"})
                  </span>
                </span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[var(--color-muted)] font-medium">Terakhir Revisi:</span>
                <span className="font-semibold text-[var(--color-ink)] hm-app-num">
                  {template.lastRevision || "24 Oktober 2024"}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[var(--color-muted)] font-medium">Total Butir Checklist:</span>
                <span className="font-semibold text-[var(--color-ink)] hm-app-num">{totalTasks} Tugas</span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-[var(--color-rule)]">
                <span className="text-[var(--color-muted)] font-medium">Status Template:</span>
                <span className="hm-app-badge hm-app-badge--error">
                  Akan Dinonaktifkan
                </span>
              </div>
            </div>
          </>
        )}

        {/* Notice Alert Box */}
        <div className="hm-app-well border border-[var(--color-rule)] flex items-start gap-2.5 p-3 text-[var(--color-muted)] text-[11px] leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Tindakan ini adalah soft-delete. Template yang dinonaktifkan dapat diaktifkan kembali kapan saja melalui filter status.
          </span>
        </div>

        {/* Footer Actions */}
        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            Batal
          </button>

          {hasConnectedSchedules ? (
            <button
              type="button"
              disabled={true}
              className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4 opacity-50 cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
              title="Harap nonaktifkan seluruh jadwal terkait terlebih dahulu"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nonaktifkan Seluruh Jadwal Dulu</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-4 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                  <span>Menonaktifkan Template…</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ya, Nonaktifkan Template</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
