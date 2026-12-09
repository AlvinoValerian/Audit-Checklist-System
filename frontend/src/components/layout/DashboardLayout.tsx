"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, CreditCard, ShieldAlert, X } from "lucide-react";
import { Toaster } from "sonner";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import SessionManager from "@/components/auth/SessionManager";
import SuperAdminWelcomeToast from "@/components/auth/SuperAdminWelcomeToast";
import { AuthService } from "@/lib/auth";
import { ApiAuthService } from "@/services/auth.service";
import {
  SUBSCRIPTION_RESTRICTION_EVENT,
  SubscriptionRestrictionDetail,
} from "@/lib/api-client";
import { WorkspaceService } from "@/services/workspace.service";

interface DashboardLayoutProps {
  children: React.ReactNode;
  contentClassName?: string;
}

export default function DashboardLayout({ children, contentClassName }: DashboardLayoutProps) {
  const pathname = usePathname() || "/";
  const [restriction, setRestriction] = useState<SubscriptionRestrictionDetail | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const userRole = AuthService.getCurrentUser()?.role || "";
  const isSuperAdmin = userRole === "Super Admin";
  const isTeknis = userRole === "Divisi Teknis" || userRole === "Teknis";

  // 1. Pantau event 403 SUBSCRIPTION_EXPIRED / PLAN_OVER_QUOTA dari seluruh halaman Admin & Super Admin
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleRestriction = (event: Event) => {
      const detail = (event as CustomEvent<SubscriptionRestrictionDetail>).detail;
      if (!detail) return;
      setRestriction(detail);
      setBannerDismissed(false);

      if (
        isSuperAdmin &&
        (detail.code === "SUBSCRIPTION_EXPIRED" ||
          detail.code === "SUBSCRIPTION_INACTIVE" ||
          detail.code === "DEMO_PENDING_APPROVAL" ||
          detail.code === "DEMO_REJECTED")
      ) {
        void ApiAuthService.getMe();
      }
    };

    window.addEventListener(SUBSCRIPTION_RESTRICTION_EVENT, handleRestriction);
    return () => {
      window.removeEventListener(SUBSCRIPTION_RESTRICTION_EVENT, handleRestriction);
    };
  }, [isSuperAdmin]);

  const isDedicatedQuotaPage =
    pathname.startsWith("/langganan") ||
    pathname.startsWith("/workspace") ||
    pathname.startsWith("/toko");

  // 2. Cek proaktif status langganan & over-quota untuk Admin/Super Admin pada halaman operasional
  useEffect(() => {
    if (typeof window === "undefined" || isTeknis || isDedicatedQuotaPage) return;

    let cancelled = false;
    WorkspaceService.fetchQuota()
      .then((snapshot) => {
        if (cancelled || !snapshot || snapshot.unlimited) return;

        if (!snapshot.isPaid) {
          const code = snapshot.isExpired
            ? "SUBSCRIPTION_EXPIRED"
            : snapshot.paymentStatus === "Menunggu ACC Demo"
            ? "DEMO_PENDING_APPROVAL"
            : snapshot.paymentStatus === "Demo Ditolak"
            ? "DEMO_REJECTED"
            : "SUBSCRIPTION_INACTIVE";

          const message =
            code === "SUBSCRIPTION_EXPIRED"
              ? isSuperAdmin
                ? "Masa aktif paket langganan Anda telah berakhir (Kadaluarsa). Silakan perpanjang paket untuk membuka kembali akses operasional."
                : "Masa aktif paket langganan perusahaan berakhir (Kadaluarsa). Pembuatan dan perubahan data operasional dikunci sementara — hubungi Super Admin/Owner untuk perpanjang paket."
              : "Akun perusahaan belum memiliki paket langganan aktif. Hubungi Super Admin/Owner untuk mengaktifkan paket.";

          setRestriction({
            code,
            message,
            paymentStatus: snapshot.paymentStatus,
            currentPlan: snapshot.planName,
          });
          setBannerDismissed(false);
        } else if (snapshot.isOverQuota) {
          setRestriction({
            code: "PLAN_OVER_QUOTA",
            message: isSuperAdmin
              ? `Paket ${snapshot.planName} aktif (${snapshot.activeWorkspaces}/${snapshot.maxWorkspaces} workspace, ${snapshot.activeStores}/${snapshot.maxStores} toko). Nonaktifkan kelebihan cabang atau upgrade paket agar pembuatan jadwal dan cabang baru tidak diblokir.`
              : `Jumlah cabang melebihi kuota paket ${snapshot.planName} (${snapshot.activeWorkspaces}/${snapshot.maxWorkspaces} workspace, ${snapshot.activeStores}/${snapshot.maxStores} toko aktif). Pembuatan jadwal dan cabang baru dibatasi sementara — hubungi Super Admin atau sesuaikan toko aktif.`,
            currentPlan: snapshot.planName,
            usage: {
              activeWorkspaces: snapshot.activeWorkspaces,
              maxWorkspaces: snapshot.maxWorkspaces,
              activeStores: snapshot.activeStores,
              maxStores: snapshot.maxStores,
            },
          });
          setBannerDismissed(false);
        } else {
          setRestriction(null);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [pathname, isTeknis, isSuperAdmin, isDedicatedQuotaPage]);

  const showBanner = Boolean(restriction && !bannerDismissed && !isDedicatedQuotaPage);
  const isExpiredOrInactive =
    restriction?.code === "SUBSCRIPTION_EXPIRED" ||
    restriction?.code === "SUBSCRIPTION_INACTIVE" ||
    restriction?.code === "DEMO_PENDING_APPROVAL" ||
    restriction?.code === "DEMO_REJECTED";

  return (
    <SessionManager>
      <div className="min-h-screen md:h-screen md:overflow-hidden bg-[#f8fafc] text-slate-800 font-sans flex flex-col md:flex-row">
        <Toaster position="top-right" richColors />
        <Sidebar />
        <div className="flex-1 min-w-0 md:h-screen flex flex-col md:overflow-hidden">
          <TopBar />
          <main
            className={
              contentClassName ||
              "flex-1 overflow-y-auto p-3.5 sm:p-6 md:p-8 lg:p-10 w-full mx-auto max-w-7xl"
            }
          >
            {showBanner && restriction && (
              <div
                role="alert"
                className={`mb-5 rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
                  isExpiredOrInactive
                    ? "border-rose-300 bg-rose-50 text-rose-950"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      isExpiredOrInactive
                        ? "bg-rose-100 text-rose-600"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {isExpiredOrInactive ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div className="text-xs leading-relaxed">
                    <div className="font-extrabold flex items-center gap-2 flex-wrap">
                      <span>
                        {restriction.code === "SUBSCRIPTION_EXPIRED"
                          ? "Langganan Perusahaan Berakhir"
                          : restriction.code === "PLAN_OVER_QUOTA"
                          ? `Operasional Melebihi Kuota Paket${restriction.currentPlan ? ` (${restriction.currentPlan})` : ""}`
                          : restriction.code === "PLAN_LIMIT_EXCEEDED"
                          ? "Batas Kuota Paket Tercapai"
                          : "Langganan Perusahaan Belum Aktif"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/80 border border-slate-200/80 text-slate-700">
                        {restriction.code}
                      </span>
                    </div>
                    <p className="mt-0.5 opacity-90">{restriction.message}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {isSuperAdmin ? (
                    <Link
                      href="/#pricing"
                      onClick={() => {
                        try {
                          localStorage.setItem("checkout_return_url", "/workspace");
                        } catch {}
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white shadow-2xs transition-colors ${
                        isExpiredOrInactive
                          ? "bg-rose-600 hover:bg-rose-700"
                          : "bg-amber-600 hover:bg-amber-700"
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{isExpiredOrInactive ? "Perpanjang Paket" : "Upgrade Paket"}</span>
                    </Link>
                  ) : (
                    (restriction.code === "PLAN_OVER_QUOTA" ||
                      restriction.code === "PLAN_LIMIT_EXCEEDED") && (
                      <Link
                        href="/toko"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-2xs transition-colors"
                      >
                        <span>Kelola Toko Aktif</span>
                      </Link>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setBannerDismissed(true)}
                    aria-label="Tutup pemberitahuan"
                    className="p-1.5 rounded-lg hover:bg-black/5 text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {children}
          </main>
        </div>
      </div>
      <SuperAdminWelcomeToast />
    </SessionManager>
  );
}
