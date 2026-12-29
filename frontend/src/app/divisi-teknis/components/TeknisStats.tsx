"use client";

import React from "react";
import { Wrench, CheckCircle2, UserX, Cpu, TrendingUp } from "lucide-react";
import { TeknisStats as ITeknisStats } from "@/types/teknis";

interface TeknisStatsProps {
  stats: ITeknisStats;
}

export default function TeknisStats({ stats }: TeknisStatsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Total User Teknis */}
      <div className="hm-app-card relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between min-h-[118px]">
        <div className="flex items-center justify-between relative z-10 mb-2 gap-2">
          <p className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
            Total Tim Teknis
          </p>
          <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
            <Wrench className="w-3.5 h-3.5 stroke-[2.2]" />
          </div>
        </div>
        <div className="mt-2 relative z-10">
          <h3 className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] leading-none tracking-tight">
            {stats.total}
          </h3>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <span className="hm-app-badge hm-app-badge--neutral shrink-0">
              Divisi IT
            </span>
            <span className="truncate">Personil divisi teknis &amp; IT</span>
          </div>
        </div>
      </div>

      {/* 2. User Teknis Aktif */}
      <div className="hm-app-card relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between min-h-[118px]">
        <div className="flex items-center justify-between relative z-10 mb-2 gap-2">
          <p className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
            User Teknis Aktif
          </p>
          <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.2]" />
          </div>
        </div>
        <div className="mt-2 relative z-10">
          <h3 className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] leading-none tracking-tight">
            {stats.active}
          </h3>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <span className="hm-app-badge hm-app-badge--success hm-app-num shrink-0">
              <TrendingUp className="w-2.5 h-2.5 stroke-[2.5]" />
              <span>{stats.activePercentage}% aktif</span>
            </span>
            <span className="truncate">Memiliki akses sistem penuh</span>
          </div>
        </div>
      </div>

      {/* 3. User Teknis Nonaktif */}
      <div className="hm-app-card relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between min-h-[118px]">
        <div className="flex items-center justify-between relative z-10 mb-2 gap-2">
          <p className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
            User Teknis Nonaktif
          </p>
          <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
            <UserX className="w-3.5 h-3.5 stroke-[2.2]" />
          </div>
        </div>
        <div className="mt-2 relative z-10">
          <h3 className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] leading-none tracking-tight">
            {stats.inactive}
          </h3>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <span className="hm-app-badge hm-app-badge--error hm-app-num shrink-0">
              {stats.total > 0 ? 100 - stats.activePercentage : 0}% nonaktif
            </span>
            <span className="truncate">Akun dinonaktifkan sementara</span>
          </div>
        </div>
      </div>

      {/* 4. Persentase Kesiapan Sistem */}
      <div className="hm-app-card relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between min-h-[118px]">
        <div className="flex items-center justify-between relative z-10 mb-2 gap-2">
          <p className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
            Rasio Tim Aktif
          </p>
          <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
            <Cpu className="w-3.5 h-3.5 stroke-[2.2]" />
          </div>
        </div>
        <div className="mt-2 relative z-10">
          <h3 className="hm-app-num text-[28px] sm:text-[32px] font-semibold text-[var(--color-ink)] leading-none tracking-tight">
            {stats.activePercentage}%
          </h3>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <span className="hm-app-badge hm-app-badge--neutral shrink-0">
              Kesiapan Tim
            </span>
            <span className="truncate">Kesiapan operasional teknis</span>
          </div>
        </div>
      </div>
    </div>
  );
}
