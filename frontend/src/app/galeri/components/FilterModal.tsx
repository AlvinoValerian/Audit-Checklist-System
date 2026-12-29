"use client";

import React, { useState } from "react";
import { X, Filter, RotateCcw, Check } from "lucide-react";

export interface GalleryFilterState {
  dateRange: "all" | "7d" | "30d" | "this_month";
  category: string;
  onlyIssues: boolean;
}

interface FilterModalProps {
  isOpen: boolean;
  filters: GalleryFilterState;
  onClose: () => void;
  onApply: (newFilters: GalleryFilterState) => void;
  onReset: () => void;
}

const CATEGORY_OPTIONS = [
  "Semua Kategori",
  "Area Kasir & POS",
  "Display & Merchandising",
  "Peralatan & Chiller",
  "Kebersihan & Sanitasi",
  "Keamanan & Loss Prevention",
];

export default function FilterModal({
  isOpen,
  filters,
  onClose,
  onApply,
  onReset,
}: FilterModalProps) {
  const [localFilters, setLocalFilters] = useState<GalleryFilterState>(filters);

  if (!isOpen) return null;

  const handleApply = () => {
    onApply(localFilters);
    onClose();
  };

  const handleReset = () => {
    const resetState: GalleryFilterState = {
      dateRange: "all",
      category: "Semua Kategori",
      onlyIssues: false,
    };
    setLocalFilters(resetState);
    onReset();
    onClose();
  };

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Filter Galeri Audit"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Box */}
      <div className="hm-modal-panel max-w-md">
        {/* Header */}
        <div className="hm-modal-head items-center">
          <div>
            <h3 className="hm-modal-title text-base">Filter Galeri Audit</h3>
            <p className="hm-modal-subtitle">Sesuaikan parameter tampilan foto inspeksi</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <div className="hm-modal-body space-y-5 max-h-[70vh]">
          {/* Date Range Options */}
          <div>
            <label className="hm-app-label">
              Rentang Waktu
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "all", label: "Semua Waktu" },
                { id: "7d", label: "7 Hari Terakhir" },
                { id: "30d", label: "30 Hari Terakhir" },
                { id: "this_month", label: "Bulan Ini" },
              ].map((item) => {
                const active = localFilters.dateRange === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLocalFilters({ ...localFilters, dateRange: item.id as any })}
                    className={`hm-app-btn justify-start ${
                      active ? "hm-app-btn--primary" : "hm-app-btn--secondary"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter */}
          <div>
            <label className="hm-app-label">
              Kategori Area
            </label>
            <select
              value={localFilters.category}
              onChange={(e) => setLocalFilters({ ...localFilters, category: e.target.value })}
              className="hm-app-select w-full px-3 py-2 text-xs font-medium cursor-pointer"
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Only Issues Toggle */}
          <div className="pt-2 border-t border-[var(--color-rule)]">
            <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-[var(--radius-input)] hover:bg-[var(--color-paper-2)] transition-colors border border-[var(--color-rule)]">
              <input
                type="checkbox"
                checked={localFilters.onlyIssues}
                onChange={(e) => setLocalFilters({ ...localFilters, onlyIssues: e.target.checked })}
                className="mt-0.5 rounded border-[var(--color-rule-2)] accent-[var(--color-accent)] w-4 h-4 cursor-pointer"
              />
              <div>
                <span className="text-xs font-semibold text-[var(--color-ink)] block">
                  Hanya Toko dengan Temuan Issue
                </span>
                <span className="text-[11px] text-[var(--color-muted)]">
                  Menyaring hanya checklist yang memiliki catatan ketidaksesuaian.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 bg-[var(--color-paper-2)] border-t border-[var(--color-rule)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Filter
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="hm-app-btn hm-app-btn--secondary px-4"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="hm-app-btn hm-app-btn--primary px-4"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Terapkan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
