"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Mail, Lock, Eye, EyeOff, Loader2, AlertCircle, ArrowLeft } from "lucide-react";
import { Toaster, toast } from "sonner";

import { ApiAuthService } from "@/services/auth.service";
import { AuthService } from "@/lib/auth";
import { resolvePostLoginRedirect } from "@/lib/routes-acl";
import AuthVerificationLoading from "@/components/auth/AuthVerificationLoading";
import { SUPERADMIN_LOGIN_WELCOME_KEY } from "@/components/auth/SuperAdminWelcomeToast";

const REASON_MESSAGES: Record<string, { text: string; tone: "warning" | "error" | "info" }> = {
  timeout: {
    text: "Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 30 menit. Silakan login kembali.",
    tone: "warning",
  },
  expired: {
    text: "Sesi login Anda telah kedaluwarsa atau dicabut. Silakan masuk kembali.",
    tone: "warning",
  },
  inactive: {
    text: "Akun Anda berstatus Nonaktif atau telah dinonaktifkan oleh administrator.",
    tone: "error",
  },
  staff_blocked: {
    text: "Akses web untuk akun Staff saat ini diblokir sementara. Data akun Anda tetap tersimpan aman.",
    tone: "warning",
  },
  logout: {
    text: "Anda telah keluar dari sesi dengan aman.",
    tone: "info",
  },
};

