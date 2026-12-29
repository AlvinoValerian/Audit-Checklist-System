"use client";

import React from "react";
import { Users, UserCheck, AlertCircle } from "lucide-react";
import { AdminStatsData } from "@/types/admin";

interface AdminStatsProps {
  stats: AdminStatsData;
}

export default function AdminStats({ stats }: AdminStatsProps) {
  const activePct =
    stats.totalAdmins > 0
      ? Math.round((stats.activeAdmins / stats.totalAdmins) * 100)
      : 0;

  const cards = [
    {
      id: "total-admins",
      title: "Total Admin",
      value: stats.totalAdmins,
      badge: "User",
      subtitle: "Akun terdaftar",
      icon: Users,
    },
    {
      id: "active-admins",
      title: "Admin Aktif",
      value: stats.activeAdmins,
      badge: `${activePct}%`,
      subtitle: "Berjalan normal",
      icon: UserCheck,
    },
    {
      id: "inactive-admins",
      title: "Admin Nonaktif",
      value: stats.inactiveAdmins,
      badge: stats.inactiveAdmins > 0 ? "Ditangguhkan" : "Aman",
      subtitle:
        stats.inactiveAdmins > 0
          ? "Akses sementara ditutup"
          : "Semua akun aktif",
      icon: AlertCircle,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="hm-app-card relative overflow-hidden p-4 flex flex-col justify-between min-h-[118px]"
          >
            <div className="flex items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
                {card.title}
              </span>
              <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
                <Icon className="w-3.5 h-3.5 stroke-[2.2]" />
              </div>
            </div>

            <div className="mt-2 relative z-10">
              <div className="hm-app-num text-[28px] sm:text-[32px] font-semibold tracking-tight leading-none text-[var(--color-ink)]">
                {card.value}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                <span
                  className={`hm-app-badge ${
                    card.id === "inactive-admins" && stats.inactiveAdmins > 0
                      ? "hm-app-badge--warning"
                      : card.id === "active-admins"
                      ? "hm-app-badge--success"
                      : "hm-app-badge--neutral"
                  } hm-app-num shrink-0`}
                >
                  {card.badge}
                </span>
                <span className="truncate">{card.subtitle}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
