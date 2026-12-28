"use client";

import React, { useState, useMemo } from "react";
import { ChevronDown, Building2 } from "lucide-react";
import { Workspace } from "@/types/workspace";

interface MonitoringHeaderProps {
  activeWorkspaceName?: string;
  workspaces?: Workspace[];
  selectedWorkspaceId?: string;
  onWorkspaceChange?: (workspaceId: string) => void;
  isSuperAdmin?: boolean;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
  selectedStore: string;
  onStoreChange: (store: string) => void;
  storeOptions?: string[];
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  startDate?: string;
  onStartDateChange?: (date: string) => void;
  endDate?: string;
  onEndDateChange?: (date: string) => void;
  hideTitle?: boolean;
}

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

const MONTH_NAMES_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

// Helper to calculate first and last day of current month dynamically
export function getCurrentMonthDateRange() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const startDate = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const endDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { startDate, endDate };
}

// Generate dynamic month options relative to the current real-time date
export function getDynamicMonthOptions() {
  const now = new Date();
  const options: string[] = [];

  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mShort = MONTH_NAMES_SHORT[d.getMonth()];
    const year = d.getFullYear();

    if (i === 0) {
      options.push(`Bulan Ini (${mShort} ${year})`);
    } else if (i === 1) {
      options.push(`Bulan Lalu (${mShort} ${year})`);
    } else {
      const mFull = MONTH_NAMES_FULL[d.getMonth()];
      options.push(`${mFull} ${year}`);
    }
  }

  // Opsi Semua Bulan agar sinkron dengan total laporan keseluruhan
  options.push("Semua Bulan");

  return options;
}

