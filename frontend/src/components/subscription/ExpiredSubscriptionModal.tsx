"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarX2,
  CreditCard,
  Gift,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AuthService, AuthUser } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";
import {
  buildCheckoutUrl,
  canSuperAdminClaimFreeTier,
  isSuperAdminFreeTier,
  resolveSubscriptionPlan,
} from "@/lib/subscription";

interface ExpiredSubscriptionModalProps {
  isOpen: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onChooseOtherPlan: () => void;
}

function formatExpiryDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function ExpiredSubscriptionModal({
  isOpen,
  user,
  onClose,
  onChooseOtherPlan,
}: ExpiredSubscriptionModalProps) {
  const router = useRouter();
  const [isActivatingFreeTier, setIsActivatingFreeTier] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isActivatingFreeTier) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isActivatingFreeTier, onClose]);

  if (!isOpen || !user) return null;

  const isExpiredFromFreeTier = isSuperAdminFreeTier(user);
  const canClaimFreeTier = canSuperAdminClaimFreeTier(user);
  const resolvedPlan = resolveSubscriptionPlan(user.paymentPackage);
  const isYearly = (user.billingCycle || "").toLowerCase().includes("tahun");
  const billingLabel = isYearly ? "Tahunan" : "Bulanan";
  const renewalPrice = isYearly ? resolvedPlan.yearly : resolvedPlan.monthly;
  const formattedExpiry = formatExpiryDate(user.expiryDate);

  const handleRenewCurrentPlan = () => {
    try {
      localStorage.setItem("selected_checkout_plan", resolvedPlan.name);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
      localStorage.setItem("checkout_return_url", "/workspace");
      localStorage.removeItem("audit_pro_checkout_item");
    } catch {}

    const checkoutUrl = buildCheckoutUrl({
      plan: resolvedPlan.name,
      isYearly,
      superAdminId: user.id,
      rawId: user.rawId,
      email: user.email,
      name: user.fullName,
    });

    onClose();
    router.push(checkoutUrl);
  };

  const handleActivateFreeTier = async () => {
    if (isActivatingFreeTier) return;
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
          ...user,
          ...freshUser,
          isPendingDemoApproval: false,
          isDemoRejected: false,
          isDemo: false,
          canRequestDemo: false,
        };
        AuthService.setCurrentUser(mergedUser);
      }

      try {
        localStorage.setItem("superadmin_paid", "true");
        localStorage.setItem("active_subscription_plan", "Free Tier");
        localStorage.setItem("selected_billing_cycle", "7 Hari");
        localStorage.setItem("subscription_duration_days", "7");
        localStorage.setItem("subscription_start_date", new Date().toISOString());
      } catch {}

      toast.success("Free Tier 7 hari berhasil diaktifkan! Mengarahkan ke workspace...");
      onClose();
      router.push("/workspace");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengaktifkan Free Tier."
      );
      setIsActivatingFreeTier(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expired-subscription-title"
      onClick={() => {
        if (!isActivatingFreeTier) onClose();
      }}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white border border-slate-200/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Header */}
        <div className="bg-gradient-to-r from-[#26455E] via-[#1f4e73] to-[#26455E] px-6 py-5 text-white relative">
          <button
            type="button"
            disabled={isActivatingFreeTier}
            onClick={onClose}
            aria-label="Tutup pemberitahuan"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-200 text-[11px] font-semibold mb-3">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Masa Aktif Berakhir</span>
          </div>

          <h2 id="expired-subscription-title" className="text-xl font-bold tracking-tight">
            {isExpiredFromFreeTier
              ? "Masa Tenggang Free Tier Berakhir"
              : "Paket Langganan Anda Sudah Habis"}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-sky-100/90 leading-relaxed">
            {isExpiredFromFreeTier ? (
              <>
                Masa aktif <span className="font-semibold text-white">Free Tier (7 Hari)</span> Anda
                telah berakhir{formattedExpiry ? ` pada ${formattedExpiry}` : ""}. Silakan pilih
                paket berbayar untuk melanjutkan akses dan membuka kembali jatah Free Tier di
                siklus berikutnya.
              </>
            ) : (
              <>
                Akses dashboard dijeda sementara karena masa aktif paket{" "}
                <span className="font-semibold text-white">{resolvedPlan.name}</span> telah berakhir
                {formattedExpiry ? ` pada ${formattedExpiry}` : ""}.
              </>
            )}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Paket Terakhir</span>
              <span className="font-bold text-slate-800">
                {isExpiredFromFreeTier ? "Free Tier (7 Hari)" : `${resolvedPlan.name} (${billingLabel})`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
                <CalendarX2 className="w-3 h-3" />
                Kadaluarsa
              </span>
            </div>
            {formattedExpiry && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Berakhir Pada</span>
                <span className="font-medium text-slate-700">{formattedExpiry}</span>
              </div>
            )}
            {!isExpiredFromFreeTier && (
              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                <span className="text-slate-500">Biaya Perpanjangan</span>
                <span className="font-extrabold text-[#26455E]">
                  {formatRupiah(renewalPrice)} / {isYearly ? "tahun" : "bulan"}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-800 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Data workspace, cabang toko, dan seluruh riwayat audit Anda tetap aman dan akan
              langsung aktif kembali setelah masa aktif diperpanjang.
            </span>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {isExpiredFromFreeTier ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onChooseOtherPlan();
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#26455E] hover:bg-[#1b3245] text-white font-bold text-sm shadow-md shadow-[#26455E]/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Pilih Paket Berbayar</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isActivatingFreeTier}
                  onClick={handleRenewCurrentPlan}
                  className="w-full py-3 px-4 rounded-xl bg-[#26455E] hover:bg-[#1b3245] text-white font-bold text-sm shadow-md shadow-[#26455E]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Perpanjang {resolvedPlan.name}</span>
                </button>

                {canClaimFreeTier && (
                  <button
                    type="button"
                    disabled={isActivatingFreeTier}
                    onClick={handleActivateFreeTier}
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100/90 text-amber-900 font-bold text-sm border border-amber-300/90 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isActivatingFreeTier ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Mengaktifkan Free Tier...</span>
                      </>
                    ) : (
                      <>
                        <Gift className="w-4 h-4 text-amber-600" />
                        <span>Aktifkan Free Tier (7 Hari Gratis)</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isActivatingFreeTier}
                  onClick={() => {
                    onClose();
                    onChooseOtherPlan();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm border border-slate-200 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>Pilih Paket Lain</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