function LoginContent() {
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason") || "";
  const redirectParam = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handledReasonRef = useRef<string | null>(null);
  const reasonInfo = reason ? REASON_MESSAGES[reason] : undefined;

  useEffect(() => {
    if (!reason || handledReasonRef.current === reason) return;
    handledReasonRef.current = reason;

    // Pastikan localStorage bersih agar tidak ada loop redirect jika cookie sudah kedaluwarsa/dicabut
    if (reasonInfo) {
      AuthService.logout({ broadcast: false });
      if (reasonInfo.tone === "error") {
        toast.error(reasonInfo.text);
      } else if (reasonInfo.tone === "warning") {
        toast.warning(reasonInfo.text);
      } else {
        toast.info(reasonInfo.text);
      }
    }
  }, [reason, reasonInfo]);

  // Sonner menyimpan daftar toast secara global. Tanpa ini, toast "Anda telah keluar dari sesi"
  // masih tampil saat pengguna pindah dari halaman login (mis. ke Landing Page).
  useEffect(() => {
    return () => {
      toast.dismiss();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error("Silakan masukkan Email Anda.");
      return;
    }

    if (!password) {
      toast.error("Silakan masukkan Password Anda.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await ApiAuthService.login({
        email: email.trim(),
        password,
      });

      const user = response.data?.user;
      const isStaff =
        user &&
        (user.role === "Staff" ||
          user.role === "Auditor Lapangan" ||
          user.id?.toString().startsWith("staff-") ||
          user.role?.toLowerCase().includes("staff") ||
          user.role?.toLowerCase().includes("auditor"));

      if (isStaff && process.env.NEXT_PUBLIC_ALLOW_STAFF_WEB_LOGIN !== "true") {
        AuthService.logout({ broadcast: false });
        toast.error("Akses web untuk akun Staff saat ini diblokir sementara.");
        return;
      }

      setIsLoggingIn(true);
      toast.success(response.message || "Login berhasil! Mengalihkan ke dashboard...");

      const targetUrl = resolvePostLoginRedirect(user?.role, redirectParam);
      setTimeout(() => {
        if (isStaff) {
          window.location.href = "/jadwal-staff";
        } else if (user && (user.role === "Admin" || user.role === "Area Admin")) {
          try {
            localStorage.setItem(SUPERADMIN_LOGIN_WELCOME_KEY, String(Date.now()));
          } catch {}
          window.location.href = "/dashboard-monitoring";
        } else if (user && (user.role === "Divisi Teknis" || user.role === "Teknis")) {
          window.location.href = "/divisi-teknis";
        } else {
          // Super Admin: Jika sudah lunas masuk ke workspace; jika belum lunas arahkan ke landing page menu Harga untuk memilih paket
          try {
            localStorage.setItem(SUPERADMIN_LOGIN_WELCOME_KEY, String(Date.now()));
            const typedUser = user as { isPaid?: boolean; paymentStatus?: string } | undefined;
            const isUserPaid =
              typedUser?.isPaid === true || typedUser?.paymentStatus === "Lunas";
            if (isUserPaid) {
              localStorage.setItem("superadmin_paid", "true");
              localStorage.removeItem("show_payment_modal_on_workspace");
              localStorage.removeItem("pending_superadmin_payment");
              window.location.href = targetUrl || "/workspace";
            } else {
              localStorage.removeItem("superadmin_paid");
              localStorage.removeItem("active_subscription_plan");
              localStorage.removeItem("show_payment_modal_on_workspace");
              localStorage.removeItem("pending_superadmin_payment");
              localStorage.removeItem("selected_checkout_plan");
              localStorage.removeItem("audit_pro_checkout_item");
              localStorage.setItem("checkout_return_url", "/workspace");

              const status = user?.paymentStatus || user?.payment_status;
              const goToBillingPortal =
                status === "Menunggu ACC Demo" ||
                status === "Demo Ditolak" ||
                status === "Kadaluarsa" ||
                status === "Menunggu Bayar" ||
                user?.canRequestDemo === true;
              window.location.href = goToBillingPortal ? "/langganan" : "/#pricing";
            }
          } catch {
            window.location.href = "/#pricing";
          }
        }
      }, 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mencoba login.";
      toast.error(msg);
      setIsLoggingIn(false);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoggingIn) {
    return <AuthVerificationLoading message="Loading..." />;
  }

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
          <h1>Standarisasi Operasional dan Audit Checklist</h1>
          <p>
            Instrumen pelaksanaan inspeksi berkala, dokumentasi bukti fisik, dan penilaian kepatuhan SOP gerai.
          </p>
        </div>

        <p className="hm-auth-foot">© 2026 Audit Pro</p>
      </section>

      {/* Panel Kanan: Kartu Cotton Stationery di atas Grid Arsitektural */}
      <main className="hm-auth-canvas hm-auth-canvas--compact">
        <div className="cr-stock hm-auth-card hm-auth-card--compact">
          <div className="hm-auth-head">
            <h2>Selamat Datang</h2>
            <p>Masuk dengan email dan kata sandi akun Anda.</p>
          </div>

          {reasonInfo && (
            <div
              className={`hm-auth-alert ${
                reasonInfo.tone === "error"
                  ? "hm-auth-alert--error"
                  : reasonInfo.tone === "warning"
                    ? "hm-auth-alert--warning"
                    : ""
              }`}
              role="status"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="font-medium">{reasonInfo.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="hm-field-group">
            <div>
              <label htmlFor="email" className="hm-field-label">
                Email
              </label>
              <div className="hm-field-control">
                <span className="hm-field-icon" aria-hidden="true">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Masukkan Email Anda"
                  autoComplete="email"
                  required
                  aria-required="true"
                  suppressHydrationWarning
                  className="hm-field-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="hm-field-label">
                Password
              </label>
              <div className="hm-field-control">
                <span className="hm-field-icon" aria-hidden="true">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  aria-required="true"
                  suppressHydrationWarning
                  className="hm-field-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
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

            <div className="flex items-center justify-between pt-1">
              <label htmlFor="rememberMe" className="hm-checkbox-row cursor-pointer">
                <input
                  id="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  suppressHydrationWarning
                  className="hm-checkbox"
                />
                <span>Ingat saya</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              suppressHydrationWarning
              className="cr-btn cr-btn--primary cr-btn--full mt-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>Login</span>
            </button>
          </form>

          <div className="hm-auth-footer-link">
            <span>Belum memiliki akun? </span>
            <Link href="/register" className="cr-inline-link">
              Daftar sekarang
            </Link>
          </div>
        </div>
      </main>
      </div>
    </>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--color-desk)] text-[var(--color-accent)]">
          <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
