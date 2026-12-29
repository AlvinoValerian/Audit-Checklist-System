"use client";

import { toast } from "sonner";
import { AuthService } from "@/lib/auth";
import { isPublicRoute } from "@/lib/routes-acl";

let isHandlingAuthFailure = false;

export type AuthFailureReason = "expired" | "inactive" | "staff_blocked";

export function isForcedLogoutInProgress(): boolean {
  return isHandlingAuthFailure;
}

function shouldSkipUnauthorizedHandling(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes("/api/auth/login") ||
    url.includes("/api/auth/register") ||
    url.includes("/api/auth/logout") ||
    url.includes("/api/auth/refresh") ||
    url.includes("/api/auth/me")
  );
}

export function triggerForcedLogout(
  reason: AuthFailureReason,
  customMessage?: string
): void {
  if (typeof window === "undefined") return;
  if (isHandlingAuthFailure) return;
  isHandlingAuthFailure = true;

  const message =
    customMessage ||
    (reason === "staff_blocked"
      ? "Akses web untuk akun Staff saat ini diblokir sementara."
      : reason === "inactive"
      ? "Akun Anda dinonaktifkan oleh administrator."
      : "Sesi login Anda telah berakhir. Silakan masuk kembali.");

  try {
    toast.error(message);
  } catch {}

  // Bersihkan data sesi lokal
  AuthService.logout({ broadcast: true });

  const currentPath = window.location.pathname || "/";
  if (!isPublicRoute(currentPath)) {
    const loginUrl = `/login?reason=${reason}&redirect=${encodeURIComponent(
      `${window.location.pathname}${window.location.search}`
    )}`;
    setTimeout(() => {
      window.location.replace(loginUrl);
    }, 150);
  } else {
    isHandlingAuthFailure = false;
  }
}

export const SUBSCRIPTION_RESTRICTION_EVENT = "subscription-restriction";

export const SUBSCRIPTION_RESTRICTION_CODES = [
  "SUBSCRIPTION_EXPIRED",
  "SUBSCRIPTION_INACTIVE",
  "DEMO_PENDING_APPROVAL",
  "DEMO_REJECTED",
  "PLAN_OVER_QUOTA",
  "PLAN_LIMIT_EXCEEDED",
] as const;

export type SubscriptionRestrictionCode = (typeof SUBSCRIPTION_RESTRICTION_CODES)[number];

export interface SubscriptionRestrictionDetail {
  code: SubscriptionRestrictionCode | string;
  message: string;
  paymentStatus?: string;
  currentPlan?: string;
  resource?: string;
  usage?: {
    activeWorkspaces: number;
    maxWorkspaces: number | null;
    activeStores: number;
    maxStores: number | null;
  };
}

/**
 * Memeriksa HTTP 401 dan HTTP 403 (ACCOUNT_INACTIVE serta batasan langganan/kuota).
 * Mengembalikan `true` jika terjadi pemutusan sesi paksa.
 */
export async function handleUnauthorizedResponse(
  res: Response | null | undefined,
  url?: string
): Promise<boolean> {
  if (!res || typeof window === "undefined") return false;
  if (shouldSkipUnauthorizedHandling(url)) return false;

  if (res.status === 401) {
    const body = await res.clone().json().catch(() => null);
    triggerForcedLogout(
      "expired",
      body?.message || "Sesi login Anda telah berakhir atau dicabut. Silakan masuk kembali."
    );
    return true;
  }

  if (res.status === 403) {
    const body = await res.clone().json().catch(() => null);
    if (body?.code === "STAFF_WEB_ACCESS_BLOCKED") {
      triggerForcedLogout(
        "staff_blocked",
        body?.message || "Akses web untuk akun Staff saat ini diblokir sementara."
      );
      return true;
    }

    if (body?.code === "ACCOUNT_INACTIVE") {
      triggerForcedLogout(
        "inactive",
        body?.message || "Akun Anda berstatus Nonaktif atau telah dinonaktifkan."
      );
      return true;
    }

    if (
      body?.code &&
      (SUBSCRIPTION_RESTRICTION_CODES as readonly string[]).includes(String(body.code))
    ) {
      window.dispatchEvent(
        new CustomEvent<SubscriptionRestrictionDetail>(SUBSCRIPTION_RESTRICTION_EVENT, {
          detail: {
            code: String(body.code),
            message:
              body?.message ||
              "Akses fitur dibatasi oleh status langganan atau kuota paket Anda.",
            paymentStatus: body?.paymentStatus,
            currentPlan: body?.currentPlan,
            resource: body?.resource,
            usage: body?.usage,
          },
        })
      );
    }
  }

  return false;
}

/**
 * Wrapper fetch standar:
 * - Selalu menyertakan credentials: "include" agar HttpOnly cookie dikirim pada rewrite /api/*
 * - Otomatis menyisipkan Bearer token jika tersedia
 * - Tidak pernah mengirim header x-user-* atau x-super-admin-id spoofing
 * - Menangani 401 & 403 ACCOUNT_INACTIVE secara terpusat
 */
export async function apiFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const mergedHeaders = new Headers(init.headers || {});

  // Pastikan header identitas spoofing tidak pernah dikirim dari client
  mergedHeaders.delete("x-user-id");
  mergedHeaders.delete("x-user-role");
  mergedHeaders.delete("x-user-email");
  mergedHeaders.delete("x-super-admin-id");

  if (!mergedHeaders.has("X-Client-Platform")) {
    mergedHeaders.set("X-Client-Platform", "web");
  }

  if (!mergedHeaders.has("Authorization")) {
    const token = AuthService.getToken();
    if (token) {
      mergedHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  const res = await fetch(input, {
    ...init,
    credentials: init.credentials ?? "include",
    headers: mergedHeaders,
  });

  await handleUnauthorizedResponse(res, input);
  return res;
}
