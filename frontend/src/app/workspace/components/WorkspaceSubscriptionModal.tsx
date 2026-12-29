"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  CreditCard,
  Building2,
  User,
  ArrowRight,
  Loader2,
  Check,
  Store,
  QrCode,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Workspace } from "@/types/workspace";
import { AuthService } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";
import {
  FREE_TRIAL_OR_DEMO_QUOTA,
  SUBSCRIPTION_PLANS_CATALOG,
} from "@/lib/subscription";
import SparkPayCheckoutModal, {
  SparkPayCheckoutData,
} from "@/app/pengaturan/components/SparkPayCheckoutModal";

interface WorkspaceSubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace | null;
  onSuccess?: () => void;
}

interface PlanOption {
  id: "lite" | "standard" | "enterprise" | "pro";
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  monthlyPeriod: string;
  yearlyPeriod: string;
  monthlyDescription: string;
  yearlyDescription: string;
  features: string[];
  isPopular?: boolean;
}

const PLANS: PlanOption[] = SUBSCRIPTION_PLANS_CATALOG.map((item) => ({
  id: item.id,
  name: item.name,
  monthlyPrice: item.monthlyPrice,
  yearlyPrice: item.yearlyPrice,
  monthlyPeriod: "/bulan",
  yearlyPeriod: "/tahun",
  monthlyDescription: item.description,
  yearlyDescription: item.yearlySubtext,
  features: item.features,
  isPopular: item.isPopular,
}));

