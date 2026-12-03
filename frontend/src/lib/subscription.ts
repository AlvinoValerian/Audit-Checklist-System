import type { AuthUser } from "./auth";

export interface ResolvedPlan {
  name: "Lite Plan" | "Standard Plan" | "Enterprise";
  monthly: number;
  yearly: number;
}


function isSuperAdminRole(role?: string | null): boolean {
  const normalized = (role || "").trim().toLowerCase();
  return (
    normalized === "super admin" ||
    normalized === "superadmin" ||
    normalized === "super_admin"
  );
}

/**
 * Returns true if the Super Admin previously had/started a subscription whose active period has expired.
 */
export function isSuperAdminSubscriptionExpired(user?: AuthUser | null): boolean {
  if (!user || !isSuperAdminRole(user.role)) return false;
  if (user.requiresPayment === false || user.paymentStatus === "Tidak Perlu Bayar") {
    return false;
  }

  const status = user.paymentStatus || user.payment_status;
  if (status === "Kadaluarsa") return true;

  const expiryMs = user.expiryDate ? new Date(user.expiryDate).getTime() : NaN;
  const isDateExpired = Number.isFinite(expiryMs) && expiryMs <= Date.now();
  return isDateExpired && (status === "Lunas" || Boolean(user.paidAt));
}

/**
 * Returns true if the Super Admin's current or latest package is Free Tier (7-day grace period).
 */
export function isSuperAdminFreeTier(user?: AuthUser | null): boolean {
  if (!user) return false;
  if (typeof user.isFreeTier === "boolean") return user.isFreeTier;
  const pkgLower = (user.paymentPackage || user.payment_package || "").trim().toLowerCase();
  return pkgLower === "free tier" || pkgLower.includes("free tier");
}

/**
 * Returns true if an expired Super Admin is eligible to claim the 7-day Free Tier grace period
 * (1x after each paid Bulanan/Tahunan cycle expires).
 */
export function canSuperAdminClaimFreeTier(user?: AuthUser | null): boolean {
  if (!user || !isSuperAdminRole(user.role)) return false;
  if (user.requiresPayment === false || user.paymentStatus === "Tidak Perlu Bayar") {
    return false;
  }
  if (typeof user.canClaimFreeTier === "boolean") {
    return user.canClaimFreeTier;
  }
  return (
    isSuperAdminSubscriptionExpired(user) &&
    Boolean(user.paidAt) &&
    !isSuperAdminFreeTier(user)
  );
}

/**
 * Returns true if the user is a Super Admin who has not completed or needs to renew subscription payment.
 */
export function isSuperAdminUnpaid(user?: AuthUser | null): boolean {
  if (!user || !isSuperAdminRole(user.role)) return false;

  if (user.requiresPayment === false || user.paymentStatus === "Tidak Perlu Bayar") {
    return false;
  }

  if (isSuperAdminSubscriptionExpired(user)) {
    return true;
  }

  const status = user.paymentStatus || user.payment_status;
  if (user.isPaid === false || status === "Menunggu Bayar") {
    return true;
  }

  const isPaid =
    user.isPaid === true ||
    status === "Lunas" ||
    (typeof window !== "undefined" && localStorage.getItem("superadmin_paid") === "true");

  return !isPaid;
}

const PLAN_CONFIGS: Record<"lite" | "standard" | "enterprise", ResolvedPlan> = {
  lite: { name: "Lite Plan", monthly: 79000, yearly: 758400 },
  standard: { name: "Standard Plan", monthly: 199000, yearly: 1910400 },
  enterprise: { name: "Enterprise", monthly: 399000, yearly: 3830400 },
};

export function formatSubscriptionDisplayName(rawPlan?: string | null): string {
  const lower = (rawPlan || "").toLowerCase();
  if (lower.includes("free tier") || lower === "free") return "Free Tier";
  if (lower.includes("lite")) return "Lite Plan";
  if (
    lower.includes("enterprise") ||
    lower.includes("pro") ||
    lower.includes("business")
  ) {
    return "Enterprise";
  }
  return "Standard Plan";
}


/**
 * Resolves a raw plan slug or name into canonical Audit Pro plan metadata.
 */
export function resolveSubscriptionPlan(rawPlan?: string | null): ResolvedPlan {
  const lower = (rawPlan || "").toLowerCase();
  if (lower.includes("lite")) return PLAN_CONFIGS.lite;
  if (lower.includes("enterprise") || lower.includes("pro")) return PLAN_CONFIGS.enterprise;
  return PLAN_CONFIGS.standard;
}

/**
 * Builds the /checkout URL for a Super Admin subscription payment flow.
 */
export function buildCheckoutUrl(options: {
  plan?: string | null;
  isYearly?: boolean;
  superAdminId?: string | number | null;
  rawId?: string | null;
  email?: string | null;
  name?: string | null;
}): string {
  const pkg = resolveSubscriptionPlan(options.plan);
  const isYearly = Boolean(options.isYearly);
  const nominal = isYearly ? pkg.yearly : pkg.monthly;
  const saId =
    options.rawId ||
    (options.superAdminId ? String(options.superAdminId).replace(/^sa-/, "") : "") ||
    "";

  const params = new URLSearchParams({
    package: pkg.name,
    nominal: String(nominal),
    cycle: isYearly ? "Tahunan" : "Bulanan",
    superAdminId: saId,
    email: options.email || "",
    name: options.name || "",
  });

  return `/checkout?${params.toString()}`;
}
