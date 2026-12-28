"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/components/layout/DashboardLayout";
import FernlyBentoDashboard, {
  BentoKpiItem,
  BentoPillBarItem,
} from "@/components/bento/FernlyBentoDashboard";
import MonitoringHeader, {
  getCurrentMonthDateRange,
  getDynamicMonthOptions,
} from "./components/MonitoringHeader";
import { MetricStats } from "./components/MetricCards";
import AuditStatusDonutChart from "./components/AuditStatusDonutChart";
import AuditTrendLineChart from "./components/AuditTrendLineChart";
import StorePerformanceRanking from "./components/StorePerformanceRanking";
import FindingsAnalysis from "./components/FindingsAnalysis";
import { AuthService } from "@/lib/auth";
import { useRealtimeEvents } from "@/hooks/useRealtime";
import { WorkspaceService } from "@/services/workspace.service";
import { Workspace } from "@/types/workspace";
import {
  DashboardService,
  AuditStatusSegment,
  WeeklyTrendItem,
  StoreRankingItem,
  FindingsAnalysisData,
} from "@/services/dashboard.service";
import { AlertTriangle } from "lucide-react";
import DashboardSkeleton from "@/components/ui/DashboardSkeleton";

export default function DashboardMonitoringPage() {
  const router = useRouter();
  const dynamicMonthOptions = getDynamicMonthOptions();
  const initialDateRange = getCurrentMonthDateRange();

  const [selectedMonth, setSelectedMonth] = useState(dynamicMonthOptions[0]);
  const [selectedStore, setSelectedStore] = useState("Semua Toko");
  const [selectedStatus, setSelectedStatus] = useState("Status Audit");
  const [startDate, setStartDate] = useState(initialDateRange.startDate);
  const [endDate, setEndDate] = useState(initialDateRange.endDate);
  const [activeWorkspaceName, setActiveWorkspaceName] = useState<string>("");
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [isWorkspaceInactive, setIsWorkspaceInactive] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Super Admin Workspace Switching
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(false);

  // Store options from backend
  const [storeOptions, setStoreOptions] = useState<string[]>(["Semua Toko"]);

  // Dynamic metrics state (Tanpa Data Statik Palsu)
  const [metrics, setMetrics] = useState<MetricStats>({
    totalStores: 0,
    completedAudits: 0,
    pendingAudits: 0,
    totalFindings: 0,
    resolvedFindings: 0,
    openFindings: 0,
  });

  // Charts state
  const [auditStatusSegments, setAuditStatusSegments] = useState<AuditStatusSegment[]>([]);
  const [weeklyTrend, setWeeklyTrend] = useState<WeeklyTrendItem[]>([]);
  const [storeRanking, setStoreRanking] = useState<StoreRankingItem[]>([]);
  const [findingsAnalysis, setFindingsAnalysis] = useState<FindingsAnalysisData>({
    priorities: [],
    totalFindings: 0,
    topStores: [],
  });

  // Guard untuk mencegah infinite fetching
  const isFetchingRef = useRef(false);

  // Function to load dashboard stats from backend
  const loadDashboardData = useCallback(
    async (targetWsId?: string, forceLoading = false) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      if (forceLoading) setIsLoading(true);

      try {
        const activeWs = AuthService.getActiveWorkspace();
        const user = AuthService.getCurrentUser();
        const wsId = targetWsId || activeWorkspaceId || activeWs?.id || user?.workspaceId;

        const data = await DashboardService.fetchMonitoringStats({
          workspaceId: wsId,
          storeName: selectedStore,
          startDate,
          endDate,
          month: selectedMonth,
          status: selectedStatus,
        });

        if (data) {
          if (data.workspace?.name) {
            setActiveWorkspaceName(data.workspace.name);
          }
          if (data.metrics) setMetrics(data.metrics);
          if (Array.isArray(data.auditStatusSegments)) setAuditStatusSegments(data.auditStatusSegments);
          if (Array.isArray(data.weeklyTrend)) setWeeklyTrend(data.weeklyTrend);
          if (Array.isArray(data.storeRanking)) setStoreRanking(data.storeRanking);
          if (data.findingsAnalysis) setFindingsAnalysis(data.findingsAnalysis);
          if (Array.isArray(data.stores) && data.stores.length > 0) {
            setStoreOptions(data.stores);
          }
        }
      } catch (err) {
        console.warn("Gagal memuat data dashboard monitoring:", err);
      } finally {
        setIsLoading(false);
        isFetchingRef.current = false;
      }
    },
    [activeWorkspaceId, selectedStore, startDate, endDate, selectedMonth, selectedStatus]
  );

  // Switch workspace handler
  const handleWorkspaceChange = async (newWsId: string) => {
    const chosen = workspaces.find((w) => w.id === newWsId);
    if (chosen?.status === "Nonaktif") {
      setIsWorkspaceInactive(true);
    } else {
      setIsWorkspaceInactive(false);
    }

    const name = chosen?.companyName || chosen?.name || "Workspace";
    setActiveWorkspaceId(newWsId);
    setActiveWorkspaceName(name);
    AuthService.setActiveWorkspace({ id: newWsId, name });
    setSelectedStore("Semua Toko");
    await loadDashboardData(newWsId, true);
  };

  // Initial setup and Workspace status check (Jalan paralel agar refresh lebih cepat)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlWsId = new URLSearchParams(window.location.search).get("workspaceId");
      const activeWs = AuthService.getActiveWorkspace();
      const currentUser = AuthService.getCurrentUser();
      const isSA = currentUser?.role === "Super Admin";

      let id = urlWsId || activeWs?.id || currentUser?.workspaceId || "";
      let name = activeWs?.name || currentUser?.workspaceName || "Workspace";

      setIsSuperAdmin(isSA);
      if (name) setActiveWorkspaceName(name);
      if (id) {
        setActiveWorkspaceId(id);
        void loadDashboardData(id, true);
      }

      if (isSA || !id) {
        WorkspaceService.fetchAll()
          .then((wsList) => {
            setWorkspaces(wsList);
            if (wsList.length > 0) {
              const found = wsList.find(
                (w) => (id && w.id === id) || w.name === name || w.companyName === name
              );
              const resolved = found || wsList.find((w) => w.status !== "Nonaktif") || wsList[0];
              const nextName = resolved.companyName || resolved.name;
              const nextId = resolved.id;
              setActiveWorkspaceName(nextName);
              setActiveWorkspaceId(nextId);
              AuthService.setActiveWorkspace({ id: nextId, name: nextName });
              setIsWorkspaceInactive(resolved.status === "Nonaktif");

              if (!id || nextId !== id) {
                id = nextId;
                name = nextName;
                void loadDashboardData(nextId, true);
              }
            } else if (!id) {
              setIsLoading(false);
            }
          })
          .catch(() => {
            if (!id) setIsLoading(false);
          });
      }

      const handleWsChange = () => {
        const updatedWs = AuthService.getActiveWorkspace();
        if (updatedWs?.id) {
          setActiveWorkspaceId(updatedWs.id);
          setActiveWorkspaceName(updatedWs.name);
          setSelectedStore("Semua Toko");
          loadDashboardData(updatedWs.id, true);
        }
      };

      window.addEventListener("workspace-changed", handleWsChange);
      return () => {
        window.removeEventListener("workspace-changed", handleWsChange);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload data HANYA saat filter berubah secara spesifik
  useEffect(() => {
    if (!activeWorkspaceId) return;
    const timer = window.setTimeout(() => {
      void loadDashboardData(activeWorkspaceId, false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedStore, selectedStatus, startDate, endDate, selectedMonth, activeWorkspaceId, loadDashboardData]);

  // Pembaruan real-time saat staf mengirim audit atau temuan baru masuk
  useRealtimeEvents({
    workspaceId: activeWorkspaceId || undefined,
    onAuditSubmitted: () => {
      if (activeWorkspaceId) void loadDashboardData(activeWorkspaceId, false);
    },
    onIssueNew: () => {
      if (activeWorkspaceId) void loadDashboardData(activeWorkspaceId, false);
    },
    onScheduleUpdated: () => {
      if (activeWorkspaceId) void loadDashboardData(activeWorkspaceId, false);
    },
  });

  // Data terhitung untuk Fernly Bento Dashboard Admin
  const totalAuditActivity = metrics.completedAudits + metrics.pendingAudits;
  const completionRate =
    totalAuditActivity > 0
      ? Math.round((metrics.completedAudits / totalAuditActivity) * 100)
      : 0;
  const pendingRate =
    totalAuditActivity > 0
      ? Math.round((metrics.pendingAudits / totalAuditActivity) * 100)
      : 0;

  const avgComplianceScore = useMemo(() => {
    if (storeRanking.length === 0) return 0;
    const sum = storeRanking.reduce((acc, s) => acc + Number(s.score || 0), 0);
    return Math.round((sum / storeRanking.length) * 10) / 10;
  }, [storeRanking]);

  const adminKpis: BentoKpiItem[] = useMemo(
    () => [
      {
        id: "admin-total-stores",
        title: "Total Toko",
        value: metrics.totalStores,
        badge: "100% Terdata",
        subtitle: activeWorkspaceName || "Unit kerja aktif",
        variant: "hero",
        onClick: () => router.push("/toko"),
        actionTitle: "Kelola daftar toko",
      },
      {
        id: "admin-completed",
        title: "Audit Selesai",
        value: metrics.completedAudits,
        badge: `${completionRate}%`,
        badgeTone: "emerald",
        subtitle: "Selesai pada periode ini",
        onClick: () => router.push("/laporan"),
        actionTitle: "Lihat laporan audit",
      },
      {
        id: "admin-pending",
        title: "Tidak Mengerjakan",
        value: metrics.pendingAudits,
        badge: metrics.pendingAudits > 0 ? `${pendingRate}%` : "0%",
        badgeTone: metrics.pendingAudits > 0 ? "rose" : "emerald",
        subtitle: metrics.pendingAudits > 0 ? "Jadwal terlewat" : "Semua tepat waktu",
        onClick: () => router.push("/jadwal-audit"),
        actionTitle: "Lihat jadwal audit",
      },
      {
        id: "admin-findings",
        title: "Total Temuan",
        value: metrics.totalFindings,
        badge:
          metrics.resolvedFindings > 0
            ? `${metrics.resolvedFindings} teratasi`
            : `${metrics.totalFindings} issue`,
        badgeTone: metrics.totalFindings > 0 ? "amber" : "emerald",
        subtitle: "Temuan ketidaksesuaian SOP",
        onClick: () => router.push("/galeri"),
        actionTitle: "Lihat galeri bukti temuan",
      },
    ],
    [metrics, activeWorkspaceName, completionRate, pendingRate, router]
  );

  const adminAnalyticsBars: BentoPillBarItem[] = useMemo(() => {
    const hasAuditData =
      !isLoading &&
      storeRanking.length > 0 &&
      (metrics.completedAudits > 0 || metrics.pendingAudits > 0 || metrics.totalFindings > 0);

    if (!hasAuditData) {
      return [];
    }

    const maxSlots = 10;
    return storeRanking.slice(0, maxSlots).map((st) => {
      const score = Math.max(0, Math.min(100, Number(st.score || 0)));
      const cleanName = st.name
        .replace(/^Mie Gacoan - /i, "")
        .replace(/^Bakso Gacoan - /i, "")
        .replace(/^Jaya Abadi - /i, "")
        .replace(/^Dikichi Chicken - /i, "")
        .replace(/^(Malang|Surabaya|Jakarta|Bandung)\s+/i, "")
        .trim();

      return {
        id: `store-bar-${st.name}`,
        shortLabel: cleanName || st.name,
        fullLabel: st.name,
        valueLabel: `${score}%`,
        heightPct: score,
        variant: score >= 80 ? "dark" : "mid",
        tone: score >= 80 ? "navy" : score >= 60 ? "amber" : "rose",
        onClick: () => router.push("/laporan"),
      };
    });
  }, [isLoading, storeRanking, metrics.completedAudits, metrics.pendingAudits, metrics.totalFindings, router]);

  return (
    <DashboardLayout contentClassName="flex-1 overflow-y-auto bg-[var(--color-paper)] p-3 sm:p-4 lg:p-5 w-full">
      <div className="max-w-[1440px] mx-auto">
        {/* Warning Banner: Jika Workspace Dinonaktifkan */}
        {isWorkspaceInactive && (
          <div className="mb-4 rounded-[var(--radius-card)] border border-[var(--color-error-rule)] bg-[var(--color-error-bg)] p-3.5 sm:p-4 text-[var(--color-error-ink)] flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[var(--color-error-ink)] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-xs sm:text-sm text-[var(--color-error-ink)]">
                Workspace Dinonaktifkan: Seluruh Sistem Diberhentikan
              </h4>
              <p className="text-xs text-[var(--color-error-ink)] opacity-90 mt-0.5 leading-relaxed">
                Workspace &quot;{activeWorkspaceName}&quot; saat ini berstatus <strong>Nonaktif</strong>. Seluruh proses audit, jadwal berkala, penugasan toko, dan checklist operasional untuk unit kerja ini diberhentikan sementara hingga workspace diaktifkan kembali.
              </p>
            </div>
          </div>
        )}

        {/* 1. Reusable Bento Dashboard untuk Role Admin */}
        <FernlyBentoDashboard
          title="Dashboard Monitoring"
          subtitle={`Pantau analitik, kepatuhan SOP, dan performa seluruh gerai pada ${activeWorkspaceName || "Workspace"}.`}
          isLoading={isLoading}
          headerExtra={
            <MonitoringHeader
              hideTitle
              activeWorkspaceName={activeWorkspaceName}
              workspaces={workspaces}
              selectedWorkspaceId={activeWorkspaceId}
              onWorkspaceChange={handleWorkspaceChange}
              isSuperAdmin={isSuperAdmin}
              selectedMonth={selectedMonth}
              onMonthChange={setSelectedMonth}
              selectedStore={selectedStore}
              onStoreChange={setSelectedStore}
              storeOptions={storeOptions}
              selectedStatus={selectedStatus}
              onStatusChange={setSelectedStatus}
              startDate={startDate}
              onStartDateChange={setStartDate}
              endDate={endDate}
              onEndDateChange={setEndDate}
            />
          }
          kpis={adminKpis}
          analyticsTitle="Skor Kepatuhan per Toko"
          analyticsSubtitle={`Periode ${selectedMonth}, klik batang untuk membuka laporan`}
          analyticsBadge={`Rata-rata ${avgComplianceScore}%`}
          analyticsBars={adminAnalyticsBars}
        />

        {/* 2. Grafik Analitik Detail (Grid Bento Asimetris 5/7 & 7/5 ala Fernly) */}
        {isLoading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-5">
                <AuditStatusDonutChart
                  data={auditStatusSegments}
                  onNavigate={() => router.push("/laporan")}
                />
              </div>
              <div className="lg:col-span-7">
                <AuditTrendLineChart data={weeklyTrend} monthLabel={selectedMonth} />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6">
                <StorePerformanceRanking data={storeRanking} />
              </div>
              <div className="lg:col-span-6">
                <FindingsAnalysis data={findingsAnalysis} />
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
