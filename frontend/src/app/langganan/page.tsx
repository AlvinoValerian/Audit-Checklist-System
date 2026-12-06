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
import DashboardLayout from "@/components/layout/DashboardLayout";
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
    <DashboardLayout>
      <div className="w-full max-w-3xl mx-auto pb-16 space-y-6">
        {/* HEADER HALAMAN */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Langganan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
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
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <p className="font-extrabold">Pemakaian Cabang Melebihi Kuota Paket ({quota.planName})</p>
                <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                  Saat ini aktif <strong>{quota.activeWorkspaces}/{quota.maxWorkspaces} workspace</strong> dan{" "}
                  <strong>{quota.activeStores}/{quota.maxStores} toko</strong>. Upgrade paket atau nonaktifkan kelebihan cabang agar pembuatan jadwal dan cabang baru tidak tertahan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={goToLandingPricing}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer"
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
          className={`rounded-2xl sm:rounded-3xl p-6 sm:p-7 text-white shadow-md transition-all border border-white/15 ${
            isExpired
              ? "bg-gradient-to-r from-rose-900 via-rose-800 to-[#193f53]"
              : "bg-gradient-to-r from-[#26455E] via-[#1f567f] to-[#0284c7] shadow-[#26455E]/15"
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs sm:text-sm font-medium text-sky-100/90">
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
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
                {displayPackageName}
              </h2>
              <p className="text-sm sm:text-base text-sky-100/90 font-normal mt-0.5">
                {periodLabel}
              </p>
            </div>

            <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-white shrink-0 shadow-2xs border border-white/15">
              <CreditCard className="w-5 h-5 stroke-[2.2]" />
            </div>
          </div>

          <div className="mt-8 sm:mt-10 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold tracking-wide">
              {isPaid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                  <span>AKTIF</span>
                </>
              ) : isExpired ? (
                <>
                  <CalendarX2 className="w-4 h-4 text-rose-200 stroke-[2.5]" />
                  <span className="text-rose-100">KADALUARSA</span>
                </>
              ) : isPendingDemo ? (
                <>
                  <Clock className="w-4 h-4 text-amber-300 stroke-[2.5]" />
                  <span className="text-amber-200">MENUNGGU ACC DEMO</span>
                </>
              ) : isRejectedDemo ? (
                <>
                  <XCircle className="w-4 h-4 text-rose-200 stroke-[2.5]" />
                  <span className="text-rose-100">DEMO DITOLAK</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-amber-300 stroke-[2.5]" />
                  <span className="text-amber-200">MENUNGGU PEMBAYARAN</span>
                </>
              )}
            </div>
            <div className="text-xs sm:text-sm text-sky-100 font-medium">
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
                barClass: "bg-[#193f53]",
              },
              {
                key: "store",
                label: "Kuota Toko Aktif",
                icon: Store,
                used: quota.activeStores,
                max: quota.maxStores,
                isFull: quota.isStoreLimitReached,
                barClass: "bg-sky-600",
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
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-600">
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-semibold">{item.label}</span>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        isOver
                          ? "bg-rose-50 text-rose-600"
                          : item.isFull
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-500"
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
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className="text-2xl font-bold text-slate-900">
                        {item.used}
                      </span>
                      <span className="text-sm font-medium text-slate-400">
                        / {item.max ?? "-"}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">Aktif</span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isOver
                          ? "bg-rose-500"
                          : item.isFull
                          ? "bg-amber-500"
                          : item.barClass
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* DETAIL LANGGANAN */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-7">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2">
            Detail Langganan
          </h3>

          <div className="divide-y divide-slate-100">
            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Kode Paket</span>
              <span className="text-black font-normal font-mono">{planCode}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Periode</span>
              <span className="text-black font-normal">{periodLabel}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Mulai</span>
              <span className="text-black font-normal">{formatDateClean(startDate, "-")}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Berakhir</span>
              <span className="text-black font-normal">{formatDateClean(endDate, "-")}</span>
            </div>

            <div className="py-4 flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Status</span>
              <span
                className={`font-semibold tracking-wide ${
                  isPaid
                    ? "text-emerald-700"
                    : isExpired || isRejectedDemo
                    ? "text-rose-600"
                    : "text-amber-600"
                }`}
              >
                {isPaid
                  ? "ACTIVE"
                  : isExpired
                  ? "KADALUARSA"
                  : isPendingDemo
                  ? "MENUNGGU ACC DEMO"
                  : isRejectedDemo
                  ? "DEMO DITOLAK"
                  : "MENUNGGU BAYAR"}
              </span>
            </div>
          </div>
        </div>

        {/* AKSI PERPANJANG / FREE TIER / BAYAR VIA LANDING PAGE */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {isExpired
                ? "Masa aktif paket berakhir — perpanjang untuk membuka kembali operasional"
                : isPaid
                ? "Ingin mengubah paket atau perpanjang lisensi?"
                : "Paket langganan Anda belum aktif"}
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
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
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isActivatingFreeTier ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Gift className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span>Aktifkan Free Tier (7 Hari)</span>
              </button>
            )}

            {isExpired && !isFreeTier && !isDemoPkg && (
              <button
                type="button"
                onClick={handleRenewCurrentPlan}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Perpanjang Sekarang</span>
              </button>
            )}

            <button
              type="button"
              onClick={goToLandingPricing}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#26455E] hover:bg-[#1a3143] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{isPaid ? "Upgrade / Perpanjang" : "Bayar Sekarang"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
