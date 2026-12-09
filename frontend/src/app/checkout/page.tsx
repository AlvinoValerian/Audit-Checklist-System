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
    ? "1 Workspace • Maks. 3 Toko"
    : lowerPkg.includes("enterprise") || lowerPkg.includes("pro")
      ? "3 Workspace • Maks. 20 Toko • AI 100 Pertanyaan"
      : "2 Workspace • Maks. 10 Toko • AI 50 Pertanyaan";

  return (
    <>
      <Toaster position="top-right" richColors />
      {/* Muat Script Resmi SparkPay Snap.js (.md Step 2) */}
      <Script id="sparkpay-snap-js" src={snapScriptUrl} strategy="afterInteractive" />

      <div className="min-h-screen w-full bg-gradient-to-br from-[#eaf3fb] via-[#f6fafe] to-[#dfeefb] text-slate-800 font-sans flex flex-col items-center justify-center px-4 py-8 sm:py-12 relative overflow-hidden">
        {/* Soft Blue Ambient Backdrop */}
        <div className="absolute -top-28 right-1/4 w-96 h-96 rounded-full bg-sky-300/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-28 left-1/4 w-96 h-96 rounded-full bg-[#26455E]/10 blur-3xl pointer-events-none" />

        {/* Bar Navigasi Ringkas di Atas Kartu */}
        <div className="relative z-10 w-full max-w-5xl mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") {
                if (document.referrer.includes("/register")) {
                  router.push("/#pricing");
                  return;
                }
                if (window.history.length > 1) {
                  router.back();
                  return;
                }
              }
              router.push("/langganan");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-xs border border-sky-100 text-xs font-semibold text-slate-600 hover:text-[#26455E] shadow-2xs transition-all group cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 text-[#0284c7]" />
            <span>Kembali ke Harga</span>
          </button>
        </div>

        {/* ============================================================== */}
        {/* 2 KARTU TERPISAH DENGAN GAYA BIRU TERPUSAT                     */}
        {/* ============================================================== */}
        <main className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* KARTU KIRI (7 Kolom): Detail Paket, Manfaat & Tagihan */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-sky-100/90 shadow-[0_24px_60px_-15px_rgba(38,69,94,0.16)] overflow-hidden">
            {/* Header Biru Paket & Harga */}
            <div className="relative bg-gradient-to-r from-[#26455E] via-[#1f567f] to-[#0284c7] p-6 sm:p-7 text-white overflow-hidden">
              <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff0e_1px,transparent_1px),linear-gradient(to_bottom,#ffffff0e_1px,transparent_1px)] bg-[size:26px_26px] opacity-40 pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold tracking-wider uppercase text-sky-100">
                  <Tag className="w-3 h-3" />
                  <span>Paket Terpilih</span>
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-white">
                  {durationMultiplier === 12 ? "Tahunan · Hemat 20%" : "Bulanan"}
                </span>
              </div>

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {packageName}
                  </h1>
                  <p className="text-xs text-sky-100/85 mt-1">
                    {tierQuotaSummary} · <span className="font-mono">{packageSlug}</span>
                  </p>
                </div>

                <div className="sm:text-right">
                  <div className="text-2xl sm:text-3xl font-black text-white tracking-tight tabular-nums">
                    {formatRupiah(totalNominal)}
                  </div>
                  <span className="text-[11px] text-sky-100/80 font-medium">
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
                  <h2 className="text-sm font-bold text-slate-900">
                    Yang Anda dapatkan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {planDescription}
                  </p>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                      <div className="w-4.5 h-4.5 rounded-full bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span className="leading-snug">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Rincian Tagihan */}
              <div className="rounded-2xl bg-slate-50/85 border border-slate-200/75 p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 pb-1.5 border-b border-slate-200/70 font-bold text-slate-900">
                  <Receipt className="w-4 h-4 text-[#26455E]" />
                  <span>Rincian Tagihan</span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#0284c7]" />
                    Durasi
                  </span>
                  <span className="font-semibold text-slate-800">{billingDuration}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Harga per bulan</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {formatRupiah(monthlyPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Subtotal ({durationMultiplier}&times;)</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {formatRupiah(totalNominal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Diskon</span>
                  <span className="font-semibold text-[#0284c7] tabular-nums">
                    {durationMultiplier === 12 ? "Hemat 20%" : "Rp 0"}
                  </span>
                </div>

                <div className="border-t border-slate-200/80 pt-3 mt-1 flex items-center justify-between">
                  <span className="font-bold text-slate-900">Total</span>
                  <span className="text-lg font-black text-[#26455E] tabular-nums">
                    {formatRupiah(totalNominal)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* KARTU KANAN (5 Kolom): Konfirmasi Pembayaran */}
          <div className="lg:col-span-5 lg:sticky lg:top-8 bg-white rounded-3xl border border-sky-100/90 shadow-[0_24px_60px_-15px_rgba(38,69,94,0.16)] p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Konfirmasi Pembayaran
              </h2>
            </div>

            {/* Info Akun Ringkas */}
            <div className="rounded-2xl bg-slate-50/85 border border-slate-200/75 px-4 py-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Akun</span>
                <span className="font-semibold text-slate-800 truncate">{customerName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Email</span>
                <span className="text-slate-600 truncate">{customerEmail}</span>
              </div>
            </div>

            {/* Box Total Pembayaran */}
            <div className="rounded-2xl bg-gradient-to-br from-[#eaf4fc] to-[#f4f9fe] border border-sky-100 p-5 text-center space-y-1">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                Total Pembayaran
              </span>
              <div className="text-3xl sm:text-4xl font-black text-[#26455E] tracking-tight py-0.5 tabular-nums">
                {formatRupiah(totalNominal)}
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {billingDuration} · {packageName}
              </p>
            </div>

            {pendingSession && (
              <div className="rounded-2xl bg-sky-50/85 border border-sky-200/80 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#0284c7] shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700 leading-relaxed">
                    <p className="font-bold text-[#26455E]">
                      Menunggu Penyelesaian Pembayaran
                    </p>
                    <p className="text-slate-600 mt-0.5">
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
                  className="w-full py-2.5 px-4 bg-[#26455E] hover:bg-[#1b3245] text-white font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isConfirmingPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Memverifikasi Pembayaran...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {pendingSession.env === "sandbox"
                          ? "Selesaikan Pembayaran (Sandbox) & Masuk Dashboard"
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
              className="w-full py-3.5 px-5 bg-gradient-to-r from-[#26455E] to-[#0284c7] hover:brightness-110 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-md shadow-[#26455E]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyiapkan Gateway SparkPay...</span>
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
            <div className="space-y-2 pt-1 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0284c7] shrink-0 stroke-[2.2]" />
                <span>Pembayaran aman &amp; terenkripsi via SparkPay</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0284c7] shrink-0 stroke-[2.2]" />
                <span>Akses langsung aktif setelah pembayaran berhasil</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-3 border-t border-slate-100">
              Dengan melanjutkan, Anda menyetujui{" "}
              <a href="#" className="underline hover:text-[#26455E] transition-colors">
                Syarat &amp; Ketentuan
              </a>{" "}
              dan{" "}
              <a href="#" className="underline hover:text-[#26455E] transition-colors">
                Kebijakan Privasi
              </a>{" "}
              Audit Pro
            </p>
          </div>
        </main>
      </div>
    </>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#eef5fb]">
          <div className="flex items-center gap-3 text-slate-500 font-semibold text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#0284c7]" />
            <span>Memuat halaman checkout...</span>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
