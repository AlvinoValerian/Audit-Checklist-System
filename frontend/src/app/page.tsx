"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  CheckCircle2,
  ShieldCheck,
  MapPin,
  FileSpreadsheet,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowUp,
  Layers,
  BarChart3,
  Sparkles,
  Check,
  Camera,
  Calendar,
  Wifi,
  Plane,
  Store,
  Sun,
  Clock,
  RefreshCw,
  ListChecks,
  ClipboardCheck,
  User,
  Megaphone,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import {
  AuthService,
  AuthUser,
  LOGOUT_EVENT_KEY,
  isJwtTokenExpired,
  isSessionIdleExpired,
} from "@/lib/auth";
import { getHomeRouteForRole } from "@/lib/routes-acl";
import { CryptoService } from "@/lib/crypto";

import {
  SUBSCRIPTION_PLANS_CATALOG,
  isSuperAdminDemoRejected,
  isSuperAdminPendingDemo,
  isSuperAdminSubscriptionExpired,
  isSuperAdminUnpaid,
} from "@/lib/subscription";
import ExpiredSubscriptionModal from "@/components/subscription/ExpiredSubscriptionModal";
import SuperAdminWelcomeToast from "@/components/auth/SuperAdminWelcomeToast";

interface PhoneFrameProps {
  children: React.ReactNode;
  elevated?: boolean;
  className?: string;
}

/**
 * Bingkai smartphone realistis untuk tampilan pratinjau aplikasi mobile
 */
