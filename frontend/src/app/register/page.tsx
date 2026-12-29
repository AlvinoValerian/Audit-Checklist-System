"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  User,
  Mail,
  Phone,
  Building2,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  FileText,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Sparkles,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { ApiAuthService } from "@/services/auth.service";
import { AuthUser } from "@/lib/auth";
import { PasswordStrength } from "@/components/ui/password-strength";
import Modal from "@/components/ui/Modal";
import DemoStatusAndRequestPanel from "@/components/subscription/DemoStatusAndRequestPanel";
import { buildCheckoutUrl, resolveSubscriptionPlan } from "@/lib/subscription";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [companyEmail, setCompanyEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const passwordSectionRef = useRef<HTMLDivElement | null>(null);
  const isPointerDownRef = useRef(false);
  const pendingCloseRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  // Tunda penutupan indikator password saat mouse/sentuhan sedang ditekan agar elemen di bawahnya (checkbox, tombol) tidak bergeser sebelum klik selesai
  useEffect(() => {
    const handlePointerDown = () => {
      isPointerDownRef.current = true;
    };

    const handlePointerRelease = () => {
      isPointerDownRef.current = false;
      if (pendingCloseRef.current) {
        pendingCloseRef.current = false;
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
        }
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          if (!passwordSectionRef.current?.contains(document.activeElement)) {
            setIsPasswordFocused(false);
          }
        }, 60);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointerup", handlePointerRelease, true);
    window.addEventListener("pointercancel", handlePointerRelease, true);
    window.addEventListener("blur", handlePointerRelease);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointerup", handlePointerRelease, true);
      window.removeEventListener("pointercancel", handlePointerRelease, true);
      window.removeEventListener("blur", handlePointerRelease);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const [isLoading, setIsLoading] = useState(false);
  const [legalModal, setLegalModal] = useState<"terms" | "privacy" | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<string>("");
  const [hasExplicitPlan, setHasExplicitPlan] = useState<boolean>(false);
  const [isYearlyBilling, setIsYearlyBilling] = useState<boolean>(false);
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [demoNotes, setDemoNotes] = useState<string>("");
  const [isSubmittingChoice, setIsSubmittingChoice] = useState<"demo" | "package" | null>(null);
  const [registeredUser, setRegisteredUser] = useState<AuthUser | null>(null);

  // Sinkronkan tombol Back browser antara Langkah 2 (Pilihan Aktivasi) dan Langkah 1 (Data Diri)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = (e: PopStateEvent) => {
      if (registeredUser) return;
      const stepState = (e.state as { registerStep?: number } | null)?.registerStep;
      setRegisterStep(stepState === 2 ? 2 : 1);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [registeredUser]);

  // Deteksi paket langganan dan siklus penagihan (Bulanan vs Tahunan) dari URL
  React.useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const planParam = params.get("plan");
        const billingParam = params.get("billing")?.toLowerCase();
        let isYear = false;
        if (billingParam) {
          isYear =
            billingParam === "yearly" ||
            billingParam === "annual" ||
            billingParam === "tahunan";
        }

        setIsYearlyBilling(isYear);

        if (planParam && ["lite", "standard", "pro", "enterprise"].includes(planParam.toLowerCase())) {
          const planNorm = planParam.toLowerCase() === "pro" ? "enterprise" : planParam.toLowerCase();
          setSelectedPlan(planNorm);
          setHasExplicitPlan(true);
          localStorage.setItem("selected_checkout_plan", planNorm);
          localStorage.setItem("selected_billing_cycle", isYear ? "yearly" : "monthly");
          localStorage.setItem("subscription_duration_days", isYear ? "365" : "30");
        } else {
          setSelectedPlan("");
          setHasExplicitPlan(false);
        }
      }
    } catch {}
  }, []);

  // 1. Handler Nama Lengkap: Hanya huruf dan spasi (angka & simbol langsung diblokir)
  const handleFullNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.replace(/[^a-zA-Z\s]/g, "");
    setFullName(sanitized);
  };

  // 2. Handler Nomor Telepon: Hanya angka (karakter lain langsung diblokir, maks 15 digit)
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.replace(/\D/g, "").slice(0, 15);
    setPhoneNumber(sanitized);
  };

  // 3. Handler Nama Perusahaan: Hanya huruf, angka, dan spasi (simbol diblokir)
  const handleCompanyNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.replace(/[^a-zA-Z0-9\s]/g, "");
    setCompanyName(sanitized);
  };

  // 4. Handler Password: Hanya huruf dan angka (simbol langsung diblokir)
  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.replace(/[^a-zA-Z0-9]/g, "");
    setPassword(sanitized);
  };

  // 5. Handler Konfirmasi Password: Hanya huruf dan angka
  const handleConfirmPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.replace(/[^a-zA-Z0-9]/g, "");
    setConfirmPassword(sanitized);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Validasi Nama Lengkap
    const cleanName = fullName.trim();
    if (!cleanName) {
      toast.error("Silakan masukkan Nama Lengkap Anda.");
      return;
    }
    if (!/^[a-zA-Z\s]+$/.test(cleanName)) {
      toast.error("Nama Lengkap hanya boleh berisi huruf dan spasi (tanpa angka dan simbol).");
      return;
    }

    // 2. Validasi Email Perusahaan
    const cleanEmail = companyEmail.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error("Silakan masukkan Email Perusahaan.");
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail)) {
      toast.error(
        "Format email tidak valid. Pastikan menggunakan domain yang valid (contoh: nama@perusahaan.com atau nama@gmail.com)."
      );
      return;
    }

    // 3. Validasi Nomor Telepon
    if (!phoneNumber) {
      toast.error("Silakan masukkan Nomor Telepon.");
      return;
    }
    if (!/^\d+$/.test(phoneNumber)) {
      toast.error("Nomor Telepon hanya boleh berisi angka.");
      return;
    }
    if (phoneNumber.length < 10 || phoneNumber.length > 15) {
      toast.error("Nomor Telepon harus terdiri dari 10 hingga 15 digit angka.");
      return;
    }

    // 4. Validasi Nama Perusahaan
    const cleanCompany = companyName.trim();
    if (!cleanCompany) {
      toast.error("Silakan masukkan Nama Perusahaan.");
      return;
    }
    if (!/^[a-zA-Z0-9\s]+$/.test(cleanCompany)) {
      toast.error("Nama Perusahaan tidak boleh mengandung simbol.");
      return;
    }

    // 5. Validasi Kata Sandi
    if (!password) {
      toast.error("Silakan masukkan Kata Sandi.");
      return;
    }
    if (password.length < 8) {
      toast.error("Kata Sandi minimal 8 karakter.");
      return;
    }
    if (/[^a-zA-Z0-9]/.test(password)) {
      toast.error("Kata Sandi tidak boleh menggunakan simbol, hanya huruf dan angka.");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      toast.error("Kata Sandi harus memiliki minimal 1 huruf kapital (huruf besar).");
      return;
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      toast.error("Kata Sandi harus merupakan kombinasi huruf dan angka (keduanya wajib ada).");
      return;
    }

    // 6. Validasi Konfirmasi Sandi
    if (password !== confirmPassword) {
      toast.error("Konfirmasi Kata Sandi tidak cocok.");
      return;
    }

    // 7. Validasi Syarat & Ketentuan
    if (!agreeTerms) {
      toast.error(
        "Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi."
      );
      return;
    }

    // Jika user belum memilih paket lewat URL (?plan=), lanjut ke Step 2 dulu SEBELUM menyimpan akun ke DB
    if (!hasExplicitPlan || !selectedPlan) {
      setRegisterStep(2);
      if (typeof window !== "undefined") {
        window.history.pushState({ registerStep: 2 }, "", window.location.href);
      }
      return;
    }

    setIsLoading(true);

    try {
      const result = await ApiAuthService.register({
        fullName: cleanName,
        companyEmail: cleanEmail,
        phoneNumber,
        companyName: cleanCompany,
        password,
        plan: selectedPlan,
      });

      toast.success(
        result.message || "Pendaftaran berhasil! Akun Super Admin Anda siap digunakan."
      );

      const createdUser = result.data?.user;

      try {
        localStorage.removeItem("show_payment_modal_on_workspace");
        localStorage.removeItem("pending_superadmin_payment");
        localStorage.removeItem("superadmin_paid");
        localStorage.removeItem("active_subscription_plan");
        localStorage.removeItem("audit_pro_checkout_item");
        localStorage.setItem("checkout_return_url", "/workspace");
        if (cleanEmail) {
          localStorage.removeItem(`superadmin_paid_${cleanEmail}`);
        }
      } catch {}

      const pkg = resolveSubscriptionPlan(selectedPlan);
      try {
        localStorage.setItem("selected_checkout_plan", pkg.name);
        localStorage.setItem("selected_billing_cycle", isYearlyBilling ? "yearly" : "monthly");
        localStorage.setItem("subscription_duration_days", isYearlyBilling ? "365" : "30");
      } catch {}

      const checkoutUrl = buildCheckoutUrl({
        plan: pkg.name,
        isYearly: isYearlyBilling,
        rawId: createdUser?.rawId,
        superAdminId: createdUser?.id,
        email: cleanEmail,
        name: cleanName,
      });

      setTimeout(() => {
        window.location.href = checkoutUrl;
      }, 1000);
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mendaftar. Silakan coba lagi.";
      toast.error(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackToStep1 = () => {
    setRegisterStep(1);
    if (
      typeof window !== "undefined" &&
      (window.history.state as { registerStep?: number } | null)?.registerStep === 2
    ) {
      window.history.back();
    }
  };

  const resetLocalCheckoutMarkers = (cleanEmail: string) => {
    try {
      localStorage.removeItem("show_payment_modal_on_workspace");
      localStorage.removeItem("pending_superadmin_payment");
      localStorage.removeItem("superadmin_paid");
      localStorage.removeItem("active_subscription_plan");
      localStorage.removeItem("audit_pro_checkout_item");
      localStorage.removeItem("selected_checkout_plan");
      localStorage.setItem("checkout_return_url", "/workspace");
      if (cleanEmail) {
        localStorage.removeItem(`superadmin_paid_${cleanEmail}`);
      }
    } catch {}
  };

  const handleCompleteWithDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingChoice) return;

    const cleanName = fullName.trim();
    const cleanEmail = companyEmail.trim().toLowerCase();
    const cleanCompany = companyName.trim();
    setIsSubmittingChoice("demo");

    let createdUser: AuthUser | null = null;
    try {
      const regRes = await ApiAuthService.register({
        fullName: cleanName,
        companyEmail: cleanEmail,
        phoneNumber,
        companyName: cleanCompany,
        password,
        plan: "standard",
      });
      createdUser = regRes.data?.user || null;
      resetLocalCheckoutMarkers(cleanEmail);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mendaftarkan akun. Periksa data Anda.";
      toast.error(msg);
      setIsSubmittingChoice(null);
      setRegisterStep(1);
      return;
    }

    try {
      await ApiAuthService.requestDemo({ notes: demoNotes.trim() });
      toast.success(
        "Pendaftaran & pengajuan Demo 7 Hari berhasil dikirim! Menunggu persetujuan Divisi Teknis."
      );
      setTimeout(() => {
        window.location.href = "/langganan";
      }, 600);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Akun berhasil dibuat, namun pengajuan demo tidak memenuhi syarat.";
      toast.error(msg);
      if (createdUser) {
        setRegisteredUser({
          ...createdUser,
          canRequestDemo: false,
          demoEligibleReason: msg,
        });
      }
      setIsSubmittingChoice(null);
    }
  };

  const handleCompleteWithPricing = async () => {
    if (isSubmittingChoice) return;

    const cleanName = fullName.trim();
    const cleanEmail = companyEmail.trim().toLowerCase();
    const cleanCompany = companyName.trim();
    setIsSubmittingChoice("package");

    try {
      await ApiAuthService.register({
        fullName: cleanName,
        companyEmail: cleanEmail,
        phoneNumber,
        companyName: cleanCompany,
        password,
        plan: "standard",
      });
      resetLocalCheckoutMarkers(cleanEmail);
      toast.success("Akun berhasil dibuat! Mengarahkan ke pilihan paket harga...");
      setTimeout(() => {
        window.location.href = "/#pricing";
      }, 600);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mendaftarkan akun. Periksa data Anda.";
      toast.error(msg);
      setIsSubmittingChoice(null);
      setRegisterStep(1);
    }
  };

  return (
    <>
      <Toaster position="top-right" richColors />
      <div className="hm-auth-shell hm-auth-shell--locked">

      {/* Panel Kiri: Identitas Harbor Navy (#143343) */}
      <section className="hm-auth-board">
        <div className="hm-auth-board__top">
          <Link href="/" className="hm-auth-back">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Landing Page</span>
          </Link>
          <div className="hm-auth-brand">
            <div className="hm-auth-brand__mark">
              <Image
                src="/audit-pro-symbol-dark.svg"
                alt="Logo Audit Pro"
                width={32}
                height={32}
                unoptimized
                className="w-full h-full object-contain"
              />
            </div>
            <span className="hm-auth-brand__name">Audit Pro</span>
          </div>
        </div>

        <div className="hm-auth-copy">
          <h1>Standarisasi Operasional &amp; Audit Checklist</h1>
          <p>
            Instrumen pelaksanaan inspeksi berkala, dokumentasi bukti fisik, dan penilaian kepatuhan SOP gerai.
          </p>
        </div>

        <p className="hm-auth-foot">© 2026 Audit Pro</p>
      </section>

      {/* Panel Kanan: Kartu Cotton Stationery Kompak tanpa Scroll */}
      <main className="hm-auth-canvas hm-auth-canvas--compact">
        <div className="cr-stock hm-auth-card hm-auth-card--compact">
          {registeredUser ? (
            <div className="space-y-4">
              <div className="hm-auth-head">
                <h2>Pilih Aktivasi Akun Anda</h2>
                <p>
                  Langkah lanjutan aktivasi: ajukan Demo 7 Hari untuk uji coba atau langsung pilih paket langganan berbayar.
                </p>
              </div>

              <DemoStatusAndRequestPanel
                user={registeredUser}
                compact={true}
                onUserUpdated={(updated) => setRegisteredUser(updated)}
                onChoosePaidPlan={() => {
                  window.location.href = "/#pricing";
                }}
              />
            </div>
          ) : registerStep === 2 ? (
            <div className="space-y-4">
              <div className="hm-auth-head">
                <button
                  type="button"
                  disabled={Boolean(isSubmittingChoice)}
                  onClick={handleBackToStep1}
                  className="hm-auth-step-back"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kembali Edit Data Diri</span>
                </button>
                <h2>Pilih Aktivasi Akun Anda (2/2)</h2>
                <p>
                  Akun untuk <strong>{companyName}</strong> ({companyEmail}) baru akan disimpan setelah Anda memilih opsi di bawah.
                </p>
              </div>

              {/* Opsi 1: Ajukan Demo 7 Hari */}
              <form onSubmit={handleCompleteWithDemo} className="hm-auth-option space-y-3">
                <div>
                  <h3 className="text-base font-semibold">
                    Daftar &amp; Ajukan Demo 7 Hari (Gratis)
                  </h3>
                  <p className="text-xs cr-muted mt-1 leading-relaxed">
                    Khusus akun baru: kuota Demo 7 Hari adalah <strong>1 Workspace &amp; 1 Toko Aktif (1/1)</strong> setelah disetujui Divisi Teknis.
                  </p>
                </div>

                <div>
                  <label htmlFor="demoNotesStep2" className="hm-field-label">
                    Alasan / Catatan Uji Coba{" "}
                    <span className="font-normal cr-meta">(Opsional)</span>
                  </label>
                  <textarea
                    id="demoNotesStep2"
                    rows={2}
                    maxLength={300}
                    value={demoNotes}
                    onChange={(e) => setDemoNotes(e.target.value)}
                    placeholder="Contoh: Ingin menguji fitur checklist audit & validasi GPS toko..."
                    className="hm-textarea-control"
                  />
                </div>

                <button
                  type="submit"
                  disabled={Boolean(isSubmittingChoice)}
                  className="cr-btn cr-btn--primary cr-btn--full whitespace-nowrap"
                >
                  {isSubmittingChoice === "demo" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Mengirim…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Ajukan Demo 7 Hari</span>
                    </>
                  )}
                </button>
              </form>

              {/* Opsi 2: Langsung Beli Paket di Landing Page */}
              <div className="hm-auth-option space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Langsung Beli Paket Berbayar</h3>
                  <ul className="mt-1.5 space-y-1 text-xs cr-muted">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
                      <span>Pilihan Lite (1/3), Standard (2/10), atau Enterprise (3/20)</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={Boolean(isSubmittingChoice)}
                  onClick={handleCompleteWithPricing}
                  className="cr-btn cr-btn--full whitespace-nowrap"
                >
                  {isSubmittingChoice === "package" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Membuka…</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                      <span>Langsung Beli Paket</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="hm-auth-head">
                <h2>Daftar Akun Baru</h2>
                <p>
                  Lengkapi formulir untuk membuat akun Super Admin dan workspace perusahaan Anda.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="hm-field-group">
                {/* 1. Nama Lengkap */}
                <div>
                  <label htmlFor="fullName" className="hm-field-label">
                    Nama Lengkap <span className="text-[var(--color-error)]">*</span>
                  </label>
                  <div className="hm-field-control">
                    <span className="hm-field-icon" aria-hidden="true">
                      <User className="w-4 h-4" />
                    </span>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={handleFullNameChange}
                      placeholder="Hanya huruf (contoh: Budi Santoso)"
                      autoComplete="name"
                      required
                      aria-required="true"
                      suppressHydrationWarning
                      className="hm-field-input"
                    />
                  </div>
                </div>

                {/* 2. Email Perusahaan & Nomor Telepon */}
                <div className="hm-field-row-2">
                  <div>
                    <label htmlFor="companyEmail" className="hm-field-label">
                      Email Perusahaan <span className="text-[var(--color-error)]">*</span>
                    </label>
                    <div className="hm-field-control">
                      <span className="hm-field-icon" aria-hidden="true">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        id="companyEmail"
                        type="email"
                        value={companyEmail}
                        onChange={(e) => setCompanyEmail(e.target.value)}
                        placeholder="nama@perusahaan.com"
                        autoComplete="email"
                        required
                        aria-required="true"
                        suppressHydrationWarning
                        className="hm-field-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="phoneNumber" className="hm-field-label">
                      Nomor Telepon <span className="text-[var(--color-error)]">*</span>
                    </label>
                    <div className="hm-field-control">
                      <span className="hm-field-icon" aria-hidden="true">
                        <Phone className="w-4 h-4" />
                      </span>
                      <input
                        id="phoneNumber"
                        type="tel"
                        inputMode="numeric"
                        value={phoneNumber}
                        onChange={handlePhoneChange}
                        placeholder="0812xxxxxxxx"
                        autoComplete="tel"
                        required
                        aria-required="true"
                        suppressHydrationWarning
                        className="hm-field-input"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Nama Perusahaan */}
                <div>
                  <label htmlFor="companyName" className="hm-field-label">
                    Nama Perusahaan <span className="text-[var(--color-error)]">*</span>
                  </label>
                  <div className="hm-field-control">
                    <span className="hm-field-icon" aria-hidden="true">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <input
                      id="companyName"
                      type="text"
                      value={companyName}
                      onChange={handleCompanyNameChange}
                      placeholder="Huruf & angka tanpa simbol (PT Retail Jaya)"
                      autoComplete="organization"
                      required
                      aria-required="true"
                      suppressHydrationWarning
                      className="hm-field-input"
                    />
                  </div>
                </div>

                {/* 4. Kata Sandi & Konfirmasi Kata Sandi */}
                <div
                  ref={passwordSectionRef}
                  onFocus={() => {
                    pendingCloseRef.current = false;
                    if (closeTimerRef.current !== null) {
                      window.clearTimeout(closeTimerRef.current);
                      closeTimerRef.current = null;
                    }
                    setIsPasswordFocused(true);
                  }}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      if (isPointerDownRef.current) {
                        pendingCloseRef.current = true;
                      } else {
                        setIsPasswordFocused(false);
                      }
                    }
                  }}
                >
                  <div className="hm-field-row-2">
                    <div>
                      <label htmlFor="password" className="hm-field-label">
                        Kata Sandi <span className="text-[var(--color-error)]">*</span>
                      </label>
                      <div className="hm-field-control">
                        <span className="hm-field-icon" aria-hidden="true">
                          <Lock className="w-4 h-4" />
                        </span>
                        <input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={handlePasswordChange}
                          placeholder="Min. 8 (Huruf & Angka)"
                          autoComplete="new-password"
                          required
                          aria-required="true"
                          suppressHydrationWarning
                          className="hm-field-input"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                          suppressHydrationWarning
                          className="hm-field-eye"
                        >
                          {showPassword ? (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="confirmPassword" className="hm-field-label">
                        Konfirmasi Sandi <span className="text-[var(--color-error)]">*</span>
                      </label>
                      <div className="hm-field-control">
                        <span className="hm-field-icon" aria-hidden="true">
                          <Lock className="w-4 h-4" />
                        </span>
                        <input
                          id="confirmPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          value={confirmPassword}
                          onChange={handleConfirmPasswordChange}
                          placeholder="Ulangi sandi"
                          autoComplete="new-password"
                          required
                          aria-required="true"
                          suppressHydrationWarning
                          className="hm-field-input"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label={
                            showConfirmPassword
                              ? "Sembunyikan konfirmasi sandi"
                              : "Tampilkan konfirmasi sandi"
                          }
                          suppressHydrationWarning
                          className="hm-field-eye"
                        >
                          {showConfirmPassword ? (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Indikator Kekuatan & Syarat Kata Sandi Real-Time (tanpa animasi height/width) */}
                  <AnimatePresence initial={false}>
                    {isPasswordFocused && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="mt-3"
                      >
                        <PasswordStrength value={password} confirmValue={confirmPassword} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Checkbox Terms */}
                <div className="hm-checkbox-row pt-0.5">
                  <input
                    id="agreeTerms"
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    suppressHydrationWarning
                    className="hm-checkbox"
                  />
                  <span>
                    <label htmlFor="agreeTerms" className="cursor-pointer">
                      Saya menyetujui{" "}
                    </label>
                    <button
                      type="button"
                      suppressHydrationWarning
                      onClick={() => setLegalModal("terms")}
                      className="cr-inline-link cursor-pointer"
                    >
                      Syarat &amp; Ketentuan
                    </button>
                    <label htmlFor="agreeTerms" className="cursor-pointer">
                      {" "}serta{" "}
                    </label>
                    <button
                      type="button"
                      suppressHydrationWarning
                      onClick={() => setLegalModal("privacy")}
                      className="cr-inline-link cursor-pointer"
                    >
                      Kebijakan Privasi
                    </button>
                  </span>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  suppressHydrationWarning
                  className="cr-btn cr-btn--primary cr-btn--full mt-1"
                >
                  {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {hasExplicitPlan && selectedPlan ? "Daftar Sekarang" : "Lanjutkan"}
                  </span>
                </button>
              </form>

              <div className="hm-auth-footer-link">
                <span>Sudah memiliki akun? </span>
                <Link href="/login" className="cr-inline-link">
                  Masuk sekarang
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
      </div>

      {/* Modal Syarat & Ketentuan / Kebijakan Privasi */}
      <Modal
        isOpen={legalModal !== null}
        onClose={() => setLegalModal(null)}
        title={legalModal === "terms" ? "Syarat & Ketentuan" : "Kebijakan Privasi"}
        subtitle="Audit Pro: Standarisasi Operasional & Audit Checklist"
        icon={
          legalModal === "terms" ? (
            <FileText className="w-5 h-5 text-[var(--color-accent)]" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-[var(--color-accent)]" />
          )
        }
        maxWidth="max-w-lg"
      >
        {legalModal === "terms" ? (
          <div className="space-y-3 text-xs sm:text-sm text-[var(--color-ink-2)] leading-relaxed select-text">
            <p>
              Dengan mendaftarkan akun Super Admin pada <strong>Audit Pro</strong>, Anda menyetujui ketentuan penggunaan platform berikut:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Akun Super Admin bertanggung jawab penuh atas pengelolaan workspace, data gerai, template checklist SOP, dan hak akses pengguna (Admin, Auditor/Staff, Divisi Teknis).
              </li>
              <li>
                Seluruh data inspeksi, dokumentasi foto bukti, dan laporan audit digunakan khusus untuk keperluan operasional dan evaluasi kepatuhan internal perusahaan Anda.
              </li>
              <li>
                Pengguna wajib menjaga kerahasiaan kredensial login dan tidak membagikan akses akun kepada pihak yang tidak berwenang.
              </li>
            </ul>
          </div>
        ) : (
          <div className="space-y-3 text-xs sm:text-sm text-[var(--color-ink-2)] leading-relaxed select-text">
            <p>
              <strong>Audit Pro</strong> berkomitmen menjaga keamanan dan kerahasiaan data organisasi Anda:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Data identitas pendaftaran (nama, email perusahaan, nomor telepon, dan nama perusahaan) hanya digunakan untuk autentikasi dan administrasi workspace.
              </li>
              <li>
                Dokumentasi foto bukti inspeksi lapangan dan lokasi verifikasi dilindungi dengan enkripsi dan kontrol akses berbasis peran (role-based access control).
              </li>
              <li>
                Kami tidak memperjualbelikan atau membagikan data audit perusahaan Anda kepada pihak ketiga tanpa persetujuan resmi.
              </li>
            </ul>
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setLegalModal(null)}
            className="cr-btn cr-btn--primary cr-btn--sm"
          >
            Saya Mengerti
          </button>
        </div>
      </Modal>
    </>
  );
}
