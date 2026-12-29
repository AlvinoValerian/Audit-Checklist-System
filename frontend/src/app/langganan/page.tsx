"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarX2,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  Loader2,
  Sparkles,
  Store,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import DashboardLayout, { SUPER_ADMIN_CONTENT_CLASS } from "@/components/layout/DashboardLayout";
import DemoStatusAndRequestPanel from "@/components/subscription/DemoStatusAndRequestPanel";
import { AuthService, AuthUser, TenantQuotaSnapshot } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";
import { WorkspaceService } from "@/services/workspace.service";
import {
  buildCheckoutUrl,
  canSuperAdminClaimFreeTier,
  formatSubscriptionDisplayName,
  isSuperAdminDemo,
  isSuperAdminDemoRejected,
  isSuperAdminFreeTier,
  isSuperAdminPendingDemo,
  isSuperAdminSubscriptionExpired,
  isSuperAdminUnpaid,
  resolveSubscriptionPlan,
} from "@/lib/subscription";

function formatDateClean(dateStr?: string | null, fallback = "-"): string {
  if (!dateStr) return fallback;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function calculateRemainingDays(expiryDateStr?: string | null): number {
  if (!expiryDateStr) return 0;
  const expiry = new Date(expiryDateStr).getTime();
  if (isNaN(expiry)) return 0;
  const diff = expiry - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export default function LanggananPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [quota, setQuota] = useState<TenantQuotaSnapshot | null>(null);
  const [isActivatingFreeTier, setIsActivatingFreeTier] = useState(false);

  const loadSubscriptionAndQuota = async () => {
    const localUser = AuthService.getCurrentUser();
    try {
      const [meRes, quotaSnapshot] = await Promise.all([
        apiFetch("/api/auth/me", { cache: "no-store" }),
        WorkspaceService.fetchQuota(undefined, true),
      ]);

      if (quotaSnapshot) {
        setQuota(quotaSnapshot);
      }

      if (meRes.ok) {
        const body = await meRes.json().catch(() => null);
        if (body?.data?.user) {
          const freshUser: AuthUser = {
            ...(localUser || {}),
            ...body.data.user,
          };
          AuthService.setCurrentUser(freshUser);
          setCurrentUser(freshUser);

          const isFreshPaid =
            !isSuperAdminUnpaid(freshUser) &&
            (freshUser.isPaid === true ||
              freshUser.paymentStatus === "Lunas" ||
              freshUser.payment_status === "Lunas" ||
              freshUser.paymentStatus === "Tidak Perlu Bayar");

          if (isFreshPaid) {
            localStorage.setItem("superadmin_paid", "true");
            if (freshUser.paymentPackage) {
              localStorage.setItem("active_subscription_plan", freshUser.paymentPackage);
            }
          } else {
            localStorage.removeItem("superadmin_paid");
            localStorage.removeItem("active_subscription_plan");
          }
          return;
        }
      }
      if (localUser) {
        setCurrentUser(localUser);
      }
    } catch (err) {
      if (localUser) {
        setCurrentUser(localUser);
      }
      console.warn("Sinkronisasi langganan gagal:", err);
    }
  };

  useEffect(() => {
    let active = true;
    const localUser = AuthService.getCurrentUser();
    queueMicrotask(() => {
      if (active && localUser) {
        setCurrentUser(localUser);
      }
      if (active) {
        void loadSubscriptionAndQuota();
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const storedPlan =
    currentUser?.paymentPackage ||
    (typeof window !== "undefined" && localStorage.getItem("active_subscription_plan")) ||
    (typeof window !== "undefined" && localStorage.getItem("selected_checkout_plan")) ||
    "Standard Plan";

  const lowerPlan = storedPlan.toLowerCase();
  const isFreeTier =
    isSuperAdminFreeTier(currentUser) ||
    lowerPlan.includes("free tier") ||
    lowerPlan === "free";
  const isDemoPkg = isSuperAdminDemo(currentUser) || lowerPlan.includes("demo");
  const isPendingDemo = isSuperAdminPendingDemo(currentUser);
  const isRejectedDemo = isSuperAdminDemoRejected(currentUser);
  const isExpired = isSuperAdminSubscriptionExpired(currentUser);
  const canClaimFreeTier = canSuperAdminClaimFreeTier(currentUser);

  const displayPackageName = isDemoPkg
    ? "Demo 7 Hari"
    : isFreeTier
    ? "Free Tier"
    : formatSubscriptionDisplayName(storedPlan);

  const storedCycle =
    currentUser?.billingCycle ||
    (typeof window !== "undefined" && localStorage.getItem("selected_billing_cycle")) ||
    "";

  const paidAtTime = currentUser?.paidAt ? new Date(currentUser.paidAt).getTime() : 0;
  const expiryTime = currentUser?.expiryDate ? new Date(currentUser.expiryDate).getTime() : 0;
  const diffDays =
    paidAtTime && expiryTime ? Math.round((expiryTime - paidAtTime) / (1000 * 60 * 60 * 24)) : 0;

  const cycleLower = storedCycle.toLowerCase();
  const durationDaysStored =
    typeof window !== "undefined" ? localStorage.getItem("subscription_duration_days") : null;

  const isExplicitMonthly =
    !isFreeTier &&
    !isDemoPkg &&
    (cycleLower.includes("bulan") ||
      cycleLower.includes("month") ||
      durationDaysStored === "30" ||
      (diffDays > 14 && diffDays <= 60));

  const isYearly =
    !isFreeTier &&
    !isDemoPkg &&
    !isExplicitMonthly &&
    (cycleLower.includes("tahun") ||
      cycleLower.includes("year") ||
      cycleLower.includes("annual") ||
      cycleLower.includes("12") ||
      diffDays > 60 ||
      durationDaysStored === "365");

  const periodLabel = isDemoPkg
    ? "7 Hari (Demo Akun Baru)"
    : isFreeTier
    ? "7 Hari (Masa Tenggang)"
    : isYearly
    ? "12 Bulan"
    : "1 Bulan";

  const cleanPackage = displayPackageName.toLowerCase().replace(/\s+plan$/i, "").trim();
  const prefix = isDemoPkg
    ? "DEMO"
    : isFreeTier
    ? "FREE"
    : cleanPackage.includes("enterprise") || cleanPackage.includes("pro")
    ? "ENT"
    : cleanPackage.includes("lite")
    ? "LITE"
    : cleanPackage.includes("standard")
    ? "STD"
    : cleanPackage.toUpperCase();

  const planCode = isDemoPkg
    ? "DEMO-7D-01"
    : isFreeTier
    ? "FREE-TRIAL-07"
    : `${prefix}-SUB-${isYearly ? "12" : "01"}`;

  const startDate =
    currentUser?.paidAt ||
    (typeof window !== "undefined" && localStorage.getItem("subscription_start_date")) ||
    null;

  const endDate = currentUser?.expiryDate || null;
  const remainingDays = calculateRemainingDays(endDate);

  const isPaid = currentUser
    ? !isSuperAdminUnpaid(currentUser) && !isExpired
    : typeof window !== "undefined" && localStorage.getItem("superadmin_paid") === "true";

  const goToLandingPricing = () => {
    try {
      localStorage.setItem("checkout_return_url", isPaid ? "/langganan" : "/workspace");
    } catch {}
    router.push("/#pricing");
  };

  const handleRenewCurrentPlan = () => {
    if (!currentUser) return;
    const resolved = resolveSubscriptionPlan(
      isDemoPkg || isFreeTier ? "Standard Plan" : currentUser.paymentPackage
    );
    try {
      localStorage.setItem("selected_checkout_plan", resolved.name);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
      localStorage.setItem("checkout_return_url", "/workspace");
      localStorage.removeItem("audit_pro_checkout_item");
    } catch {}

    router.push(
      buildCheckoutUrl({
        plan: resolved.name,
        isYearly,
        rawId: currentUser.rawId,
        superAdminId: currentUser.id,
        email: currentUser.email,
        name: currentUser.fullName,
      })
    );
  };

  const handleActivateFreeTier = async () => {
    if (!currentUser || isActivatingFreeTier) return;
    setIsActivatingFreeTier(true);
    try {
      const res = await apiFetch("/api/sparkpay/activate-free-tier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") {
        throw new Error(json?.message || "Gagal mengaktifkan Free Tier 7 hari.");
      }

      const freshUser = json?.data?.user;
      if (freshUser) {
        const mergedUser: AuthUser = {
          ...currentUser,
          ...freshUser,
          isPendingDemoApproval: false,
          isDemoRejected: false,
          isDemo: false,
          canRequestDemo: false,
        };
        AuthService.setCurrentUser(mergedUser);
        setCurrentUser(mergedUser);
      }

      try {
        localStorage.setItem("superadmin_paid", "true");
        localStorage.setItem("active_subscription_plan", "Free Tier");
        localStorage.setItem("selected_billing_cycle", "7 Hari");
        localStorage.setItem("subscription_duration_days", "7");
        localStorage.setItem("subscription_start_date", new Date().toISOString());
      } catch {}

      toast.success("Free Tier 7 hari berhasil diaktifkan! Akses Workspace terbuka kembali.");
      await loadSubscriptionAndQuota();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengaktifkan Free Tier 7 hari."
      );
    } finally {
      setIsActivatingFreeTier(false);
    }
  };

  return (
    <DashboardLayout contentClassName={SUPER_ADMIN_CONTENT_CLASS}>
      <div className="w-full max-w-4xl mx-auto pb-16 space-y-5">
        {/* HEADER HALAMAN */}
        <div>
          <h1 className="hm-app-title text-xl sm:text-[24px] leading-tight">
            Langganan
          </h1>
          <p className="hm-app-subtitle mt-0.5">
            {isExpired
              ? "Masa aktif paket Anda berakhir. Menu operasional terkunci sementara hingga perpanjangan selesai."
              : isPendingDemo
              ? "Status pengajuan Demo 7 Hari akun Anda."
              : isPaid
              ? "Detail paket aktif dan kuota workspace & toko Anda."
              : "Status paket langganan Super Admin Anda."}
          </p>
        </div>

        {/* BANNER OVER-QUOTA JIKA AKTIF MELEBIHI BATAS PAKET */}
        {isPaid && quota?.isOverQuota && (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-warning-rule)] bg-[var(--color-warning-bg)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[var(--color-warning-ink)] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[var(--color-warning-ink)]">
                <p className="font-semibold">Pemakaian Cabang Melebihi Kuota Paket ({quota.planName})</p>
                <p className="text-xs opacity-90 mt-0.5 leading-relaxed">
                  Saat ini aktif <strong className="hm-app-num">{quota.activeWorkspaces}/{quota.maxWorkspaces} workspace</strong> dan{" "}
                  <strong className="hm-app-num">{quota.activeStores}/{quota.maxStores} toko</strong>. Upgrade paket atau nonaktifkan kelebihan cabang agar pembuatan jadwal dan cabang baru tidak tertahan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={goToLandingPricing}
              className="hm-app-btn hm-app-btn--primary shrink-0"
            >
              Upgrade Paket
            </button>
          </div>
        )}

        {/* PANEL STATUS MENUNGGU ACC DEMO / DEMO DITOLAK / AKUN LAMA */}
        {currentUser && !isPaid && !isExpired && (
          <DemoStatusAndRequestPanel
            user={currentUser}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onChoosePaidPlan={goToLandingPricing}
          />
        )}

        {/* CARD UTAMA STATUS PAKET */}
        <div
          className={`relative overflow-hidden p-6 sm:p-7 ${
            isExpired ? "hm-app-card--expired" : "hm-app-card--board"
          }`}
        >
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <span className="text-xs sm:text-sm font-medium text-[var(--color-paper-3)]">
                {isExpired
                  ? "Langganan Berakhir (Akses Billing-Only)"
                  : isPendingDemo
                  ? "Status Pengajuan Uji Coba"
                  : isRejectedDemo
                  ? "Status Pengajuan Demo"
                  : isPaid
                  ? "Paket Aktif"
                  : "Paket Dipilih (Menunggu Pembayaran)"}
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[var(--color-board-type)] tracking-tight mt-1 font-[var(--font-display)]">
                {displayPackageName}
              </h2>
              <p className="text-sm sm:text-base text-[var(--color-paper-3)] opacity-90 font-normal mt-0.5">
                {periodLabel}
              </p>
            </div>

            <div className="w-11 h-11 rounded-[var(--radius-card)] bg-[var(--color-board-type)] text-[var(--color-board)] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
            </div>
          </div>

          <div className="relative z-10 mt-8 sm:mt-10 flex flex-wrap items-center justify-between gap-3 text-[var(--color-board-type)]">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
              {isPaid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-paper-3)] stroke-[2.5]" aria-hidden="true" />
                  <span>Aktif</span>
                </>
              ) : isExpired ? (
                <>
                  <CalendarX2 className="w-4 h-4 text-[var(--color-error-rule)] stroke-[2.5]" aria-hidden="true" />
                  <span className="text-[var(--color-error-rule)]">Kadaluarsa</span>
                </>
              ) : isPendingDemo ? (
                <>
                  <Clock className="w-4 h-4 text-[var(--color-warning-rule)] stroke-[2.5]" aria-hidden="true" />
                  <span className="text-[var(--color-warning-rule)]">Menunggu ACC Demo</span>
                </>
              ) : isRejectedDemo ? (
                <>
                  <XCircle className="w-4 h-4 text-[var(--color-error-rule)] stroke-[2.5]" aria-hidden="true" />
                  <span className="text-[var(--color-error-rule)]">Demo Ditolak</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-[var(--color-warning-rule)] stroke-[2.5]" aria-hidden="true" />
                  <span className="text-[var(--color-warning-rule)]">Menunggu Pembayaran</span>
                </>
              )}
            </div>
            <div className="hm-app-num text-xs sm:text-sm text-[var(--color-paper-3)] font-medium">
              {isPaid
                ? `${remainingDays} hari tersisa`
                : isExpired
                ? `Berakhir ${formatDateClean(endDate, "")}`
                : "Belum Aktif"}
            </div>
          </div>
        </div>

        {/* RINGKASAN KUOTA WORKSPACE & TOKO SAAT INI */}
        {quota && !quota.unlimited && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                key: "workspace",
                label: "Kuota Workspace",
                icon: Building2,
                used: quota.activeWorkspaces,
                max: quota.maxWorkspaces,
                isFull: quota.isWorkspaceLimitReached,
                barClass: "bg-[var(--color-accent)]",
              },
              {
                key: "store",
                label: "Kuota Toko Aktif",
                icon: Store,
                used: quota.activeStores,
                max: quota.maxStores,
                isFull: quota.isStoreLimitReached,
                barClass: "bg-[var(--color-accent-mid)]",
              },
            ].map((item) => {
              const Icon = item.icon;
              const maxVal = item.max ?? 0;
              const isOver = maxVal > 0 && item.used > maxVal;
              const remaining = Math.max(maxVal - item.used, 0);
              const pct =
                maxVal > 0 ? Math.min(100, Math.round((item.used / maxVal) * 100)) : 0;

              return (
                <div
                  key={item.key}
                  className="hm-app-card p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[var(--color-ink-2)]">
                      <Icon className="w-4 h-4 text-[var(--color-muted)]" />
                      <span className="text-xs font-semibold">{item.label}</span>
                    </div>
                    <span
                      className={`hm-app-badge hm-app-num ${
                        isOver
                          ? "hm-app-badge--error"
                          : item.isFull
                          ? "hm-app-badge--warning"
                          : "hm-app-badge--neutral"
                      }`}
                    >
                      {isOver
                        ? "Melebihi batas"
                        : item.isFull
                        ? "Penuh"
                        : `Sisa ${remaining}`}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <div className="hm-app-num flex items-baseline gap-1">
                      <span className="text-2xl font-semibold text-[var(--color-ink)]">
                        {item.used}
                      </span>
                      <span className="text-sm font-medium text-[var(--color-muted)]">
                        / {item.max ?? "-"}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--color-muted)]">Aktif</span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[var(--color-paper-2)] overflow-hidden">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                        isOver
                          ? "bg-[var(--color-error-soft)]"
                          : item.isFull
                          ? "bg-[var(--color-warning)]"
                          : item.barClass
                      }`}
                      style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* DETAIL LANGGANAN */}
        <div className="hm-app-card p-6 sm:p-7">
          <h3 className="hm-app-title text-base sm:text-lg mb-2">
            Detail Langganan
          </h3>

          <div className="divide-y divide-[var(--color-rule)]">
            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-muted)] font-normal">Kode Paket</span>
              <span className="hm-app-num text-[var(--color-ink)] font-medium">{planCode}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-muted)] font-normal">Periode</span>
              <span className="text-[var(--color-ink)] font-normal">{periodLabel}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-muted)] font-normal">Mulai</span>
              <span className="hm-app-num text-[var(--color-ink)] font-normal">{formatDateClean(startDate, "-")}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-muted)] font-normal">Berakhir</span>
              <span className="hm-app-num text-[var(--color-ink)] font-normal">{formatDateClean(endDate, "-")}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-[var(--color-muted)] font-normal">Status</span>
              <span
                className={`hm-app-badge ${
                  isPaid
                    ? "hm-app-badge--success"
                    : isExpired || isRejectedDemo
                    ? "hm-app-badge--error"
                    : "hm-app-badge--warning"
                }`}
              >
                {isPaid
                  ? "Aktif"
                  : isExpired
                  ? "Kadaluarsa"
                  : isPendingDemo
                  ? "Menunggu ACC Demo"
                  : isRejectedDemo
                  ? "Demo Ditolak"
                  : "Menunggu Bayar"}
              </span>
            </div>
          </div>
        </div>

        {/* AKSI PERPANJANG / FREE TIER / BAYAR VIA LANDING PAGE */}
        <div className="hm-app-card flex flex-col sm:flex-row items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-ink)] font-[var(--font-display)]">
              {isExpired
                ? "Masa aktif paket berakhir: perpanjang untuk membuka kembali operasional"
                : isPaid
                ? "Ingin mengubah paket atau perpanjang lisensi?"
                : "Paket langganan Anda belum aktif"}
            </h4>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              {isExpired && canClaimFreeTier
                ? "Anda dapat langsung memperpanjang paket berbayar atau mengaktifkan masa tenggang Free Tier 7 hari (1/1)."
                : isPaid
                ? "Tingkatkan kuota workspace & cabang toko Anda atau perpanjang masa aktif di halaman Harga."
                : "Pilih paket di Landing Page untuk mengaktifkan seluruh fitur sistem Audit Pro."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
            {isExpired && canClaimFreeTier && (
              <button
                type="button"
                disabled={isActivatingFreeTier}
                onClick={handleActivateFreeTier}
                className="hm-app-btn hm-app-btn--secondary whitespace-nowrap"
              >
                {isActivatingFreeTier ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Gift className="w-3.5 h-3.5 text-[var(--color-warning)]" />
                )}
                <span>Aktifkan Free Tier (7 Hari)</span>
              </button>
            )}

            {isExpired && !isFreeTier && !isDemoPkg && (
              <button
                type="button"
                onClick={handleRenewCurrentPlan}
                className="hm-app-btn hm-app-btn--secondary"
              >
                <CreditCard className="w-4 h-4 text-[var(--color-success-ink)]" />
                <span>Perpanjang Sekarang</span>
              </button>
            )}

            <button
              type="button"
              onClick={goToLandingPricing}
              className="hm-app-btn hm-app-btn--primary"
            >
              <Sparkles className="w-4 h-4 text-[var(--color-paper-3)]" />
              <span>{isPaid ? "Upgrade / Perpanjang" : "Bayar Sekarang"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
