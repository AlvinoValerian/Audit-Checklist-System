"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Clock, Loader2, LogOut, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import AuthVerificationLoading from "./AuthVerificationLoading";
import {
  AuthService,
  LAST_ACTIVITY_KEY,
  LOGOUT_EVENT_KEY,
  LOGOUT_TRANSITION_EVENT,
} from "@/lib/auth";
import { apiFetch, isForcedLogoutInProgress } from "@/lib/api-client";
import { canRoleAccessPath, getHomeRouteForRole, normalizeRole } from "@/lib/routes-acl";

import {
  isSuperAdminDemoRejected,
  isSuperAdminPendingDemo,
  isSuperAdminSubscriptionExpired,
  isSuperAdminUnpaid,
} from "@/lib/subscription";


const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit
const IDLE_WARNING_MS = 28 * 60 * 1000; // Peringatan mulai menit ke-28 (hitung mundur 2 menit)
const SILENT_REFRESH_MS = 20 * 60 * 1000; // Perpanjang token diam-diam setiap 20 menit saat aktif
const ACTIVITY_THROTTLE_MS = 10 * 1000; // Maksimal 1x tulis localStorage setiap 10 detik

const SSR_SENTINEL = "__SSR__";

const subscribeAuth = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("auth-changed", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("auth-changed", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const BILLING_ONLY_ROUTES = ["/langganan", "/checkout"];

function isBillingOnlyPath(pathname: string): boolean {
  return BILLING_ONLY_ROUTES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

const getAuthSnapshot = (): string => {
  const user = AuthService.getCurrentUser();
  if (!user) return "";
  return [
    user.id || "",
    user.role || "",
    user.workspaceId || "",
    user.paymentStatus || "",
    String(user.isPaid ?? ""),
    user.expiryDate || "",
    String(user.isPendingDemoApproval ?? ""),
    String(user.isDemoRejected ?? ""),
  ].join("|");
};

const getAuthServerSnapshot = (): string => SSR_SENTINEL;

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function SessionManager({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const authSnapshot = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getAuthServerSnapshot
  );

  const isHydrated = authSnapshot !== SSR_SENTINEL;
  const currentUser = isHydrated ? AuthService.getCurrentUser() : null;
  const normalizedRole = normalizeRole(currentUser?.role);
  const unpaidSuperAdmin = isHydrated && isSuperAdminUnpaid(currentUser);
  const hasBillingOnlyAccess =
    normalizedRole === "super_admin" &&
    unpaidSuperAdmin &&
    isBillingOnlyPath(pathname);

  const isAuthorized =
    isHydrated &&
    Boolean(currentUser) &&
    normalizedRole !== null &&
    normalizedRole !== "staff" &&
    (!unpaidSuperAdmin || hasBillingOnlyAccess) &&
    canRoleAccessPath(currentUser?.role, pathname);

  const [isRecoveringSession, setIsRecoveringSession] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(120);
  const [isExtending, setIsExtending] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const showWarningRef = useRef(false);
  const isRefreshingRef = useRef(false);
  const isLoggingOutRef = useRef(false);
  const lastActivityWriteRef = useRef(0);
  const meAttemptedRef = useRef(false);
  const superAdminSyncedRef = useRef(false);
  const deniedToastShownRef = useRef<string | null>(null);

  useEffect(() => {
    showWarningRef.current = showWarningModal;
  }, [showWarningModal]);

  // Dengarkan event logout manual dari Sidebar / komponen anak agar tampilan loading 3 detik
  // dikelola oleh wrapper ini tanpa terpotong oleh redirect ?reason=expired
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleLogoutTransition = () => {
      isLoggingOutRef.current = true;
      setShowWarningModal(false);
      setIsLoggingOut(true);
    };
    window.addEventListener(LOGOUT_TRANSITION_EVENT, handleLogoutTransition);
    return () => window.removeEventListener(LOGOUT_TRANSITION_EVENT, handleLogoutTransition);
  }, []);

  // Tampilkan toast jika diarahkan ulang karena akses halaman ditolak (?denied=1)
  useEffect(() => {
    if (!isHydrated || !isAuthorized || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("denied") === "1" && deniedToastShownRef.current !== pathname) {
      deniedToastShownRef.current = pathname;
      toast.error("Anda tidak memiliki hak akses untuk membuka halaman tersebut.");
      params.delete("denied");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash || ""}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }, [isHydrated, isAuthorized, pathname]);

  // Recovery atau Redirect jika localStorage kosong / role tidak diizinkan
  useEffect(() => {
    if (!isHydrated || typeof window === "undefined") return;
    if (
      isLoggingOutRef.current ||
      AuthService.isManualLogoutInProgress() ||
      isForcedLogoutInProgress()
    ) {
      return;
    }

    if (!currentUser) {
      if (meAttemptedRef.current) return;
      meAttemptedRef.current = true;
      setIsRecoveringSession(true);

      let cancelled = false;
      (async () => {
        const fetchMeOnce = async () => {
          const token = AuthService.getToken();
          const headers: Record<string, string> = {};
          if (token) headers["Authorization"] = `Bearer ${token}`;

          return fetch("/api/auth/me", {
            method: "GET",
            credentials: "include",
            headers,
            cache: "no-store",
          });
        };

        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetchMeOnce();
            if (
              cancelled ||
              isLoggingOutRef.current ||
              AuthService.isManualLogoutInProgress() ||
              isForcedLogoutInProgress()
            ) {
              return;
            }
            if (res.ok) {
              const json = await res.json().catch(() => null);
              const meUser = json?.data?.user;
              const meToken = json?.data?.token;
              if (meUser) {
                if (meToken) AuthService.setToken(meToken);
                AuthService.setCurrentUser(meUser);
                if (meUser.workspaceId && !AuthService.getActiveWorkspace()) {
                  AuthService.setActiveWorkspace({
                    id: meUser.workspaceId,
                    name: meUser.workspaceName || "Workspace",
                  });
                }
                setIsRecoveringSession(false);
                return;
              }
            }
            // Jangan retry jika server memang menolak sesi secara eksplisit (401/403)
            if (res.status === 401 || res.status === 403) {
              break;
            }
          } catch {
            // Abaikan error jaringan sesaat (mis. saat backend restart) sebelum retry
          }
          if (attempt === 0) {
            await new Promise<void>((resolve) => setTimeout(resolve, 700));
            if (cancelled) return;
          }
        }

        if (
          cancelled ||
          isLoggingOutRef.current ||
          AuthService.isManualLogoutInProgress() ||
          isForcedLogoutInProgress()
        ) {
          return;
        }
        AuthService.logout({ broadcast: false });
        const fullTarget = `${window.location.pathname}${window.location.search}`;
        window.location.replace(
          `/login?reason=expired&redirect=${encodeURIComponent(fullTarget)}`
        );
      })();

      return () => {
        cancelled = true;
      };
    }

    if (normalizedRole === "staff") {
      window.location.replace("/jadwal-staff");
      return;
    }

    if (unpaidSuperAdmin && !hasBillingOnlyAccess) {
      try {
        localStorage.removeItem("superadmin_paid");
      } catch {}
      if (
        isSuperAdminSubscriptionExpired(currentUser) ||
        isSuperAdminPendingDemo(currentUser) ||
        isSuperAdminDemoRejected(currentUser) ||
        unpaidSuperAdmin
      ) {
        window.location.replace("/langganan");
      } else {
        window.location.replace("/#pricing");
      }
      return;
    }

    if (normalizedRole === "super_admin" && !superAdminSyncedRef.current) {
      superAdminSyncedRef.current = true;
      let cancelled = false;
      (async () => {
        try {
          const token = AuthService.getToken();
          const headers: Record<string, string> = {};
          if (token) headers["Authorization"] = `Bearer ${token}`;
          const res = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "include",
            headers,
            cache: "no-store",
          });
          if (!res.ok || cancelled) return;
          const json = await res.json().catch(() => null);
          const meUser = json?.data?.user;
          if (!meUser || cancelled) return;

          const merged = { ...currentUser, ...meUser };
          if (isSuperAdminUnpaid(merged)) {
            localStorage.removeItem("superadmin_paid");
          } else if (merged.isPaid === true || merged.paymentStatus === "Lunas") {
            localStorage.setItem("superadmin_paid", "true");
          }

          const hasChanged =
            merged.paymentStatus !== currentUser.paymentStatus ||
            merged.isPaid !== currentUser.isPaid ||
            merged.expiryDate !== currentUser.expiryDate ||
            merged.paymentPackage !== currentUser.paymentPackage ||
            merged.isFreeTier !== currentUser.isFreeTier ||
            merged.isDemo !== currentUser.isDemo ||
            merged.hasUsedDemo !== currentUser.hasUsedDemo ||
            merged.isPendingDemoApproval !== currentUser.isPendingDemoApproval ||
            merged.isDemoRejected !== currentUser.isDemoRejected ||
            merged.canRequestDemo !== currentUser.canRequestDemo ||
            merged.demoEligibleReason !== currentUser.demoEligibleReason ||
            merged.canClaimFreeTier !== currentUser.canClaimFreeTier;
          if (hasChanged) {
            AuthService.setCurrentUser(merged);
          }
        } catch {}
      })();
      return () => {
        cancelled = true;
      };
    }

    if (!canRoleAccessPath(currentUser.role, pathname)) {
      const fallbackHome = getHomeRouteForRole(currentUser.role);
      window.location.replace(`${fallbackHome}?denied=1`);
    }
  }, [isHydrated, currentUser, normalizedRole, unpaidSuperAdmin, hasBillingOnlyAccess, pathname]);

  const performTokenRefresh = useCallback(async (isManual: boolean) => {
    if (isRefreshingRef.current || isLoggingOutRef.current) return;
    isRefreshingRef.current = true;
    if (isManual) setIsExtending(true);

    try {
      const res = await apiFetch("/api/auth/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (res.ok) {
        const json = await res.json().catch(() => null);
        const newToken = json?.data?.token;
        if (newToken) {
          AuthService.setToken(newToken);
        } else {
          AuthService.touchActivity();
          AuthService.touchRefresh();
        }
        if (isManual) {
          setShowWarningModal(false);
          setSecondsRemaining(120);
          toast.success("Sesi aktif berhasil diperpanjang selama 30 menit.");
        }
      } else if (isManual && res.status !== 401 && res.status !== 403) {
        toast.error("Gagal memperpanjang sesi. Silakan coba lagi.");
      }
    } catch {
      if (isManual) {
        toast.error("Koneksi ke server terputus saat memperpanjang sesi.");
      }
    } finally {
      isRefreshingRef.current = false;
      if (isManual) setIsExtending(false);
    }
  }, []);

  const performAutoTimeoutLogout = useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    await AuthService.logoutWithTransition("timeout", 3000);
  }, []);

  const handleManualLogout = useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    await AuthService.logoutWithTransition("logout", 3000);
  }, []);

  // Pelacakan aktivitas user, sinkronisasi multi-tab, silent refresh, dan hitung mundur idle 30 menit
  useEffect(() => {
    if (!isAuthorized || typeof window === "undefined") return;

    // Pastikan timestamp aktivitas terinisialisasi jika belum pernah tertulis di tab ini
    if (!localStorage.getItem(LAST_ACTIVITY_KEY)) {
      AuthService.touchActivity();
    }
    if (!localStorage.getItem("audit_pro_last_refresh")) {
      AuthService.touchRefresh();
    }

    const recordActivity = () => {
      // Saat modal peringatan tampil (menit ke-28+), gerakan mouse/scroll tidak menutup modal
      if (showWarningRef.current || isLoggingOutRef.current) return;
      const now = Date.now();
      if (now - lastActivityWriteRef.current >= ACTIVITY_THROTTLE_MS) {
        lastActivityWriteRef.current = now;
        AuthService.touchActivity();
      }
    };

    const checkIdleAndRefresh = () => {
      if (isLoggingOutRef.current) return;
      const now = Date.now();
      const lastActivity = AuthService.getLastActivity();
      const elapsed = now - lastActivity;

      if (elapsed >= IDLE_TIMEOUT_MS) {
        void performAutoTimeoutLogout();
        return;
      }

      if (elapsed >= IDLE_WARNING_MS) {
        const remainingSec = Math.max(0, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000));
        setShowWarningModal(true);
        setSecondsRemaining(remainingSec);
        return;
      }

      if (showWarningRef.current) {
        setShowWarningModal(false);
      }

      const lastRefresh = AuthService.getLastRefresh();
      if (now - lastRefresh >= SILENT_REFRESH_MS && !isRefreshingRef.current) {
        void performTokenRefresh(false);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LOGOUT_EVENT_KEY) {
        AuthService.logout({ broadcast: false });
        window.location.replace("/login?reason=logout");
        return;
      }
      if (e.key === LAST_ACTIVITY_KEY && e.newValue) {
        const parsed = Number(e.newValue);
        if (Number.isFinite(parsed) && Date.now() - parsed < IDLE_WARNING_MS && showWarningRef.current) {
          setShowWarningModal(false);
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkIdleAndRefresh();
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, recordActivity, { passive: true });
    });
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    checkIdleAndRefresh();
    const timer = window.setInterval(checkIdleAndRefresh, 1000);

    return () => {
      window.clearInterval(timer);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, recordActivity);
      });
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [isAuthorized, performAutoTimeoutLogout, performTokenRefresh]);

  if (isLoggingOut) {
    return <AuthVerificationLoading message="Loading..." />;
  }

  if (!isHydrated || isRecoveringSession || !isAuthorized) {
    // Saat refresh browser (F5), tampilkan latar netral tanpa animasi loading agar tidak berkedip
    return <div className="min-h-screen w-full bg-[#f8fafc]" />;
  }

  return (
    <>
      {children}

      {/* Modal Peringatan Idle Timeout Menit Ke-28 */}
      {showWarningModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-warning-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="idle-warning-title"
                  className="text-base font-bold text-slate-900 leading-snug"
                >
                  Sesi Akan Segera Berakhir
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Tidak ada aktivitas terdeteksi dalam 28 menit terakhir. Demi keamanan akun, sesi Anda akan otomatis keluar jika tidak diperpanjang.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Sisa Waktu Sesi</span>
              </div>
              <span className="text-lg font-mono font-extrabold text-amber-700 tracking-wider">
                {formatCountdown(secondsRemaining)}
              </span>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleManualLogout}
                disabled={isExtending || isLoggingOut}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout Sekarang</span>
              </button>
              <button
                type="button"
                onClick={() => void performTokenRefresh(true)}
                disabled={isExtending || isLoggingOut}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#193f53] hover:bg-[#133140] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {isExtending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Perpanjang Sesi</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
