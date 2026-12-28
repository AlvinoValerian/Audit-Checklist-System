"use client";

import React, { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { Settings, User } from "lucide-react";
import { usePathname } from "next/navigation";
import ProfileModal from "./ProfileModal";
import SubscriptionPricingModal from "./SubscriptionPricingModal";
import { AuthService } from "@/lib/auth";
import { ApiAuthService } from "@/services/auth.service";
import { CryptoService } from "@/lib/crypto";
import { WorkspaceService } from "@/services/workspace.service";
import { formatSubscriptionDisplayName, isSuperAdminUnpaid } from "@/lib/subscription";

interface TopBarProps {
  workspaceName?: string;
  adminName?: string;
  adminRole?: string;
  adminEmail?: string;
}

interface TopBarSnapshot {
  hydrated: boolean;
  name: string;
  role: string;
  email: string;
  workspaceName: string;
  purchasedPlan: string | null;
  rawAvatar: string | null;
  cachedPlainAvatar: string | null;
}

const SSR_TOPBAR_SNAPSHOT = "__SSR__";

// Module-level caches so route changes never re-flash or re-fetch unnecessarily
let cachedAvatarPair: { raw: string; plain: string } | null = null;
let lastGlobalMeSyncAt = 0;
let fetchedDefaultWorkspace: string | null = null;
let isFetchingDefaultWorkspace = false;

function subscribeTopBarStore(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("workspace-changed", onStoreChange);
  window.addEventListener("auth-changed", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("topbar-cache-updated", onStoreChange);
  return () => {
    window.removeEventListener("workspace-changed", onStoreChange);
    window.removeEventListener("auth-changed", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("topbar-cache-updated", onStoreChange);
  };
}

function getTopBarServerSnapshot(): string {
  return SSR_TOPBAR_SNAPSHOT;
}

function getTopBarClientSnapshot(): string {
  if (typeof window === "undefined") return SSR_TOPBAR_SNAPSHOT;

  const storedName = localStorage.getItem("audit_pro_admin_name");
  const validStoredName =
    storedName && storedName !== "Admin Utama" && storedName !== "Admin"
      ? storedName
      : "";

  const activeWs = AuthService.getActiveWorkspace();
  const validActiveWs =
    activeWs?.name &&
    activeWs.name !== "WORKSPACE A" &&
    activeWs.name !== "Workspace A"
      ? activeWs.name
      : "";

  const currentUser = AuthService.getCurrentUser();
  const name = validStoredName || currentUser?.fullName || "";
  const role = currentUser?.role || "";
  const email = currentUser?.email || "";

  const userWs =
    currentUser?.workspaceName &&
    currentUser.workspaceName !== "WORKSPACE A" &&
    currentUser.workspaceName !== "Workspace A"
      ? currentUser.workspaceName
      : "";

  const workspaceName =
    validActiveWs ||
    userWs ||
    fetchedDefaultWorkspace ||
    currentUser?.companyName ||
    "";

  const rawAvatar =
    localStorage.getItem("audit_pro_avatar") || currentUser?.profilePicture || null;

  let cachedPlainAvatar: string | null = null;
  if (rawAvatar) {
    if (!CryptoService.isEncrypted(rawAvatar)) {
      cachedPlainAvatar = rawAvatar;
    } else if (cachedAvatarPair && cachedAvatarPair.raw === rawAvatar) {
      cachedPlainAvatar = cachedAvatarPair.plain;
    }
  }

  let purchasedPlan: string | null = null;
  if (role === "Super Admin") {
    const isPaid =
      !isSuperAdminUnpaid(currentUser) &&
      (currentUser?.isPaid === true ||
        currentUser?.paymentStatus === "Lunas" ||
        currentUser?.payment_status === "Lunas" ||
        currentUser?.paymentStatus === "Tidak Perlu Bayar" ||
        localStorage.getItem("superadmin_paid") === "true");

    if (isPaid) {
      const plan =
        currentUser?.paymentPackage ||
        currentUser?.payment_package ||
        localStorage.getItem("active_subscription_plan") ||
        localStorage.getItem("selected_checkout_plan");
      purchasedPlan = plan ? formatSubscriptionDisplayName(String(plan)) : "Standard Plan";
    }
  }

  return JSON.stringify({
    hydrated: true,
    name,
    role,
    email,
    workspaceName,
    purchasedPlan,
    rawAvatar,
    cachedPlainAvatar,
  } satisfies TopBarSnapshot);
}

function getInitials(name: string): string {
  if (!name || name === "Admin Utama" || name === "Admin") return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function TopBar({
  workspaceName: propWorkspaceName,
  adminName: propAdminName,
  adminRole: propAdminRole,
  adminEmail: propAdminEmail,
}: TopBarProps) {
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [failedAvatarSrc, setFailedAvatarSrc] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const rawSnapshot = useSyncExternalStore(
    subscribeTopBarStore,
    getTopBarClientSnapshot,
    getTopBarServerSnapshot
  );

  const snapshot: TopBarSnapshot =
    rawSnapshot === SSR_TOPBAR_SNAPSHOT
      ? {
          hydrated: false,
          name: "",
          role: "",
          email: "",
          workspaceName: "",
          purchasedPlan: null,
          rawAvatar: null,
          cachedPlainAvatar: null,
        }
      : (JSON.parse(rawSnapshot) as TopBarSnapshot);

  const currentAdminName = snapshot.name || propAdminName || "";
  const currentAdminRole = snapshot.role || propAdminRole || "";
  const currentAdminEmail = snapshot.email || propAdminEmail || "";
  const validPropWorkspace =
    propWorkspaceName &&
    propWorkspaceName !== "WORKSPACE A" &&
    propWorkspaceName !== "Workspace A"
      ? propWorkspaceName
      : "";
  const currentWorkspaceName = snapshot.workspaceName || validPropWorkspace;
  const purchasedPlan = snapshot.purchasedPlan;
  const avatar = snapshot.cachedPlainAvatar;

  // One-time cleanup, async decrypt cache warming, and throttled /api/auth/me check
  useEffect(() => {
    if (!snapshot.hydrated || typeof window === "undefined") return;

    const storedName = localStorage.getItem("audit_pro_admin_name");
    if (storedName === "Admin Utama" || storedName === "Admin") {
      localStorage.removeItem("audit_pro_admin_name");
    }
    const activeWs = AuthService.getActiveWorkspace();
    if (activeWs?.name === "WORKSPACE A" || activeWs?.name === "Workspace A") {
      localStorage.removeItem("audit_pro_active_workspace");
    }

    const currentUser = AuthService.getCurrentUser();

    // Clean stale active_subscription_plan if unpaid
    if (currentUser?.role === "Super Admin" && !purchasedPlan) {
      localStorage.removeItem("active_subscription_plan");
    }

    // Decrypt and cache avatar once in module memory so subsequent menu transitions are instant
    if (
      snapshot.rawAvatar &&
      CryptoService.isEncrypted(snapshot.rawAvatar) &&
      (!cachedAvatarPair || cachedAvatarPair.raw !== snapshot.rawAvatar)
    ) {
      const targetRaw = snapshot.rawAvatar;
      CryptoService.decryptImage(targetRaw)
        .then((dec) => {
          if (dec) {
            cachedAvatarPair = { raw: targetRaw, plain: dec };
            window.dispatchEvent(new Event("topbar-cache-updated"));
          }
        })
        .catch(() => {});
    }

    // Auto-fetch workspace for Super Admin if missing and not already fetched
    if (
      currentUser?.role === "Super Admin" &&
      !AuthService.getActiveWorkspace()?.name &&
      !currentUser?.workspaceName &&
      !fetchedDefaultWorkspace &&
      !isFetchingDefaultWorkspace
    ) {
      isFetchingDefaultWorkspace = true;
      WorkspaceService.fetchAll()
        .then((wsList) => {
          if (Array.isArray(wsList) && wsList.length > 0) {
            const firstWs = wsList[0];
            const wsName = firstWs.companyName || firstWs.name;
            fetchedDefaultWorkspace = wsName;
            AuthService.setActiveWorkspace({
              id: firstWs.id,
              name: wsName,
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          isFetchingDefaultWorkspace = false;
        });
    }

    // Global 60-second cooldown across route switches for /api/auth/me verification
    const nowMs = Date.now();
    if (currentUser?.role === "Super Admin" && nowMs - lastGlobalMeSyncAt >= 60_000) {
      lastGlobalMeSyncAt = nowMs;
      ApiAuthService.getMe()
        .then((freshUser) => {
          if (!freshUser) return;
          const isFreshPaid =
            !isSuperAdminUnpaid(freshUser) &&
            (freshUser.isPaid === true ||
              freshUser.paymentStatus === "Lunas" ||
              freshUser.payment_status === "Lunas" ||
              freshUser.paymentStatus === "Tidak Perlu Bayar");

          if (!isFreshPaid) {
            localStorage.removeItem("active_subscription_plan");
            localStorage.removeItem("superadmin_paid");
          } else {
            const freshPlan =
              freshUser.paymentPackage ||
              freshUser.payment_package ||
              localStorage.getItem("active_subscription_plan") ||
              "Standard Plan";
            const formatted = formatSubscriptionDisplayName(String(freshPlan));
            localStorage.setItem("superadmin_paid", "true");
            localStorage.setItem("active_subscription_plan", formatted);
          }
          window.dispatchEvent(new Event("topbar-cache-updated"));
        })
        .catch(() => {});
    }
  }, [snapshot.hydrated, snapshot.rawAvatar, purchasedPlan]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsDropdownOpen(false);
      }
    }

    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDropdownOpen]);

  if (pathname === "/dashboard-monitoring") {
    return null;
  }

  const isSuperAdminPage =
    pathname.startsWith("/workspace") ||
    pathname.startsWith("/kelola-admin") ||
    pathname.startsWith("/langganan");

  return (
    <>
      <div className="hm-app-topbar w-full h-[60px] px-4 sm:px-6 lg:px-8 items-center justify-between gap-4 sticky top-0 z-30 hidden md:flex shrink-0">
        {/* Workspace Pill (Hanya tampil jika ada workspace terpilih dan bukan pada halaman konfigurasi superadmin) */}
        {!isSuperAdminPage && currentWorkspaceName ? (
          <div className="hm-app-badge hm-app-badge--neutral">
            {currentWorkspaceName}
          </div>
        ) : (
          <div />
        )}

        {/* Right Admin Profile & Settings */}
        <div className="flex items-center gap-3 ml-auto shrink-0">
          {/* Label Paket yang Dibeli di samping Pengaturan (Eksklusif Khusus Super Admin) */}
          {currentAdminRole === "Super Admin" && purchasedPlan && (
            <div
              className="hm-app-badge hm-app-badge--success"
              title={`Paket Langganan Aktif: ${purchasedPlan}`}
            >
              <span>{purchasedPlan}</span>
            </div>
          )}

          {/* Settings Button & Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className={`hm-app-icon-btn ${
                isDropdownOpen
                  ? "text-[var(--color-accent)] bg-[var(--color-paper-2)]"
                  : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              }`}
              title="Pengaturan"
              aria-label="Settings"
              aria-expanded={isDropdownOpen}
            >
              <Settings
                className={`w-4 h-4 stroke-[2] transition-transform duration-300 ease-in-out ${
                  isDropdownOpen
                    ? "rotate-180 text-[var(--color-accent)]"
                    : "rotate-0 hover:rotate-45"
                }`}
              />
            </button>

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <div className="hm-app-card absolute right-0 top-full mt-2 w-44 py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                  className="hm-app-row w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[var(--color-ink)] text-left cursor-pointer group focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-[-2px]"
                >
                  <div className="w-6 h-6 rounded-[var(--radius-input)] bg-[var(--color-paper-2)] flex items-center justify-center text-[var(--color-muted)] group-hover:text-[var(--color-accent)] transition-colors">
                    <User className="w-3.5 h-3.5 stroke-[2.2]" />
                  </div>
                  <span>Profil</span>
                </button>
              </div>
            )}
          </div>

          <div className="w-px h-5 bg-[var(--color-rule)] mx-1" />

          {/* Profile Trigger Button */}
          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="hm-app-row flex items-center gap-2.5 px-2 py-1 -m-1 cursor-pointer group text-left focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2"
            title="Lihat Profil Pengguna"
            aria-label="Lihat Profil Pengguna"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center font-semibold text-xs shrink-0 border border-[var(--color-rule-2)] overflow-hidden">
              {avatar && failedAvatarSrc !== avatar ? (
                <img
                  src={avatar}
                  alt={currentAdminName || "Avatar"}
                  width={32}
                  height={32}
                  onError={() => setFailedAvatarSrc(avatar)}
                  className="w-full h-full object-cover"
                />
              ) : getInitials(currentAdminName) ? (
                <span>{getInitials(currentAdminName)}</span>
              ) : (
                <User className="w-4 h-4 text-[var(--color-accent)]" />
              )}
            </div>
            <div className="text-left min-w-0">
              <p className="text-xs font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-accent)] leading-tight transition-colors truncate max-w-[160px]">
                {currentAdminName || (snapshot.hydrated ? "Pengguna" : "\u00A0")}
              </p>
              <p className="text-[11px] text-[var(--color-muted)] mt-0.5 leading-tight truncate max-w-[160px]">
                {currentAdminRole || "\u00A0"}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        adminName={currentAdminName}
        adminRole={currentAdminRole}
        adminEmail={currentAdminEmail}
        workspaceName={currentWorkspaceName}
        avatarUrl={avatar}
        onUpdateProfile={({ name, avatar: newAvatar }) => {
          if (name) {
            localStorage.setItem("audit_pro_admin_name", name);
            const user = AuthService.getCurrentUser();
            if (user) {
              AuthService.setCurrentUser({ ...user, fullName: name });
            }
          }
          if (newAvatar !== undefined) {
            const latestRaw = localStorage.getItem("audit_pro_avatar");
            if (newAvatar && latestRaw) {
              cachedAvatarPair = { raw: latestRaw, plain: newAvatar };
            } else if (!newAvatar) {
              cachedAvatarPair = null;
            }
            window.dispatchEvent(new Event("topbar-cache-updated"));
          }
        }}
      />

      {/* Modal Pilihan Paket & Harga Langganan (Sesuai Landing Page) */}
      <SubscriptionPricingModal
        isOpen={isPricingModalOpen}
        onClose={() => setIsPricingModalOpen(false)}
      />
    </>
  );
}
