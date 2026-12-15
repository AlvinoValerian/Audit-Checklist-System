"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import NextImage from "next/image";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  UserPlus,
  LogOut,
  Menu,
  X,
  LayoutGrid,
  Store,
  CheckCircle2,
  Calendar,
  CalendarOff,
  Users,
  Image,
  FileText,
  Sparkles,
  ArrowLeft,
  Wrench,
  Settings,
  CreditCard,
  Lock,
  Brain,
} from "lucide-react";
import { toast } from "sonner";
import { AuthService } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";
import { isSuperAdminUnpaid } from "@/lib/subscription";
import { WorkspaceService } from "@/services/workspace.service";
import AuthVerificationLoading from "@/components/auth/AuthVerificationLoading";

const SSR_ROLE_SENTINEL = "__SSR__";
export const TEKNIS_DEMO_UPDATED_EVENT = "teknis-demo-updated";

const subscribeAuthRole = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("auth-changed", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("auth-changed", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getAuthRoleSnapshot = (): string => {
  const user = AuthService.getCurrentUser();
  if (!user) return "";
  return `${user.role || ""}|${user.paymentStatus || ""}|${String(user.isPaid ?? "")}|${user.expiryDate || ""}`;
};

const getAuthRoleServerSnapshot = (): string => SSR_ROLE_SENTINEL;

export default function Sidebar() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [pendingDemoCount, setPendingDemoCount] = useState<number>(0);
  const [isAiLockedForPlan, setIsAiLockedForPlan] = useState<boolean>(false);

  const authSnapshot = useSyncExternalStore(
    subscribeAuthRole,
    getAuthRoleSnapshot,
    getAuthRoleServerSnapshot
  );

  const isAuthResolved = authSnapshot !== SSR_ROLE_SENTINEL;
  const currentUser = isAuthResolved ? AuthService.getCurrentUser() : null;
  const userRole = currentUser?.role || "";

  const isSuperAdmin = isAuthResolved && userRole === "Super Admin";
  const isDivisiTeknis =
    isAuthResolved && (userRole === "Divisi Teknis" || userRole === "Teknis");
  const isSuperAdminBillingOnly =
    isSuperAdmin && !isDivisiTeknis && isSuperAdminUnpaid(currentUser);

  // Ambil jumlah pengajuan Menunggu ACC Demo khusus untuk badge menu Divisi Teknis
  useEffect(() => {
    if (!isDivisiTeknis || typeof window === "undefined") {
      return;
    }

    let cancelled = false;

    const loadPendingDemoCount = async () => {
      try {
        const res = await apiFetch("/api/sparkpay/user-subscriptions", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const json = await res.json().catch(() => null);
        if (cancelled || json?.status !== "success") return;

        const apiCount = json?.data?.pendingDemoCount;
        if (typeof apiCount === "number") {
          setPendingDemoCount(apiCount);
        } else if (Array.isArray(json?.data?.users)) {
          const rows = json.data.users as Array<{
            status?: string;
            superAdminId?: string;
            email?: string;
            id?: string;
          }>;
          const uniquePending = new Set(
            rows
              .filter((u) => u?.status === "Menunggu ACC Demo")
              .map((u) => u?.superAdminId || u?.email || u?.id)
          );
          setPendingDemoCount(uniquePending.size);
        }
      } catch {
        // Abaikan kegagalan polling diam-diam
      }
    };

    const handleDemoUpdated = (e: Event) => {
      const customEvt = e as CustomEvent<{ pendingDemoCount?: number }>;
      if (typeof customEvt?.detail?.pendingDemoCount === "number") {
        setPendingDemoCount(customEvt.detail.pendingDemoCount);
      } else {
        void loadPendingDemoCount();
      }
    };

    const handleFocus = () => {
      void loadPendingDemoCount();
    };

    void loadPendingDemoCount();
    window.addEventListener(TEKNIS_DEMO_UPDATED_EVENT, handleDemoUpdated);
    window.addEventListener("focus", handleFocus);
    const intervalId = window.setInterval(loadPendingDemoCount, 30000);

    return () => {
      cancelled = true;
      window.removeEventListener(TEKNIS_DEMO_UPDATED_EVENT, handleDemoUpdated);
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(intervalId);
    };
  }, [isDivisiTeknis]);

  // Cek ketersediaan fitur Tanya AI berdasarkan paket aktif (terkunci untuk Lite, Demo, & Free Tier)
  const hasCurrentUser = Boolean(currentUser);
  const currentUserId = currentUser?.id;
  const currentUserPkg = currentUser?.paymentPackage;
  const currentUserStatus = currentUser?.paymentStatus;
  useEffect(() => {
    if (!isAuthResolved || isDivisiTeknis || isSuperAdminBillingOnly || !hasCurrentUser || typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    WorkspaceService.fetchQuota()
      .then((snapshot) => {
        if (!cancelled && snapshot && typeof snapshot.aiEnabled === "boolean") {
          setIsAiLockedForPlan(!snapshot.aiEnabled);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [isAuthResolved, isDivisiTeknis, isSuperAdminBillingOnly, hasCurrentUser, currentUserId, currentUserPkg, currentUserStatus]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await AuthService.logoutWithTransition("logout", 3000);
  };

  // Determine if viewing Admin portal or Super Admin portal
  const isAdminPortal =
    pathname.startsWith("/dashboard-monitoring") ||
    pathname.startsWith("/toko") ||
    pathname.startsWith("/template-checklist") ||
    pathname.startsWith("/jadwal-audit") ||
    pathname.startsWith("/libur-toko") ||
    pathname.startsWith("/staff") ||
    pathname.startsWith("/galeri") ||
    pathname.startsWith("/laporan") ||
    pathname.startsWith("/tanya-ai") ||
    pathname.startsWith("/divisi-teknis") ||
    pathname.startsWith("/ai-knowledge") ||
    pathname.startsWith("/rekap-pembayaran") ||
    pathname.startsWith("/pengaturan");

  // 1. Fitur Super Admin
  const superAdminNavItems = [
    {
      name: "Workspaces",
      href: "/workspace",
      icon: BookOpen,
    },
    {
      name: "Kelola Admin",
      href: "/kelola-admin",
      icon: UserPlus,
    },
    {
      name: "Langganan",
      href: "/langganan",
      icon: CreditCard,
    },
  ];

  // 2. Fitur Admin
  const adminNavItems = [
    {
      name: "Dashboard",
      href: "/dashboard-monitoring",
      icon: LayoutGrid,
    },
    {
      name: "Toko",
      href: "/toko",
      icon: Store,
    },
    {
      name: "Template checklist",
      href: "/template-checklist",
      icon: CheckCircle2,
    },
    {
      name: "Jadwal Audit",
      href: "/jadwal-audit",
      icon: Calendar,
    },
    {
      name: "Libur toko & Pengecualian jadwal",
      href: "/libur-toko",
      icon: CalendarOff,
    },
    {
      name: "Staff",
      href: "/staff",
      icon: Users,
    },
    {
      name: "Galeri",
      href: "/galeri",
      icon: Image,
    },
    {
      name: "Laporan",
      href: "/laporan",
      icon: FileText,
    },
    {
      name: "Tanya AI",
      href: "/tanya-ai",
      icon: Sparkles,
      badge: isAiLockedForPlan ? "PRO" : "BETA",
    },
  ];

  // 3. Fitur Teknis
  const teknisNavItems = [
    {
      name: "Teknis",
      href: "/divisi-teknis",
      icon: Wrench,
    },
    {
      name: "Aturan & Pengetahuan AI",
      href: "/ai-knowledge",
      icon: Brain,
    },
    {
      name: "Rekap Pembayaran User",
      href: "/rekap-pembayaran",
      icon: CreditCard,
      countBadge: isDivisiTeknis && pendingDemoCount > 0 ? pendingDemoCount : undefined,
    },
    {
      name: "Pengaturan",
      href: "/pengaturan",
      icon: Settings,
    },
  ];

  // Helper untuk merender tautan navigasi
  const renderNavLink = (
    item: {
      name: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: string;
      countBadge?: number;
    },
    isMobile = false
  ) => {
    const Icon = item.icon;
    const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
    const isBillingAllowedHref =
      item.href === "/langganan" || item.href === "/checkout";
    const isLocked = isSuperAdminBillingOnly && !isBillingAllowedHref;

    if (isLocked) {
      return (
        <button
          key={item.name}
          type="button"
          onClick={() => {
            if (isMobile) setIsMobileMenuOpen(false);
            toast.warning(
              "Menu operasional dikunci selama paket belum aktif atau kadaluarsa. Silakan kelola atau perpanjang paket di halaman Langganan."
            );
          }}
          title="Menu terkunci — perpanjang atau aktifkan paket di Langganan"
          aria-disabled="true"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs sm:text-[13px] text-slate-400 bg-slate-50/70 hover:bg-slate-100/80 font-medium transition-colors cursor-not-allowed opacity-75 text-left"
        >
          <Icon className="w-4 h-4 shrink-0 text-slate-300" />
          <span className="truncate">{item.name}</span>
          <Lock className="w-3.5 h-3.5 ml-auto shrink-0 text-amber-500" />
        </button>
      );
    }

    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={isMobile ? () => setIsMobileMenuOpen(false) : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs sm:text-[13px] transition-all ${
          isActive
            ? "border border-sky-400 bg-sky-50/70 text-sky-600 font-semibold shadow-2xs"
            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium"
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            isActive ? "text-sky-600" : "text-slate-400"
          }`}
        />
        <span className="truncate">{item.name}</span>
        {typeof item.countBadge === "number" && item.countBadge > 0 && (
          <span
            className="ml-auto inline-flex items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-500 text-white shadow-2xs shrink-0"
            title={`${item.countBadge} pengajuan Demo 7 Hari menunggu ACC Teknis`}
          >
            {item.countBadge > 99 ? "99+" : item.countBadge}
          </span>
        )}
        {item.badge && !item.countBadge && (
          <span
            className={`ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded tracking-wider ${
              isActive
                ? "bg-[#102d3c] text-white"
                : "text-slate-400 bg-slate-100 border border-slate-200"
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  const renderSidebarSkeleton = (count = 6) => (
    <div className="space-y-2 animate-pulse" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-8 w-full rounded-lg bg-slate-100 border border-slate-100/80"
        />
      ))}
    </div>
  );

  const portalHref = !isAuthResolved
    ? "#"
    : isDivisiTeknis
    ? "/divisi-teknis"
    : isSuperAdminBillingOnly
    ? "/langganan"
    : isAdminPortal
    ? "/dashboard-monitoring"
    : "/workspace";

  const portalLabel = !isAuthResolved
    ? "\u00A0"
    : isDivisiTeknis
    ? "Divisi Teknis"
    : isAdminPortal
    ? "Enterprise Monitor"
    : "Super Admin";

  if (isLoggingOut) {
    return <AuthVerificationLoading message="Loading..." />;
  }

  return (
    <>
      {/* Mobile Top Header Bar (Shown only on < md) */}
      <div className="md:hidden w-full bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-40">
        <Link href={portalHref} className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0a2342] overflow-hidden flex items-center justify-center shrink-0 shadow-xs ring-1 ring-slate-900/10">
            <NextImage
              src="/audit-pro-logo.jpg"
              alt="Logo Audit Pro"
              width={40}
              height={45}
              unoptimized
              className="w-full h-full object-cover object-[50%_46%] scale-[1.22]"
            />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              Audit Pro
            </h1>
            <p className="text-[10px] text-slate-400">{portalLabel}</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          aria-label="Toggle menu"
        >
          {isMobileMenuOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>
      </div>

      {/* Mobile Dropdown Menu (Overlay) */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 top-[53px] bg-slate-900/40 backdrop-blur-xs z-30 animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 p-4 space-y-3 shadow-xl max-h-[calc(100vh-60px)] overflow-y-auto">
            {!isAuthResolved ? (
              renderSidebarSkeleton(6)
            ) : isDivisiTeknis ? (
              /* Navigasi Khusus Divisi Teknis: 3 Bagian Terpisah */
              <div className="space-y-3">
                {/* 1. Fitur Super Admin */}
                <div className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                    Fitur Super Admin
                  </p>
                  {superAdminNavItems.map((item) => renderNavLink(item, true))}
                </div>

                {/* Spasi / 2. Fitur Admin */}
                <div className="pt-2 space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                    Fitur Admin
                  </p>
                  {adminNavItems.map((item) => renderNavLink(item, true))}
                </div>

                {/* Spasi / 3. Fitur Teknis */}
                <div className="pt-2 space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                    Fitur Teknis
                  </p>
                  {teknisNavItems.map((item) => renderNavLink(item, true))}
                </div>
              </div>
            ) : isAdminPortal ? (
              <div className="space-y-2">
                {isSuperAdmin && (
                  <Link
                    href="/workspace"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-bold text-[#193f53] bg-slate-100 hover:bg-slate-200 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#193f53]" />
                    <span>Kembali ke Workspace</span>
                  </Link>
                )}
                <nav className="space-y-1">
                  {adminNavItems.map((item) => renderNavLink(item, true))}
                </nav>
              </div>
            ) : (
              <nav className="space-y-1">
                {superAdminNavItems.map((item) => renderNavLink(item, true))}
              </nav>
            )}

            <div className="pt-3 border-t border-slate-100">
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 hover:bg-rose-50 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 stroke-[2.2]" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sticky Sidebar (Shown on md:) */}
      <aside className="hidden md:flex w-64 bg-white border-r border-slate-200 flex-col justify-between p-5 shrink-0 h-screen sticky top-0 overflow-y-auto">
        <div>
          {/* Brand Header */}
          <div className="mb-6 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0a2342] overflow-hidden flex items-center justify-center shrink-0 shadow-xs ring-1 ring-slate-900/10">
              <NextImage
                src="/audit-pro-logo.jpg"
                alt="Logo Audit Pro"
                width={44}
                height={49}
                unoptimized
                className="w-full h-full object-cover object-[50%_46%] scale-[1.22]"
              />
            </div>
            <div>
              <Link href={portalHref}>
                <h1 className="text-base font-bold text-slate-900 tracking-tight hover:opacity-90 transition-opacity">
                  Audit Pro
                </h1>
              </Link>
              <p className="text-[11px] text-slate-400">{portalLabel}</p>
            </div>
          </div>

          {/* Quick Back to Super Admin Portal if Super Admin in Admin Portal */}
          {isAuthResolved && !isDivisiTeknis && isSuperAdmin && isAdminPortal && (
            <div className="mb-4">
              <Link
                href="/workspace"
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold text-[#193f53] bg-slate-100 hover:bg-slate-200/90 transition-colors group shadow-2xs"
                title="Kembali ke Daftar Workspace"
              >
                <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 text-[#193f53]" />
                <span>Kembali ke Workspace</span>
              </Link>
            </div>
          )}

          {/* Navigation Items */}
          {!isAuthResolved ? (
            renderSidebarSkeleton(8)
          ) : isDivisiTeknis ? (
            /* Sidebar Khusus Divisi Teknis dengan Judul Kecil Pembagi & Spasi */
            <div className="space-y-4">
              {/* 1. Fitur Super Admin */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                  Fitur Super Admin
                </p>
                {superAdminNavItems.map((item) => renderNavLink(item))}
              </div>

              {/* Spasi / 2. Fitur Admin */}
              <div className="pt-2 space-y-1">
                <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                  Fitur Admin
                </p>
                {adminNavItems.map((item) => renderNavLink(item))}
              </div>

              {/* Spasi / 3. Fitur Teknis */}
              <div className="pt-2 space-y-1">
                <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 select-none">
                  Fitur Teknis
                </p>
                {teknisNavItems.map((item) => renderNavLink(item))}
              </div>
            </div>
          ) : isAdminPortal ? (
            /* Portal Admin Biasa (Tanpa Divisi Teknis) */
            <nav className="space-y-1">
              {adminNavItems.map((item) => renderNavLink(item))}
            </nav>
          ) : (
            /* Portal Super Admin (Workspaces & Kelola Admin Saja - Tanpa Divisi Teknis) */
            <nav className="space-y-1">
              {superAdminNavItems.map((item) => renderNavLink(item))}
            </nav>
          )}
        </div>

        {/* Bottom Section */}
        <div className="pt-4 border-t border-slate-100">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2.5 text-rose-600 hover:text-rose-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 stroke-[2.2]" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
