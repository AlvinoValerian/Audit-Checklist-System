"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import NextImage from "next/image";
import { usePathname } from "next/navigation";
import { motion, LayoutGroup } from "motion/react";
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
  Flag,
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

  // Helper untuk merender tautan navigasi dengan animasi perpindahan Fernly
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
    const scopePrefix = isMobile ? "mobile-sidebar" : "desktop-sidebar";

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
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs text-slate-400/70 hover:bg-white/5 font-medium transition-colors cursor-not-allowed text-left"
        >
          <Icon className="w-4 h-4 shrink-0 text-slate-400/75" />
          <span className="truncate">{item.name}</span>
          <Lock className="w-3.5 h-3.5 ml-auto shrink-0 text-slate-400/75" />
        </button>
      );
    }

    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={isMobile ? () => setIsMobileMenuOpen(false) : undefined}
        className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-colors group overflow-hidden ${
          isActive
            ? "text-white font-bold"
            : "text-slate-200/85 hover:text-white hover:bg-white/10 font-medium"
        }`}
      >
        {isActive && (
          <>
            <motion.span
              layoutId={`${scopePrefix}-active-bg`}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-[var(--radius-card)] bg-white/15 border border-white/20"
            />
            <motion.span
              layoutId={`${scopePrefix}-active-bar`}
              transition={{ type: "spring", stiffness: 480, damping: 32 }}
              className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r-full bg-[var(--color-paper-3)]"
            />
          </>
        )}

        <Icon
          className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 ${
            isActive
              ? "text-[var(--color-paper-3)] scale-105"
              : "text-[var(--color-paper-3)]/80 group-hover:text-[var(--color-board-type)] group-hover:translate-x-0.5"
          }`}
        />
        <span className="relative z-10 truncate">{item.name}</span>

        {typeof item.countBadge === "number" && item.countBadge > 0 && (
          <span
            className="hm-app-num relative z-10 ml-auto inline-flex items-center justify-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--color-paper-3)] text-[var(--color-board)] shrink-0"
            title={`${item.countBadge} pengajuan Demo 7 Hari menunggu ACC Teknis`}
          >
            {item.countBadge > 99 ? "99+" : item.countBadge}
          </span>
        )}
        {item.badge && !item.countBadge && (
          <span
            className={`relative z-10 ml-auto text-[11px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
              isActive
                ? "bg-[var(--color-paper-3)] text-[var(--color-board)]"
                : "text-[var(--color-board-type)] bg-white/15 border border-white/15"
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
          className="h-8 w-full rounded-xl bg-white/10 border border-white/10"
        />
      ))}
    </div>
  );

  // Kartu gelap bergelombang di kiri bawah sidebar (hanya untuk Divisi Teknis)
  const sidebarCardConfig = (() => {
    if (!isAuthResolved) return null;
    if (isDivisiTeknis) {
      return {
        title: "Sandbox Teknis",
        subtitle:
          pendingDemoCount > 0
            ? `${pendingDemoCount} demo menunggu ACC`
            : "Infrastruktur & SparkPay siap",
        ctaLabel: "Rekap Pembayaran",
        ctaHref: "/rekap-pembayaran",
        progressPct: pendingDemoCount > 0 ? 45 : 88,
      };
    }
    return null;
  })();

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
      <div className="md:hidden w-full bg-[var(--color-board)] border-b border-[var(--color-midnight-line)] px-4 py-3 flex items-center justify-between sticky top-0 z-40 text-[var(--color-board-type)]">
        <Link href={portalHref} className="hm-nav-focus flex items-center gap-2.5 rounded-lg">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-midnight-line)] p-1 overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-white/20">
            <NextImage
              src="/audit-pro-symbol-dark.svg"
              alt="Logo Audit Pro"
              width={28}
              height={28}
              unoptimized
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[var(--color-board-type)] leading-tight font-[var(--font-display)]">
              Audit Pro
            </h1>
            <p className="text-[11px] text-[var(--color-paper-3)]">{portalLabel}</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="hm-nav-focus p-2 rounded-lg text-[var(--color-paper-3)] hover:text-[var(--color-board-type)] hover:bg-white/10 transition-colors cursor-pointer"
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
        <div className="md:hidden fixed inset-0 top-[53px] bg-[var(--color-scrim)] backdrop-blur-xs z-30">
          <div className="bg-[var(--color-board)] text-[var(--color-board-type)] border-b border-[var(--color-midnight-line)] p-4 space-y-3 shadow-xl max-h-[calc(100vh-60px)] overflow-y-auto">
            <LayoutGroup id="mobile-sidebar-nav">
              {!isAuthResolved ? (
                renderSidebarSkeleton(6)
              ) : isDivisiTeknis ? (
                /* Navigasi Khusus Divisi Teknis: 3 Bagian Terpisah */
                <div className="space-y-3">
                  {/* 1. Fitur Super Admin */}
                  <div className="space-y-1">
                    <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                      Fitur Super Admin
                    </p>
                    {superAdminNavItems.map((item) => renderNavLink(item, true))}
                  </div>

                  {/* 2. Fitur Admin */}
                  <div className="pt-2 space-y-1">
                    <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                      Fitur Admin
                    </p>
                    {adminNavItems.map((item) => renderNavLink(item, true))}
                  </div>

                  {/* 3. Fitur Teknis */}
                  <div className="pt-2 space-y-1">
                    <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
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
                      className="hm-nav-focus w-full flex items-center gap-2 px-3 py-2 rounded-[var(--radius-input)] text-xs font-semibold text-[var(--color-board-type)] bg-white/10 hover:bg-white/15 border border-white/15 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 text-[var(--color-paper-3)]" />
                      <span>Kembali ke Workspace</span>
                    </Link>
                  )}
                  <p className="px-3 pb-0.5 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                    Menu
                  </p>
                  <nav className="space-y-1">
                    {adminNavItems.map((item) => renderNavLink(item, true))}
                  </nav>
                </div>
              ) : (
                <nav className="space-y-1">
                  <p className="px-3 pb-0.5 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                    Menu
                  </p>
                  {superAdminNavItems.map((item) => renderNavLink(item, true))}
                </nav>
              )}
            </LayoutGroup>

            <div className="pt-3 border-t border-white/15">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="hm-nav-focus w-full flex items-center gap-2.5 px-3 py-2 text-[var(--color-error-rule)] hover:bg-white/10 rounded-[var(--radius-input)] text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 stroke-[2.2]" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sticky Sidebar (#143343) */}
      <aside className="hidden md:flex w-56 lg:w-[232px] hm-app-sidebar flex-col justify-between p-4 shrink-0 h-screen sticky top-0 overflow-y-auto">
        <div>
          {/* Brand Header */}
          <div className="mb-5 px-1.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[var(--radius-card)] bg-[var(--color-midnight-line)] p-1 overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-white/20">
              <NextImage
                src="/audit-pro-symbol-dark.svg"
                alt="Logo Audit Pro"
                width={28}
                height={28}
                unoptimized
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <Link href={portalHref} className="hm-nav-focus rounded">
                <h1 className="text-sm sm:text-[15px] font-semibold text-[var(--color-board-type)] tracking-tight hover:opacity-85 transition-opacity truncate font-[var(--font-display)]">
                  Audit Pro
                </h1>
              </Link>
              <p className="text-[11px] text-[var(--color-paper-3)] truncate">{portalLabel}</p>
            </div>
          </div>

          {/* Quick Back to Super Admin Portal if Super Admin in Admin Portal */}
          {isAuthResolved && !isDivisiTeknis && isSuperAdmin && isAdminPortal && (
            <div className="mb-3.5">
              <Link
                href="/workspace"
                className="hm-nav-focus w-full flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-input)] text-xs font-semibold text-[var(--color-board-type)] bg-white/10 hover:bg-white/15 border border-white/15 transition-colors group"
                title="Kembali ke Daftar Workspace"
              >
                <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 text-[var(--color-paper-3)]" />
                <span>Kembali ke Workspace</span>
              </Link>
            </div>
          )}

          {/* Navigation Items with Smooth Spring Transition */}
          <LayoutGroup id="desktop-sidebar-nav">
            {!isAuthResolved ? (
              renderSidebarSkeleton(8)
            ) : isDivisiTeknis ? (
              <div className="space-y-3.5">
                {/* 1. Fitur Super Admin */}
                <div className="space-y-0.5">
                  <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                    Fitur Super Admin
                  </p>
                  {superAdminNavItems.map((item) => renderNavLink(item))}
                </div>

                {/* 2. Fitur Admin */}
                <div className="pt-1 space-y-0.5">
                  <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                    Fitur Admin
                  </p>
                  {adminNavItems.map((item) => renderNavLink(item))}
                </div>

                {/* 3. Fitur Teknis */}
                <div className="pt-1 space-y-0.5">
                  <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                    Fitur Teknis
                  </p>
                  {teknisNavItems.map((item) => renderNavLink(item))}
                </div>
              </div>
            ) : isAdminPortal ? (
              <nav className="space-y-0.5">
                <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                  Menu
                </p>
                {adminNavItems.map((item) => renderNavLink(item))}
              </nav>
            ) : (
              <nav className="space-y-0.5">
                <p className="px-3 pb-1 text-xs font-medium text-[var(--color-paper-3)] opacity-75 select-none">
                  Menu
                </p>
                {superAdminNavItems.map((item) => renderNavLink(item))}
              </nav>
            )}
          </LayoutGroup>
        </div>

        {/* Bottom Section: Hallmark Board Contour Card + Logout */}
        <div className="pt-4 space-y-2.5">
          {sidebarCardConfig && (
            <div className="relative overflow-hidden rounded-[var(--radius-card)] p-3.5 bg-[var(--color-midnight-line)] border border-white/15 text-[var(--color-board-type)]">
              <svg
                aria-hidden
                viewBox="0 0 220 140"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
              >
                <path
                  d="M -15 30 C 40 10, 95 60, 165 35 C 195 25, 215 15, 235 30"
                  fill="none"
                  stroke="var(--color-accent-light)"
                  strokeWidth="1.2"
                />
                <path
                  d="M -15 62 C 45 40, 100 90, 170 65 C 200 54, 220 44, 235 60"
                  fill="none"
                  stroke="var(--color-accent-light)"
                  strokeWidth="1.2"
                />
                <path
                  d="M -15 96 C 50 72, 105 120, 175 95 C 205 84, 220 74, 235 90"
                  fill="none"
                  stroke="var(--color-accent-light)"
                  strokeWidth="1.2"
                />
              </svg>

              <div className="relative z-10">
                <div className="w-6 h-6 rounded-[var(--radius-input)] bg-[var(--color-board-type)] text-[var(--color-board)] flex items-center justify-center mb-2">
                  <Flag className="w-3.5 h-3.5 stroke-[2.2]" />
                </div>
                <p className="text-xs font-semibold leading-snug text-[var(--color-board-type)]">
                  {sidebarCardConfig.title}
                </p>
                <p className="text-[11px] text-[var(--color-paper-3)] opacity-85 mt-0.5 truncate">
                  {sidebarCardConfig.subtitle}
                </p>

                <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full w-full origin-left rounded-full bg-[var(--color-board-type)] transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.max(0.04, sidebarCardConfig.progressPct / 100)})` }}
                  />
                </div>

                <Link
                  href={sidebarCardConfig.ctaHref}
                  className="hm-nav-focus mt-2.5 w-full inline-flex items-center justify-center py-1.5 px-3 rounded-[var(--radius-input)] bg-[var(--color-accent-mid)] hover:bg-[var(--color-board)] text-[var(--color-board-type)] text-xs font-medium border border-white/15 transition-colors"
                >
                  {sidebarCardConfig.ctaLabel}
                </Link>
              </div>
            </div>
          )}

          <div className="pt-1 border-t border-white/15">
            <button
              type="button"
              onClick={handleLogout}
              className="hm-nav-focus w-full flex items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-input)] text-[var(--color-error-rule)] hover:text-[var(--color-board-type)] hover:bg-white/10 text-xs font-medium transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 stroke-[2.2]" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
