import type { AuthUser } from "./auth";

export interface ResolvedPlan {
  name: "Lite Plan" | "Standard Plan" | "Enterprise";
  monthly: number;
  yearly: number;
}

/**
 * Returns true if the user is a Super Admin who has not completed subscription payment.
 */
export function isSuperAdminUnpaid(user?: AuthUser | null): boolean {
  if (!user) return false;
  const role = (user.role || "").trim().toLowerCase();
  const isSuperAdmin =
    role === "super admin" || role === "superadmin" || role === "super_admin";
  if (!isSuperAdmin) return false;

  const isPaid =
    user.isPaid === true ||
    user.paymentStatus === "Lunas" ||
    user.payment_status === "Lunas" ||
    (typeof window !== "undefined" && localStorage.getItem("superadmin_paid") === "true");

  return !isPaid;
}

const PLAN_CONFIGS: Record<"lite" | "standard" | "enterprise", ResolvedPlan> = {
  lite: { name: "Lite Plan", monthly: 79000, yearly: 758400 },
  standard: { name: "Standard Plan", monthly: 199000, yearly: 1910400 },
  enterprise: { name: "Enterprise", monthly: 399000, yearly: 3830400 },
};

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