function PhoneFrame({ children, elevated = false, className = "" }: PhoneFrameProps) {
  return (
    <div
      className={`relative w-[240px] sm:w-[270px] rounded-[42px] bg-gradient-to-b from-[#353d49] via-[#1d222b] to-[#11151b] p-[9px] select-none shrink-0 transition-all duration-500 ${
        elevated
          ? "scale-[1.03] hover:scale-[1.05] shadow-[-3px_4px_0_#202630,-6px_8px_0_#12161c,-28px_42px_65px_rgba(15,23,42,0.36),-8px_16px_30px_rgba(38,69,94,0.2)] ring-1 ring-white/30 z-20"
          : "opacity-85 hover:opacity-100 shadow-[-3px_4px_0_#202630,-6px_8px_0_#12161c,-16px_24px_38px_rgba(15,23,42,0.22)] ring-1 ring-white/15"
      } ${className}`}
    >
      {/* Tombol Samping Dekoratif */}
      <div className="absolute -left-[2px] top-24 w-[2px] h-8 bg-[#374151] rounded-l" />
      <div className="absolute -left-[2px] top-36 w-[2px] h-10 bg-[#374151] rounded-l" />
      <div className="absolute -right-[2px] top-28 w-[2px] h-12 bg-[#374151] rounded-r" />

      {/* Layar Smartphone */}
      <div className="relative rounded-[32px] bg-[#f4f7fb] overflow-hidden border border-slate-900/10 flex flex-col h-[505px] sm:h-[540px]">
        {/* Pantulan Kaca Layar Halus */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/20 pointer-events-none z-10" />

        {/* Notch / Speaker Atas */}
        <div className="absolute top-2 left-1/2 -translate-x-1/2 w-20 h-3.5 rounded-full bg-[#161b22] z-20 flex items-center justify-center">
          <div className="w-8 h-1 rounded-full bg-slate-700/70" />
        </div>

        {children}

        {/* Home Indicator Bawah */}
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-24 h-1 rounded-full bg-slate-400/60 z-20 pointer-events-none" />
      </div>
    </div>
  );
}

/**
 * Layar Utama Aplikasi Staff (Sesuai Screenshot Aplikasi Mobile)
 */
function StaffChecklistHomeScreen() {
  return (
    <div className="flex flex-col h-full bg-[#f4f7fb] text-slate-900">
      {/* Status Bar */}
      <div className="flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[10px] font-bold text-slate-900 bg-white">
        <span>15.55</span>
        <div className="flex items-center gap-1.5">
          <Wifi className="w-2.5 h-2.5 text-slate-800" />
          <Plane className="w-2.5 h-2.5 text-slate-800" />
          <span className="px-1 py-0.2 rounded bg-slate-800 text-white text-[8px] font-extrabold leading-tight">
            64
          </span>
        </div>
      </div>

      {/* Store Header */}
      <div className="px-3.5 pt-1.5 pb-2 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center text-[#163a63] shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#163a63] leading-tight truncate">
              naratel
            </p>
            <p className="text-[8.5px] text-slate-400 leading-tight truncate">
              Jalan Puncak Borobudur, Mojolangu, Kota Malang...
            </p>
          </div>
        </div>
        <div className="relative w-7 h-7 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
          RP
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
        </div>
      </div>

      {/* Konten Utama */}
      <div className="flex-1 px-3.5 py-2.5 space-y-2.5 overflow-hidden">
        {/* Banner Status Database */}
        <div className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[8.5px] font-semibold flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="truncate">
            Terhubung Database • audit-checklist-system-production-...
          </span>
        </div>

        {/* Greeting & Shift Progress Card */}
        <div className="rounded-2xl bg-white p-3 border border-slate-200/80 shadow-2xs">
          <p className="text-[13px] font-extrabold text-[#163a63] leading-tight">
            Halo, Rizky Pratama
          </p>
          <p className="text-[9px] text-slate-500 mt-1 flex items-center gap-1">
            <Sun className="w-3 h-3 text-amber-500 shrink-0" />
            <span>Auditor Lapangan • Rabu, 9 Desember 2026</span>
          </p>
          <div className="mt-2.5">
            <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
              PROGRES SHIFT
            </p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-sky-50 text-[#1d4ed8] text-[9px] font-bold">
              0 dari 2 Tugas Selesai
            </span>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full w-1/12 rounded-full bg-[#163a63]" />
            </div>
          </div>
        </div>

        {/* Section Header: Jadwal Hari Ini */}
        <div className="flex items-center justify-between pt-0.5">
          <div>
            <p className="text-[11px] font-extrabold text-[#163a63]">Jadwal Hari Ini</p>
            <p className="text-[8.5px] text-slate-400">
              Daftar audit &amp; checklist operasional shift Anda
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#2563eb]">
            <RefreshCw className="w-2.5 h-2.5" />
            Refresh
          </span>
        </div>

        {/* Jadwal Card 1 */}
        <div className="rounded-2xl bg-white p-3 border border-slate-300/80 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-slate-500">
              <Clock className="w-2.5 h-2.5" />
              14:00 - 18:00 WIB
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[8.5px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
              Siap Dimulai
            </span>
          </div>

          <div>
            <p className="text-[12px] font-extrabold text-[#163a63] leading-tight">
              Opening Store
            </p>
            <p className="text-[8.5px] text-slate-500 mt-1 flex items-start gap-1 leading-snug">
              <Camera className="w-2.5 h-2.5 text-slate-400 shrink-0 mt-0.5" />
              <span>5 Item Checklist • Checklist Pembukaan Toko &amp; Persiapan Operasional</span>
            </p>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200/90 px-2.5 py-1.5 flex items-start gap-1.5">
            <Megaphone className="w-3 h-3 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[8.5px] leading-snug">
              <p className="font-bold text-amber-900">Instruksi Khusus Admin</p>
              <p className="text-amber-800">cek kondisi toko</p>
            </div>
          </div>

          <div className="w-full py-2 rounded-xl bg-[#163a63] text-white text-[10px] font-bold flex items-center justify-center gap-1.5 shadow-xs">
            <span>Kerjakan Checklist</span>
            <ArrowRight className="w-3 h-3" />
          </div>
        </div>

        {/* Jadwal Card 2 (Preview Terpotong Bawah) */}
        <div className="rounded-2xl bg-white p-2.5 border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[8.5px] font-semibold text-slate-500">
              <Clock className="w-2.5 h-2.5" />
              15:00 - 18:00 WIB
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[8px] font-bold">
              Siap Dimulai
            </span>
          </div>
          <p className="text-[11px] font-extrabold text-[#163a63]">Persiapan Kasir</p>
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <div className="bg-white border-t border-slate-200/80 px-5 py-2 pb-4 flex items-center justify-between text-[8.5px] font-semibold text-slate-400">
        <div className="flex flex-col items-center gap-0.5 text-[#163a63] font-bold">
          <div className="px-3 py-1 rounded-lg bg-[#163a63] text-white">
            <ListChecks className="w-3 h-3" />
          </div>
          <span>Checklist</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <ClipboardCheck className="w-3 h-3" />
          </div>
          <span>Riwayat</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <User className="w-3 h-3" />
          </div>
          <span>Profile</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Layar Pendamping 1: Pengerjaan Checklist & Validasi GPS + Kamera
 */
function StaffExecutionScreen() {
  return (
    <div className="flex flex-col h-full bg-[#f4f7fb] text-slate-900">
      <div className="px-4 pt-7 pb-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <div>
          <p className="text-[11px] font-extrabold text-[#163a63]">Opening Store</p>
          <p className="text-[8.5px] text-slate-400">Item 2 dari 5 • Area Kasir &amp; Display</p>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[8px] font-bold flex items-center gap-1">
          <MapPin className="w-2.5 h-2.5" /> GPS 12m
        </span>
      </div>

      <div className="flex-1 p-3.5 space-y-2.5 overflow-hidden">
        <div className="rounded-2xl bg-white p-3 border border-slate-200/90 space-y-2">
          <p className="text-[10.5px] font-bold text-slate-800 leading-snug">
            Kebersihan Meja Kasir &amp; Area Antrean Pelanggan
          </p>
          <div className="flex gap-1.5">
            <span className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white text-[9px] font-bold text-center">
              Sesuai SOP
            </span>
            <span className="flex-1 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[9px] font-semibold text-center">
              Ada Temuan
            </span>
          </div>
          <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/70 p-3 flex flex-col items-center justify-center text-center gap-1">
            <div className="w-8 h-8 rounded-full bg-sky-100 text-[#163a63] flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <p className="text-[9px] font-bold text-[#163a63]">Foto Bukti Kamera Langsung</p>
            <p className="text-[8px] text-slate-500">Terenkripsi + Geotag Otomatis</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-3 border border-slate-200/90 space-y-1.5">
          <div className="flex items-center justify-between text-[9px]">
            <span className="font-bold text-[#163a63]">Validasi Lokasi Toko</span>
            <span className="text-emerald-600 font-bold">Dalam Radius ✓</span>
          </div>
          <p className="text-[8.5px] font-mono text-slate-500 bg-slate-50 px-2 py-1 rounded">
            -7.9432, 112.6158 • Presisi ±4m
          </p>
        </div>

        <div className="w-full py-2 rounded-xl bg-[#163a63] text-white text-[10px] font-bold text-center">
          Simpan &amp; Lanjut Item Berikutnya
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="bg-white border-t border-slate-200/80 px-5 py-2 pb-4 flex items-center justify-between text-[8.5px] font-semibold text-slate-400">
        <div className="flex flex-col items-center gap-0.5 text-[#163a63] font-bold">
          <div className="px-3 py-1 rounded-lg bg-[#163a63] text-white">
            <ListChecks className="w-3 h-3" />
          </div>
          <span>Checklist</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <ClipboardCheck className="w-3 h-3" />
          </div>
          <span>Riwayat</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <User className="w-3 h-3" />
          </div>
          <span>Profile</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Layar Pendamping 2: Riwayat Audit Shift Tersinkron
 */
function StaffHistoryScreen() {
  return (
    <div className="flex flex-col h-full bg-[#f4f7fb] text-slate-900">
      <div className="px-4 pt-7 pb-2.5 bg-white border-b border-slate-100">
        <p className="text-[11px] font-extrabold text-[#163a63]">Riwayat Audit</p>
        <p className="text-[8.5px] text-slate-400">Laporan tersinkron otomatis ke Dashboard Admin</p>
      </div>

      <div className="flex-1 p-3.5 space-y-2.5 overflow-hidden">
        {[
          { title: "Opening Store", time: "08:15 WIB", score: "100%", items: "5/5 Item" },
          { title: "Persiapan Kasir", time: "10:05 WIB", score: "96%", items: "5/5 Item" },
          { title: "Kebersihan Dapur", time: "Kemarin", score: "94%", items: "8/8 Item" },
          { title: "Closing Store", time: "2 Hari Lalu", score: "98%", items: "6/6 Item" },
          { title: "Stok Chiller Harian", time: "3 Hari Lalu", score: "95%", items: "4/4 Item" },
        ].map((item, idx) => (
          <div
            key={idx}
            className="rounded-2xl bg-white p-3 border border-slate-200/90 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10.5px] font-extrabold text-[#163a63]">{item.title}</p>
                <p className="text-[8.5px] text-slate-400">
                  {item.time} • {item.items}
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-extrabold">
              {item.score}
            </span>
          </div>
        ))}
      </div>

      {/* Bottom Bar */}
      <div className="bg-white border-t border-slate-200/80 px-5 py-2 pb-4 flex items-center justify-between text-[8.5px] font-semibold text-slate-400">
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <ListChecks className="w-3 h-3" />
          </div>
          <span>Checklist</span>
        </div>
        <div className="flex flex-col items-center gap-0.5 text-[#163a63] font-bold">
          <div className="px-3 py-1 rounded-lg bg-[#163a63] text-white">
            <ClipboardCheck className="w-3 h-3" />
          </div>
          <span>Riwayat</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <div className="px-3 py-1">
            <User className="w-3 h-3" />
          </div>
          <span>Profile</span>
        </div>
      </div>
    </div>
  );
}

function getInitials(name?: string): string {
  if (!name || name === "Admin Utama" || name === "Admin") return "SA";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function LandingPage() {
  const [activeFaq, setActiveFaq] = useState<number | null>(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isYearly, setIsYearly] = useState(false);
  const [isOverDark, setIsOverDark] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isProfileShaking, setIsProfileShaking] = useState(false);

  const [showExpiredModal, setShowExpiredModal] = useState(false);
  const expiredModalDismissedRef = useRef(false);


  const [titleNumber, setTitleNumber] = useState(0);
  const titles = useMemo(
    () => [
      "Toko Ritel",
      "Restoran & Kafe",
      "Minimarket",
      "Bisnis Franchise",
      "Jaringan Cabang",
    ],
    []
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (titleNumber === titles.length - 1) {
        setTitleNumber(0);
      } else {
        setTitleNumber(titleNumber + 1);
      }
    }, 2200);
    return () => clearTimeout(timeoutId);
  }, [titleNumber, titles]);

  useEffect(() => {
    let isCancelled = false;

    const clearStaleLandingSession = (clearServerCookie = false) => {
      AuthService.logout({ broadcast: false });
      if (!isCancelled) {
        setCurrentUser(null);
        setUserAvatar(null);
        setShowExpiredModal(false);
      }
      if (clearServerCookie && typeof window !== "undefined") {
        fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => null);
      }
    };

    queueMicrotask(() => {
      if (isCancelled) return;
      setIsMounted(true);

      const urlParams =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const hasExpiredParam = urlParams?.get("expired") === "1";

      if (hasExpiredParam && typeof window !== "undefined") {
        window.history.replaceState(null, "", `/#pricing`);
      }

      const user = AuthService.getCurrentUser();
      const token = AuthService.getToken();

      if (!user) {
        setCurrentUser(null);
        return;
      }

      // Jika JWT di localStorage sudah kedaluwarsa atau sesi idle >= 30 menit (misal ditinggal semalaman / Ctrl+C),
      // bersihkan sesi basi segera agar landing page kembali menampilkan tombol Masuk & Registrasi.
      if (isJwtTokenExpired(token) || isSessionIdleExpired()) {
        clearStaleLandingSession(true);
        return;
      }

      setCurrentUser(user);

      if (isSuperAdminSubscriptionExpired(user) || (hasExpiredParam && isSuperAdminUnpaid(user))) {
        setShowExpiredModal(true);
      }

      const rawAvatar =
        (typeof window !== "undefined" && localStorage.getItem("audit_pro_avatar")) ||
        user.profilePicture;
      if (rawAvatar) {
        if (CryptoService.isEncrypted(rawAvatar)) {
          CryptoService.decryptImage(rawAvatar)
            .then((dec) => {
              if (!isCancelled) setUserAvatar(dec);
            })
            .catch(() => {
              if (!isCancelled) setUserAvatar(null);
            });
        } else {
          setUserAvatar(rawAvatar);
        }
      }

      // Verifikasi sesi secara diam-diam ke backend (/api/auth/me):
      // Jika server membalas 401/403 (kedaluwarsa, dicabut, atau akun nonaktif) atau 404, bersihkan sesi lokal.
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      fetch("/api/auth/me", { method: "GET", credentials: "include", headers, cache: "no-store" })
        .then(async (r) => {
          if (isCancelled) return;
          if (r.status === 401 || r.status === 403 || r.status === 404) {
            clearStaleLandingSession(true);
            return;
          }
          if (!r.ok) return;
          const body = await r.json().catch(() => null);
          const meUser = body?.data?.user;
          if (!meUser || isCancelled) return;

          const mergedUser: AuthUser = { ...user, ...meUser };
          AuthService.setCurrentUser(mergedUser);
          setCurrentUser(mergedUser);
          if (
            !isSuperAdminUnpaid(mergedUser) &&
            (mergedUser.isPaid === true ||
              mergedUser.paymentStatus === "Lunas" ||
              mergedUser.payment_status === "Lunas" ||
              mergedUser.paymentStatus === "Tidak Perlu Bayar")
          ) {
            localStorage.setItem("superadmin_paid", "true");
            setShowExpiredModal(false);
          } else {
            localStorage.removeItem("superadmin_paid");
            if (isSuperAdminSubscriptionExpired(mergedUser) && !expiredModalDismissedRef.current) {
              setShowExpiredModal(true);
            }
          }
        })
        .catch(() => null);
    });

    const handleStorageOrAuthChange = (e?: StorageEvent) => {
      if (e && e.key && e.key !== LOGOUT_EVENT_KEY && e.key !== "audit_pro_auth_user") {
        return;
      }
      const nextUser = AuthService.getCurrentUser();
      const nextToken = AuthService.getToken();
      if (!nextUser || isJwtTokenExpired(nextToken) || isSessionIdleExpired()) {
        setCurrentUser(null);
        setUserAvatar(null);
        setShowExpiredModal(false);
      } else {
        setCurrentUser(nextUser);
      }
    };

    const handleAuthEvent = () => handleStorageOrAuthChange();
    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleStorageOrAuthChange);
      window.addEventListener("auth-changed", handleAuthEvent);
    }

    // Auto-scroll smooth jika halaman dibuka dengan anchor hash (contoh: /#pricing dari menu Langganan)
    if (typeof window !== "undefined" && window.location.hash) {
      const hash = window.location.hash;
      setTimeout(() => {
        const el = document.querySelector(hash);
        if (el) {
          const rect = el.getBoundingClientRect();
          const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
          window.scrollTo({
            top: rect.top + scrollTop,
            behavior: "smooth",
          });
        }
      }, 150);
    }

    return () => {
      isCancelled = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", handleStorageOrAuthChange);
        window.removeEventListener("auth-changed", handleAuthEvent);
      }
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;

      // Back to top threshold
      if (scrollY > 300) {
        setShowBackToTop(true);
      } else {
        setShowBackToTop(false);
      }

      // Detect if navbar (fixed at top ~20px-60px) is currently hovering over dark sections
      // Dark sections: Stats Bar (#stats-bar) and Bottom CTA (#cta-banner)
      const darkSections = document.querySelectorAll<HTMLElement>("[data-theme='dark']");
      let overDark = false;
      const navbarY = 45; // Titik tengah vertikal floating capsule

      darkSections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        if (rect.top <= navbarY && rect.bottom >= navbarY) {
          overDark = true;
        }
      });

      setIsOverDark(overDark);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const scrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string
  ) => {
    e.preventDefault();
    if (targetId === "#home" || targetId === "#" || targetId === "") {
      scrollToTop();
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", window.location.pathname);
      }
      return;
    }

    const element = document.querySelector(targetId);
    if (element) {
      const rect = element.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      // Scroll tepat ke batas atas section (y = 0) sehingga tidak ada konten dari section sebelumnya yang terlihat
      const targetTop = rect.top + scrollTop;

      window.scrollTo({
        top: targetTop,
        behavior: "smooth",
      });
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", targetId);
      }
    }
  };

  const getPackageActionUrl = (
    planName: "Lite Plan" | "Standard Plan" | "Enterprise" | "Enterprise Plan" | "Pro Plan",
    monthlyPrice: number,
    yearlyPrice: number
  ) => {
    const canonicalName =
      planName.toLowerCase().includes("enterprise") || planName.toLowerCase().includes("pro")
        ? "Enterprise"
        : planName;
    if (isMounted && currentUser) {
      const nominal = isYearly ? yearlyPrice : monthlyPrice;
      const cycle = isYearly ? "Tahunan" : "Bulanan";
      const saId =
        currentUser.rawId ||
        (currentUser.id ? String(currentUser.id).replace(/^sa-/, "") : "") ||
        "";
      const params = new URLSearchParams({
        package: canonicalName,
        nominal: String(nominal),
        cycle: cycle,
        superAdminId: saId,
        email: currentUser.email || "",
        name: currentUser.fullName || "",
      });
      return `/checkout?${params.toString()}`;
    }

    const planSlug = planName.toLowerCase().includes("lite")
      ? "lite"
      : planName.toLowerCase().includes("enterprise") || planName.toLowerCase().includes("pro")
        ? "enterprise"
        : "standard";
    return `/register?plan=${planSlug}&billing=${isYearly ? "yearly" : "monthly"}`;
  };

  const handlePackageSelect = (
    planName: "Lite Plan" | "Standard Plan" | "Enterprise" | "Enterprise Plan" | "Pro Plan"
  ) => {
    const canonicalName =
      planName.toLowerCase().includes("enterprise") || planName.toLowerCase().includes("pro")
        ? "Enterprise"
        : planName;
    try {
      localStorage.setItem("selected_checkout_plan", canonicalName);
      localStorage.setItem("selected_billing_cycle", isYearly ? "yearly" : "monthly");
      localStorage.setItem("subscription_duration_days", isYearly ? "365" : "30");
      localStorage.removeItem("audit_pro_checkout_item");
      if (isMounted && currentUser && (isSuperAdminUnpaid(currentUser) || !localStorage.getItem("checkout_return_url"))) {
        localStorage.setItem("checkout_return_url", "/workspace");
      }
    } catch {}
  };

  const scrollToPricing = () => {
    const pricingEl = document.querySelector("#pricing");
    if (pricingEl) {
      const rect = pricingEl.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      window.scrollTo({
        top: rect.top + scrollTop,
        behavior: "smooth",
      });
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", "/#pricing");
      }
    }
  };

  const handleBlockedDashboardClick = (e: React.MouseEvent) => {
    if (!isSuperAdminUnpaid(currentUser)) return;
    e.preventDefault();
    setIsProfileShaking(false);
    requestAnimationFrame(() => {
      setIsProfileShaking(true);
    });
    setTimeout(() => setIsProfileShaking(false), 550);

    if (isSuperAdminPendingDemo(currentUser)) {
      toast.info("Pengajuan Demo 7 Hari Anda sedang menunggu persetujuan Divisi Teknis.", {
        id: "unpaid-superadmin-block",
      });
      window.location.href = "/langganan";
      return;
    }
    if (isSuperAdminDemoRejected(currentUser)) {
      toast.warning("Pengajuan Demo 7 Hari tidak disetujui. Silakan pilih paket berbayar.", {
        id: "unpaid-superadmin-block",
      });
      window.location.href = "/langganan";
      return;
    }
    if (isSuperAdminSubscriptionExpired(currentUser)) {
      toast.warning("Masa aktif paket Anda telah berakhir. Silakan perpanjang paket terlebih dahulu.", {
        id: "unpaid-superadmin-block",
      });
      setShowExpiredModal(true);
      return;
    }
    toast.warning("Silakan pilih paket dan selesaikan pembayaran terlebih dahulu sebelum masuk ke dashboard.", {
      id: "unpaid-superadmin-block",
    });
    scrollToPricing();
  };

  const toggleFaq = (index: number) => {
    setActiveFaq(activeFaq === index ? null : index);
  };

  const features = [
    {
      icon: <Layers className="w-6 h-6 text-sky-600 group-hover:text-white transition-colors duration-300" />,
      badge: "Kustomisasi Bebas",
      title: "Checklist Digital Dinamis",
      description:
        "Kustomisasi kuesioner audit pembukaan toko, kebersihan, SOP kasir, hingga kepatuhan visual merchandising secara fleksibel.",
      highlight: "Template Dinamis • Multi-Kategori",
      accentGlow: "from-sky-400 via-blue-500 to-transparent",
      iconBoxBg: "bg-sky-50 group-hover:bg-[#26455E] border-sky-100/90 group-hover:border-[#26455E]",
      badgePill: "bg-sky-50 text-sky-700 border-sky-200/80",
    },
    {
      icon: <MapPin className="w-6 h-6 text-blue-600 group-hover:text-white transition-colors duration-300" />,
      badge: "Anti-Fraud GPS",
      title: "Geotagging & Bukti Foto Anti-Fraud",
      description:
        "Validasi kehadiran auditor di lokasi toko dengan koordinat GPS real-time dan pengambilan foto langsung berkamera timestamp.",
      highlight: "Radius <10m • Anti Fake GPS",
      accentGlow: "from-blue-500 via-sky-400 to-transparent",
      iconBoxBg: "bg-blue-50 group-hover:bg-[#26455E] border-blue-100/90 group-hover:border-[#26455E]",
      badgePill: "bg-blue-50 text-blue-700 border-blue-200/80",
    },
    {
      icon: <AlertCircle className="w-6 h-6 text-amber-600 group-hover:text-white transition-colors duration-300" />,
      badge: "SLA Manager",
      title: "Tiket Temuan & Tindak Lanjut (CAPA)",
      description:
        "Otomatisasi penugasan perbaikan deviasi ke Store Manager lengkap dengan tenggat waktu penyelesaian (SLA) dan verifikasi ulang.",
      highlight: "Delegasi Cepat • SLA Monitoring",
      accentGlow: "from-amber-400 via-rose-400 to-transparent",
      iconBoxBg: "bg-amber-50 group-hover:bg-[#26455E] border-amber-100/90 group-hover:border-[#26455E]",
      badgePill: "bg-amber-50 text-amber-700 border-amber-200/80",
    },
    {
      icon: <BarChart3 className="w-6 h-6 text-indigo-600 group-hover:text-white transition-colors duration-300" />,
      badge: "Analytics Terpusat",
      title: "Executive Dashboard & Scoring",
      description:
        "Pantau pemeringkatan skor kepatuhan seluruh jaringan cabang toko secara terpusat dengan matriks analitik interaktif.",
      highlight: "Matriks Skor • Peringkat Toko",
      accentGlow: "from-indigo-500 via-blue-400 to-transparent",
      iconBoxBg: "bg-indigo-50 group-hover:bg-[#26455E] border-indigo-100/90 group-hover:border-[#26455E]",
      badgePill: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    },
    {
      icon: <FileSpreadsheet className="w-6 h-6 text-teal-600 group-hover:text-white transition-colors duration-300" />,
      badge: "Export 1-Klik",
      title: "Ekspor Laporan Otomatis (PDF)",
      description:
        "Generate laporan audit komprehensif berformat resmi beserta lampiran foto bukti dalam hitungan detik tanpa rekap manual.",
      highlight: "Format PDF Resmi • Foto Bukti",
      accentGlow: "from-teal-400 via-emerald-400 to-transparent",
      iconBoxBg: "bg-teal-50 group-hover:bg-[#26455E] border-teal-100/90 group-hover:border-[#26455E]",
      badgePill: "bg-teal-50 text-teal-700 border-teal-200/80",
    },
    {
      icon: <ShieldCheck className="w-6 h-6 text-[#26455E] group-hover:text-white transition-colors duration-300" />,
      badge: "Aman & Terenkripsi",
      title: "Multi-Role & Kontrol Akses", 
      description:
        "Struktur hak akses aman dan bertingkat untuk Super Admin, Area Manager, Auditor Lapangan, dan Store Supervisor.",
      highlight: "Hak Akses Bertingkat • Audit Log",
      accentGlow: "from-slate-500 via-[#26455E] to-transparent",
      iconBoxBg: "bg-slate-100 group-hover:bg-[#26455E] border-slate-200 group-hover:border-[#26455E]",
      badgePill: "bg-slate-100 text-slate-700 border-slate-200/90",
    },
  ];

  const workflowSteps = [
    {
      step: "01",
      title: "Penjadwalan & Penugasan",
      desc: "Super Admin atau Area Manager menentukan jadwal kunjungan audit serta menugaskan auditor ke cabang toko target secara terstruktur.",
      tag: "Penjadwalan",
      icon: <Calendar className="w-5 h-5 text-sky-600 group-hover:text-white transition-colors duration-300" />,
      accentGlow: "from-sky-400 via-blue-500 to-transparent",
      iconBoxBg: "bg-sky-50 group-hover:bg-[#26455E] border-sky-100/90 group-hover:border-[#26455E]",
      stepPill: "bg-sky-50 text-sky-700 border-sky-200/80",
    },
    {
      step: "02",
      title: "Inspeksi Lapangan",
      desc: "Auditor mengisi checklist digital langsung di lokasi toko, melampirkan foto temuan berkamera timestamp, dan tervalidasi oleh radius GPS.",
      tag: "GPS & Timestamp Kamera",
      icon: <Camera className="w-5 h-5 text-blue-600 group-hover:text-white transition-colors duration-300" />,
      accentGlow: "from-blue-500 via-sky-400 to-transparent",
      iconBoxBg: "bg-blue-50 group-hover:bg-[#26455E] border-blue-100/90 group-hover:border-[#26455E]",
      stepPill: "bg-blue-50 text-blue-700 border-blue-200/80",
    },
    {
      step: "03",
      title: "Scoring & Rekap Otomatis",
      desc: "Sistem langsung mengalkulasi persentase kepatuhan toko dan mengelompokkan temuan ke kategori Kritis, Major, atau Minor seketika.",
      tag: "Kalkulasi Skor Real-Time",
      icon: <BarChart3 className="w-5 h-5 text-indigo-600 group-hover:text-white transition-colors duration-300" />,
      accentGlow: "from-indigo-500 via-blue-400 to-transparent",
      iconBoxBg: "bg-indigo-50 group-hover:bg-[#26455E] border-indigo-100/90 group-hover:border-[#26455E]",
      stepPill: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    },
    {
      step: "04",
      title: "Resolusi & Monitoring",
      desc: "Store Manager menyelesaikan perbaikan temuan deviasi langsung di sistem hingga diverifikasi tuntas oleh Auditor sesuai standar SLA.",
      tag: "Tiket CAPA & SLA Selesai",
      icon: <ShieldCheck className="w-5 h-5 text-emerald-600 group-hover:text-white transition-colors duration-300" />,
      accentGlow: "from-emerald-400 via-teal-400 to-transparent",
      iconBoxBg: "bg-emerald-50 group-hover:bg-[#26455E] border-emerald-100/90 group-hover:border-[#26455E]",
      stepPill: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    },
  ];

  const faqs = [
    {
      question: "Apa itu platform StoreAudit dan apa keunggulannya?",
      answer:
        "StoreAudit adalah platform sistem monitoring dan audit toko terpadu yang mengotomasi inspeksi operasional ritel, memantau kepatuhan SOP cabang secara konsisten, serta menyajikan analitik performa toko secara real-time tanpa rekap manual.",
    },
    {
      question: "Bagaimana sistem validasi GPS dan foto bukti anti-fraud bekerja?",
      answer:
        "Sistem secara otomatis memvalidasi radius koordinat GPS auditor saat berada di toko fisik. Setiap foto bukti temuan diambil langsung melalui kamera aplikasi dengan metadata tanggal, waktu presisi, dan lokasi geolokasi yang terkunci.",
    },
    {
      question: "Apakah platform mendukung ekspansi banyak cabang (multi-branch)?",
      answer:
        "Ya, StoreAudit mendukung ribuan cabang toko secara terpusat dengan sistem hierarki wilayah (regional/area) serta manajemen hak akses bertingkat bagi Super Admin, Admin, Staff.",
    },
    {
      question: "Bagaimana skema harga dan paket langganan StoreAudit?",
      answer:
        "StoreAudit menawarkan paket fleksibel (Lite 1/3, Standard 2/10, dan Enterprise 3/20) yang disesuaikan dengan jumlah workspace dan cabang toko aktif Anda, serta opsi Demo 7 Hari / Free Tier (1/1) bagi pengguna yang memenuhi syarat.",
    },
    {
      question: "Bagaimana cara login dan mulai menggunakan platform?",
      answer:
        "Super Admin, Area Manager, maupun Auditor dapat langsung masuk melalui tombol 'Masuk' di navigasi atas atau menuju ke halaman login menggunakan akun resmi yang telah didaftarkan.",
    },
  ];

  return (
    <div
      id="home"
      className="min-h-screen bg-[#dce7f0] text-slate-900 font-sans selection:bg-[#26455E] selection:text-white scroll-mt-0 relative"
    >
      <Toaster position="top-center" offset={78} richColors />
      {/* =========================================================================
          1. FLOATING PILL LIQUID GLASS NAVBAR (Dynamic Translucent Glass Capsule)
         ========================================================================= */}
      <header className="fixed top-5 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
        <div
          className={`pointer-events-auto flex items-center justify-between gap-3 sm:gap-6 px-3.5 sm:px-5 py-2 rounded-full backdrop-blur-2xl transition-all duration-300 max-w-4xl w-full ${isOverDark
            ? "bg-white/15 border border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.35)]"
            : "bg-slate-900/10 hover:bg-slate-900/15 border border-white/60 shadow-[0_8px_32px_rgba(38,69,94,0.12)]"
            }`}
        >
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-3">
            <a
              href="#home"
              onClick={(e) => scrollToSection(e, "#home")}
              className="flex items-center gap-2.5 cursor-pointer group select-none"
            >
              <div
                className={`w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform bg-[#0a2342] ${isOverDark ? "ring-1 ring-white/40" : "ring-1 ring-slate-900/10"
                  }`}
              >
                <Image
                  src="/audit-pro-logo.jpg"
                  alt="Logo Audit Pro"
                  width={40}
                  height={45}
                  unoptimized
                  className="w-full h-full object-cover object-[50%_46%] scale-[1.22]"
                />
              </div>
              <span
                className={`text-sm sm:text-base font-bold tracking-tight transition-colors duration-300 ${isOverDark ? "text-white" : "text-slate-900"
                  }`}
              >
                Audit Pro
              </span>
            </a>
            {/* Divider */}
            <div
              className={`hidden md:block w-px h-4 mx-1 transition-colors duration-300 ${isOverDark ? "bg-white/30" : "bg-slate-400/40"
                }`}
            />
          </div>

          {/* Navigation Links (Pill Inside with Dynamic Contrast) */}
          <nav
            className={`hidden md:flex items-center gap-6 lg:gap-8 text-xs sm:text-[13px] font-medium transition-colors duration-300 ${isOverDark ? "text-slate-200" : "text-slate-700"
              }`}
          >
            <a
              href="#home"
              onClick={(e) => scrollToSection(e, "#home")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>Home</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
            <a
              href="#fitur"
              onClick={(e) => scrollToSection(e, "#fitur")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>Fitur</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
            <a
              href="#alur"
              onClick={(e) => scrollToSection(e, "#alur")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>Alur Kerja</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
            <a
              href="#keunggulan"
              onClick={(e) => scrollToSection(e, "#keunggulan")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>Keunggulan</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
            <a
              href="#pricing"
              onClick={(e) => scrollToSection(e, "#pricing")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>Harga</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
            <a
              href="#faq"
              onClick={(e) => scrollToSection(e, "#faq")}
              className={`relative py-1 transition-colors group ${isOverDark ? "hover:text-white" : "hover:text-[#26455E]"
                }`}
            >
              <span>FAQ</span>
              <span
                className={`absolute bottom-0 left-0 w-full h-0.5 scale-x-0 origin-left transition-transform duration-300 ease-out group-hover:scale-x-100 rounded-full ${isOverDark ? "bg-white" : "bg-[#26455E]"
                  }`}
              />
            </a>
          </nav>

          {/* Right Action: Masuk + Registrasi Button / Profil Super Admin */}
          {isMounted && currentUser ? (
            <motion.div
              className="flex items-center gap-2"
              animate={
                isProfileShaking
                  ? { x: [0, -8, 8, -7, 7, -4, 4, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.45, ease: "easeInOut" }}
            >
              <Link
                href={
                  isSuperAdminUnpaid(currentUser)
                    ? "/langganan"
                    : getHomeRouteForRole(currentUser.role)
                }
                className={`group flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full transition-all border shadow-xs ${
                  isProfileShaking
                    ? "border-rose-400 ring-2 ring-rose-400/50 bg-rose-50/90 text-rose-900"
                    : isOverDark
                      ? "bg-white/15 hover:bg-white/25 border-white/25 text-white shadow-[0_4px_16px_rgba(0,0,0,0.2)]"
                      : "bg-white/85 hover:bg-white border-slate-200/90 text-slate-800 shadow-xs hover:shadow-md"
                }`}
                title={
                  isSuperAdminUnpaid(currentUser)
                    ? "Buka status langganan & aktivasi akun (menu operasional terkunci)"
                    : "Buka Dashboard / Workspace"
                }
              >
                {/* Avatar */}
                <div className="w-7 h-7 rounded-full bg-[#26455E] text-white text-[11px] font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-xs ring-1 ring-white/30">
                  {userAvatar ? (
                    <img
                      src={userAvatar}
                      alt={currentUser.fullName || "User"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{getInitials(currentUser.fullName || "Super Admin")}</span>
                  )}
                </div>

                {/* Name & Role */}
                <div className="flex flex-col text-left leading-tight max-w-[110px] sm:max-w-[150px]">
                  <span className="text-xs font-bold truncate">
                    {currentUser.fullName || "Super Admin"}
                  </span>
                  <span
                    className={`text-[10px] font-medium truncate ${isOverDark ? "text-white/75" : "text-slate-500"
                      }`}
                  >
                    {currentUser.role || "Super Admin"}
                  </span>
                </div>

                {/* Arrow Icon */}
                <ChevronRight
                  className={`w-3.5 h-3.5 shrink-0 ml-0.5 transition-transform duration-200 group-hover:translate-x-0.5 ${isOverDark ? "text-white/70" : "text-slate-400"
                    }`}
                />
              </Link>
            </motion.div>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className={`text-xs font-semibold px-2.5 py-1 transition-colors ${isOverDark ? "text-white/90 hover:text-white" : "text-slate-700 hover:text-[#26455E]"
                  }`}
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className={`px-4 sm:px-5 py-2 text-xs font-bold rounded-full shadow-sm hover:shadow transition-all whitespace-nowrap ${isOverDark
                  ? "bg-white hover:bg-slate-100 text-[#26455E]"
                  : "bg-[#26455E] hover:bg-[#1a3143] text-white"
                  }`}
              >
                Registrasi
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* =========================================================================
          2. HERO SECTION (Modern Clean SaaS - Stripe/Linear Inspired Bento-Grid)
         ========================================================================= */}
      <section className="relative pt-32 pb-24 lg:pt-40 lg:pb-32 overflow-hidden">
        {/* Soft Ambient Background Aura */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[600px] pointer-events-none opacity-45">
          <div className="absolute top-[-8%] left-[18%] w-[500px] h-[500px] rounded-full bg-[#26455E]/15 blur-[120px]" />
          <div className="absolute top-[15%] right-[12%] w-[420px] h-[420px] rounded-full bg-sky-400/20 blur-[110px]" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            {/* Headline with Animated Hero Word-Rotating Typography */}
            <h1 className="text-4xl sm:text-6xl lg:text-[68px] font-black tracking-tight sm:tracking-tighter text-slate-900 leading-[1.12]">
              Optimalkan Kepatuhan &amp;{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#26455E] via-sky-600 to-[#142636]">
                Standar Operasional
              </span>
              <span className="relative flex w-full justify-center items-center overflow-hidden text-center h-[42px] sm:h-[60px] lg:h-[70px] mt-2 sm:mt-3">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={titleNumber}
                    initial={{ y: 25, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -25, opacity: 0 }}
                    transition={{ duration: 0.35, ease: "easeInOut" }}
                    className="absolute text-3xl sm:text-5xl lg:text-[58px] font-black text-slate-900 tracking-tight leading-none"
                  >
                    {titles[titleNumber]}
                  </motion.span>
                </AnimatePresence>
              </span>
            </h1>

            {/* Subtitle */}
            <p className="mt-3 sm:mt-4 text-base sm:text-lg lg:text-xl text-slate-600 font-normal leading-relaxed max-w-2xl mx-auto">
              Tingkatkan efisiensi inspeksi cabang toko, validasi temuan dengan bukti foto
              dan GPS real-time, serta analisa kepatuhan seluruh jaringan dalam satu
              platform terpusat.
            </p>

            {/* CTA Buttons */}
            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4">
              {isMounted && currentUser ? (
                <>
                  <Link
                    href={
                      isSuperAdminUnpaid(currentUser)
                        ? isSuperAdminSubscriptionExpired(currentUser) ||
                          isSuperAdminPendingDemo(currentUser) ||
                          isSuperAdminDemoRejected(currentUser)
                          ? "/langganan"
                          : "/#pricing"
                        : getHomeRouteForRole(currentUser.role)
                    }
                    onClick={handleBlockedDashboardClick}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#26455E] hover:bg-[#1b3245] text-white font-bold text-sm shadow-[0_4px_20px_rgba(38,69,94,0.3)] hover:shadow-[0_6px_25px_rgba(38,69,94,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2.5 group"
                  >
                    <span>Masuk ke Workspace</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                  <Link
                    href="/langganan"
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm border border-slate-200/90 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Status Langganan</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/register"
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#26455E] hover:bg-[#1b3245] text-white font-bold text-sm shadow-[0_4px_20px_rgba(38,69,94,0.3)] hover:shadow-[0_6px_25px_rgba(38,69,94,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2.5 group"
                  >
                    <span>Daftar Akun Baru</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                  <Link
                    href="/login"
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm border border-slate-200/90 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2"
                  >
                    <span>Masuk ke Akun</span>
                  </Link>
                </>
              )}
            </div>

            {/* Micro Trust Points (Stripe style) */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs font-medium text-slate-500 select-none">
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bebas Biaya Setup Awal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Geofencing GPS Presisi</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Siap Multi-Cabang Skala Besar</span>
              </div>
            </div>
          </div>

          {/* =========================================================================
              HERO VISUAL: Centered Editorial Header + Large Dashboard Preview
             ========================================================================= */}
          <div className="mt-16 sm:mt-20 max-w-5xl mx-auto">
            {/* Centered Headline & Short Explanation Above Image */}
            <div className="max-w-3xl mx-auto text-center mb-8 sm:mb-10 px-2">
              <h2 className="text-2xl sm:text-4xl lg:text-[40px] font-extrabold text-[#142636] tracking-tight leading-[1.2]">
                Satu Pusat Kendali untuk Audit &amp; Kepatuhan Seluruh Cabang
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                <span className="font-semibold text-[#0284c7] underline decoration-[#0284c7]/40 underline-offset-4">
                  Dashboard Monitoring Audit Pro
                </span>{" "}
                merangkum seluruh aktivitas inspeksi lapangan secara real-time. Dari progres penyelesaian jadwal, tren kepatuhan mingguan, peringkat skor gerai, hingga prioritas temuan — semua tersaji untuk keputusan bisnis yang lebih cepat dan terukur.
              </p>

              {/* Variasi Sorotan Fitur Dashboard */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                  Filter Tanggal &amp; Workspace
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Status &amp; Tren Mingguan
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#26455E]" />
                  Skor Performa per Toko
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Analisis Prioritas Temuan
                </span>
              </div>
            </div>

            {/* Large Centered Dashboard Screenshot */}
            <div className="p-2 sm:p-3 rounded-[26px] bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_25px_65px_-15px_rgba(38,69,94,0.2)] ring-1 ring-slate-900/5">
              <div className="rounded-[18px] bg-white border border-slate-200/90 overflow-hidden shadow-xs">
                <Image
                  src="/Dashboard Monitoring.jpeg"
                  alt="Tampilan Dashboard Monitoring Admin Audit Pro"
                  width={2464}
                  height={1690}
                  quality={100}
                  unoptimized
                  priority
                  className="w-full h-auto block"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          3. STATS BAR
         ========================================================================= */}
      <section data-theme="dark" className="relative z-10 bg-[#142636] text-white py-12 border-y border-[#101d28] shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#ffffff] drop-shadow-sm">
                500+
              </p>
              <p className="text-xs sm:text-sm text-[#ffffff] font-medium mt-1">
                Toko Cabang Terpantau
              </p>
            </div>
            <div>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#ffffff] drop-shadow-sm">
                45%
              </p>
              <p className="text-xs sm:text-sm text-[#ffffff] font-medium mt-1">
                Penurunan Deviasi SOP
              </p>
            </div>
            <div>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#ffffff] drop-shadow-sm">
                3x
              </p>
              <p className="text-xs sm:text-sm text-[#ffffff] font-medium mt-1">
                Laporan Terbit Lebih Cepat
              </p>
            </div>
            <div>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#ffffff] drop-shadow-sm">
                99.8%
              </p>
              <p className="text-xs sm:text-sm text-[#ffffff] font-medium mt-1">
                Akurasi Validasi Geotag
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          4. KEY FEATURES SECTION (Eye-Catching Modern Bento Grid)
         ========================================================================= */}
      <section id="fitur" className="pt-20 sm:pt-28 pb-16 sm:pb-24 bg-transparent scroll-mt-0 relative overflow-hidden">
        {/* Subtle Ambient Radial Glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-7xl h-96 bg-[radial-gradient(ellipse_60%_50%_at_50%_50%,rgba(56,189,248,0.12),transparent_75%)] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Section Header with Modern Floating Pill */}
          <div className="text-center max-w-3xl mx-auto mb-16 sm:mb-20">
            <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-slate-900 tracking-tight leading-tight">
              Segala Kebutuhan Audit Toko dalam <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#26455E] via-sky-600 to-[#26455E]">Satu Platform</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-4 max-w-2xl mx-auto leading-relaxed">
              Dirancang khusus untuk mendukung operasional ritel multi-cabang yang menuntut kecepatan inspeksi, presisi anti-fraud, dan kepatuhan SOP standar tinggi.
            </p>
          </div>

          {/* Eye-Catching Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {features.map((item, idx) => (
              <div
                key={idx}
                className="group relative rounded-[26px] p-px transition-all duration-500 hover:-translate-y-2 flex flex-col"
              >
                {/* Outer Glow & Gradient Border on Hover */}
                <div
                  className={`absolute -inset-0.5 rounded-[28px] bg-gradient-to-b ${item.accentGlow} opacity-0 group-hover:opacity-100 blur-sm transition-all duration-500 pointer-events-none`}
                />
                <div
                  className={`absolute inset-0 rounded-[26px] bg-gradient-to-b ${item.accentGlow} opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`}
                />

                {/* Inner Card Container */}
                <div className="relative z-10 w-full h-full rounded-[25px] bg-white p-7 sm:p-8 border border-slate-200/90 group-hover:border-transparent shadow-xs group-hover:shadow-[0_20px_45px_rgba(38,69,94,0.14)] transition-all duration-500 flex flex-col justify-between overflow-hidden">
                  {/* Subtle Card Grid Pattern */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#00000004_1px,transparent_1px),linear-gradient(to_bottom,#00000004_1px,transparent_1px)] bg-[size:22px_22px] pointer-events-none opacity-40" />

                  <div className="relative z-10">
                    {/* Top Row: Icon Squircle + Modern Pill Badge */}
                    <div className="flex items-center justify-between gap-3 mb-6">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-xs transition-all duration-300 group-hover:scale-110 group-hover:shadow-md ${item.iconBoxBg}`}
                      >
                        {item.icon}
                      </div>
                      <span
                        className={`text-[11px] font-extrabold uppercase px-3 py-1 rounded-full border tracking-wider transition-colors duration-300 shadow-2xs ${item.badgePill}`}
                      >
                        {item.badge}
                      </span>
                    </div>

                    {/* Title & Description */}
                    <h3 className="text-xl font-bold text-slate-900 group-hover:text-[#26455E] tracking-tight transition-colors duration-300">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-3">
                      {item.description}
                    </p>
                  </div>

                  {/* Bottom Micro Highlight Pill */}
                  <div className="relative z-10 mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-[11px] font-bold text-slate-500 group-hover:text-[#26455E] transition-colors duration-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 group-hover:scale-125 transition-transform duration-300" />
                    <span>{item.highlight}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. WORKFLOW STEPS SECTION (Eye-Catching Modern Visual Flow)
         ========================================================================= */}
      <section
        id="alur"
        className="pt-20 sm:pt-28 pb-20 sm:pb-28 bg-gradient-to-b from-[#f8fafc] via-white to-[#f1f5f9] scroll-mt-0 border-y border-slate-200/70 relative overflow-hidden"
      >
        {/* Subtle Ambient Radial Lighting & Grid Mesh */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-[radial-gradient(ellipse_80%_50%_at_50%_0%,rgba(56,189,248,0.18),transparent_75%)] pointer-events-none" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#26455e08_1px,transparent_1px),linear-gradient(to_bottom,#26455e08_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none opacity-80" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Section Header with Modern Pill Badge */}
          <div className="text-center max-w-3xl mx-auto mb-16 sm:mb-20">
            <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-slate-900 tracking-tight leading-tight">
              Alur Kerja Modern <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#26455E] via-sky-600 to-[#26455E]">Audit Toko Digital</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-4 max-w-2xl mx-auto leading-relaxed">
              Sistem terintegrasi dari perencanaan jadwal, inspeksi GPS anti-fraud, rekap analitik otomatis, hingga penyelesaian tindakan perbaikan tuntas.
            </p>
          </div>

          {/* Workflow Cards Grid with Interactive Flow Track */}
          <div className="relative">
            {/* Desktop Connecting Flow Track Line */}
            <div className="hidden lg:block absolute top-[52px] left-[8%] right-[8%] h-[3px] bg-gradient-to-r from-sky-300 via-blue-400 to-emerald-300 pointer-events-none z-0 rounded-full opacity-60" />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-7 relative z-10">
              {workflowSteps.map((step, idx) => (
                <div
                  key={idx}
                  className="group relative rounded-[26px] p-px transition-all duration-500 hover:-translate-y-2.5 flex flex-col"
                >
                  {/* Outer Gradient Border & Glow on Hover */}
                  <div
                    className={`absolute -inset-0.5 rounded-[28px] bg-gradient-to-b ${step.accentGlow} opacity-0 group-hover:opacity-100 blur-sm transition-all duration-500 pointer-events-none`}
                  />
                  <div
                    className={`absolute inset-0 rounded-[26px] bg-gradient-to-b ${step.accentGlow} opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`}
                  />

                  {/* Card Container Inner */}
                  <div className="relative z-10 w-full h-full rounded-[25px] bg-white p-6 sm:p-7 border border-slate-200/90 group-hover:border-transparent shadow-xs group-hover:shadow-[0_22px_48px_rgba(38,69,94,0.16)] transition-all duration-500 flex flex-col justify-between overflow-hidden">
                    {/* Subtle Card Grid Pattern */}
                    <div className="absolute inset-0 bg-[linear-gradient(to_right,#00000005_1px,transparent_1px),linear-gradient(to_bottom,#00000005_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none opacity-40" />

                    {/* Oversized Faint Watermark Step Number */}
                    <span className="absolute -bottom-3 -right-2 text-7xl font-black text-slate-100/80 group-hover:text-blue-50/70 select-none pointer-events-none transition-colors duration-500 font-mono tracking-tighter">
                      {step.step}
                    </span>

                    <div className="relative z-10">
                      {/* Top Row: Icon + Step Pill */}
                      <div className="flex items-center justify-between gap-3 mb-5">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-xs transition-all duration-300 group-hover:scale-110 group-hover:shadow-md ${step.iconBoxBg}`}
                        >
                          {step.icon} 
                        </div>
                        <span
                          className={`text-[11px] font-extrabold uppercase px-3 py-1 rounded-full border tracking-wider transition-colors duration-300 shadow-2xs ${step.stepPill}`}
                        >
                          Langkah {step.step}
                        </span>
                      </div>

                      {/* Title & Description */}
                      <h3 className="text-lg font-bold text-slate-900 group-hover:text-[#26455E] tracking-tight transition-colors duration-300">
                        {step.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-2.5">
                        {step.desc}
                      </p>
                    </div>

                    {/* Bottom Micro Highlight Pill */}
                    <div className="relative z-10 mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-[11px] font-bold text-slate-500 group-hover:text-[#26455E] transition-colors duration-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 group-hover:scale-125 transition-transform duration-300" />
                      <span>{step.tag}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. COMPARISON: TRADITIONAL VS STOREAUDIT
         ========================================================================= */}
      <section id="keunggulan" className="pt-20 sm:pt-24 pb-16 sm:pb-20 bg-transparent scroll-mt-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-wider text-[#26455E]">
              Mengapa StoreAudit?
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight mt-2">
              Transformasi dari Audit Manual ke Sistem Terintegrasi
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Traditional Audit */}
            <div className="bg-white p-7 rounded-2xl border border-red-200">
              <span className="text-xs font-bold text-red-600 uppercase tracking-wider">
                Audit Manual / Konvensional
              </span>
              <ul className="mt-5 space-y-3.5 text-sm text-slate-600">
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold">✕</span>
                  <span>Formulir kertas bertumpuk dan rawan hilang atau rusak.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold">✕</span>
                  <span>Tidak ada validasi lokasi, risiko auditor tidak hadir ke toko.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold">✕</span>
                  <span>Rekap data membutuhkan waktu berhari-hari via spreadsheet.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold">✕</span>
                  <span>Tindak lanjut temuan sering terlewat tanpa pelacakan status.</span>
                </li>
              </ul>
            </div>

            {/* StoreAudit Digital */}
            <div className="bg-[#26455E] text-white p-7 rounded-2xl shadow-xl border border-[#26455E]">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                Dengan StoreAudit System
              </span>
              <ul className="mt-5 space-y-3.5 text-sm text-slate-100">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>100% digital, formulir dinamis dapat diakses di tablet/smartphone.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Geotagging GPS otomatis &amp; timestamp foto anti-rekayasa.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Laporan PDF &amp; skor audit keluar instan seketika inspeksi selesai.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Sistem tiket CAPA dengan SLA jelas untuk Store Manager.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          PRICING SECTION (Clean Light Theme with Elegant Glow & Accents)
         ========================================================================= */}
      <section
        id="pricing"
        className="relative pt-20 sm:pt-24 pb-20 sm:pb-24 bg-transparent text-slate-900 overflow-hidden scroll-mt-0 border-b border-slate-200/50"
      >
        {/* Subtle Ambient Backlight Glows for Light Theme */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-b from-sky-200/30 via-slate-200/20 to-transparent blur-3xl pointer-events-none rounded-full" />
        <div className="absolute top-1/2 left-1/3 -translate-x-1/2 w-[350px] h-[250px] bg-sky-300/15 blur-[100px] pointer-events-none rounded-full" />
        <div className="absolute top-1/2 right-1/3 translate-x-1/2 w-[350px] h-[250px] bg-indigo-200/15 blur-[100px] pointer-events-none rounded-full" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Big Stylized "Pricing" Watermark / Title (Light Mode) */}
          <div className="text-center relative select-none">
            <h1 className="text-6xl sm:text-7xl md:text-8xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-slate-900 via-slate-800 to-slate-300/40 leading-none">
              Harga
            </h1>
            <p className="mt-3 text-xs sm:text-sm font-semibold text-[#26455E] uppercase tracking-widest max-w-xl mx-auto">
              Paket Fleksibel &amp; Terukur Sesuai Jumlah Cabang Toko Anda
            </p>
          </div>

          {/* Monthly / Yearly Billing Toggle (Animated Pill Tab from 21st.dev) */}
          <div className="mt-6 sm:mt-7 flex items-center justify-center">
            <div className="relative inline-flex items-center p-1.5 rounded-full bg-white/90 border border-slate-200/90 shadow-sm backdrop-blur-md select-none">
              <button
                type="button"
                onClick={() => setIsYearly(false)}
                className={`px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-300 cursor-pointer ${!isYearly
                  ? "bg-[#26455E] text-white shadow-md shadow-[#26455E]/20"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setIsYearly(true)}
                className={`flex items-center gap-2 px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-300 cursor-pointer ${isYearly
                  ? "bg-[#26455E] text-white shadow-md shadow-[#26455E]/20"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                <span>Tahunan</span>
                <span
                  className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full transition-colors ${isYearly
                    ? "bg-sky-400 text-[#142636]"
                    : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    }`}
                >
                  Hemat 20%
                </span>
              </button>
            </div>
          </div>

          {/* Pricing Cards Grid */}
          <div className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7 items-stretch max-w-5xl mx-auto">
            {SUBSCRIPTION_PLANS_CATALOG.map((plan) => (
              <div
                key={plan.id}
                className={`relative group rounded-[28px] p-px transition-all duration-500 flex flex-col ${
                  plan.isPopular
                    ? "hover:-translate-y-2 md:-translate-y-2"
                    : "hover:-translate-y-1.5"
                }`}
              >
                {/* Popular Floating Badge */}
                {plan.isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#26455E] to-sky-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-md whitespace-nowrap">
                    Paling Populer
                  </div>
                )}

                {/* Outer Glow & Gradient Border on Hover */}
                <div
                  className={`absolute -inset-0.5 rounded-[30px] opacity-0 group-hover:opacity-100 blur-sm transition-all duration-500 pointer-events-none ${
                    plan.isPopular
                      ? "bg-gradient-to-b from-[#26455E] via-sky-400 to-blue-500 group-hover:blur-md"
                      : plan.id === "enterprise"
                      ? "bg-gradient-to-b from-blue-600 via-sky-400 to-transparent"
                      : "bg-gradient-to-b from-sky-400 via-blue-400 to-transparent"
                  }`}
                />
                <div
                  className={`absolute inset-0 rounded-[28px] opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none ${
                    plan.isPopular
                      ? "bg-gradient-to-b from-[#26455E] via-sky-400 to-[#26455E]"
                      : plan.id === "enterprise"
                      ? "bg-gradient-to-b from-blue-600 via-sky-300 to-transparent"
                      : "bg-gradient-to-b from-sky-400 via-blue-300 to-transparent"
                  }`}
                />

                {/* Card Container Inner */}
                <div
                  className={`relative z-10 w-full h-full rounded-[27px] p-7 sm:p-8 bg-white group-hover:border-transparent transition-all duration-500 flex flex-col justify-between overflow-hidden ${
                    plan.isPopular
                      ? "border-2 border-[#26455E]/35 shadow-md group-hover:shadow-[0_20px_45px_rgba(38,69,94,0.25)]"
                      : "border border-slate-200/90 shadow-sm group-hover:shadow-[0_16px_36px_rgba(56,189,248,0.18)]"
                  }`}
                >
                  {/* Subtle Grid Mask Background Effect */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#00000008_1px,transparent_1px),linear-gradient(to_bottom,#00000008_1px,transparent_1px)] bg-[size:28px_28px] opacity-70 [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,#000_70%,transparent_110%)] pointer-events-none rounded-[27px]" />

                  <div className="relative z-10">
                    {/* Title & Price Header */}
                    <div className="mb-5">
                      <span
                        className={`inline-block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${
                          plan.isPopular
                            ? "text-sky-600"
                            : plan.id === "enterprise"
                            ? "text-blue-700"
                            : "text-slate-400"
                        }`}
                      >
                        {plan.tag}
                      </span>
                      <h3 className="text-2xl sm:text-[28px] font-black tracking-tight text-slate-900 group-hover:text-[#26455E] transition-colors duration-300 leading-tight">
                        {plan.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {plan.description}
                      </p>

                      <div className="mt-4 pt-4 border-t border-slate-100">
                        <div className="flex items-baseline gap-1.5">
                          <NumberFlow
                            value={isYearly ? plan.yearlyPrice : plan.monthlyPrice}
                            locales="id-ID"
                            format={{
                              style: "currency",
                              currency: "IDR",
                              maximumFractionDigits: 0,
                            }}
                            className="text-xl sm:text-2xl font-bold text-[#26455E] tracking-tight tabular-nums"
                          />
                          <span className="text-xs sm:text-sm font-medium text-slate-400 whitespace-nowrap">
                            {isYearly ? "/tahun" : "/bulan"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium mt-1">
                          {isYearly ? plan.yearlySubtext : plan.monthlySubtext}
                        </p>
                      </div>
                    </div>

                    <div className="h-px bg-slate-100 my-5" />

                    {/* Features List */}
                    <ul className="space-y-2.5 text-xs sm:text-[13px] text-slate-600">
                      {plan.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-300 ${
                              plan.isPopular
                                ? "bg-sky-50 group-hover:bg-sky-100"
                                : "bg-slate-100"
                            }`}
                          >
                            <CheckCircle2
                              className={`w-3.5 h-3.5 transition-colors duration-300 ${
                                plan.isPopular
                                  ? "text-sky-600"
                                  : "text-slate-700"
                              }`}
                            />
                          </div>
                          <span
                            className={`leading-snug ${
                              idx < 2 ? "font-semibold text-slate-800" : ""
                            }`}
                          >
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Bottom CTA Button */}
                  <div className="relative z-10 mt-7 pt-4">
                    <Link
                      href={getPackageActionUrl(plan.name, plan.monthlyPrice, plan.yearlyPrice)}
                      onClick={() => handlePackageSelect(plan.name)}
                      className="group/btn w-full py-3 px-4 rounded-full border-2 border-[#26455E] text-xs font-bold tracking-wide transition-all duration-300 text-center flex items-center justify-center gap-1.5 shadow-xs group-hover:shadow-[0_4px_18px_rgba(38,69,94,0.35)] bg-white group-hover:bg-[#26455E] text-[#26455E] group-hover:text-white"
                    >
                      <span>{plan.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover/btn:translate-x-1" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Info Strip: Demo 7 Hari & Free Tier (1/1) */}
          <div className="mt-7 max-w-5xl mx-auto rounded-2xl border border-slate-200/90 bg-white/85 backdrop-blur-xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 text-[#26455E] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-sky-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Demo 7 Hari &amp; Masa Tenggang Free Tier (Kuota 1/1)
                </h4>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Pengguna baru berhak mengajukan <strong>Demo 7 Hari</strong> (dengan persetujuan Divisi Teknis), dan pelanggan berbayar mendapat 1x masa tenggang <strong>Free Tier 7 Hari</strong> dengan kuota <strong>1 workspace &amp; 1 toko aktif (1/1)</strong> untuk fitur operasional inti (tanpa Tanya AI).
                </p>
              </div>
            </div>
            <Link
              href={isMounted && currentUser ? "/langganan" : "/register"}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-[#26455E] text-[#26455E] hover:text-white text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
            >
              <span>{isMounted && currentUser ? "Lihat Status Demo" : "Daftar & Ajukan Demo"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6.5. MOBILE APP SHOWCASE SECTION (Di antara Harga dan FAQ)
         ========================================================================= */}
      <section
        id="mobile-app"
        className="py-16 sm:py-24 bg-transparent scroll-mt-0 relative overflow-hidden border-t border-slate-300/40"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Centered Header */}
          <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-700 bg-sky-50 border border-sky-200/80 px-3 py-1 rounded-full mb-3">
              Tampilan Aplikasi Mobile Auditor
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Eksekusi Audit Langsung dari Genggaman Staf Toko
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Staf lapangan cukup membuka jadwal shift di ponsel, membaca instruksi khusus admin, memotret bukti kondisi toko secara real-time, dan mengirimkan laporan tervalidasi GPS.
            </p>

            {/* Sorotan Kemampuan Aplikasi Mobile */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Validasi Radius GPS
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                Foto Bukti Real-Time
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Instruksi Shift Harian
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#26455E]" />
                Riwayat Tersinkron
              </span>
            </div>
          </div>
        </div>

        {/* Showcase Mockup HP 3D Isometric Full-Width (Sedikit Mepet ke Pinggir, Tanpa Card Belakang) */}
        <div className="relative w-full h-[460px] sm:h-[580px] lg:h-[680px] flex items-center justify-center overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_7%,black_93%,transparent)]">
          {/* Sorotan Halus di Belakang HP Utama */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_55%_at_50%_50%,rgba(255,255,255,0.85),transparent_75%)] pointer-events-none" />

          {/* Grid HP 3D Isometric (Diperbesar & Mepet ke Pinggir) */}
          <div
            className="relative flex items-center justify-center gap-6 sm:gap-9 lg:gap-11 scale-[0.76] sm:scale-[0.98] lg:scale-[1.12] xl:scale-[1.18]"
            style={{
              transform: "perspective(1500px) rotateX(42deg) rotateY(-8deg) rotateZ(-36deg)",
              transformStyle: "preserve-3d",
            }}
          >
            {/* Kolom Kiri */}
            <div className="hidden sm:flex flex-col gap-7 -translate-y-20">
              <PhoneFrame>
                <StaffHistoryScreen />
              </PhoneFrame>
              <PhoneFrame>
                <StaffExecutionScreen />
              </PhoneFrame>
            </div>

            {/* Kolom Tengah (HP Utama di Tengah) */}
            <div className="flex flex-col gap-7">
              <PhoneFrame className="hidden md:block">
                <StaffExecutionScreen />
              </PhoneFrame>
              <PhoneFrame elevated>
                <StaffChecklistHomeScreen />
              </PhoneFrame>
              <PhoneFrame className="hidden md:block">
                <StaffHistoryScreen />
              </PhoneFrame>
            </div>

            {/* Kolom Kanan */}
            <div className="hidden sm:flex flex-col gap-7 translate-y-16">
              <PhoneFrame>
                <StaffExecutionScreen />
              </PhoneFrame>
              <PhoneFrame>
                <StaffHistoryScreen />
              </PhoneFrame>
            </div>
          </div>
        </div>

        {/* Tombol Store (Google Play & App Store) + Barcode / QR Code di Bawah Mockup HP */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 sm:mt-10 relative z-10 flex flex-col items-center gap-5 text-center">
          {/* Ajakan Khusus Staff untuk Download Aplikasi */}
          <div className="max-w-xl">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              Khusus Staff &amp; Auditor Toko — Download Aplikasi di Sini
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              Staff lapangan dapat langsung mengunduh aplikasi melalui Google Play, App Store, atau scan QR Code di bawah ini untuk mulai mengerjakan jadwal audit toko.
            </p>
          </div>

          {/* 2 Badge Aplikasi */}
          <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            {/* Google Play Badge */}
            <button
              type="button"
              onClick={() =>
                toast.info("Aplikasi Android Audit Pro tersedia melalui unduhan resmi perusahaan.")
              }
              className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-black hover:bg-slate-900 border border-slate-700/90 text-white shadow-md hover:-translate-y-0.5 transition-all cursor-pointer min-w-[172px]"
            >
              <svg viewBox="0 0 24 24" className="w-7 h-7 shrink-0" aria-hidden="true">
                <path fill="#32BBFF" d="M3.6 1.8C3.2 2.2 3 2.8 3 3.6v16.8c0 .8.2 1.4.6 1.8l.1.1 9.4-9.4v-.2L3.7 1.7l-.1.1z" />
                <path fill="#32DE84" d="M16.2 15.1l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2-.1 0z" />
                <path fill="#FF3A44" d="M16.3 15.1L13.1 12 3.6 21.5c.4.4 1 .4 1.7 0l11-6.4z" />
                <path fill="#FFD000" d="M16.3 8.9L5.3 2.5C4.6 2.1 4 2.1 3.6 2.5L13.1 12l3.2-3.1z" />
              </svg>
              <div className="text-left leading-tight">
                <span className="block text-[9px] font-medium uppercase tracking-wider text-slate-300">
                  GET IT ON
                </span>
                <span className="block text-[15px] font-semibold tracking-tight text-white">
                  Google Play
                </span>
              </div>
            </button>

            {/* App Store Badge */}
            <button
              type="button"
              onClick={() =>
                toast.info("Aplikasi iOS Audit Pro tersedia melalui unduhan resmi perusahaan.")
              }
              className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-black hover:bg-slate-900 border border-slate-700/90 text-white shadow-md hover:-translate-y-0.5 transition-all cursor-pointer min-w-[172px]"
            >
              <span className="w-7 h-7 rounded-lg bg-[#0095ff] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4.5L6.5 16.5" />
                  <path d="M12 4.5l5.5 12" />
                  <path d="M5 14h14" />
                </svg>
              </span>
              <div className="text-left leading-tight">
                <span className="block text-[9px] font-medium tracking-tight text-slate-300">
                  Download on the
                </span>
                <span className="block text-[15px] font-semibold tracking-tight text-white">
                  App Store
                </span>
              </div>
            </button>
          </div>

          {/* QR Code / Barcode Download Resmi Staff */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-md">
              <Image
                src="/staff-app-qr.png"
                alt="QR Code Unduh Aplikasi Staff Audit Pro"
                width={1024}
                height={1024}
                quality={100}
                unoptimized
                className="w-32 h-32 sm:w-36 sm:h-36 block"
              />
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Scan QR Code untuk mengunduh aplikasi Staff (Android &amp; iOS)
            </p>
          </div>
        </div>
      </section>

      {/* =========================================================================
          7. FAQ SECTION (Seamless Background Matching Website Theme)
         ========================================================================= */}
      <section
        id="faq"
        className="pt-20 sm:pt-24 pb-20 sm:pb-24 bg-transparent text-slate-900 scroll-mt-0 border-t border-slate-300/40 relative overflow-hidden"
      >
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="text-center mb-12 sm:mb-14">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#26455E] mb-2">
              Pusat Informasi
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 max-w-lg mx-auto">
              Segala hal yang perlu Anda ketahui tentang sistem dan platform StoreAudit
            </p>
          </div>

          {/* FAQ Accordion Cards (Centered Single Column Layout) */}
          <div className="space-y-3.5 sm:space-y-4">
            {faqs.map((faq, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border transition-all duration-300 overflow-hidden ${isOpen
                    ? "border-[#26455E]/50 bg-white shadow-md ring-1 ring-[#26455E]/15"
                    : "border-slate-200/90 hover:border-slate-300 bg-white hover:bg-white/95 shadow-sm hover:shadow-md"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    className="w-full flex items-center justify-between px-6 py-4.5 sm:py-5 text-left cursor-pointer group select-none"
                  >
                    <span
                      className={`font-semibold text-sm sm:text-[15px] pr-4 transition-colors ${isOpen ? "text-[#26455E]" : "text-slate-800 group-hover:text-[#26455E]"
                        }`}
                    >
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180 text-[#26455E]" : "text-slate-400 group-hover:text-slate-600"
                        }`}
                    />
                  </button>

                  {/* Expandable Answer with smooth CSS grid transition */}
                  <div
                    className={`grid transition-all duration-300 ease-in-out ${isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                      }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-6 pb-5 pt-1 text-slate-600 text-sm leading-relaxed border-t border-slate-100">
                        {faq.answer}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =========================================================================
          8. CALL TO ACTION BANNER (Background #26455E)
         ========================================================================= */}
      <section data-theme="dark" className="bg-[#26455E] text-white py-16 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Siap Meningkatkan Standar Kepatuhan Toko Anda?
          </h2>
          <p className="mt-4 text-sm sm:text-base text-slate-200 max-w-2xl mx-auto leading-relaxed">
            Bergabunglah dengan ratusan jaringan toko ritel modern yang telah mengadopsi
            StoreAudit untuk proses audit yang lebih cepat, transparan, dan akurat.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/register"
              className="w-full sm:w-auto px-7 py-3.5 rounded-lg bg-white hover:bg-slate-100 text-[#26455E] font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <span>Daftar Akun Baru Sekarang</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto px-7 py-3.5 rounded-lg border border-white/30 hover:bg-white/10 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2"
            >
              <span>Sudah Punya Akun? Masuk</span>
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          9. FOOTER (Industry-Standard Multi-Column SaaS Layout)
         ========================================================================= */}
      <footer data-theme="dark" className="bg-slate-950 text-white pt-14 pb-10 border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10 pb-10 border-b border-slate-800">
            {/* Brand Column */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#26455E] to-sky-600 flex items-center justify-center text-white shadow-xs border border-white/10">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-lg font-extrabold tracking-tight text-white">
                  StoreAudit
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-sm">
                Platform audit checklist dan monitoring kepatuhan SOP operasional cabang toko dengan validasi GPS, enkripsi foto, dan laporan real-time.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-medium text-slate-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Operasional Real-Time • Enkripsi End-to-End</span>
              </div>
            </div>

            {/* Produk / Navigasi */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Navigasi
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li>
                  <a
                    href="#home"
                    onClick={(e) => scrollToSection(e, "#home")}
                    className="hover:text-white transition-colors"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="#fitur"
                    onClick={(e) => scrollToSection(e, "#fitur")}
                    className="hover:text-white transition-colors"
                  >
                    Fitur Utama
                  </a>
                </li>
                <li>
                  <a
                    href="#alur"
                    onClick={(e) => scrollToSection(e, "#alur")}
                    className="hover:text-white transition-colors"
                  >
                    Alur Kerja
                  </a>
                </li>
                <li>
                  <a
                    href="#keunggulan"
                    onClick={(e) => scrollToSection(e, "#keunggulan")}
                    className="hover:text-white transition-colors"
                  >
                    Keunggulan
                  </a>
                </li>
                <li>
                  <a
                    href="#pricing"
                    onClick={(e) => scrollToSection(e, "#pricing")}
                    className="hover:text-white transition-colors"
                  >
                    Harga Paket
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => scrollToSection(e, "#faq")}
                    className="hover:text-white transition-colors"
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Kapabilitas Sistem */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Kapabilitas Platform
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li>Checklist SOP &amp; Jadwal Shift</li>
                <li>Validasi Geotagging GPS &amp; Kamera</li>
                <li>Dashboard Monitoring Real-Time</li>
                <li>Ekspor Laporan PDF, Excel &amp; ZIP</li>
                <li>AI Audit Assistant (Standard+)</li>
              </ul>
            </div>

            {/* Akses & Mulai */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Akses &amp; Akun
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li>
                  <Link href="/login" className="hover:text-white transition-colors">
                    Portal Login
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-white transition-colors">
                    Registrasi Akun
                  </Link>
                </li>
                <li>
                  <Link
                    href={isMounted && currentUser ? "/langganan" : "/register"}
                    className="hover:text-white transition-colors"
                  >
                    Ajukan Demo 7 Hari
                  </Link>
                </li>
                <li>
                  <a
                    href="#pricing"
                    onClick={(e) => scrollToSection(e, "#pricing")}
                    className="hover:text-white transition-colors"
                  >
                    Bandingkan Paket
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3 text-center sm:text-left">
            <p>© 2026 StoreAudit • Audit Pro Enterprise Monitor. All rights reserved.</p>
            <p>Platform Monitoring &amp; Audit Operasional Toko (WIB / WITA / WIT)</p>
          </div>
        </div>
      </footer>

      {/* Card Sambutan Slide-Down Setelah Login Super Admin */}
      <SuperAdminWelcomeToast />

      {/* Modal Pemberitahuan Paket Langganan Telah Berakhir */}
      <ExpiredSubscriptionModal
        isOpen={showExpiredModal}
        user={currentUser}
        onClose={() => {
          expiredModalDismissedRef.current = true;
          setShowExpiredModal(false);
        }}
        onChooseOtherPlan={() => {
          scrollToPricing();
        }}
      />

      {/* Floating Back to Top Button */}
      {showBackToTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          className="fixed bottom-6 right-6 z-50 p-3 rounded-full bg-[#26455E] text-white shadow-lg hover:bg-[#1e384b] hover:shadow-xl transition-all duration-300 focus:outline-none cursor-pointer flex items-center justify-center group"
        >
          <ArrowUp className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform" />
        </button>
      )}
    </div>
  );
}