export default function WorkspaceSubscriptionModal({
  isOpen,
  onClose,
  workspace,
  onSuccess,
}: WorkspaceSubscriptionModalProps) {
  const router = useRouter();
  const [selectedPlanId, setSelectedPlanId] = useState<"lite" | "standard" | "enterprise" | "pro">("standard");
  const [isYearly, setIsYearly] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // State untuk Popup Checkout Snap.js (Step 2)
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutData, setCheckoutData] = useState<SparkPayCheckoutData | null>(null);

  // Sinkronkan paket dan siklus penagihan yang dipilih dari registrasi / landing page
  React.useEffect(() => {
    if (!isOpen) return;
    try {
      const savedPlan = (localStorage.getItem("selected_checkout_plan") || "").toLowerCase();
      if (savedPlan.includes("enterprise") || savedPlan === "pro") {
        setSelectedPlanId("enterprise");
      } else if (savedPlan.includes("lite")) {
        setSelectedPlanId("lite");
      } else if (savedPlan.includes("standard")) {
        setSelectedPlanId("standard");
      }
      const savedBilling = String(localStorage.getItem("selected_billing_cycle") || "").toLowerCase();
      if (savedBilling.includes("year") || savedBilling.includes("tahun") || savedBilling.includes("annual")) {
        setIsYearly(true);
      } else if (savedBilling.includes("month") || savedBilling.includes("bulan")) {
        setIsYearly(false);
      }
    } catch {}
  }, [isOpen]);

  if (!isOpen) return null;

  const currentUser = AuthService.getCurrentUser();
  const workspaceName = workspace?.name || currentUser?.companyName || "Workspace Perusahaan";
  const workspaceId = workspace?.id || "ws-main";
  const selectedPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[1];

  const currentPrice = isYearly ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice;
  const currentPeriod = isYearly ? selectedPlan.yearlyPeriod : selectedPlan.monthlyPeriod;
  const currentDurationLabel = isYearly ? "1 Tahun" : "1 Bulan";

  const customerName = currentUser?.fullName || currentUser?.companyName || "Super Admin";
  const customerEmail = currentUser?.email || "admin@perusahaan.com";
  const customerPhone = currentUser?.phone || "081234567890";

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  /**
   * Navigasi ke Halaman Checkout Dedicated SparkPay
   */
  const handleInitiatePayment = () => {
    onClose();
    try {
      localStorage.setItem("selected_checkout_plan", selectedPlan.name);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
    } catch {}
    const externalReference = `INV-WS-${workspaceId}-${Date.now().toString().slice(-6)}`;
    const params = new URLSearchParams({
      package: selectedPlan.name,
      nominal: String(currentPrice),
      cycle: currentDurationLabel,
      name: customerName,
      email: customerEmail,
      invoice: externalReference,
    });
    router.push(`/checkout?${params.toString()}`);
  };

  /**
   * Callback onSuccess (Step 2 .md)
   * Dipicu saat pembayaran selesai dan berhasil
   */
  const handlePaymentSuccess = async (result: {
    type: string;
    external_reference: string;
    slug: string;
    amount: number;
  }) => {
    setIsCheckoutOpen(false);
    toast.success(`Pembayaran BERHASIL! (Ref: ${result.external_reference})`);

    // Tandai status langganan superadmin & workspace aktif di localStorage dan Database
    try {
      localStorage.setItem("superadmin_paid", "true");
      localStorage.setItem("active_subscription_plan", selectedPlan.name);
      localStorage.setItem("selected_checkout_plan", selectedPlan.name);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
      localStorage.removeItem("show_payment_modal_on_workspace");
      localStorage.removeItem("pending_superadmin_payment");

      // Perbarui status Super Admin di localStorage
      const user = AuthService.getCurrentUser();
      if (user) {
        user.paymentStatus = "Lunas";
        user.paymentPackage = selectedPlan.name;
        (user as any).isPaid = true;
        AuthService.setCurrentUser(user);
      }

      // Simpan status Lunas ke database PostgreSQL super_admin via jalur terautentikasi
      apiFetch("/api/sparkpay/confirm-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          superAdminId: user?.rawId || user?.id,
          email: customerEmail,
          invoiceNumber: result.external_reference,
          slug: result.slug,
          packageName: selectedPlan.name,
          nominal: result.amount,
          paymentMethod: "QRIS SparkPay",
          billingCycle: isYearly ? "Tahunan" : "Bulanan",
        }),
      }).catch(console.warn);

      if (workspace?.id) {
        localStorage.setItem(`workspace_plan_${workspace.id}`, selectedPlan.id);
        localStorage.setItem(`workspace_billing_${workspace.id}`, isYearly ? "yearly" : "monthly");
        localStorage.setItem(`workspace_paid_${workspace.id}`, "PAID");
        localStorage.setItem(`workspace_paid_at_${workspace.id}`, new Date().toISOString());
      }
    } catch {}

    onSuccess?.();
    onClose();

    // Jika target workspace ada, aktifkan workspace
    if (workspace) {
      AuthService.setActiveWorkspace({
        id: workspace.id,
        name: workspace.name,
        companyName: workspace.companyName || workspace.name,
      });
    }
  };

  const handleEnterWithoutPay = () => {
    try {
      localStorage.setItem("show_payment_modal_on_workspace", "false");
    } catch {}
    if (workspace) {
      AuthService.setActiveWorkspace({
        id: workspace.id,
        name: workspace.name,
        companyName: workspace.companyName || workspace.name,
      });
    }
    onClose();
  };

  return (
    <>
      <div className="hm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Aktivasi dan Pembayaran Akun Super Admin">
        <div className="hm-modal-panel max-w-2xl">
          {/* Header */}
          <div className="hm-modal-head bg-[var(--color-board)] text-[var(--color-board-type)] border-b border-[var(--color-midnight-line)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-semibold tracking-tight font-[var(--font-display)] text-[var(--color-board-type)]">
                  Aktivasi &amp; Pembayaran Akun Super Admin
                </h3>
                <span className="hm-app-badge hm-app-badge--board">
                  SparkPay Gateway
                </span>
              </div>
              <p className="text-xs text-[var(--color-paper-3)] mt-1">
                Selesaikan pembayaran paket untuk <strong className="text-[var(--color-board-type)]">{workspaceName}</strong> sebelum masuk ke Workspace
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="hm-app-icon-btn hm-app-icon-btn--board shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body Content */}
          <div className="hm-modal-body space-y-5">
            {/* Super Admin & Workspace Info */}
            <div className="hm-app-well border border-[var(--color-rule)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                <div>
                  <span className="text-[var(--color-muted)] block text-[11px] font-medium">Ruang Kerja (Workspace)</span>
                  <span className="font-semibold text-[var(--color-ink)]">{workspaceName}</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <User className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                <div>
                  <span className="text-[var(--color-muted)] block text-[11px] font-medium">Super Admin Penanggung Jawab</span>
                  <span className="font-semibold text-[var(--color-ink)]">{customerName} ({customerEmail})</span>
                </div>
              </div>
            </div>

            {/* Step 1: Pilihan Paket */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                <h4 className="font-semibold text-[var(--color-ink)] text-sm font-[var(--font-display)]">
                  Pilih Paket Langganan
                </h4>

                {/* Billing cycle toggle */}
                <div className="inline-flex items-center p-1 bg-[var(--color-paper-2)] rounded-[var(--radius-input)] border border-[var(--color-rule)] self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setIsYearly(false)}
                    className={`px-3 py-1 rounded-[var(--radius-input)] text-xs font-semibold transition-colors cursor-pointer ${
                      !isYearly
                        ? "bg-[var(--color-paper)] text-[var(--color-ink)] shadow-2xs"
                        : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    Bulanan
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsYearly(true)}
                    className={`px-3 py-1 rounded-[var(--radius-input)] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isYearly
                        ? "bg-[var(--color-accent)] text-[var(--color-accent-ink)] shadow-2xs"
                        : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                    }`}
                  >
                    <span>Tahunan</span>
                    <span className="hm-app-badge hm-app-badge--success">
                      Hemat 20%
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PLANS.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  const price = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
                  const period = isYearly ? plan.yearlyPeriod : plan.monthlyPeriod;
                  const description = isYearly ? plan.yearlyDescription : plan.monthlyDescription;
                  return (
                    <button
                      type="button"
                      key={plan.id}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`text-left relative p-4 rounded-[var(--radius-stock)] border transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] ${
                        isSelected
                          ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] ring-1 ring-[var(--color-accent)]"
                          : "border-[var(--color-rule)] hover:border-[var(--color-muted)] bg-[var(--color-paper)]"
                      }`}
                    >
                      {plan.isPopular && (
                        <span className="hm-app-badge hm-app-badge--neutral self-start mb-2">
                          Rekomendasi
                        </span>
                      )}

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="font-semibold text-[var(--color-ink)] text-xs sm:text-sm">{plan.name}</h5>
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]"
                                : "border-[var(--color-rule-2)] bg-[var(--color-paper)]"
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                          </div>
                        </div>

                        <div className="mb-2">
                          <span className="hm-app-num text-lg sm:text-xl font-semibold text-[var(--color-ink)] tracking-tight">
                            {formatCurrency(price)}
                          </span>
                          <span className="text-[11px] text-[var(--color-muted)] font-medium ml-0.5">{period}</span>
                        </div>

                        <p className="text-[11px] text-[var(--color-muted)] mb-3 leading-snug">{description}</p>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-[var(--color-rule)] text-[11px] text-[var(--color-ink-2)]">
                        {plan.features.slice(0, 3).map((feat, i) => (
                          <div key={i} className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3 h-3 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                            <span className="truncate">{feat}</span>
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ringkasan Biaya */}
            <div className="hm-app-well border border-[var(--color-rule)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[var(--color-muted)] block">Total Tagihan Pembayaran:</span>
                <div className="flex items-baseline gap-2">
                  <span className="hm-app-num text-2xl font-semibold text-[var(--color-ink)]">
                    {formatCurrency(currentPrice)}
                  </span>
                  <span className="text-xs text-[var(--color-muted)] font-medium">/ {currentDurationLabel} Akses</span>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-1 text-xs text-[var(--color-muted)]">
                <div className="flex items-center gap-1.5 text-[var(--color-ink)] font-medium">
                  <ShieldCheck className="w-4 h-4 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                  <span>Terverifikasi SparkPay Snap.js</span>
                </div>
                <span className="text-[11px]">
                  Demo 7 Hari: {FREE_TRIAL_OR_DEMO_QUOTA.maxWorkspaces} workspace &amp; {FREE_TRIAL_OR_DEMO_QUOTA.maxStores} toko ({FREE_TRIAL_OR_DEMO_QUOTA.quotaCode})
                </span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 bg-[var(--color-paper-2)] border-t border-[var(--color-rule)] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={handleEnterWithoutPay}
              className="text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] py-2 px-3 rounded-[var(--radius-input)] hover:bg-[var(--color-paper)] cursor-pointer w-full sm:w-auto text-center focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            >
              Lewati &amp; Langsung Masuk Dashboard
            </button>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleInitiatePayment}
                className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-5"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menghubungi SparkPay...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" aria-hidden="true" />
                    <span>Bayar Sekarang via SparkPay</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Snap.js Checkout Modal Popup (Step 2 .md) */}
      {checkoutData && (
        <SparkPayCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => {
            setIsCheckoutOpen(false);
            toast.info("Modal checkout ditutup oleh user.");
          }}
          data={checkoutData}
          environment="sandbox"
          onSuccess={handlePaymentSuccess}
          onPending={(res) => toast.info(`Pembayaran PENDING (${res.method}). Silakan transfer.`)}
          onError={(err) => toast.error(`Pembayaran GAGAL: ${err.message}`)}
        />
      )}
    </>
  );
}

