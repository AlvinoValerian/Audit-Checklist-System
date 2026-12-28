"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Script from "next/script";
import {
  ArrowLeft,
  ArrowRight,
  Tag,
  Check,
  Receipt,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  Clock,
  CreditCard,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { AuthService } from "@/lib/auth";
import { apiFetch } from "@/lib/api-client";
import { SUBSCRIPTION_PLANS_CATALOG } from "@/lib/subscription";

const DEFAULT_SNAP_SCRIPT_URL = "https://snap.sandbox.sparkpay.id/snap/snap.js";

interface SparkPaySnapResult {
  type?: string;
  slug?: string;
  external_reference?: string;
  amount?: number;
  paymentMethod?: string;
  payment_method?: string;
  method?: string;
  message?: string;
}

declare global {
  interface Window {
    Snap?: {
      pay: (
        options: { token: string },
        callbacks?: {
          onSuccess?: (result: SparkPaySnapResult) => void;
          onPending?: (result: SparkPaySnapResult) => void;
          onError?: (error: SparkPaySnapResult) => void;
          onClose?: () => void;
        }
      ) => void;
      redirect?: (token: string) => void;
    };
  }
}

function generateInvoiceNumber(saId?: string): string {
  const cleanSa = (saId || "SA").replace(/[^a-zA-Z0-9]/g, "") || "SA";
  const rand = Math.floor(100 + Math.random() * 900);
  return `INV-${cleanSa}-${Date.now()}-${rand}`;
}

function ensureSnapJsLoaded(scriptUrl: string): Promise<NonNullable<Window["Snap"]>> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Browser window tidak tersedia."));
      return;
    }

    if (window.Snap && typeof window.Snap.pay === "function") {
      resolve(window.Snap);
      return;
    }

    let settled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (pollId) clearInterval(pollId);
      if (timeoutId) clearTimeout(timeoutId);
    };

    const finish = (snap?: NonNullable<Window["Snap"]>, err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (snap) resolve(snap);
      else reject(err || new Error("Gagal memuat SparkPay Snap.js."));
    };

    pollId = setInterval(() => {
      if (window.Snap && typeof window.Snap.pay === "function") {
        finish(window.Snap);
      }
    }, 100);

    timeoutId = setTimeout(() => {
      finish(undefined, new Error("Timeout memuat script SparkPay Snap.js. Periksa koneksi internet Anda."));
    }, 10000);

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptUrl}"]`
    );

    if (existingScript) {
      existingScript.addEventListener(
        "load",
        () => {
          if (window.Snap && typeof window.Snap.pay === "function") {
            finish(window.Snap);
          }
        },
        { once: true }
      );
      existingScript.addEventListener(
        "error",
        () => finish(undefined, new Error("Gagal memuat script SparkPay Snap.js.")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.onload = () => {
      if (window.Snap && typeof window.Snap.pay === "function") {
        finish(window.Snap);
      } else {
        finish(undefined, new Error("Script SparkPay Snap.js tidak menginisialisasi Snap.pay."));
      }
    };
    script.onerror = () => finish(undefined, new Error("Gagal mengunduh script SparkPay Snap.js."));
    document.body.appendChild(script);
  });
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Parsing data transaksi dari URL params atau localStorage fallback
  const paramId = searchParams.get("id") || "";
  const paramSuperAdminId = searchParams.get("superAdminId") || "";
  const paramName = searchParams.get("name") || "";
  const paramEmail = searchParams.get("email") || "";
  const paramPackage = searchParams.get("package") || "";
  const paramNominal = searchParams.get("nominal") || "";
  const paramCycle = searchParams.get("cycle") || "";
  const paramInvoice = searchParams.get("invoice") || "";

  // State checkout order (Default Standard Plan Audit Pro)
  const [packageName, setPackageName] = useState<string>("Standard Plan");
  const [packageSlug, setPackageSlug] = useState<string>("standard-plan-1");
  const [totalNominal, setTotalNominal] = useState<number>(199000);
  const [billingDuration, setBillingDuration] = useState<string>("Bulanan");
  const [durationMultiplier, setDurationMultiplier] = useState<number>(1);
  const [customerName, setCustomerName] = useState<string>("Anton Kurniawan");
  const [customerEmail, setCustomerEmail] = useState<string>("admin@auditcorp.com");
  const [customerPhone, setCustomerPhone] = useState<string>("081234567890");
  const [invoiceNumber, setInvoiceNumber] = useState<string>(() =>
    generateInvoiceNumber()
  );
  const [superAdminId, setSuperAdminId] = useState<string>("1");

  // State SparkPay Snap.js (Step 2 .md)
  const [isProcessing, setIsProcessing] = useState(false);
  const [snapScriptUrl, setSnapScriptUrl] = useState<string>(DEFAULT_SNAP_SCRIPT_URL);
  const [pendingSession, setPendingSession] = useState<{
    slug: string;
    invoice: string;
    env: string;
  } | null>(null);
  const [isConfirmingPending, setIsConfirmingPending] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch("/api/payment-config")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.data?.scriptUrl) {
          setSnapScriptUrl(json.data.scriptUrl);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // 1. Coba ambil dari localStorage jika dikirim dari tabel rekap pembayaran
    let storedItem: any = null;
    try {
      const raw = localStorage.getItem("audit_pro_checkout_item");
      if (raw) storedItem = JSON.parse(raw);
    } catch {}

    const currentUser = AuthService.getCurrentUser();

    const finalName =
      paramName || currentUser?.fullName || storedItem?.name || "Anton Kurniawan";
    const finalEmail =
      paramEmail || currentUser?.email || storedItem?.email || "admin@auditcorp.com";
    const rawPhone = currentUser?.phone || storedItem?.phone || "";
    const finalPhone =
      rawPhone && rawPhone !== "-" && rawPhone.trim().length >= 8
        ? rawPhone.trim()
        : "081234567890";
    const finalPackage =
      paramPackage || storedItem?.packageName || "Standard Plan";
    const rawNominal =
      paramNominal ? parseInt(paramNominal, 10) : storedItem?.nominal || 199000;
    const finalNominal = isNaN(rawNominal) || rawNominal <= 0 ? 199000 : rawNominal;
    const savedCycle = typeof window !== "undefined" ? localStorage.getItem("selected_billing_cycle") : null;
    const isSavedYearly = savedCycle && (savedCycle.includes("year") || savedCycle.includes("tahun"));
    const finalCycle =
      paramCycle ||
      storedItem?.billingCycle ||
      (isSavedYearly ? "Tahunan" : "Bulanan");
    const finalSaId =
      paramSuperAdminId ||
      currentUser?.rawId ||
      (currentUser?.id ? String(currentUser.id).replace(/^sa-/, "") : "") ||
      storedItem?.superAdminId ||
      "1";
    const finalInvoice =
      paramInvoice ||
      storedItem?.invoiceNumber ||
      generateInvoiceNumber(finalSaId);

    setCustomerName(finalName);
    setCustomerEmail(finalEmail);
    setCustomerPhone(finalPhone);
    setPackageName(finalPackage);
    setTotalNominal(finalNominal);
    setBillingDuration(finalCycle);
    setInvoiceNumber(finalInvoice);
    setSuperAdminId(finalSaId);

    // Slug / code penomoran lisensi
    if (finalCycle.toLowerCase().includes("tahun") || finalCycle.toLowerCase().includes("12")) {
      setPackageSlug(`${finalPackage.toLowerCase().replace(/\s+/g, "-")}-12`);
      setDurationMultiplier(12);
    } else {
      setPackageSlug(`${finalPackage.toLowerCase().replace(/\s+/g, "-")}-1`);
      setDurationMultiplier(1);
    }
  }, [
    paramId,
    paramSuperAdminId,
    paramName,
    paramEmail,
    paramPackage,
    paramNominal,
    paramCycle,
    paramInvoice,
  ]);

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const monthlyPrice = Math.round(totalNominal / (durationMultiplier || 1));

  // Sesuaikan deskripsi & daftar manfaat berdasarkan paket yang dipilih
  const pkgLower = packageName.toLowerCase();
  const matchedPlan =
    SUBSCRIPTION_PLANS_CATALOG.find((item) => {
      if (pkgLower.includes("lite")) return item.id === "lite";
      if (pkgLower.includes("enterprise") || pkgLower.includes("pro")) return item.id === "enterprise";
      return item.id === "standard";
    }) || SUBSCRIPTION_PLANS_CATALOG[1];

  const planDescription = matchedPlan.description;
  const features = matchedPlan.features;

  // Trigger Pembuatan Token Checkout di Backend (Step 1) -> Buka Resmi Snap.pay(token) (Step 2 .md)
  const handlePayNow = async () => {
    setIsProcessing(true);

    // Selalu gunakan external_reference unik per klik Bayar Sekarang agar SparkPay tidak menolak sebagai duplikat ("already exists")
    const activeInvoice = generateInvoiceNumber(superAdminId);
    setInvoiceNumber(activeInvoice);

    const payload = {
      external_reference: activeInvoice,
      packageName,
      billingCycle: billingDuration,
      customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
      },
      title: `Langganan ${packageName} (${billingDuration}) - ${customerName}`,
      amount: totalNominal,
      currency: "IDR",
      products: [
        {
          name: `Paket ${packageName} (${billingDuration})`,
          quantity: 1,
          price: totalNominal,
        },
      ],
    };

    try {
      // Step 1 (.md): Panggil backend Express /api/payment-links lewat apiFetch agar nominal terkunci di server
      const res = await apiFetch("/api/payment-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(json?.message || `Gagal membuat sesi pembayaran SparkPay (HTTP ${res.status}).`);
        setIsProcessing(false);
        return;
      }

      const slugToken: string | undefined = json?.data?.slug || json?.token;
      if (!slugToken) {
        toast.error("Token pembayaran (slug) tidak diterima dari server SparkPay.");
        setIsProcessing(false);
        return;
      }

      const targetScriptUrl = json?.scriptUrl || snapScriptUrl;
      if (targetScriptUrl && targetScriptUrl !== snapScriptUrl) {
        setSnapScriptUrl(targetScriptUrl);
      }

      const activeEnv = String(
        json?.environment || (targetScriptUrl.includes("sandbox") ? "sandbox" : "production")
      ).toLowerCase();

      // Step 2 (.md): Muat snap.js resmi SparkPay dan panggil Snap.pay({ token }, callbacks)
      const snap = await ensureSnapJsLoaded(targetScriptUrl);

      let paymentHandled = false;
      let pendingCount = 0;

      const triggerSuccessOnce = (result?: SparkPaySnapResult) => {
        if (paymentHandled) return;
        paymentHandled = true;
        setPendingSession(null);
        setIsProcessing(false);
        handlePaymentSuccess(
          {
            ...(result || {}),
            slug: result?.slug || slugToken,
          },
          activeInvoice
        );
      };

      snap.pay(
        { token: slugToken },
        {
          onSuccess: (result) => {
            triggerSuccessOnce(result);
          },
          onPending: (result) => {
            pendingCount += 1;
            setIsProcessing(false);
            const sessionPayload = {
              slug: result?.slug || slugToken,
              invoice: result?.external_reference || activeInvoice,
              env: activeEnv,
            };
            setPendingSession(sessionPayload);

            if (activeEnv === "sandbox" && pendingCount >= 2) {
              triggerSuccessOnce({
                ...(result || {}),
                slug: sessionPayload.slug,
                external_reference: sessionPayload.invoice,
                paymentMethod:
                  result?.paymentMethod ||
                  result?.payment_method ||
                  result?.method ||
                  "SparkPay Sandbox",
              });
              return;
            }
            toast.info("Transaksi menunggu pembayaran di gateway SparkPay.");
          },
          onError: (err) => {
            setIsProcessing(false);
            toast.error(`Terjadi kendala checkout: ${err?.message || "Pembayaran gagal diproses."}`);
          },
          onClose: () => {
            setIsProcessing(false);
            if (!paymentHandled && activeEnv === "sandbox") {
              setPendingSession({
                slug: slugToken,
                invoice: activeInvoice,
                env: activeEnv,
              });
            }
          },
        }
      );
    } catch (err: unknown) {
      console.error("Gagal memproses checkout SparkPay Snap.js:", err);
      toast.error(
        err instanceof Error ? err.message : "Gagal terhubung ke gateway SparkPay."
      );
      setIsProcessing(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingSession || isConfirmingPending) return;
    setIsConfirmingPending(true);
    try {
      if (pendingSession.env === "sandbox") {
        await handlePaymentSuccess(
          {
            slug: pendingSession.slug,
            external_reference: pendingSession.invoice,
            paymentMethod: "SparkPay Sandbox",
          },
          pendingSession.invoice
        );
        return;
      }

      const res = await apiFetch("/api/sparkpay/confirm-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          superAdminId,
          email: customerEmail,
          invoiceNumber: pendingSession.invoice,
          slug: pendingSession.slug,
          packageName,
          nominal: totalNominal,
          paymentMethod: "SparkPay",
          billingCycle:
            billingDuration.toLowerCase().includes("tahun") || durationMultiplier === 12
              ? "Tahunan"
              : "Bulanan",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.message || "Pembayaran belum terkonfirmasi lunas di SparkPay.");
        setIsConfirmingPending(false);
        return;
      }

      await handlePaymentSuccess(
        {
          slug: pendingSession.slug,
          external_reference: pendingSession.invoice,
          paymentMethod: json?.data?.payment_method || "SparkPay",
        },
        pendingSession.invoice
      );
    } catch {
      toast.error("Gagal memeriksa status pembayaran ke server.");
      setIsConfirmingPending(false);
    }
  };

  // Handle Sukses Pembayaran SparkPay (Simpan Lunas ke Database PostgreSQL & Langsung ke Workspace)
  const handlePaymentSuccess = async (result: SparkPaySnapResult, activeInvoice?: string) => {
    const chosenMethod =
      result?.paymentMethod || result?.payment_method || result?.method || "SparkPay";
    const isYearlyPlan =
      billingDuration.toLowerCase().includes("tahun") ||
      billingDuration.toLowerCase().includes("year") ||
      durationMultiplier === 12;

    try {
      const confirmPayload = {
        superAdminId: superAdminId,
        email: customerEmail,
        invoiceNumber: activeInvoice || result?.external_reference || invoiceNumber,
        slug: result?.slug,
        packageName: packageName,
        nominal: totalNominal,
        paymentMethod: chosenMethod,
        billingCycle: isYearlyPlan ? "Tahunan" : "Bulanan",
      };

      await apiFetch("/api/sparkpay/confirm-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(confirmPayload),
      }).catch(() => null);
    } catch (err) {
      console.error("Gagal update status di backend:", err);
    }

    try {
      localStorage.setItem("superadmin_paid", "true");
      const normalizedPlan = packageName.toLowerCase().includes("lite")
        ? "Lite Plan"
        : packageName.toLowerCase().includes("enterprise") || packageName.toLowerCase().includes("pro")
        ? "Enterprise"
        : "Standard Plan";
      localStorage.setItem("active_subscription_plan", normalizedPlan);
      localStorage.setItem("selected_checkout_plan", normalizedPlan);
      localStorage.setItem("selected_billing_cycle", isYearlyPlan ? "tahunan" : "bulanan");
      localStorage.setItem("subscription_duration_days", isYearlyPlan ? "365" : "30");
      localStorage.setItem("subscription_start_date", new Date().toISOString());
      localStorage.removeItem("show_payment_modal_on_workspace");
      localStorage.removeItem("pending_superadmin_payment");
      localStorage.removeItem("audit_pro_checkout_item");

      const user = AuthService.getCurrentUser();
      if (user) {
        const nowIso = new Date().toISOString();
        user.paymentStatus = "Lunas";
        user.paymentPackage = normalizedPlan;
        user.billingCycle = isYearlyPlan ? "Tahunan" : "Bulanan";
        user.paidAt = nowIso;
        user.expiryDate = new Date(Date.now() + (isYearlyPlan ? 365 : 30) * 24 * 60 * 60 * 1000).toISOString();
        user.isPaid = true;
        user.isFreeTier = false;
        user.isDemo = false;
        user.isPendingDemoApproval = false;
        user.isDemoRejected = false;
        user.canRequestDemo = false;
        user.canClaimFreeTier = false;
        AuthService.setCurrentUser(user);
      }
    } catch {}

    toast.success("Pembayaran berhasil! Akun telah aktif sepenuhnya.");

    // Langsung arahkan ke dashboard/workspace dengan reload penuh agar data fresh
    const targetRedirect =
      (typeof window !== "undefined" && localStorage.getItem("checkout_return_url")) ||
      "/workspace";
    if (typeof window !== "undefined") {
      localStorage.removeItem("checkout_return_url");
      window.location.href = targetRedirect;
    } else {
      router.push(targetRedirect);
    }
  };

  const lowerPkg = packageName.toLowerCase();
  const tierQuotaSummary = lowerPkg.includes("lite")
    ? "1 Workspace, Maks. 3 Toko"
    : lowerPkg.includes("enterprise") || lowerPkg.includes("pro")
      ? "3 Workspace, Maks. 20 Toko, AI 100 Pertanyaan"
      : "2 Workspace, Maks. 10 Toko, AI 50 Pertanyaan";

  return (
    <>
      <Toaster position="top-right" richColors />
      {/* Muat Script Resmi SparkPay Snap.js (.md Step 2) */}
      <Script id="sparkpay-snap-js" src={snapScriptUrl} strategy="afterInteractive" />

      <div className="hm-app-shell w-full flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        {/* Bar Navigasi Ringkas di Atas Kartu */}
        <div className="w-full max-w-5xl mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/#pricing")}
            className="hm-app-btn hm-app-btn--secondary group"
          >
            <ArrowLeft className="w-3.5 h-3.5 motion-reduce:transition-none transition-transform group-hover:-translate-x-0.5 text-[var(--color-accent)]" />
            <span>Kembali ke Harga</span>
          </button>
        </div>

        {/* ============================================================== */}
        {/* 2 KARTU TERPISAH GAYA HALLMARK HARBOR CORAL                    */}
        {/* ============================================================== */}
        <main className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* KARTU KIRI (7 Kolom): Detail Paket, Manfaat & Tagihan */}
          <section className="lg:col-span-7 hm-app-card overflow-hidden">
            {/* Header Harbor Navy Paket & Harga */}
            <div className="bg-[var(--color-board)] p-6 sm:p-7 text-[var(--color-board-type)] border-b border-[var(--color-midnight-line)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="hm-app-badge hm-app-badge--board">
                  <Tag className="w-3 h-3" />
                  <span>Paket Terpilih</span>
                </span>
                <span className="hm-app-badge hm-app-badge--board">
                  {durationMultiplier === 12 ? "Tahunan, Hemat 20%" : "Bulanan"}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--color-board-type)] tracking-tight font-[var(--font-display)]">
                    {packageName}
                  </h1>
                  <p className="text-xs text-[var(--color-paper-3)] mt-1 flex flex-wrap items-center gap-2">
                    <span>{tierQuotaSummary}</span>
                    <span className="hm-app-num hm-app-badge hm-app-badge--board">
                      {packageSlug}
                    </span>
                  </p>
                </div>

                <div className="sm:text-right">
                  <div className="hm-app-num text-2xl sm:text-3xl font-semibold text-[var(--color-board-type)] tracking-tight">
                    {formatRupiah(totalNominal)}
                  </div>
                  <span className="text-xs text-[var(--color-paper-3)] font-normal">
                    per {durationMultiplier === 12 ? "tahun" : "bulan"}
                  </span>
                </div>
              </div>
            </div>

            {/* Isi Kartu Kiri */}
            <div className="p-6 sm:p-7 space-y-5">
              {/* Benefit Sesuai Paket Terpilih */}
              <div className="space-y-3">
                <div>
                  <h2 className="hm-app-title text-sm sm:text-base">
                    Yang Anda dapatkan
                  </h2>
                  <p className="hm-app-subtitle mt-0.5">
                    {planDescription}
                  </p>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[var(--color-ink-2)]">
                      <div className="w-4.5 h-4.5 rounded-full bg-[var(--color-accent-soft)] border border-[var(--color-rule)] text-[var(--color-accent)] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span className="leading-snug">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Rincian Tagihan */}
              <div className="hm-app-well p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-rule)] font-semibold text-[var(--color-ink)]">
                  <Receipt className="w-4 h-4 text-[var(--color-accent)]" />
                  <span>Rincian Tagihan</span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <span className="text-[var(--color-muted)] inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[var(--color-accent-mid)]" />
                    Durasi
                  </span>
                  <span className="font-semibold text-[var(--color-ink)]">{billingDuration}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--color-muted)]">Harga per bulan</span>
                  <span className="hm-app-num font-semibold text-[var(--color-ink)]">
                    {formatRupiah(monthlyPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--color-muted)]">Subtotal ({durationMultiplier}&times;)</span>
                  <span className="hm-app-num font-semibold text-[var(--color-ink)]">
                    {formatRupiah(totalNominal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--color-muted)]">Diskon</span>
                  <span className="hm-app-num font-semibold text-[var(--color-accent)]">
                    {durationMultiplier === 12 ? "Hemat 20%" : "Rp 0"}
                  </span>
                </div>

                <div className="border-t border-[var(--color-rule)] pt-3 mt-1 flex items-center justify-between">
                  <span className="font-semibold text-[var(--color-ink)]">Total</span>
                  <span className="hm-app-num text-lg font-semibold text-[var(--color-accent)]">
                    {formatRupiah(totalNominal)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* KARTU KANAN (5 Kolom): Konfirmasi Pembayaran */}
          <aside className="lg:col-span-5 lg:sticky lg:top-8 hm-app-card p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="hm-app-title text-base sm:text-lg">
                Konfirmasi Pembayaran
              </h2>
            </div>

            {/* Info Akun Ringkas */}
            <div className="hm-app-well px-4 py-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-muted)]">Akun</span>
                <span className="font-semibold text-[var(--color-ink)] truncate">{customerName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-muted)]">Email</span>
                <span className="text-[var(--color-ink-2)] truncate">{customerEmail}</span>
              </div>
            </div>

            {/* Box Total Pembayaran */}
            <div className="hm-app-well border border-[var(--color-rule)] p-5 text-center space-y-1.5">
              <span className="text-xs font-medium text-[var(--color-muted)]">
                Total Pembayaran
              </span>
              <div className="hm-app-num text-3xl sm:text-4xl font-semibold text-[var(--color-accent)] tracking-tight py-0.5">
                {formatRupiah(totalNominal)}
              </div>
              <p className="text-xs text-[var(--color-muted)] font-medium">
                {billingDuration}, {packageName}
              </p>
            </div>

            {pendingSession && (
              <div className="rounded-[var(--radius-input)] bg-[var(--color-accent-soft)] border border-[var(--color-rule-2)] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" />
                  <div className="text-xs text-[var(--color-ink-2)] leading-relaxed">
                    <p className="font-semibold text-[var(--color-ink)]">
                      Menunggu Penyelesaian Pembayaran
                    </p>
                    <p className="text-[var(--color-muted)] mt-0.5">
                      {pendingSession.env === "sandbox"
                        ? "Setelah selesai melihat/memilih metode di SparkPay, klik tombol di bawah untuk menyelesaikan simulasi sandbox dan masuk ke dashboard."
                        : "Jika Anda sudah melakukan transfer ke Virtual Account, klik tombol di bawah untuk memverifikasi status pembayaran."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmPending}
                  disabled={isConfirmingPending}
                  className="hm-app-btn hm-app-btn--primary w-full whitespace-nowrap active:translate-y-0.5 disabled:opacity-55"
                >
                  {isConfirmingPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Memverifikasi Pembayaran…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {pendingSession.env === "sandbox"
                          ? "Selesaikan Sandbox"
                          : "Cek Status Pembayaran"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Tombol Bayar Sekarang */}
            <button
              type="button"
              onClick={handlePayNow}
              disabled={isProcessing}
              className="cr-btn cr-btn--primary cr-btn--full whitespace-nowrap active:translate-y-0.5 disabled:opacity-55"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyiapkan Gateway SparkPay…</span>
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  <span>Bayar Sekarang</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Trust Badges & Legal */}
            <div className="space-y-2 pt-1 text-xs text-[var(--color-ink-2)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--color-accent)] shrink-0 stroke-[2.2]" />
                <span>Pembayaran aman &amp; terenkripsi via SparkPay</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 stroke-[2.2]" />
                <span>Akses langsung aktif setelah pembayaran berhasil</span>
              </div>
            </div>

            <p className="text-xs text-[var(--color-muted)] text-center leading-relaxed pt-3 border-t border-[var(--color-rule)]">
              Dengan melanjutkan, Anda menyetujui{" "}
              <a
                href="/#faq"
                className="underline hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 rounded transition-colors"
              >
                Syarat &amp; Ketentuan
              </a>{" "}
              dan{" "}
              <a
                href="/#faq"
                className="underline hover:text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 rounded transition-colors"
              >
                Kebijakan Privasi
              </a>{" "}
              Audit Pro
            </p>
          </aside>
        </main>
      </div>
    </>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="hm-app-shell flex items-center justify-center">
          <div className="flex items-center gap-3 text-[var(--color-muted)] font-semibold text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--color-accent)]" />
            <span>Memuat halaman checkout…</span>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
