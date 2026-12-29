"use client";

import React from "react";
import {
  X,
  Store,
  Calendar,
  User,
  AlertTriangle,
  CheckCircle2,
  FileCheck,
  Download,
  Percent,
} from "lucide-react";
import { AuditReportItem } from "@/types/report";
import { toast } from "sonner";

interface DetailReportModalProps {
  isOpen: boolean;
  report: AuditReportItem | null;
  onClose: () => void;
}

export default function DetailReportModal({
  isOpen,
  report,
  onClose,
}: DetailReportModalProps) {
  if (!isOpen || !report) return null;

  const handleExportSingle = () => {
    toast.success(`Mengunduh laporan ${report.storeName} (${report.scheduleName})...`);
  };

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Laporan Audit"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Container */}
      <div className="hm-modal-panel max-w-[720px] h-[580px]">
        {/* Header */}
        <div className="hm-modal-head items-center">
          <div className="min-w-0">
            <h3 className="hm-modal-title">
              Detail Laporan Audit
            </h3>
            <p className="hm-modal-subtitle">
              {report.storeName} · {report.scheduleName}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0"
            title="Tutup (Esc)"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Content Body - Scrollable */}
        <div className="hm-modal-body flex-1 space-y-4">
          {/* Summary Score Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Toko */}
            <div className="hm-app-well border border-[var(--color-rule)] p-3">
              <span className="text-[11px] font-semibold text-[var(--color-muted)] block">
                Toko &amp; Lokasi
              </span>
              <p className="text-xs font-semibold text-[var(--color-ink)] mt-0.5">
                {report.storeName}
              </p>
              <p className="text-[11px] text-[var(--color-muted)]">
                {report.storeLocation}
              </p>
            </div>

            {/* Skor Kepatuhan */}
            <div className="hm-app-well border border-[var(--color-rule)] p-3">
              <span className="text-[11px] font-semibold text-[var(--color-muted)] block">
                Skor Kepatuhan
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`hm-app-num text-base font-semibold ${
                    report.complianceScore >= 90
                      ? "text-[var(--color-success-ink)]"
                      : report.complianceScore >= 75
                      ? "text-[var(--color-warning-ink)]"
                      : "text-[var(--color-error-ink)]"
                  }`}
                >
                  {report.complianceScore}%
                </span>
                <span className="text-[11px] text-[var(--color-muted)] hm-app-num">
                  ({report.status === "Masalah" ? `${report.issueCount} Temuan` : "Sempurna"})
                </span>
              </div>
            </div>

            {/* Status Validasi */}
            <div className="hm-app-well border border-[var(--color-rule)] p-3">
              <span className="text-[11px] font-semibold text-[var(--color-muted)] block">
                Status Evaluasi
              </span>
              <div className="mt-1">
                {report.status === "Masalah" ? (
                  <span className="hm-app-badge hm-app-badge--error hm-app-num">
                    Masalah ({report.issueCount})
                  </span>
                ) : (
                  <span className="hm-app-badge hm-app-badge--success">
                    Sesuai SOP
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Ringkasan Evaluasi */}
          {report.summaryNote && (
            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3.5">
              <h4 className="text-xs font-semibold text-[var(--color-ink)] mb-1">
                Ringkasan Temuan &amp; Catatan Auditor:
              </h4>
              <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                {report.summaryNote}
              </p>
            </div>
          )}

          {/* Meta Info Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs border-t border-[var(--color-rule)] pt-3">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[11px] text-[var(--color-muted)] block">Auditor Pelaksana</span>
                <span className="font-semibold text-[var(--color-ink)]">{report.auditorName}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[11px] text-[var(--color-muted)] block">Waktu Submit</span>
                <span className="font-semibold text-[var(--color-ink)] hm-app-num">
                  {report.submitDate}, {report.submitTime}
                </span>
              </div>
            </div>
          </div>

          {/* Rincian Item Checklist (if available) */}
          {report.findings && report.findings.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--color-rule)]">
              <h4 className="text-xs font-semibold text-[var(--color-ink)]">
                Rincian Item Checklist ({report.findings.length} Item Diperiksa):
              </h4>
              <div className="space-y-1.5">
                {report.findings.map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-[var(--radius-input)] border text-xs flex items-start justify-between gap-3 ${
                      item.hasIssue
                        ? "hm-app-well--danger"
                        : "bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-ink)]"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {item.hasIssue ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-error-ink)] shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                        )}
                        <span className="font-semibold">{item.itemTitle}</span>
                        <span className="hm-app-badge hm-app-badge--neutral">
                          {item.category}
                        </span>
                      </div>
                      {item.issueNote && (
                        <p className="text-[11px] pl-5">
                          {item.issueNote}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {(item.priority === "High" || item.severity === "Tinggi" || item.isPhotoRequired) ? (
                        <span className="hm-app-badge hm-app-badge--warning">
                          Priority High
                        </span>
                      ) : (
                        <span className="hm-app-badge hm-app-badge--neutral">
                          Priority Low
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--color-rule)] flex items-center justify-between bg-[var(--color-paper)] shrink-0">
          <button
            type="button"
            onClick={handleExportSingle}
            className="hm-app-btn hm-app-btn--secondary focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh Laporan PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="hm-app-btn hm-app-btn--primary px-5 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
