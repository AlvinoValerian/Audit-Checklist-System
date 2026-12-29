"use client";

import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Menu,
  X,
  User,
  XCircle,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { annotate, annotationGroup } from "rough-notation";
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

declare global {
  interface Window {
    hallmarkSlots?: (mapping: Record<string, string | { src: string; alt?: string }>) => void;
  }
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface PhoneFrameProps {
  children: React.ReactNode;
  fullBleedScreenshot?: boolean;
}

function PhoneFrame({ children, fullBleedScreenshot = false }: PhoneFrameProps) {
  return (
    <div className="hm-phone-frame">
      <div className="cr-phone-screen">
        {fullBleedScreenshot ? (
          <>
            <span className="cr-phone-island-overlay" aria-hidden="true" />
            {children}
          </>
        ) : (
          <>
            <div className="cr-phone-statusbar" aria-hidden="true">
              <span>09:41</span>
              <span className="cr-phone-island" />
              <span>GPS 4 m</span>
            </div>
            {children}
            <div className="cr-phone-homebar-wrap" aria-hidden="true">
              <span className="cr-phone-homebar" />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StaffChecklistHomeScreen() {
  return (
    <figure
      className="cr-phone-screenshot"
      data-slot="mobile-app"
      data-kind="product"
      data-alt="Tampilan aplikasi mobile auditor StoreAudit pada layar Jadwal Hari Ini"
    >
      <Image
        src="/staff-mobile-jadwal.jpg"
        alt="Tampilan aplikasi mobile Jadwal Hari Ini StoreAudit"
        width={458}
        height={1024}
        quality={100}
        unoptimized
      />
    </figure>
  );
}

function StaffExecutionScreen() {
  return (
    <>
      <div className="cr-phone-header">
        <div>
          <p className="text-[12px] font-medium">Eksekusi Audit</p>
          <p className="text-[11px] cr-meta">Item 3 dari 6</p>
        </div>
        <span className="text-[11px] cr-mono">4 m</span>
      </div>

      <div className="cr-phone-body">
        <div className="cr-phone-row">
          <p className="text-[12px] font-medium leading-snug">
            Kebersihan Meja Kasir dan Area Antrean
          </p>
          <div className="cr-phone-choices">
            <span className="cr-phone-choice cr-phone-choice--yes">Sesuai SOP</span>
            <span className="cr-phone-choice">Ada Temuan</span>
          </div>
          <div className="cr-phone-camera">
            <Camera className="w-4 h-4 mx-auto" aria-hidden="true" />
            <p className="text-[11px] font-medium">Foto Bukti Kamera Langsung</p>
            <p className="text-[11px] cr-meta">Terenkripsi dengan geotag</p>
          </div>
        </div>

        <div className="cr-phone-row">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium">Lokasi Toko</span>
            <span>Dalam Radius</span>
          </div>
          <p className="text-[11px] cr-mono cr-meta">-7.9432, 112.6158 (4 m)</p>
        </div>
      </div>

      <div className="cr-phone-footer">
        <span className="font-medium text-[color:var(--color-ink)]">Kamera</span>
        <span>Checklist</span>
        <span>Kirim</span>
      </div>
    </>
  );
}

function StaffHistoryScreen() {
  return (
    <>
      <div className="cr-phone-header">
        <div>
          <p className="text-[12px] font-medium">Riwayat Audit</p>
          <p className="text-[11px] cr-meta">Toko</p>
        </div>
        <span className="text-[11px] cr-mono">Tersinkron</span>
      </div>

      <div className="cr-phone-body">
        <div className="cr-phone-row flex items-center justify-between">
          <div>
            <p className="text-[11px] cr-meta">Rata-rata Kepatuhan</p>
            <p className="text-[18px] cr-mono font-medium">92%</p>
          </div>
          <span className="text-[11px]">Sesuai Standar</span>
        </div>

        <div className="cr-phone-row">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium">Audit Opening Toko</span>
            <span className="text-[11px] cr-mono">96%</span>
          </div>
          <p className="text-[11px] cr-meta">Tervalidasi GPS pukul 08:14 WIB</p>
        </div>

        <div className="cr-phone-row">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium">SOP Gudang dan Stok</span>
            <span className="text-[11px] cr-mono">84%</span>
          </div>
          <p className="text-[11px] cr-meta">1 temuan CAPA dalam tindak lanjut</p>
        </div>
      </div>

      <div className="cr-phone-footer">
        <span>Jadwal</span>
        <span className="font-medium text-[color:var(--color-ink)]">Riwayat</span>
        <span>Profil</span>
      </div>
    </>
  );
}

export default function LandingPage() {
  const [activeFaq, setActiveFaq] = useState<number | null>(0);
  const [activeSpecIdx, setActiveSpecIdx] = useState<number>(0);
  const [activeMobileTab, setActiveMobileTab] = useState<number>(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isNavOverDark, setIsNavOverDark] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isYearly, setIsYearly] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [showExpiredModal, setShowExpiredModal] = useState(false);
  const expiredModalDismissedRef = useRef(false);
  const heroStoreRef = useRef<HTMLSpanElement | null>(null);
  const heroPhotoGpsRef = useRef<HTMLSpanElement | null>(null);
  const heroPlatformRef = useRef<HTMLSpanElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const [titleNumber, setTitleNumber] = useState(0);
  const heroRotatingTitles = useMemo(
    () => [
      "Toko Ritel",
      "Restoran & Kafe",
      "Minimarket",
      "Bisnis Franchise",
      "Jaringan Cabang",
    ],
    []
  );

  const getInitials = (name: string) => {
    if (!name) return "SA";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  useEffect(() => {
    let isCancelled = false;

    if (typeof window !== "undefined") {
      window.hallmarkSlots = (mapping) => {
        for (const [k, v] of Object.entries(mapping)) {
          const slot = document.querySelector(`[data-slot="${k}"]`) as HTMLElement | null;
          if (!slot) continue;
          const im = new window.Image();
          im.src = typeof v === "string" ? v : v.src;
          im.alt = (typeof v === "object" && v.alt) || slot.dataset.alt || "";
          slot.querySelectorAll(":scope > img").forEach((o) => o.remove());
          slot.prepend(im);
        }
      };
    }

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

  useIsomorphicLayoutEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let prevScrolled = document.documentElement.dataset.landingScrolled === "1";

    const syncScrollState = () => {
      const y = window.scrollY;
      const nextScrolled = prevScrolled ? y > 12 : y > 32;
      prevScrolled = nextScrolled;
      setIsScrolled(nextScrolled);
      setShowBackToTop(y > 300);

      let overDark = false;
      const darkBand = document.querySelector(".cr-section--board");
      if (darkBand) {
        const rect = darkBand.getBoundingClientRect();
        overDark = rect.top <= 48 && rect.bottom >= 48;
      }
      setIsNavOverDark(overDark);

      try {
        sessionStorage.setItem("landing_nav_scrolled", nextScrolled ? "1" : "0");
        sessionStorage.setItem("landing_nav_dark", nextScrolled && overDark ? "1" : "0");
      } catch {}
    };

    syncScrollState();

    raf1 = window.requestAnimationFrame(() => {
      delete document.documentElement.dataset.landingScrolled;
      delete document.documentElement.dataset.landingDark;
      raf2 = window.requestAnimationFrame(() => {
        document.documentElement.dataset.navAnimated = "1";
      });
    });

    window.addEventListener("scroll", syncScrollState, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.removeEventListener("scroll", syncScrollState);
      delete document.documentElement.dataset.landingScrolled;
      delete document.documentElement.dataset.landingDark;
      delete document.documentElement.dataset.navAnimated;
    };
  }, []);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const timeoutId = window.setTimeout(() => {
      setTitleNumber((prev) =>
        prev === heroRotatingTitles.length - 1 ? 0 : prev + 1
      );
    }, 2200);
    return () => window.clearTimeout(timeoutId);
  }, [titleNumber, heroRotatingTitles, shouldReduceMotion]);

  useEffect(() => {
    const storeEl = heroStoreRef.current;
    const photoGpsEl = heroPhotoGpsRef.current;
    const platformEl = heroPlatformRef.current;
    if (!storeEl || !photoGpsEl || !platformEl) return;

    let cancelled = false;
    let groupTimer: number | undefined;
    const annotations: ReturnType<typeof annotate>[] = [];

    const setupAnnotations = () => {
      if (cancelled) return;
      const accentColor =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--color-accent")
          .trim() || "#143343";
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const config = {
        type: "underline" as const,
        color: accentColor,
        strokeWidth: 2,
        padding: 2,
        iterations: 2,
        multiline: true,
        animate: !reduceMotion,
        animationDuration: 550,
      };

      const a1 = annotate(storeEl, config);
      const a2 = annotate(photoGpsEl, config);
      const a3 = annotate(platformEl, config);
      annotations.push(a1, a2, a3);

      const group = annotationGroup([a1, a2, a3]);
      groupTimer = window.setTimeout(() => {
        if (!cancelled) group.show();
      }, 180);
    };

    if (document.fonts?.ready) {
      document.fonts.ready.then(setupAnnotations).catch(setupAnnotations);
    } else {
      setupAnnotations();
    }

    return () => {
      cancelled = true;
      if (groupTimer !== undefined) window.clearTimeout(groupTimer);
      annotations.forEach((ann) => ann.remove());
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string
  ) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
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
      window.scrollTo({
        top: rect.top + scrollTop,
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
      code: "01",
      title: "Checklist Digital Dinamis",
      description:
        "Susun daftar periksa pembukaan toko, kebersihan, SOP kasir, dan display gerai sesuai standar cabang Anda.",
      meta: "Multi-Kategori SOP",
      detail:
        "Admin dapat membuat dan menyesuaikan template checklist sesuai kebutuhan operasional tiap divisi maupun jenis gerai. Setiap butir pertanyaan mendukung pembobotan nilai, kewajiban foto bukti, serta pengelompokan kategori agar pengisian di lapangan cepat dan seragam.",
      highlights: [
        "Template SOP fleksibel per shift (opening, mid-shift, hingga closing).",
        "Pengaturan bobot poin kepatuhan dan status item wajib foto.",
        "Langsung tersinkron ke daftar tugas auditor lapangan saat jadwal aktif.",
      ],
      benefit: "Standar inspeksi seragam di seluruh cabang",
    },
    {
      code: "02",
      title: "Geotagging dan Foto Anti-Fraud",
      description:
        "Validasi kehadiran auditor di toko dengan koordinat GPS langsung dan kamera berpenanda waktu otomatis.",
      meta: "Radius GPS < 10 m",
      detail:
        "Sistem memastikan setiap inspeksi benar-benar dilakukan di lokasi toko fisik melalui pengecekan radius koordinat GPS real-time. Foto bukti diambil langsung dari kamera aplikasi sehingga tidak bisa memakai foto lama dari galeri.",
      highlights: [
        "Kunci radius GPS akurat untuk mencegah manipulasi absensi inspeksi.",
        "Penanda waktu, nama cabang, dan koordinat tercatat otomatis pada bukti.",
        "Mendukung pengecekan ulang kondisi fisik gerai berbasis bukti visual.",
      ],
      benefit: "Bukti audit lapangan autentik & dapat dipertanggungjawabkan",
    },
    {
      code: "03",
      title: "Dashboard Monitoring dan Skor",
      description:
        "Pantau progres jadwal, tren kepatuhan mingguan, peringkat skor gerai, serta prioritas temuan terpusat.",
      meta: "Analitik Langsung",
      detail:
        "Seluruh hasil checklist yang dikirim auditor langsung terangkum otomatis dalam satu dashboard eksekutif. Manajemen dapat membandingkan performa antar toko, membaca tren kepatuhan mingguan, serta melacak cabang dengan temuan terbanyak.",
      highlights: [
        "Ringkasan status audit selesai, tertunda, dan tidak mengerjakan per periode.",
        "Grafik tren skor mingguan serta peringkat performa tiap cabang.",
        "Analisis distribusi temuan otomatis untuk tindakan korektif cepat.",
      ],
      benefit: "Visibilitas performa cabang secara real-time",
    },
    {
      code: "04",
      title: "Ekspor Laporan Resmi",
      description:
        "Terbitkan laporan audit berformat PDF lengkap dengan lampiran foto bukti tanpa perlu rekap spreadsheet.",
      meta: "PDF & Rekap Foto",
      detail:
        "Tidak perlu lagi menyusun laporan manual dari chat dan file terpisah. Setelah audit selesai, sistem merangkai ringkasan skor, catatan auditor, dan lampiran foto bukti ke dokumen siap unduh untuk rapat evaluasi manajemen.",
      highlights: [
        "Ekspor ringkasan hasil audit dan detail item terstandar.",
        "Tersedia rekap riwayat dan arsip foto tervalidasi per cabang.",
        "Memangkas waktu pelaporan dari berhari-hari menjadi hitungan detik.",
      ],
      benefit: "Pelaporan manajemen instan tanpa olah data manual",
    },
    {
      code: "05",
      title: "Kontrol Akses Multi-Peran",
      description:
        "Pisahkan kewenangan antara Super Admin, Admin Operasional, Auditor Lapangan, dan Store Supervisor.",
      meta: "Hak Akses Berjenjang",
      detail:
        "Setiap peran memiliki antarmuka dan batasan akses sesuai tanggung jawabnya. Workspace perusahaan terisolasi rapi sehingga Super Admin dapat mengelola banyak unit bisnis sekaligus tanpa risiko campur data antar organisasi.",
      highlights: [
        "Pemisahan hak akses Super Admin, Admin Operasional, dan Auditor/Staff.",
        "Dukungan multi-workspace untuk jaringan ritel dengan banyak entitas.",
        "Keamanan sesi dan pembatasan halaman otomatis berbasis peran.",
      ],
      benefit: "Tata kelola organisasi ritel tetap aman dan terkendali",
    },
  ];

  const workflowSteps = [
    {
      stage: "01",
      title: "Penjadwalan dan Penugasan",
      desc: "Super Admin atau Area Manager menentukan jadwal kunjungan dan menugaskan auditor ke cabang target.",
      tag: "Jadwal shift",
    },
    {
      stage: "02",
      title: "Inspeksi Lapangan",
      desc: "Auditor mengisi checklist digital di lokasi toko, memotret bukti kondisi, dan tervalidasi radius GPS.",
      tag: "Kamera dan GPS",
    },
    {
      stage: "03",
      title: "Kalkulasi Skor Otomatis",
      desc: "Sistem menghitung skor kepatuhan toko serta mengelompokkan temuan Kritis, Major, dan Minor.",
      tag: "Skor kepatuhan",
    },
    {
      stage: "04",
      title: "Resolusi dan Monitoring",
      desc: "Store Manager menyelesaikan tindak lanjut deviasi di sistem hingga diverifikasi tuntas sesuai SLA.",
      tag: "Verifikasi CAPA",
    },
  ];

  const faqs = [
    {
      question: "Apa itu platform StoreAudit dan apa keunggulannya?",
      answer:
        "StoreAudit adalah platform monitoring dan audit toko terpadu untuk mengotomasi inspeksi operasional ritel, menjaga kepatuhan SOP cabang, dan menyajikan analitik performa tanpa rekap manual.",
    },
    {
      question: "Bagaimana sistem validasi GPS dan foto bukti anti-fraud bekerja?",
      answer:
        "Sistem memeriksa radius koordinat GPS auditor saat berada di toko fisik. Setiap foto bukti diambil langsung dari kamera aplikasi dengan metadata waktu dan geolokasi terkunci.",
    },
    {
      question: "Apakah platform mendukung ekspansi banyak cabang?",
      answer:
        "Ya, StoreAudit mendukung pengelolaan banyak workspace dan cabang toko secara terpusat lengkap dengan pembagian peran Super Admin, Admin, dan Auditor Lapangan.",
    },
    {
      question: "Bagaimana skema harga dan paket langganan StoreAudit?",
      answer:
        "Tersedia tiga paket fleksibel (Lite 1/3, Standard 2/10, dan Enterprise 3/20) sesuai jumlah workspace dan cabang toko aktif, serta opsi Demo 7 Hari atau Free Tier 1/1.",
    },
    {
      question: "Bagaimana cara login dan mulai menggunakan platform?",
      answer:
        "Pengguna dapat langsung masuk melalui tombol Masuk pada navigasi atas atau mendaftarkan akun Super Admin baru lewat halaman Registrasi.",
    },
  ];

  const mobileScreens = [
    {
      title: "Jadwal Shift",
      desc: "Auditor melihat daftar shift aktif, progres tugas, dan target toko.",
      component: <StaffChecklistHomeScreen />,
    },
    {
      title: "Eksekusi GPS",
      desc: "Pengambilan foto bukti langsung dari kamera dengan geotagging toko.",
      component: <StaffExecutionScreen />,
    },
    {
      title: "Riwayat",
      desc: "Rekap nilai kepatuhan serta status temuan tersinkron ke dashboard.",
      component: <StaffHistoryScreen />,
    },
  ];

  const manualItems = [
    "Formulir kertas menumpuk serta rawan hilang atau rusak.",
    "Tidak ada validasi lokasi untuk memastikan kehadiran di toko.",
    "Rekap laporan membutuhkan waktu berhari-hari di spreadsheet.",
    "Tindak lanjut temuan sering terlewat tanpa pelacakan status.",
  ];

  const digitalItems = [
    "Formulir digital dinamis diakses langsung lewat tablet atau ponsel.",
    "Geotagging GPS otomatis beserta penanda waktu pada setiap foto bukti.",
    "Laporan PDF serta skor kepatuhan terbit seketika inspeksi selesai.",
    "Tiket perbaikan CAPA lengkap dengan batas waktu SLA yang terpantau.",
  ];

  const activeSpec = features[activeSpecIdx] ?? features[0];

  return (
    <div id="home" className="hm-landing cr-landing">
      <Toaster position="top-center" offset={76} richColors />

      {/* 1. Masthead Navigation Bar (Kotak di atas -> transisi halus ke Pill Liquid Glass saat scroll) */}
      <div className={`cr-nav-wrap${isScrolled ? " cr-nav-wrap--scrolled" : ""}`}>
        <header
          className={`cr-nav${isNavOverDark ? " cr-nav--over-dark" : ""}${isMobileMenuOpen ? " cr-nav--open" : ""}`}
        >
        <div className="container cr-nav__inner">
          <a
            href="#home"
            onClick={(e) => scrollToSection(e, "#home")}
            className="cr-brand"
            aria-label="Beranda Audit Pro"
          >
            <div className="cr-brand__mark">
              <Image
                src="/audit-pro-symbol.svg"
                alt="Logo Audit Pro"
                width={34}
                height={34}
                unoptimized
              />
            </div>
            <span>Audit Pro</span>
          </a>

          <nav className="cr-nav__links" aria-label="Navigasi Utama">
            <a href="#fitur" onClick={(e) => scrollToSection(e, "#fitur")} className="cr-nav__link">
              Fitur
            </a>
            <a href="#alur" onClick={(e) => scrollToSection(e, "#alur")} className="cr-nav__link">
              Alur Kerja
            </a>
            <a
              href="#keunggulan"
              onClick={(e) => scrollToSection(e, "#keunggulan")}
              className="cr-nav__link"
            >
              Keunggulan
            </a>
            <a
              href="#pricing"
              onClick={(e) => scrollToSection(e, "#pricing")}
              className="cr-nav__link"
            >
              Harga
            </a>
            <a href="#faq" onClick={(e) => scrollToSection(e, "#faq")} className="cr-nav__link">
              FAQ
            </a>
          </nav>

          <div className="cr-nav__actions">
            {isMounted && currentUser ? (
              <Link
                href={
                  isSuperAdminUnpaid(currentUser)
                    ? "/langganan"
                    : getHomeRouteForRole(currentUser.role)
                }
                onClick={handleBlockedDashboardClick}
                className="cr-btn cr-btn--sm"
                title={
                  isSuperAdminUnpaid(currentUser)
                    ? "Selesaikan status langganan Anda"
                    : "Buka Dashboard"
                }
              >
                <span className="cr-profile-btn__avatar">
                  {userAvatar ? (
                    <img
                      src={userAvatar}
                      alt={currentUser.fullName || "User"}
                      width={24}
                      height={24}
                    />
                  ) : (
                    <span>{getInitials(currentUser.fullName || "Super Admin")}</span>
                  )}
                </span>
                <span>{currentUser.fullName || "Super Admin"}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="cr-btn cr-btn--sm">
                  Masuk
                </Link>
                <Link href="/register" className="cr-btn cr-btn--primary cr-btn--sm">
                  Daftar
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="cr-nav__mobile-toggle"
            aria-label={isMobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={isMobileMenuOpen}
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          >
            {isMobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {isMobileMenuOpen && (
          <div className="cr-nav__mobile-drawer">
            <div className="container cr-nav__mobile-list">
              <a href="#fitur" onClick={(e) => scrollToSection(e, "#fitur")} className="cr-nav__link">
                Fitur
              </a>
              <a href="#alur" onClick={(e) => scrollToSection(e, "#alur")} className="cr-nav__link">
                Alur Kerja
              </a>
              <a
                href="#keunggulan"
                onClick={(e) => scrollToSection(e, "#keunggulan")}
                className="cr-nav__link"
              >
                Keunggulan
              </a>
              <a
                href="#pricing"
                onClick={(e) => scrollToSection(e, "#pricing")}
                className="cr-nav__link"
              >
                Harga
              </a>
              <a href="#faq" onClick={(e) => scrollToSection(e, "#faq")} className="cr-nav__link">
                FAQ
              </a>
              <div className="flex flex-wrap gap-2 pt-2">
                {isMounted && currentUser ? (
                  <Link
                    href={
                      isSuperAdminUnpaid(currentUser)
                        ? "/langganan"
                        : getHomeRouteForRole(currentUser.role)
                    }
                    onClick={handleBlockedDashboardClick}
                    className="cr-btn cr-btn--primary cr-btn--sm"
                  >
                    <User className="w-4 h-4" aria-hidden="true" />
                    <span>{currentUser.fullName || "Dashboard"}</span>
                  </Link>
                ) : (
                  <>
                    <Link href="/login" className="cr-btn cr-btn--sm">
                      Masuk
                    </Link>
                    <Link href="/register" className="cr-btn cr-btn--primary cr-btn--sm">
                      Daftar
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        </header>
      </div>

      <main>
        {/* 2. Desk Banner Hero with Audit Cotton Slip & Coral Seal (draw f868d3) */}
        <section className="cr-hero-desk">
          <div className="container cr-hero-grid">
            <div className="cr-hero-copy">
              <h1>
                Optimalkan Kepatuhan &amp; Standar Operasional
                <span className="cr-hero-rotate-wrap">
                  {shouldReduceMotion ? (
                    <span className="cr-hero-rotate-word">
                      {heroRotatingTitles[0]}
                    </span>
                  ) : (
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={titleNumber}
                        initial={{ y: 22, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -22, opacity: 0 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="cr-hero-rotate-word"
                      >
                        {heroRotatingTitles[titleNumber]}
                      </motion.span>
                    </AnimatePresence>
                  )}
                </span>
              </h1>
              <p className="lead">
                Tingkatkan efisiensi inspeksi cabang{" "}
                <span ref={heroStoreRef}>toko</span>, validasi temuan dengan{" "}
                <span ref={heroPhotoGpsRef}>bukti foto dan GPS real-time</span>,
                serta analisa kepatuhan seluruh jaringan dalam satu{" "}
                <span ref={heroPlatformRef}>platform terpusat</span>.
              </p>

              <div className="cr-hero-actions">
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
                      className="cr-btn cr-btn--primary"
                    >
                      <span>Masuk ke Workspace</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <Link href="/langganan" className="cr-btn">
                      Status Langganan
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/register" className="cr-btn cr-btn--primary">
                      <span>Daftar Akun Baru</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <Link href="/login" className="cr-btn">
                      Masuk ke Akun
                    </Link>
                  </>
                )}
              </div>

              <p className="cr-hero-note">
                Tersedia Demo 7 Hari atau Free Tier 1 workspace dan 1 toko aktif.
              </p>
            </div>

            <div className="cr-desk-stage">
              <div className="cr-stock cr-sheet-main">
                <div className="cr-sheet-head">
                  <div>
                    <span className="cr-meta block">Catatan Audit Lapangan</span>
                    <p className="text-lg font-semibold mt-1">Laporan #0042</p>
                  </div>
                  <span className="cr-stamp">Tervalidasi</span>
                </div>

                <div className="cr-sheet-meta-grid">
                  <div>
                    <span className="cr-meta block">Cabang</span>
                    <span className="font-medium">Toko</span>
                  </div>
                  <div>
                    <span className="cr-meta block">Koordinat GPS</span>
                    <span className="cr-mono">-7.9432, 112.6158</span>
                  </div>
                </div>

                <div className="cr-sheet-rows">
                  <div className="cr-sheet-row">
                    <span>Kebersihan area kasir dan antrean</span>
                    <span className="cr-mono">6/6 item</span>
                  </div>
                  <div className="cr-sheet-row">
                    <span>Suhu chiller dan display harian</span>
                    <span className="cr-mono">8/8 item</span>
                  </div>
                  <div className="cr-sheet-row">
                    <span>Jarak titik auditor ke gerai</span>
                    <span className="cr-mono">4 meter</span>
                  </div>
                </div>

                <div className="cr-sheet-foot">
                  <span className="cr-meta">Skor Kepatuhan Akhir</span>
                  <span className="text-xl font-semibold cr-mono">96%</span>
                </div>
              </div>

              <div className="cr-stock cr-reply-slip">
                <span className="cr-meta block">Tindak Lanjut Store Manager</span>
                <p className="font-medium mt-1">
                  Foto bukti chiller diterima. Status audit terkunci otomatis.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Pinned Feature Run & Real Dashboard Capture (#fitur) */}
        <section id="fitur" className="cr-section">
          <div className="container">
            <div className="cr-head-split">
              <h2>Segala Kebutuhan Audit Toko dalam Satu Platform</h2>
              <p className="lead cr-muted">
                Pilih modul di kiri untuk memeriksa detail kendali inspeksi operasional dan pelaporan cabang Anda.
              </p>
            </div>

            <div className="cr-pinned-grid">
              <div className="cr-index-stack" role="tablist" aria-label="Daftar Fitur StoreAudit">
                {features.map((feat, idx) => (
                  <button
                    key={feat.code}
                    type="button"
                    role="tab"
                    aria-selected={activeSpecIdx === idx}
                    onClick={() => setActiveSpecIdx(idx)}
                    className="cr-index-tab"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <h3>{feat.title}</h3>
                      <span className="cr-mono cr-meta">{feat.code}</span>
                    </div>
                    <p>{feat.description}</p>
                  </button>
                ))}
              </div>

              <div
                className="cr-stock cr-pinned-stage cr-feature-detail"
                role="tabpanel"
                aria-label={`Detail modul ${activeSpec.title}`}
              >
                <div className="cr-sheet-head">
                  <h3 className="text-xl font-semibold">
                    {activeSpec.title}
                  </h3>
                  <span className="cr-stamp">{activeSpec.meta}</span>
                </div>

                <p className="cr-feature-detail__body">{activeSpec.detail}</p>

                <div className="cr-feature-detail__highlights">
                  <span className="cr-meta block mb-3">Kemampuan Utama</span>
                  <ul className="cr-compare-list">
                    {activeSpec.highlights.map((item) => (
                      <li key={item} className="cr-compare-row">
                        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="cr-stage-footer">
                  <div>
                    <span className="cr-meta block">Manfaat Operasional</span>
                    <span className="font-semibold">{activeSpec.benefit}</span>
                  </div>
                  <span className="cr-mono cr-meta">{activeSpec.code} / 05</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Central Command Dashboard Showcase (#dashboard · Hallmark redesign) */}
        <section id="dashboard" className="cr-section--plain">
          <div className="container">
            <div className="cr-head-center cr-dashboard-head">
              <h2>Keputusan Lebih Cerdas dengan Informasi Real-Time</h2>
              <p className="lead cr-dashboard-lead">
                <a
                  href="#pricing"
                  onClick={(e) => scrollToSection(e, "#pricing")}
                  className="cr-inline-link"
                >
                  Dashboard Audit Pro
                </a>
                : Pusat komando operasional Anda.
              </p>
              <p className="cr-muted cr-dashboard-sub">
                Identifikasi risiko deviasi SOP dan peluang perbaikan cepat yang mendorong perubahan signifikan di seluruh jaringan gerai Anda.
              </p>
            </div>

            <div className="cr-stock cr-dashboard-stage">
              <figure
                className="cr-capture-frame"
                data-slot="dashboard"
                data-kind="product"
                data-alt="Tampilan Dashboard Monitoring Admin Audit Pro"
              >
                <Image
                  src="/Dashboard Monitoring.jpeg"
                  alt="Tampilan Dashboard Monitoring Admin Audit Pro"
                  width={2464}
                  height={1690}
                  quality={100}
                  unoptimized
                />
              </figure>
              <div className="cr-stage-footer">
                <div>
                  <span className="cr-meta block">Pusat Komando Operasional</span>
                  <span className="font-semibold">
                    Analitik Kepatuhan, Tren Skor, dan Temuan Gerai
                  </span>
                </div>
                <span className="cr-mono cr-meta">Pembaruan Real-Time</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Workflow Register Table (#alur) */}
        <section id="alur" className="cr-section">
          <div className="container">
            <div className="cr-head-split">
              <h2>Alur Kerja Audit Toko Digital</h2>
              <p className="lead cr-muted">
                Urutan kerja staf dari jadwal kunjungan di lapangan sampai tindak lanjut temuan selesai diverifikasi.
              </p>
            </div>

            <div className="cr-stock cr-table-wrap">
              <table className="cr-table">
                <thead>
                  <tr>
                    <th scope="col">Tahap</th>
                    <th scope="col">Nama Proses</th>
                    <th scope="col">Aktivitas Sistem</th>
                    <th scope="col">Keluaran</th>
                  </tr>
                </thead>
                <tbody>
                  {workflowSteps.map((step) => (
                    <tr key={step.stage}>
                      <td className="cr-mono cr-meta">{step.stage}</td>
                      <td className="font-medium">{step.title}</td>
                      <td className="cr-muted">{step.desc}</td>
                      <td className="cr-meta">{step.tag}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 6. Comparison Sheets (#keunggulan) */}
        <section id="keunggulan" className="cr-section--plain">
          <div className="container">
            <div className="cr-head-block">
              <h2>Dari Formulir Kertas ke Catatan Tervalidasi</h2>
              <p className="lead cr-muted">
                Bandingkan pencatatan manual konvensional dengan arsip audit digital StoreAudit.
              </p>
            </div>

            <div className="cr-compare-grid">
              <div className="cr-compare-sheet cr-compare-sheet--muted">
                <h3>Audit Manual dan Konvensional</h3>
                <ul className="cr-compare-list">
                  {manualItems.map((text) => (
                    <li key={text} className="cr-compare-row cr-muted">
                      <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="cr-stock cr-compare-sheet">
                <h3>Dengan StoreAudit System</h3>
                <ul className="cr-compare-list">
                  {digitalItems.map((text) => (
                    <li key={text} className="cr-compare-row">
                      <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Pricing Table with Groove Period Switch on the Midnight Board (#pricing) */}
        <section id="pricing" className="cr-section--board">
          <div className="container">
            <div className="cr-head-center">
              <h2>Harga Paket Sesuai Skala Cabang</h2>
              <p className="lead cr-muted">
                Pilih siklus penagihan bulanan atau tahunan sesuai jumlah workspace dan cabang aktif Anda.
              </p>

              <div className="cr-groove" role="group" aria-label="Pilih siklus tagihan">
                <button
                  type="button"
                  aria-pressed={!isYearly}
                  onClick={() => setIsYearly(false)}
                  className="cr-groove__item"
                >
                  {!isYearly && (
                    <motion.span
                      layoutId="pricing-billing-pill"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                      className="cr-groove__thumb"
                      aria-hidden="true"
                    />
                  )}
                  <span className="cr-groove__label">Bulanan</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isYearly}
                  onClick={() => setIsYearly(true)}
                  className="cr-groove__item"
                >
                  {isYearly && (
                    <motion.span
                      layoutId="pricing-billing-pill"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                      className="cr-groove__thumb"
                      aria-hidden="true"
                    />
                  )}
                  <span className="cr-groove__label">
                    <span>Tahunan</span>
                    <span className="cr-meta">Hemat 20%</span>
                  </span>
                </button>
              </div>
            </div>

            <div className="cr-pricing-grid">
              {SUBSCRIPTION_PLANS_CATALOG.map((plan) => (
                <article
                  key={plan.id}
                  className={`cr-plan ${plan.isPopular ? "cr-plan--featured" : ""}`}
                >
                  <div>
                    <div className="cr-plan__head">
                      <h3>{plan.name}</h3>
                      {plan.isPopular ? (
                        <span className="cr-stamp text-xs">Populer</span>
                      ) : (
                        <span className="cr-meta">{plan.tag}</span>
                      )}
                    </div>
                    <p className="cr-meta mt-1">
                      {isYearly ? plan.yearlySubtext : plan.monthlySubtext}
                    </p>

                    <p className="cr-muted mt-4">{plan.description}</p>

                    <div className="cr-plan__price-row">
                      <NumberFlow
                        value={isYearly ? plan.yearlyPrice : plan.monthlyPrice}
                        locales="id-ID"
                        format={{
                          style: "currency",
                          currency: "IDR",
                          maximumFractionDigits: 0,
                        }}
                        className="cr-plan__price"
                      />
                      <span className="cr-meta">{isYearly ? "/tahun" : "/bulan"}</span>
                    </div>
                    <p className="cr-meta mt-1">
                      {isYearly ? plan.yearlySubtext : plan.monthlySubtext}
                    </p>

                    <ul className="cr-plan__features">
                      {plan.features.map((feat) => (
                        <li key={feat} className="cr-plan__feature">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={getPackageActionUrl(plan.name, plan.monthlyPrice, plan.yearlyPrice)}
                    onClick={() => handlePackageSelect(plan.name)}
                    className="cr-btn cr-btn--full cr-btn--hover-accent"
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>

            <div className="cr-stock cr-demo-slip">
              <div>
                <h3>Demo 7 Hari dan Masa Tenggang Free Tier (Kuota 1/1)</h3>
                <p className="cr-meta mt-1">
                  Pengguna baru dapat mengajukan Demo 7 Hari dengan persetujuan Divisi Teknis, atau memakai kuota Free Tier 1 workspace dan 1 toko aktif.
                </p>
              </div>
              <Link href={isMounted && currentUser ? "/langganan" : "/register"} className="cr-btn">
                <span>{isMounted && currentUser ? "Lihat Status Demo" : "Daftar dan Ajukan Demo"}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* 7. Mobile App Stage with Groove Switcher (#mobile-app) */}
        <section id="mobile-app" className="cr-section--spacious">
          <div className="container cr-mobile-split">
            <div>
              <h2>Eksekusi Audit Langsung dari Ponsel Staf</h2>
              <p className="lead cr-muted mt-4">
                Auditor membuka daftar shift harian, memotret kondisi toko secara langsung, dan mengirim laporan dengan validasi koordinat.
              </p>

              <div className="cr-groove" role="tablist" aria-label="Layar Aplikasi Mobile">
                {mobileScreens.map((scr, idx) => (
                  <button
                    key={scr.title}
                    type="button"
                    role="tab"
                    aria-selected={activeMobileTab === idx}
                    onClick={() => setActiveMobileTab(idx)}
                    className="cr-groove__item"
                  >
                    {scr.title}
                  </button>
                ))}
              </div>

              <p className="cr-muted mt-4">{mobileScreens[activeMobileTab].desc}</p>

              <div className="cr-store-links">
                <a
                  href="https://play.google.com/store/games?hl=id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cr-btn cr-btn--sm"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                    <path
                      fill="#32BBFF"
                      d="M3.6 1.8C3.2 2.2 3 2.8 3 3.6v16.8c0 .8.2 1.4.6 1.8l.1.1 9.4-9.4v-.2L3.7 1.7l-.1.1z"
                    />
                    <path
                      fill="#32DE84"
                      d="M16.2 15.1l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2-.1 0z"
                    />
                    <path
                      fill="#FF3A44"
                      d="M16.3 15.1L13.1 12 3.6 21.5c.4.4 1 .4 1.7 0l11-6.4z"
                    />
                    <path
                      fill="#FFD000"
                      d="M16.3 8.9L5.3 2.5C4.6 2.1 4 2.1 3.6 2.5L13.1 12l3.2-3.1z"
                    />
                  </svg>
                  <span>Google Play</span>
                </a>
                <a
                  href="https://apps.apple.com/us/app/wellmy-heart-rate-monitor/id6463719381"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cr-btn cr-btn--sm"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                    <rect width="24" height="24" rx="6" fill="#0095ff" />
                    <path
                      d="M12 5.5L7.2 16.5M12 5.5l4.8 11M6 14.2h12"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>App Store</span>
                </a>
              </div>
            </div>

            <div className="cr-mobile-stage">
              <PhoneFrame fullBleedScreenshot={activeMobileTab === 0}>
                {mobileScreens[activeMobileTab].component}
              </PhoneFrame>
            </div>
          </div>
        </section>

        {/* 8. Questions as Rows (#faq) */}
        <section id="faq" className="cr-section--plain">
          <div className="container cr-faq-split">
            <div>
              <h2>Pertanyaan yang Sering Diajukan</h2>
              <p className="lead cr-muted mt-4">
                Jawaban singkat mengenai cara kerja validasi lokasi, pembagian peran, dan skema paket cabang.
              </p>
            </div>

            <div className="cr-faq-list">
              {faqs.map((faq, idx) => {
                const isOpen = activeFaq === idx;
                return (
                  <div key={faq.question} className="cr-faq-item">
                    <button
                      type="button"
                      onClick={() => toggleFaq(idx)}
                      aria-expanded={isOpen}
                      className="cr-faq-trigger"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform motion-reduce:transition-none ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && <p className="cr-faq-answer">{faq.answer}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. Close Section with First-Day Onboarding Audit Checklist Sheet */}
        <section className="cr-section--close">
          <div className="container cr-close-split">
            <div>
              <h2>Siap Meningkatkan Standar Kepatuhan Toko Anda?</h2>
              <p className="lead cr-muted mt-4">
                Mulai kelola jadwal audit, validasi foto GPS, dan laporan operasional seluruh cabang dalam satu sistem.
              </p>
              <div className="cr-hero-actions">
                <Link href="/register" className="cr-btn cr-btn--primary">
                  <span>Daftar Akun Baru</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link href="/login" className="cr-btn">
                  Masuk ke Akun
                </Link>
              </div>
            </div>

            <div className="cr-stock cr-onboard-sheet">
              <div className="cr-sheet-head">
                <h3>Daftar Periksa Hari Pertama</h3>
                <span className="cr-stamp text-xs">Demo 7 Hari</span>
              </div>

              <div className="cr-sheet-rows">
                <div className="cr-sheet-row">
                  <span>1. Buat workspace dan tentukan radius GPS cabang</span>
                  <span className="cr-mono cr-meta">01</span>
                </div>
                <div className="cr-sheet-row">
                  <span>2. Susun template checklist pembukaan dan kasir</span>
                  <span className="cr-mono cr-meta">02</span>
                </div>
                <div className="cr-sheet-row">
                  <span>3. Tugaskan jadwal shift langsung ke ponsel auditor</span>
                  <span className="cr-mono cr-meta">03</span>
                </div>
                <div className="cr-sheet-row">
                  <span>4. Unduh laporan kepatuhan PDF beserta lampiran foto</span>
                  <span className="cr-mono cr-meta">04</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 10. Index Columns Footer (draw f868d3) */}
      <footer className="cr-footer">
        <div className="container">
          <div className="cr-footer__grid">
            <div>
              <a
                href="#home"
                onClick={(e) => scrollToSection(e, "#home")}
                className="cr-brand"
                aria-label="Beranda Audit Pro"
              >
                <div className="cr-brand__mark">
                  <Image
                    src="/audit-pro-symbol-dark.svg"
                    alt="Logo Audit Pro"
                    width={34}
                    height={34}
                    unoptimized
                  />
                </div>
                <span>Audit Pro</span>
              </a>
              <p className="cr-muted mt-4">
                Platform digitalisasi audit operasional toko dengan validasi GPS, foto bukti langsung, dan dashboard kepatuhan terpusat.
              </p>
            </div>

            <div>
              <p className="cr-footer__title">Navigasi</p>
              <ul className="cr-footer__list">
                <li>
                  <a href="#home" onClick={(e) => scrollToSection(e, "#home")} className="cr-footer__link">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#fitur" onClick={(e) => scrollToSection(e, "#fitur")} className="cr-footer__link">
                    Fitur Utama
                  </a>
                </li>
                <li>
                  <a href="#dashboard" onClick={(e) => scrollToSection(e, "#dashboard")} className="cr-footer__link">
                    Dashboard
                  </a>
                </li>
                <li>
                  <a href="#alur" onClick={(e) => scrollToSection(e, "#alur")} className="cr-footer__link">
                    Alur Kerja
                  </a>
                </li>
                <li>
                  <a href="#keunggulan" onClick={(e) => scrollToSection(e, "#keunggulan")} className="cr-footer__link">
                    Keunggulan
                  </a>
                </li>
                <li>
                  <a href="#pricing" onClick={(e) => scrollToSection(e, "#pricing")} className="cr-footer__link">
                    Harga Paket
                  </a>
                </li>
                <li>
                  <a href="#faq" onClick={(e) => scrollToSection(e, "#faq")} className="cr-footer__link">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="cr-footer__title">Kapabilitas</p>
              <ul className="cr-footer__list">
                <li>Checklist SOP dan Jadwal Shift</li>
                <li>Validasi Geotagging GPS dan Kamera</li>
                <li>Dashboard Monitoring Langsung</li>
                <li>Ekspor Laporan PDF, Excel, ZIP</li>
                <li>Asisten AI Audit (Standard ke atas)</li>
              </ul>
            </div>

            <div>
              <p className="cr-footer__title">Akses Akun</p>
              <ul className="cr-footer__list">
                <li>
                  <Link href="/login" className="cr-footer__link">
                    Portal Login
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="cr-footer__link">
                    Registrasi Akun
                  </Link>
                </li>
                <li>
                  <Link
                    href={isMounted && currentUser ? "/langganan" : "/register"}
                    className="cr-footer__link"
                  >
                    Ajukan Demo 7 Hari
                  </Link>
                </li>
                <li>
                  <a href="#pricing" onClick={(e) => scrollToSection(e, "#pricing")} className="cr-footer__link">
                    Bandingkan Paket
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="cr-footer__base">
            <p>© 2026 StoreAudit, Audit Pro Enterprise Monitor.</p>
            <p className="cr-mono">Zona Operasional: WIB, WITA, WIT</p>
          </div>
        </div>
      </footer>

      <SuperAdminWelcomeToast />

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

      {showBackToTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          className="cr-btn cr-btn--sm cr-back-to-top"
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
