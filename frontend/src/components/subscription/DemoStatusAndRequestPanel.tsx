"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AuthService, AuthUser } from "@/lib/auth";
import { ApiAuthService } from "@/services/auth.service";
import {
  FREE_TRIAL_OR_DEMO_QUOTA,
  isSuperAdminDemoRejected,
  isSuperAdminPendingDemo,
} from "@/lib/subscription";

interface DemoStatusAndRequestPanelProps {
  user: AuthUser;
  onUserUpdated?: (updatedUser: AuthUser) => void;
  onChoosePaidPlan?: () => void;
  compact?: boolean;
}

function formatDateTimeWib(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return (
    parsed.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

export default function DemoStatusAndRequestPanel({
  user,
  onUserUpdated,
  onChoosePaidPlan,
  compact = false,
}: DemoStatusAndRequestPanelProps) {
  const router = useRouter();
  const [notes, setNotes] = useState<string>(user.demoNotes || "");
  const [isSubmittingDemo, setIsSubmittingDemo] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const isPendingDemo = isSuperAdminPendingDemo(user);
  const isRejectedDemo = isSuperAdminDemoRejected(user);
  const isEligibleForDemo = Boolean(
    user.canRequestDemo === true &&
      !isPendingDemo &&
      !isRejectedDemo &&
      (user.paymentStatus === "Menunggu Bayar" || !user.paymentStatus)
  );

  const handleRequestDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingDemo) return;

    setIsSubmittingDemo(true);
    try {
      const result = await ApiAuthService.requestDemo({
        notes: notes.trim(),
      });

      const refreshedLocal = AuthService.getCurrentUser() || {
        ...user,
        paymentStatus: result.paymentStatus || "Menunggu ACC Demo",
        paymentPackage: result.paymentPackage || "Demo 7 Hari",
        isPaid: false,
        canRequestDemo: false,
        isPendingDemoApproval: true,
        isDemoRejected: false,
        demoRequestedAt: new Date().toISOString(),
        demoNotes: result.demoNotes || notes.trim() || null,
      };

      onUserUpdated?.(refreshedLocal);
      toast.success(
        result.message ||
          "Pengajuan Demo 7 Hari berhasil dikirim! Menunggu persetujuan Divisi Teknis."
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal mengirim pengajuan Demo 7 Hari.";
      toast.error(msg);
    } finally {
      setIsSubmittingDemo(false);
    }
  };

  const handleRefreshApprovalStatus = async () => {
    if (isCheckingStatus) return;
    setIsCheckingStatus(true);
    try {
      const fresh = await ApiAuthService.getMe();
      if (!fresh) {
        toast.info("Belum dapat menyinkronkan status terbaru dari server.");
        return;
      }

      onUserUpdated?.(fresh);
      if (fresh.isPaid === true || fresh.paymentStatus === "Lunas") {
        try {
          localStorage.setItem("superadmin_paid", "true");
          if (fresh.paymentPackage) {
            localStorage.setItem("active_subscription_plan", fresh.paymentPackage);
          }
        } catch {}
        toast.success("Demo 7 Hari Anda sudah disetujui! Mengarahkan ke Workspace...");
        router.push("/workspace");
        return;
      }

      if (fresh.paymentStatus === "Demo Ditolak" || fresh.isDemoRejected) {
        toast.warning("Pengajuan Demo 7 Hari ditolak oleh Divisi Teknis. Silakan pilih paket berbayar.");
      } else {
        toast.info("Pengajuan Demo 7 Hari masih menunggu persetujuan Divisi Teknis.");
      }
    } catch {
      toast.error("Gagal mengecek status persetujuan demo.");
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleBuyPaidPlan = () => {
    try {
      localStorage.setItem("checkout_return_url", "/workspace");
    } catch {}
    if (onChoosePaidPlan) {
      onChoosePaidPlan();
      return;
    }
    router.push("/#pricing");
  };

  // 1. Layar Status: Menunggu ACC Demo
  if (isPendingDemo) {
    const requestedAtFormatted = formatDateTimeWib(user.demoRequestedAt);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-sky-50/40 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-extrabold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Menunggu ACC Demo
                </span>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1.5 tracking-tight">
                  Pengajuan Demo 7 Hari Sedang Ditinjau
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Permintaan akun <strong>Demo 7 Hari</strong> (kuota{" "}
                  <strong>
                    {FREE_TRIAL_OR_DEMO_QUOTA.maxWorkspaces} workspace &amp;{" "}
                    {FREE_TRIAL_OR_DEMO_QUOTA.maxStores} toko aktif —{" "}
                    {FREE_TRIAL_OR_DEMO_QUOTA.quotaCode}
                  </strong>
                  ) untuk <strong>{user.companyName || "perusahaan Anda"}</strong> sedang
                  menunggu persetujuan Divisi Teknis.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white/95 border border-slate-200/80 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Email Akun</span>
              <span className="font-semibold text-slate-800">{user.email}</span>
            </div>
            {requestedAtFormatted && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Diajukan Pada</span>
                <span className="font-medium text-slate-700">{requestedAtFormatted}</span>
              </div>
            )}
            {user.demoNotes && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block mb-0.5">Catatan Pengajuan</span>
                <p className="text-slate-700 leading-relaxed">{user.demoNotes}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleRefreshApprovalStatus}
              disabled={isCheckingStatus}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#193f53] hover:bg-[#133140] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {isCheckingStatus ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Cek Status Persetujuan</span>
            </button>

            <button
              type="button"
              onClick={handleBuyPaidPlan}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
              <span>Langsung Beli Paket</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Layar Status: Demo Ditolak (tidak memunculkan form demo lagi)
  if (isRejectedDemo) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 sm:p-6 space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-extrabold uppercase tracking-wider">
              Demo Ditolak
            </span>
            <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
              Pengajuan Demo 7 Hari Tidak Disetujui
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Pengajuan demo untuk akun ini tidak dapat diproses ulang. Untuk mengaktifkan
              workspace dan fitur audit toko, silakan pilih salah satu paket langganan berbayar.
            </p>
            {user.demoNotes && (
              <p className="text-xs text-rose-800 bg-white/80 border border-rose-200/80 rounded-lg px-3 py-2 mt-2.5">
                <strong>Catatan Teknis:</strong> {user.demoNotes}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleBuyPaidPlan}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#193f53] hover:bg-[#133140] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pilih Paket di Halaman Harga</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 3. Akun Lama / Tidak Memenuhi Syarat Demo (TIDAK memunculkan form demo!)
  if (!isEligibleForDemo) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
            <Info className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-slate-900">
              Aktivasi Paket Langganan Diperlukan
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {user.demoEligibleReason ||
                "Akun lama yang sudah terdaftar sebelumnya tidak memenuhi syarat pengajuan Demo 7 Hari. Silakan pilih paket langganan berbayar untuk mengaktifkan seluruh fitur Audit Pro."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleBuyPaidPlan}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#193f53] hover:bg-[#133140] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pilih Paket di Halaman Harga</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 4. Form Pengajuan Demo (untuk akun baru yang sudah login & belum memilih demo/paket)
  return (
    <div className="space-y-4">
      <div className={compact ? "space-y-3.5" : "grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"}>
        {/* Opsi 1: Ajukan Demo 7 Hari */}
        <form
          onSubmit={handleRequestDemoSubmit}
          className={`${
            compact ? "" : "lg:col-span-7"
          } rounded-2xl border-2 border-[#193f53]/25 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5`}
        >
          <div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Khusus Akun Baru
            </span>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1">
              Ajukan Demo 7 Hari (Gratis)
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Kuota uji coba:{" "}
              <strong>
                {FREE_TRIAL_OR_DEMO_QUOTA.maxWorkspaces} workspace &amp;{" "}
                {FREE_TRIAL_OR_DEMO_QUOTA.maxStores} toko aktif (
                {FREE_TRIAL_OR_DEMO_QUOTA.quotaCode})
              </strong>{" "}
              selama 7 hari setelah disetujui Divisi Teknis.
            </p>
          </div>

          <div>
            <label
              htmlFor="demoNotesPanel"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Alasan / Catatan Uji Coba <span className="text-slate-400 font-normal">(Opsional)</span>
            </label>
            <textarea
              id="demoNotesPanel"
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Ingin mencoba alur checklist SOP dan validasi GPS sebelum berlangganan..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#193f53] focus:ring-2 focus:ring-[#193f53]/15 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmittingDemo}
            className="w-full py-2.5 px-4 rounded-xl bg-[#193f53] hover:bg-[#133140] text-white text-xs sm:text-sm font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSubmittingDemo ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengirim Pengajuan Demo...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-sky-300" />
                <span>Ajukan Demo 7 Hari</span>
              </>
            )}
          </button>
        </form>

        {/* Opsi 2: Langsung Beli Paket di Landing Page */}
        <div
          className={`${
            compact ? "" : "lg:col-span-5"
          } rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 flex flex-col justify-between gap-3.5`}
        >
          <div>
            <div className="flex items-center gap-2 text-slate-900">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <h4 className="text-sm font-extrabold">Langsung Beli Paket</h4>
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Aktifkan akun seketika tanpa menunggu persetujuan demo melalui SparkPay:
            </p>
            <ul className="mt-2.5 space-y-1.5 text-[11px] text-slate-600">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  <strong>Lite Plan (1/3):</strong> 1 workspace, 3 toko
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  <strong>Standard Plan (2/10):</strong> 2 workspace, 10 toko
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  <strong>Enterprise (3/20):</strong> 3 workspace, 20 toko
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleBuyPaidPlan}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-[#193f53] border border-slate-300 text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>Pilih Paket di Halaman Harga</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <p className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
              <ShieldAlert className="w-3 h-3 shrink-0" />
              <span>Pembayaran otomatis mengaktifkan akses Workspace</span>
            </p>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="text-right">
          <Link
            href="/#pricing"
            className="text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1"
          >
            <span>Lihat detail harga di Landing Page</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      )}
    </div>
  );
}
