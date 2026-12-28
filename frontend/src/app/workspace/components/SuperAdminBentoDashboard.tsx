"use client";

import React, { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Plus, UserPlus } from "lucide-react";
import FernlyBentoDashboard, { BentoKpiItem } from "@/components/bento/FernlyBentoDashboard";
import { Workspace, WorkspaceStatsData } from "@/types/workspace";
import { TenantQuotaSnapshot } from "@/lib/auth";

interface SuperAdminBentoDashboardProps {
  workspaces: Workspace[];
  stats: WorkspaceStatsData;
  quota: TenantQuotaSnapshot | null;
  isLoading: boolean;
  onAddWorkspace: () => void;
  onEnterWorkspace: (ws: Workspace) => void;
  onScrollToTable: () => void;
}

export default function SuperAdminBentoDashboard({
  workspaces,
  stats,
  quota,
  isLoading,
  onAddWorkspace,
  onEnterWorkspace,
  onScrollToTable,
}: SuperAdminBentoDashboardProps) {
  const router = useRouter();

  const isWorkspaceLimitReached = Boolean(
    quota && !quota.unlimited && quota.isWorkspaceLimitReached
  );

  const planName = quota?.planName || "Starter";

  const firstActiveWorkspace = useMemo(
    () => workspaces.find((w) => w.status === "Aktif") || null,
    [workspaces]
  );

  const activeRatePct =
    stats.totalWorkspaces > 0
      ? Math.round((stats.activeWorkspaces / stats.totalWorkspaces) * 100)
      : 0;

  const kpis: BentoKpiItem[] = useMemo(
    () => [
      {
        id: "total-workspace",
        title: "Total Workspace",
        value: stats.totalWorkspaces,
        badge:
          quota && !quota.unlimited && quota.maxWorkspaces !== null
            ? `${quota.activeWorkspaces}/${quota.maxWorkspaces}`
            : "Aktif",
        subtitle: quota ? `Paket ${planName}` : "Unit kerja terdaftar",
        variant: "hero",
        onClick: onScrollToTable,
        actionTitle: "Lihat daftar lengkap workspace",
      },
      {
        id: "active-workspace",
        title: "Workspace Aktif",
        value: stats.activeWorkspaces,
        badge: `${activeRatePct}%`,
        subtitle: "Berjalan normal",
        variant: "hero",
        onClick: onScrollToTable,
        actionTitle: "Lihat workspace aktif",
      },
      {
        id: "total-stores",
        title: "Total Toko Terdaftar",
        value: stats.totalStores,
        badge:
          quota && !quota.unlimited && quota.maxStores !== null
            ? `${quota.activeStores}/${quota.maxStores}`
            : "Semua",
        subtitle: "Cabang terdata",
        variant: "hero",
        onClick: () => {
          if (firstActiveWorkspace) {
            onEnterWorkspace(firstActiveWorkspace);
          } else {
            onScrollToTable();
          }
        },
        actionTitle: "Buka monitoring toko",
      },
      {
        id: "inactive-workspace",
        title: "Workspace Nonaktif",
        value: stats.inactiveWorkspaces,
        subtitle:
          stats.inactiveWorkspaces > 0
            ? "Ditangguhkan / arsip sementara"
            : "Semua unit kerja aktif",
        variant: "hero",
        onClick: onScrollToTable,
        actionTitle: "Lihat workspace nonaktif",
      },
    ],
    [
      stats,
      quota,
      planName,
      activeRatePct,
      firstActiveWorkspace,
      onScrollToTable,
      onEnterWorkspace,
    ]
  );

  return (
    <FernlyBentoDashboard
      title="Dashboard Super Admin"
      subtitle="Kelola seluruh workspace dan pantau ringkasan cabang toko dalam satu tempat."
      isLoading={isLoading}
      primaryAction={{
        label: "Tambah Workspace",
        icon: <Plus className="w-4 h-4 stroke-[2.2]" />,
        badge:
          quota && !quota.unlimited && quota.maxWorkspaces !== null
            ? `${quota.activeWorkspaces}/${quota.maxWorkspaces}`
            : undefined,
        disabled: isWorkspaceLimitReached,
        onClick: onAddWorkspace,
      }}
      secondaryAction={{
        label: "Kelola Admin",
        icon: <UserPlus className="w-4 h-4 text-[#0c3a48]" />,
        onClick: () => router.push("/kelola-admin"),
      }}
      kpis={kpis}
    />
  );
}
