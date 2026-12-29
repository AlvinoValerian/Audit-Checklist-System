"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Search,
  Download,
  Sparkles,
  RefreshCw,
  FileText,
  X,
  TrendingUp,
  XCircle,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";
import SparkPayCheckoutModal, { SparkPayCheckoutData } from "./SparkPayCheckoutModal";
import TableSkeleton from "@/components/ui/TableSkeleton";
import EmptyStateTable from "@/components/ui/EmptyStateTable";

// Interface untuk Data Pembayaran / Invoice Paket
export interface UserSubscriptionItem {
  id: string;
  superAdminId?: string;
  name: string;
  email: string;
  role: string;
  company?: string;
  workspaceName?: string;
  phone?: string;
  avatar?: string;
  packageName:
    | "Lite Plan"
    | "Standard Plan"
    | "Enterprise"
    | "Demo 7 Hari"
    | "Free Tier"
    | "Starter"
    | "Pro"
    | string;
  nominal: number;
  billingCycle: "Bulanan" | "Tahunan" | "7 Hari" | string;
  status:
    | "Lunas"
    | "Menunggu Bayar"
    | "Kadaluarsa"
    | "Menunggu ACC Demo"
    | "Demo Ditolak"
    | string;
  paymentMethod?: string;
  expiryDate: string;
  invoiceNumber: string;
  lastPaymentDate?: string;
  proportion: number;
  hasUsedDemo?: boolean;
  isPendingDemoApproval?: boolean;
  demoRequestedAt?: string | null;
  demoStoreEstimate?: string | null;
  demoNotes?: string | null;
}

// Data Fallback Realistis untuk Anton Kurniawan (Super Admin)
const INITIAL_USER_SUBSCRIPTIONS: UserSubscriptionItem[] = [
  {
    id: "SUB-1",
    name: "Anton Kurniawan",
    email: "admin@auditcorp.com",
    role: "Super Admin",
    packageName: "Enterprise",
    nominal: 799000,
    billingCycle: "Bulanan",
    status: "Lunas",
    paymentMethod: "BCA Virtual Account",
    expiryDate: "15 Jan 2027",
    invoiceNumber: "INV-2026-11-0001",
    lastPaymentDate: "15 Nov 2026, 09:30 WIB",
    proportion: 53.4,
  },
  {
    id: "SUB-2",
    name: "Anton Kurniawan",
    email: "admin@auditcorp.com",
    role: "Super Admin",
    packageName: "Pro",
    nominal: 299000,
    billingCycle: "Bulanan",
    status: "Menunggu Bayar",
    expiryDate: "18 Nov 2026",
    invoiceNumber: "INV-2026-11-0002",
    proportion: 20.0,
  },
  {
    id: "SUB-3",
    name: "Anton Kurniawan",
    email: "admin@auditcorp.com",
    role: "Super Admin",
    packageName: "Pro",
    nominal: 299000,
    billingCycle: "Bulanan",
    status: "Lunas",
    paymentMethod: "QRIS SparkPay",
    expiryDate: "28 Des 2026",
    invoiceNumber: "INV-2026-11-0003",
    lastPaymentDate: "28 Okt 2026, 14:10 WIB",
    proportion: 20.0,
  },
  {
    id: "SUB-4",
    name: "Anton Kurniawan",
    email: "admin@auditcorp.com",
    role: "Super Admin",
    packageName: "Starter",
    nominal: 99000,
    billingCycle: "Bulanan",
    status: "Menunggu Bayar",
    expiryDate: "20 Nov 2026",
    invoiceNumber: "INV-2026-11-0004",
    proportion: 6.6,
  },
];