export default function MonitoringHeader({
  activeWorkspaceName,
  workspaces,
  selectedWorkspaceId,
  onWorkspaceChange,
  isSuperAdmin,
  selectedMonth,
  onMonthChange,
  selectedStore,
  onStoreChange,
  storeOptions: customStoreOptions,
  selectedStatus,
  onStatusChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  hideTitle = false,
}: MonitoringHeaderProps) {
  const initialRange = useMemo(() => getCurrentMonthDateRange(), []);

  const [internalStartDate, setInternalStartDate] = useState(
    startDate || initialRange.startDate
  );
  const [internalEndDate, setInternalEndDate] = useState(
    endDate || initialRange.endDate
  );

  const monthOptions = useMemo(() => getDynamicMonthOptions(), []);
  const effectiveStartDate = startDate !== undefined ? startDate : internalStartDate;
  const effectiveEndDate = endDate !== undefined ? endDate : internalEndDate;

  const defaultStoreOptions = [
    "Semua Toko",
  ];

  const storeOptions = customStoreOptions && customStoreOptions.length > 0 ? customStoreOptions : defaultStoreOptions;

  const statusOptions = [
    "Status Audit",
    "Selesai",
    "Tidak Mengerjakan",
    "Terlambat",
  ];

  const handleStartChange = (val: string) => {
    setInternalStartDate(val);
    onStartDateChange?.(val);
  };

  const handleEndChange = (val: string) => {
    setInternalEndDate(val);
    onEndDateChange?.(val);
  };

  const handleMonthSelect = (mText: string) => {
    onMonthChange(mText);

    if (mText === "Semua Bulan") {
      setInternalStartDate("");
      setInternalEndDate("");
      onStartDateChange?.("");
      onEndDateChange?.("");
      return;
    }

    // Automatically synchronize date inputs with the selected month
    const now = new Date();
    const idx = monthOptions.indexOf(mText);
    if (idx !== -1 && idx < monthOptions.length - 1) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - idx, 1);
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth();
      const sDate = `${year}-${String(month + 1).padStart(2, "0")}-01`;
      const lastDay = new Date(year, month + 1, 0).getDate();
      const eDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      
      setInternalStartDate(sDate);
      setInternalEndDate(eDate);
      onStartDateChange?.(sDate);
      onEndDateChange?.(eDate);
    }
  };

  return (
    <div
      className={
        hideTitle
          ? "hm-app-card px-4 py-3"
          : "mb-3.5"
      }
    >
      <div className={hideTitle ? "" : "w-full"}>
        {/* Baris 1: Judul di kiri & Filter Controls di kanan */}
        <div
          className={`flex flex-col xl:flex-row ${
            hideTitle ? "xl:items-center justify-between" : "xl:items-start justify-between"
          } gap-3`}
        >
          {/* Kiri: Judul & Subtitle atau Label Filter */}
          {hideTitle ? (
            <div className="text-xs text-[var(--color-muted)] font-medium">
              Filter Monitoring:{" "}
              <strong className="text-[var(--color-ink)]">
                {activeWorkspaceName || "Workspace"}
              </strong>
            </div>
          ) : (
            <div className="min-w-0 max-w-sm">
              <h1 className="hm-app-title text-lg sm:text-xl leading-tight">
                Dashboard Monitoring
              </h1>
              <p className="hm-app-subtitle mt-0.5 leading-relaxed">
                Pantau analitik, kepatuhan audit, dan performa gerai pada unit kerja{" "}
                <strong className="font-semibold text-[var(--color-ink)]">
                  {activeWorkspaceName || "Workspace"}
                </strong>
                .
              </p>
            </div>
          )}

          {/* Kanan: Filter Toolbar & Tombol Switch Workspace Tepat di Bawah Filter Tanggal */}
          <div className="flex flex-col items-start xl:items-end gap-1.5 shrink-0 max-w-full">
            {/* Baris Filter (Bulan, Toko, Status, Tanggal) */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap sm:flex-nowrap overflow-x-auto max-w-full py-0.5">
              {/* Dropdown Bulan */}
              <div className="relative shrink-0">
                <select
                  value={selectedMonth}
                  onChange={(e) => handleMonthSelect(e.target.value)}
                  aria-label="Pilih bulan"
                  className="hm-app-select hm-app-select--compact appearance-none font-medium px-2.5 pr-6 cursor-pointer"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3 h-3 text-[var(--color-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>

              {/* Dropdown Toko */}
              <div className="relative shrink-0">
                <select
                  value={selectedStore}
                  onChange={(e) => onStoreChange(e.target.value)}
                  aria-label="Pilih toko"
                  className="hm-app-select hm-app-select--compact appearance-none font-medium px-2.5 pr-6 cursor-pointer"
                >
                  {storeOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3 h-3 text-[var(--color-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>

              {/* Dropdown Status Audit */}
              <div className="relative shrink-0">
                <select
                  value={selectedStatus}
                  onChange={(e) => onStatusChange(e.target.value)}
                  aria-label="Pilih status audit"
                  className="hm-app-select hm-app-select--compact appearance-none font-medium px-2.5 pr-6 cursor-pointer"
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3 h-3 text-[var(--color-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>

              {/* Tanggal Mulai */}
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={effectiveStartDate}
                onChange={(e) => handleStartChange(e.target.value)}
                className="hm-app-input hm-app-select--compact font-medium px-2 cursor-pointer w-[116px] shrink-0"
              />

              {/* Tanggal Selesai */}
              <input
                type="date"
                aria-label="Tanggal selesai"
                value={effectiveEndDate}
                onChange={(e) => handleEndChange(e.target.value)}
                className="hm-app-input hm-app-select--compact font-medium px-2 cursor-pointer w-[116px] shrink-0"
              />
            </div>

            {/* Tombol Switch / Info Workspace Tepat di Bawah Filter Tanggal */}
            {isSuperAdmin && workspaces && workspaces.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium shrink-0 text-[var(--color-muted)]">
                  Workspace:
                </span>
                <div className="hm-app-select hm-app-select--compact relative inline-flex items-center px-2">
                  <Building2
                    aria-hidden="true"
                    className="w-3 h-3 text-[var(--color-accent)] mr-1 shrink-0"
                  />
                  <select
                    aria-label="Pilih workspace"
                    value={selectedWorkspaceId}
                    onChange={(e) => onWorkspaceChange?.(e.target.value)}
                    className="appearance-none bg-transparent text-[var(--color-ink)] text-xs font-semibold pr-4 outline-none cursor-pointer"
                  >
                    {workspaces.map((w) => {
                      const isInactive = w.status === "Nonaktif";
                      return (
                        <option
                          key={w.id}
                          value={w.id}
                          disabled={isInactive}
                          className={
                            isInactive
                              ? "text-[var(--color-muted)] bg-[var(--color-paper-2)] italic"
                              : "text-[var(--color-ink)] font-medium"
                          }
                        >
                          {w.companyName || w.name}{" "}
                          {isInactive ? "(Nonaktif)" : `(${w.storeCount} Toko)`}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="w-3 h-3 text-[var(--color-muted)] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>
              </div>
            ) : activeWorkspaceName ? (
              <div className="hm-app-badge hm-app-badge--neutral">
                <Building2
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0"
                />
                <span>
                  Workspace: <strong className="font-semibold">{activeWorkspaceName}</strong>
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
