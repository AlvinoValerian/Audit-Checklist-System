import type { AuthUser } from "./auth";

export interface ResolvedPlan {
  name: "Lite Plan" | "Standard Plan" | "Enterprise";
  monthly: number;
  yearly: number;
}

export interface SubscriptionPlanCatalogItem {
  id: "lite" | "standard" | "enterprise";
  name: "Lite Plan" | "Standard Plan" | "Enterprise";
  tag: string;
  ctaLabel: string;
  monthlyPrice: number;
  yearlyPrice: number;
  monthlyPriceFormatted: string;
  yearlyPriceFormatted: string;
  monthlySubtext: string;
  yearlySubtext: string;
  description: string;
  maxWorkspaces: number;
  maxStores: number;
  quotaCode: "1/3" | "2/10" | "3/20";
  features: string[];
  isPopular: boolean;
}

export const FREE_TRIAL_OR_DEMO_QUOTA = {
  maxWorkspaces: 1,
  maxStores: 1,
  quotaCode: "1/1" as const,
  durationDays: 7,
};

export const SUBSCRIPTION_PLANS_CATALOG: SubscriptionPlanCatalogItem[] = [
  {
    id: "lite",
    name: "Lite Plan",
    tag: "Pemula",
    ctaLabel: "Pilih Paket Lite",
    monthlyPrice: 79000,
    yearlyPrice: 758400,
    monthlyPriceFormatted: "Rp 79.000",
    yearlyPriceFormatted: "Rp 758.400",
    monthlySubtext: "Fleksibel bayar per bulan",
    yearlySubtext: "Setara Rp 63.200/bln (Hemat Rp 189.600)",
    description: "Cocok untuk usaha awal dengan 1–3 cabang toko",
    maxWorkspaces: 1,
    maxStores: 3,
    quotaCode: "1/3",
    features: [
      "1 workspace aktif",
      "Maksimal 3 toko aktif (Kuota 1/3)",
      "Manajemen Admin & Staff auditor toko",
      "Template SOP kustom & jadwal audit shift",
      "Validasi GPS radius toko & foto kamera terenkripsi",
      "Draf audit offline & ekspor laporan PDF",
    ],
    isPopular: false,
  },
  {
    id: "standard",
    name: "Standard Plan",
    tag: "Paling Populer",
    ctaLabel: "Pilih Paket Standard",
    monthlyPrice: 199000,
    yearlyPrice: 1910400,
    monthlyPriceFormatted: "Rp 199.000",
    yearlyPriceFormatted: "Rp 1.910.400",
    monthlySubtext: "Paling populer untuk jaringan cabang",
    yearlySubtext: "Setara Rp 159.200/bln (Hemat Rp 477.600)",
    description: "Ideal untuk jaringan cabang berkembang & butuh AI",
    maxWorkspaces: 2,
    maxStores: 10,
    quotaCode: "2/10",
    features: [
      "2 workspace aktif",
      "Maksimal 10 toko aktif lintas workspace (Kuota 2/10)",
      "Semua fitur paket Lite Plan",
      "Tanya AI (Audit Assistant per workspace)",
      "Dashboard monitoring real-time & Hari Libur Toko",
      "Ekspor laporan ke PDF, Excel, & arsip ZIP",
    ],
    isPopular: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tag: "Skala Besar",
    ctaLabel: "Pilih Paket Enterprise",
    monthlyPrice: 399000,
    yearlyPrice: 3830400,
    monthlyPriceFormatted: "Rp 399.000",
    yearlyPriceFormatted: "Rp 3.830.400",
    monthlySubtext: "Solusi multi-cabang skala besar",
    yearlySubtext: "Setara Rp 319.200/bln (Hemat Rp 957.600)",
    description: "Untuk jaringan bisnis multi-workspace skala besar",
    maxWorkspaces: 3,
    maxStores: 20,
    quotaCode: "3/20",
    features: [
      "3 workspace aktif",
      "Maksimal 20 toko aktif lintas workspace (Kuota 3/20)",
      "Semua fitur paket Standard Plan",
      "Tanya AI & riwayat sesi terisolasi di 3 workspace",
      "Galeri foto terenkripsi & pelacakan temuan lintas cabang",
      "Kontrol Admin & cabang terpisah per unit bisnis",
    ],
    isPopular: false,
  },
];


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
 * Returns true if the Super Admin's current or latest package is Demo 7 Hari.
 */
export function isSuperAdminDemo(user?: AuthUser | null): boolean {
  if (!user) return false;
  if (typeof user.isDemo === "boolean") return user.isDemo;
  const pkgLower = (user.paymentPackage || user.payment_package || "").trim().toLowerCase();
  return pkgLower === "demo" || pkgLower.includes("demo 7 hari") || pkgLower.includes("demo");
}

/**
 * Returns true if the Super Admin is waiting for Divisi Teknis approval for Demo 7 Hari.
 */
export function isSuperAdminPendingDemo(user?: AuthUser | null): boolean {
  if (!user || !isSuperAdminRole(user.role)) return false;
  if (user.requiresPayment === false || user.paymentStatus === "Tidak Perlu Bayar") return false;
  const status = user.paymentStatus || user.payment_status;
  return Boolean(user.isPendingDemoApproval) || status === "Menunggu ACC Demo";
}

/**
 * Returns true if the Super Admin's Demo 7 Hari request was rejected by Divisi Teknis.
 */
export function isSuperAdminDemoRejected(user?: AuthUser | null): boolean {
  if (!user || !isSuperAdminRole(user.role)) return false;
  if (user.requiresPayment === false || user.paymentStatus === "Tidak Perlu Bayar") return false;
  const status = user.paymentStatus || user.payment_status;
  return Boolean(user.isDemoRejected) || status === "Demo Ditolak";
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
    !isSuperAdminFreeTier(user) &&
    !isSuperAdminDemo(user)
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
  if (
    user.isPaid === false ||
    status === "Menunggu Bayar" ||
    status === "Menunggu ACC Demo" ||
    status === "Demo Ditolak"
  ) {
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
  if (lower.includes("demo")) return "Demo 7 Hari";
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