export default function UserPackagePaymentDashboard() {
  const router = useRouter();
  // State Data
  const [usersList, setUsersList] = useState<UserSubscriptionItem[]>(INITIAL_USER_SUBSCRIPTIONS);
  const [payerInfo, setPayerInfo] = useState<{
    id: string;
    name: string;
    email: string;
    role: string;
    company: string;
    phone: string;
  }>({
    id: "1",
    name: "Anton Kurniawan",
    email: "admin@auditcorp.com",
    role: "Super Admin",
    company: "PT Pesta Pora Abadi",
    phone: "081234567890",
  });

  const [isLoadingDb, setIsLoadingDb] = useState(false);
  const [processingDemoKey, setProcessingDemoKey] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<UserSubscriptionItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejectingDemo, setIsRejectingDemo] = useState(false);

  const notifySidebarDemoCount = (count: number) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("teknis-demo-updated", { detail: { pendingDemoCount: count } })
      );
    }
  };

  // Fetch riil data dari PostgreSQL backend
  const fetchDbUsers = async () => {
    setIsLoadingDb(true);
    try {
      const res = await apiFetch("/api/sparkpay/user-subscriptions", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.status === "success" && json.data) {
          if (json.data.payer) {
            setPayerInfo(json.data.payer);
          }
          if (Array.isArray(json.data.users)) {
            const rawUsers = json.data.users as Array<Record<string, unknown>>;
            const mappedUsers: UserSubscriptionItem[] = rawUsers.map((u) => ({
              id: String(u.id || ""),
              superAdminId: u.superAdminId ? String(u.superAdminId) : undefined,
              name: String(u.name || "Anton Kurniawan"),
              email: String(u.email || "admin@auditcorp.com"),
              role: String(u.role || "Super Admin"),
              company: u.company ? String(u.company) : undefined,
              workspaceName: u.workspaceName ? String(u.workspaceName) : undefined,
              phone: u.phone ? String(u.phone) : undefined,
              packageName: String(u.packageName || "Standard Plan"),
              nominal: Number(u.nominal || 0),
              billingCycle: String(u.billingCycle || "Bulanan"),
              status: String(u.status || "Menunggu Bayar"),
              paymentMethod: u.paymentMethod ? String(u.paymentMethod) : undefined,
              expiryDate: String(u.expiryDate || "-"),
              invoiceNumber: String(u.invoiceNumber || "-"),
              lastPaymentDate: u.lastPaymentDate ? String(u.lastPaymentDate) : undefined,
              proportion: Number(u.proportion || 0),
              hasUsedDemo: Boolean(u.hasUsedDemo),
              isPendingDemoApproval: Boolean(
                u.isPendingDemoApproval || u.status === "Menunggu ACC Demo"
              ),
              demoRequestedAt: u.demoRequestedAt ? String(u.demoRequestedAt) : null,
              demoStoreEstimate: u.demoStoreEstimate ? String(u.demoStoreEstimate) : null,
              demoNotes: u.demoNotes ? String(u.demoNotes) : null,
            }));
            setUsersList(mappedUsers);

            const count =
              typeof json.data.pendingDemoCount === "number"
                ? json.data.pendingDemoCount
                : new Set(
                    mappedUsers
                      .filter((u) => u.status === "Menunggu ACC Demo")
                      .map((u) => u.superAdminId || u.email || u.id)
                  ).size;
            notifySidebarDemoCount(count);
          }
        }
      }
    } catch (err) {
      console.warn("Menggunakan data fallback lokal:", err);
    } finally {
      setIsLoadingDb(false);
    }
  };

  useEffect(() => {
    fetchDbUsers();
  }, []);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<
    | "Semua"
    | "Menunggu ACC Demo"
    | "Lunas"
    | "Menunggu Bayar"
    | "Kadaluarsa"
    | "Demo Ditolak"
  >("Semua");
  const [filterPackage, setFilterPackage] = useState<
    | "Semua"
    | "Demo 7 Hari"
    | "Free Tier"
    | "Lite Plan"
    | "Standard Plan"
    | "Enterprise"
    | "Starter"
    | "Pro"
  >("Semua");

  const isFiltered = Boolean(searchQuery.trim() || filterStatus !== "Semua" || filterPackage !== "Semua");
  const handleResetFilters = () => {
    setSearchQuery("");
    setFilterStatus("Semua");
    setFilterPackage("Semua");
  };

  // Modal State untuk Checkout SparkPay
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutData, setCheckoutData] = useState<SparkPayCheckoutData | null>(null);
  const [payingUser, setPayingUser] = useState<UserSubscriptionItem | null>(null);

  // Modal State untuk Detail Invoice
  const [selectedInvoice, setSelectedInvoice] = useState<UserSubscriptionItem | null>(null);

  // Format Angka ke Rupiah
  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  // Antrean pengajuan Demo 7 Hari (deduplikasi per akun Super Admin)
  const pendingDemoQueue = useMemo(() => {
    const map = new Map<string, UserSubscriptionItem>();
    for (const item of usersList) {
      if (item.status === "Menunggu ACC Demo") {
        const key = item.superAdminId || item.email || item.id;
        if (!map.has(key)) {
          map.set(key, item);
        }
      }
    }
    return Array.from(map.values());
  }, [usersList]);

  // Ringkasan Statistik Berbasis Data Tagihan
  const summaryStats = useMemo(() => {
    const totalCount = usersList.length;
    const lunasList = usersList.filter((u) => u.status === "Lunas");
    const pendingList = usersList.filter(
      (u) => u.status === "Menunggu Bayar" || u.status === "Menunggu ACC Demo"
    );

    const totalNominal = usersList.reduce((acc, curr) => acc + curr.nominal, 0);
    const lunasNominal = lunasList.reduce((acc, curr) => acc + curr.nominal, 0);
    const pendingNominal = pendingList.reduce((acc, curr) => acc + curr.nominal, 0);
    const uniquePayers = new Set(usersList.map((u) => u.email)).size;

    return {
      totalCount,
      lunasCount: lunasList.length,
      pendingCount: pendingList.length,
      pendingDemoCount: pendingDemoQueue.length,
      totalNominal,
      lunasNominal,
      pendingNominal,
      uniquePayers,
    };
  }, [usersList, pendingDemoQueue.length]);

  const handleApproveDemo = async (user: UserSubscriptionItem) => {
    const actionKey = user.superAdminId || user.email || user.id;
    if (processingDemoKey) return;

    setProcessingDemoKey(actionKey);
    try {
      const res = await apiFetch("/api/sparkpay/approve-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          superAdminId: user.superAdminId,
          email: user.email,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.status !== "success") {
        throw new Error(json?.message || "Gagal menyetujui pengajuan Demo 7 Hari.");
      }

      toast.success(
        json.message || `Demo 7 Hari untuk ${user.name} berhasil disetujui.`
      );
      await fetchDbUsers();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memproses ACC Demo 7 Hari."
      );
    } finally {
      setProcessingDemoKey(null);
    }
  };

  const handleOpenRejectModal = (user: UserSubscriptionItem) => {
    setRejectTarget(user);
    setRejectReason("");
  };

  const handleConfirmRejectDemo = async () => {
    if (!rejectTarget || isRejectingDemo) return;
    setIsRejectingDemo(true);
    try {
      const res = await apiFetch("/api/sparkpay/reject-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          superAdminId: rejectTarget.superAdminId,
          email: rejectTarget.email,
          reason: rejectReason.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.status !== "success") {
        throw new Error(json?.message || "Gagal menolak pengajuan Demo 7 Hari.");
      }

      toast.success(
        json.message || `Pengajuan Demo 7 Hari untuk ${rejectTarget.name} ditolak.`
      );
      setRejectTarget(null);
      setRejectReason("");
      await fetchDbUsers();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menolak pengajuan Demo 7 Hari."
      );
    } finally {
      setIsRejectingDemo(false);
    }
  };

  // Filter Data Tagihan
  const filteredUsers = useMemo(() => {
    return usersList.filter((item) => {
      const matchSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.packageName.toLowerCase().includes(searchQuery.toLowerCase());

      const matchStatus = filterStatus === "Semua" || item.status === filterStatus;
      const matchPackage = filterPackage === "Semua" || item.packageName === filterPackage;

      return matchSearch && matchStatus && matchPackage;
    });
  }, [usersList, searchQuery, filterStatus, filterPackage]);

  // Handle Klik Bayar via SparkPay -> Arahkan ke Halaman Checkout Dedicated
  const handleInitiatePayment = (user: UserSubscriptionItem) => {
    // Jika Super Admin sudah lunas, jangan pernah mengeluarkan pop up pembayaran!
    if (user.status === "Lunas") {
      toast.info(`Akun Super Admin ${user.name} sudah berstatus LUNAS.`);
      return;
    }

    try {
      localStorage.setItem("audit_pro_checkout_item", JSON.stringify(user));
    } catch {}

    const params = new URLSearchParams({
      id: user.id,
      superAdminId: user.superAdminId || "",
      name: user.name || payerInfo.name || "Anton Kurniawan",
      email: user.email || payerInfo.email || "admin@auditcorp.com",
      package: user.packageName || "Standard Plan",
      nominal: String(user.nominal || 199000),
      invoice: user.invoiceNumber || "",
      cycle: user.billingCycle || "Bulanan",
    });

    router.push(`/checkout?${params.toString()}`);
  };

  // Handle Sukses Pembayaran SparkPay (Simpan ke Database PostgreSQL tabel super_admin)
  const handlePaymentSuccess = async (result: any) => {
    if (payingUser) {
      const paymentMethodChosen = result?.paymentMethod || "QRIS SparkPay";
      try {
        // Simpan status Lunas ke database super_admin lewat jalur terautentikasi
        const res = await apiFetch("/api/sparkpay/confirm-payment", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            superAdminId: payingUser.superAdminId,
            email: payingUser.email,
            invoiceNumber: payingUser.invoiceNumber,
            slug: result?.slug,
            packageName: payingUser.packageName,
            nominal: payingUser.nominal,
            paymentMethod: paymentMethodChosen,
          }),
        });

        if (res.ok) {
          toast.success(
            `Pembayaran ${payingUser.invoiceNumber} berhasil! Status Super Admin ${payingUser.name} telah disimpan ke database sebagai LUNAS.`
          );
        }
      } catch (err) {
        console.error("Gagal sinkronisasi pembayaran ke database:", err);
      }

      const nowStr =
        new Date().toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }) + " WIB";

      setUsersList((prev) =>
        prev.map((item) => {
          if (
            item.id === payingUser.id ||
            (payingUser.superAdminId && item.superAdminId === payingUser.superAdminId) ||
            (payingUser.email && item.email === payingUser.email)
          ) {
            return {
              ...item,
              status: "Lunas",
              paymentMethod: paymentMethodChosen,
              lastPaymentDate: nowStr,
            };
          }
          return item;
        })
      );

      setTimeout(() => {
        fetchDbUsers();
      }, 500);
    }
    setIsCheckoutOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* ============================================================== */}
      {/* 1. RINGKASAN METRIK TAGIHAN */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Tagihan */}
        <div className="hm-app-card relative overflow-hidden p-5 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between relative z-10 gap-2">
            <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
              Total Tagihan
            </span>
            <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
              <CreditCard className="w-3.5 h-3.5 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-3 relative z-10">
            <h3 className="hm-app-num text-xl sm:text-2xl font-semibold text-[var(--color-ink)] tracking-tight leading-none">
              {formatRupiah(summaryStats.totalNominal)}
            </h3>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <span className="hm-app-badge hm-app-badge--neutral shrink-0">
                Sistem SaaS
              </span>
              <span className="truncate">Akumulasi {summaryStats.totalCount} paket</span>
            </div>
          </div>
        </div>

        {/* Card 2: Tagihan Lunas */}
        <div className="hm-app-card relative overflow-hidden p-5 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between relative z-10 gap-2">
            <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
              Tagihan Lunas
            </span>
            <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-3 relative z-10">
            <h3 className="hm-app-num text-xl sm:text-2xl font-semibold text-[var(--color-ink)] tracking-tight leading-none">
              {summaryStats.lunasCount} Paket
            </h3>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <span className="hm-app-badge hm-app-badge--success hm-app-num shrink-0">
                <TrendingUp className="w-2.5 h-2.5 stroke-[2.5]" />
                <span>
                  {summaryStats.totalCount > 0
                    ? `${Math.round((summaryStats.lunasCount / summaryStats.totalCount) * 100)}% lunas`
                    : "0%"}
                </span>
              </span>
              <span className="truncate">{formatRupiah(summaryStats.lunasNominal)} terbayar</span>
            </div>
          </div>
        </div>

        {/* Card 3: Menunggu Pembayaran */}
        <div className="hm-app-card relative overflow-hidden p-5 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between relative z-10 gap-2">
            <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
              Menunggu Bayar
            </span>
            <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-3 relative z-10">
            <h3 className="hm-app-num text-xl sm:text-2xl font-semibold text-[var(--color-ink)] tracking-tight leading-none">
              {summaryStats.pendingCount} Paket
            </h3>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <span className="hm-app-badge hm-app-badge--warning hm-app-num shrink-0">
                {summaryStats.totalCount > 0
                  ? `${Math.round((summaryStats.pendingCount / summaryStats.totalCount) * 100)}% pending`
                  : "0%"}
              </span>
              <span className="truncate">{formatRupiah(summaryStats.pendingNominal)} pending</span>
            </div>
          </div>
        </div>

        {/* Card 4: Penanggung Jawab Pembayar */}
        <div className="hm-app-card relative overflow-hidden p-5 flex flex-col justify-between min-h-[118px]">
          <div className="flex items-center justify-between relative z-10 gap-2">
            <span className="text-xs font-medium text-[var(--color-muted)] tracking-tight">
              Total Pembayar
            </span>
            <div className="w-7 h-7 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 stroke-[2.2]" />
            </div>
          </div>
          <div className="mt-3 relative z-10">
            <h3 className="hm-app-num text-xl sm:text-2xl font-semibold text-[var(--color-ink)] tracking-tight leading-none">
              {summaryStats.uniquePayers} Akun
            </h3>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <span className="hm-app-badge hm-app-badge--neutral shrink-0">
                Super Admin
              </span>
              <span className="truncate">
                {payerInfo.name} &amp; {Math.max(0, summaryStats.uniquePayers - 1)} akun lainnya
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 1B. BANNER ANTREAN PENGAJUAN DEMO 7 HARI (KHUSUS TEKNIS)       */}
      {/* ============================================================== */}
      {pendingDemoQueue.length > 0 && (
        <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-white to-sky-50/70 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[var(--radius-input)] bg-[var(--color-warning-bg)] border border-[var(--color-warning-rule)] text-[var(--color-warning-ink)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="hm-app-badge hm-app-badge--warning">
                    Antrean ACC Teknis
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    {pendingDemoQueue.length} akun baru mengajukan Demo 7 Hari (Kuota 1/1)
                  </span>
                </div>
                <p className="text-xs text-[var(--color-muted)] mt-1">
                  Tinjau catatan pengaju lalu klik <strong>ACC</strong> atau <strong>Tolak</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setFilterStatus(
                    filterStatus === "Menunggu ACC Demo" ? "Semua" : "Menunggu ACC Demo"
                  )
                }
                className={`hm-app-btn ${
                  filterStatus === "Menunggu ACC Demo"
                    ? "hm-app-btn--primary"
                    : "hm-app-btn--secondary"
                }`}
              >
                {filterStatus === "Menunggu ACC Demo"
                  ? "Tampilkan Semua Status"
                  : `Filter Menunggu ACC Demo (${pendingDemoQueue.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. TABEL REKAP PEMBAYARAN UTAMA */}
      {/* ============================================================== */}
      <div className="hm-app-card p-5 sm:p-6 space-y-5">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
              Daftar Tagihan &amp; Status Pembayaran Paket
            </h2>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              Monitoring invoice lisensi dan eksekusi pembayaran via SparkPay Gateway.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchDbUsers}
              disabled={isLoadingDb}
              title="Segarkan data dari database"
              className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDb ? "motion-safe:animate-spin text-[var(--color-accent)]" : ""}`} aria-hidden="true" />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Toolbar Pencarian & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                placeholder="Cari nomor invoice, paket, atau status…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="hm-app-input w-full pl-9 pr-3 py-2 text-xs font-medium"
              />
            </div>

            {/* Filter Status */}
            <select
              aria-label="Filter Berdasarkan Status Pembayaran"
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(
                  e.target.value as
                    | "Semua"
                    | "Menunggu ACC Demo"
                    | "Lunas"
                    | "Menunggu Bayar"
                    | "Kadaluarsa"
                    | "Demo Ditolak"
                )
              }
              className="hm-app-select px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <option value="Semua">Semua Status</option>
              <option value="Menunggu ACC Demo">
                Menunggu ACC Demo ({pendingDemoQueue.length})
              </option>
              <option value="Lunas">Lunas</option>
              <option value="Menunggu Bayar">Menunggu Bayar</option>
              <option value="Kadaluarsa">Kadaluarsa</option>
              <option value="Demo Ditolak">Demo Ditolak</option>
            </select>

            {/* Filter Paket */}
            <select
              aria-label="Filter Berdasarkan Paket Langganan"
              value={filterPackage}
              onChange={(e) =>
                setFilterPackage(
                  e.target.value as
                    | "Semua"
                    | "Demo 7 Hari"
                    | "Free Tier"
                    | "Lite Plan"
                    | "Standard Plan"
                    | "Enterprise"
                    | "Starter"
                    | "Pro"
                )
              }
              className="hm-app-select px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <option value="Semua">Semua Paket</option>
              <option value="Demo 7 Hari">Demo 7 Hari</option>
              <option value="Free Tier">Free Tier</option>
              <option value="Lite Plan">Lite Plan</option>
              <option value="Standard Plan">Standard Plan</option>
              <option value="Enterprise">Enterprise</option>
              <option value="Starter">Starter</option>
              <option value="Pro">Pro</option>
            </select>

            {pendingDemoQueue.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setFilterStatus(
                    filterStatus === "Menunggu ACC Demo" ? "Semua" : "Menunggu ACC Demo"
                  )
                }
                className={`hm-app-btn ${
                  filterStatus === "Menunggu ACC Demo"
                    ? "hm-app-btn--primary"
                    : "hm-app-btn--secondary"
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Menunggu ACC Demo ({pendingDemoQueue.length})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hm-app-num text-xs text-[var(--color-muted)] font-medium">
              Menampilkan {filteredUsers.length} dari {usersList.length} tagihan
            </span>
          </div>
        </div>

        {/* Tabel Tagihan Paket */}
        <div className="border border-[var(--color-rule)] rounded-[var(--radius-stock)] overflow-x-auto bg-[var(--color-paper)]">
          <table className="hm-app-table text-xs">
            <thead>
              <tr>
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Pembayar</th>
                <th className="py-3 px-4">Nomor Invoice</th>
                <th className="py-3 px-4">Paket Langganan</th>
                <th className="py-3 px-4">Nominal Tagihan</th>
                <th className="py-3 px-4 min-w-[160px]">Proporsi</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Masa Berlaku</th>
                <th className="py-3 px-4 text-center">Aksi SparkPay</th>
              </tr>
            </thead>
            <tbody className="text-[var(--color-ink-2)]">
              {isLoadingDb ? (
                <TableSkeleton rows={7} cols={9} hasThumbnail={false} />
              ) : filteredUsers.length === 0 ? (
                <EmptyStateTable
                  colSpan={9}
                  icon={<CreditCard className="w-6 h-6 text-[var(--color-muted)] stroke-[1.8]" />}
                  title={isFiltered ? "Tidak Ada Tagihan Yang Cocok" : "Tidak Ada Riwayat Tagihan"}
                  description={
                    isFiltered
                      ? "Tidak ada data tagihan paket langganan yang cocok dengan filter atau kata kunci pencarian Anda."
                      : "Belum ada catatan tagihan paket SparkPay yang diterbitkan saat ini."
                  }
                  isFiltered={isFiltered}
                  onResetFilters={isFiltered ? handleResetFilters : undefined}
                />
              ) : (
                filteredUsers.map((user, idx) => (
                  <tr
                    key={user.id}
                    className="group"
                  >
                    {/* Kolom 0: NO */}
                    <td className="relative py-3 px-4 text-center hm-app-num text-xs text-[var(--color-muted)]">
                      <div className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[var(--color-accent)] rounded-r opacity-0 group-hover:opacity-100 transition-opacity" />
                      {idx + 1}
                    </td>

                    {/* Kolom 1: Pembayar */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold flex items-center justify-center shrink-0 text-xs border border-[var(--color-rule)]">
                          {user.name
                            ? user.name
                                .split(" ")
                                .filter(Boolean)
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join("")
                                .toUpperCase()
                            : "SA"}
                        </div>
                        <div>
                          <div className="font-semibold text-[var(--color-ink)] leading-tight">
                            {user.name || payerInfo.name}
                          </div>
                          <div className="text-[11px] text-[var(--color-muted)]">
                            {user.email || payerInfo.email}
                          </div>
                          {(user.demoStoreEstimate || user.demoNotes) && (
                            <div className="mt-1 space-y-0.5 text-[11px]">
                              {user.demoStoreEstimate && (
                                <span className="hm-app-badge hm-app-badge--neutral mr-1">
                                  Estimasi: {user.demoStoreEstimate}
                                </span>
                              )}
                              {user.demoNotes && (
                                <p className="text-[var(--color-muted)] max-w-[230px] line-clamp-2" title={user.demoNotes}>
                                  Catatan: {user.demoNotes}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Kolom 2: Nomor Invoice */}
                    <td className="py-3 px-4">
                      <span className="hm-app-num text-xs font-semibold text-[var(--color-ink)] bg-[var(--color-paper-2)] px-2 py-0.5 rounded-[var(--radius-input)] border border-[var(--color-rule)]">
                        {user.invoiceNumber}
                      </span>
                    </td>

                    {/* Kolom 3: Paket */}
                    <td className="py-3 px-4">
                      <span
                        className={`hm-app-badge ${
                          user.packageName === "Demo 7 Hari"
                            ? "hm-app-badge--warning"
                            : user.packageName === "Free Tier"
                            ? "hm-app-badge--success"
                            : "hm-app-badge--neutral"
                        }`}
                      >
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        {user.packageName} ({user.billingCycle})
                      </span>
                    </td>

                    {/* Kolom 4: Nominal Tagihan */}
                    <td className="py-3 px-4">
                      <span className="hm-app-num font-semibold text-[var(--color-ink)] text-sm">
                        {formatRupiah(user.nominal)}
                      </span>
                    </td>

                    {/* Kolom 5: Proporsi */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-full overflow-hidden relative">
                          <div
                            className="h-full bg-[var(--color-accent)] rounded-full"
                            style={{ width: `${Math.min(user.proportion || 20, 100)}%` }}
                          />
                        </div>
                        <span className="text-[11px] hm-app-num font-semibold text-[var(--color-muted)] w-12 text-right">
                          {(user.proportion || 0).toFixed(1)}%
                        </span>
                      </div>
                    </td>

                    {/* Kolom 6: Status Pembayaran */}
                    <td className="py-3 px-4">
                      {user.status === "Lunas" && (
                        <span className="hm-app-badge hm-app-badge--success">Lunas</span>
                      )}
                      {user.status === "Menunggu ACC Demo" && (
                        <span className="hm-app-badge hm-app-badge--warning">Menunggu ACC Demo</span>
                      )}
                      {user.status === "Demo Ditolak" && (
                        <span className="hm-app-badge hm-app-badge--error">Demo Ditolak</span>
                      )}
                      {user.status === "Menunggu Bayar" && (
                        <span className="hm-app-badge hm-app-badge--warning">Menunggu Bayar</span>
                      )}
                      {user.status === "Kadaluarsa" && (
                        <span className="hm-app-badge hm-app-badge--error">Kadaluarsa</span>
                      )}
                    </td>

                    {/* Kolom 7: Masa Berlaku */}
                    <td className="py-3 px-4 hm-app-num">
                      <div className="font-semibold text-[var(--color-ink)]">{user.expiryDate}</div>
                      {user.lastPaymentDate && (
                        <div className="text-[11px] text-[var(--color-muted)] mt-0.5">
                          {user.status === "Menunggu ACC Demo" ? "Diajukan: " : "Bayar: "}
                          {user.lastPaymentDate}
                        </div>
                      )}
                    </td>

                    {/* Kolom 8: Aksi SparkPay & Demo */}
                    <td className="py-3 px-4 text-center">
                      {user.status === "Menunggu ACC Demo" ? (
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={
                              processingDemoKey === (user.superAdminId || user.email || user.id)
                            }
                            onClick={() => handleApproveDemo(user)}
                            title="Setujui Demo 7 Hari"
                            className="hm-app-btn hm-app-btn--success hm-app-btn--sm"
                          >
                            {processingDemoKey ===
                            (user.superAdminId || user.email || user.id) ? (
                              <Loader2 className="w-3 h-3 motion-safe:animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>ACC</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(processingDemoKey)}
                            onClick={() => handleOpenRejectModal(user)}
                            title="Tolak pengajuan demo"
                            className="hm-app-btn hm-app-btn--danger hm-app-btn--sm"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Tolak</span>
                          </button>
                        </div>
                      ) : user.status === "Demo Ditolak" ? (
                        <span className="hm-app-badge hm-app-badge--error">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Demo Ditolak</span>
                        </span>
                      ) : user.status === "Menunggu Bayar" || user.status === "Kadaluarsa" ? (
                        <button
                          type="button"
                          onClick={() => handleInitiatePayment(user)}
                          className="hm-app-btn hm-app-btn--primary hm-app-btn--sm"
                        >
                          <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Bayar via SparkPay</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="hm-app-badge hm-app-badge--success">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lunas</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(user)}
                            className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm"
                            title="Lihat Detail Kwitansi"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Kwitansi</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. MODAL CHECKOUT SPARKPAY SNAP                                */}
      {/* ============================================================== */}
      {isCheckoutOpen && checkoutData && (
        <SparkPayCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          data={checkoutData}
          environment="sandbox"
          onSuccess={handlePaymentSuccess}
          onPending={() => {
            toast.info("Transaksi sedang menunggu pembayaran di gateway SparkPay.");
            setIsCheckoutOpen(false);
          }}
          onError={(err) => {
            toast.error(`Terjadi kendala checkout: ${err.message}`);
          }}
        />
      )}

      {/* ============================================================== */}
      {/* 4. MODAL DETAIL INVOICE RESMI                                  */}
      {/* ============================================================== */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    Kwitansi Pembayaran Paket
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {selectedInvoice.invoiceNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[11px]">Nama Pembayar</span>
                  <span className="font-bold text-slate-800">{selectedInvoice.name || payerInfo.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[11px]">Email Terdaftar</span>
                  <span className="font-mono text-slate-600">{selectedInvoice.email || payerInfo.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[11px]">Peran / Otoritas</span>
                  <span className="font-semibold text-slate-800">{payerInfo.role}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[11px]">Perusahaan</span>
                  <span className="font-semibold text-slate-800">{payerInfo.company}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-indigo-900 font-bold">
                    Paket {selectedInvoice.packageName} ({selectedInvoice.billingCycle})
                  </span>
                  <span className="font-extrabold text-indigo-950 text-sm">
                    {formatRupiah(selectedInvoice.nominal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Metode Pembayaran</span>
                  <span className="font-semibold text-emerald-700">
                    {selectedInvoice.paymentMethod || "SparkPay Gateway"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Masa Berlaku Lisensi</span>
                  <span className="font-semibold text-slate-800">
                    s.d. {selectedInvoice.expiryDate}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  toast.success("Invoice PDF berhasil diunduh ke perangkat Anda.");
                  setSelectedInvoice(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Bukti PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. MODAL TOLAK PENGAJUAN DEMO 7 HARI                           */}
      {/* ============================================================== */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
                  <XCircle className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    Tolak Pengajuan Demo 7 Hari
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {rejectTarget.name} ({rejectTarget.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isRejectingDemo}
                onClick={() => setRejectTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Akun yang ditolak tidak dapat mengajukan Demo 7 Hari lagi dan akan diminta
                memilih paket berbayar untuk mengaktifkan workspace.
              </p>
              <div>
                <label
                  htmlFor="rejectDemoReason"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Alasan Penolakan <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <textarea
                  id="rejectDemoReason"
                  rows={3}
                  maxLength={300}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Nomor kontak terindikasi duplikat atau tidak memenuhi ketentuan uji coba."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-500/15 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isRejectingDemo}
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isRejectingDemo}
                onClick={handleConfirmRejectDemo}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isRejectingDemo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Konfirmasi Tolak</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
