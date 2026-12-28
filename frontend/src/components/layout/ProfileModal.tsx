"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  User,
  Camera,
  Pencil,
  Check,
  Trash2,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Calendar,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { AuthService } from "@/lib/auth";
import { ApiAuthService } from "@/services/auth.service";
import { CryptoService } from "@/lib/crypto";
import { optimizeAndResizeImage } from "@/lib/image-crypto";
import DecryptedImage from "@/components/DecryptedImage";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminName?: string;
  adminRole?: string;
  adminEmail?: string;
  workspaceName?: string;
  avatarUrl?: string | null;
  onUpdateProfile?: (data: { name?: string; avatar?: string | null }) => void;
}

function getInitials(name: string): string {
  if (!name || name === "Admin Utama" || name === "Admin") return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function formatDateIndo(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export default function ProfileModal({
  isOpen,
  onClose,
  adminName: propName = "",
  adminRole: propRole = "",
  adminEmail: propEmail = "",
  workspaceName = "",
  avatarUrl = null,
  onUpdateProfile,
}: ProfileModalProps) {
  const [currentName, setCurrentName] = useState(propName);
  const [email, setEmail] = useState(propEmail);
  const [role, setRole] = useState(propRole);
  const [avatar, setAvatar] = useState<string | null>(avatarUrl);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(propName);
  const [isEncryptedAvatar, setIsEncryptedAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // State Periode Paket Langganan
  const [purchasedPlan, setPurchasedPlan] = useState<string | null>(null);
  const [isPaidUser, setIsPaidUser] = useState<boolean>(false);
  const [subscriptionStartDate, setSubscriptionStartDate] = useState<Date>(new Date());
  const [subscriptionEndDate, setSubscriptionEndDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d;
  });
  const [daysRemaining, setDaysRemaining] = useState<number>(30);

  // Sync state from storage / auth on mount and modal open
  useEffect(() => {
    if (isOpen && typeof window !== "undefined") {
      const storedName = localStorage.getItem("audit_pro_admin_name");
      if (storedName === "Admin Utama" || storedName === "Admin") {
        localStorage.removeItem("audit_pro_admin_name");
      }
      const validStoredName = localStorage.getItem("audit_pro_admin_name");
      const currentUser = AuthService.getCurrentUser();
      const storedAvatar = localStorage.getItem("audit_pro_avatar") || currentUser?.profilePicture;

      const resolvedName = validStoredName || currentUser?.fullName || propName || "Pengguna";
      setCurrentName(resolvedName);
      setNameInput(resolvedName);

      const resolvedEmail = currentUser?.email || propEmail || "-";
      setEmail(resolvedEmail);

      const resolvedRole = currentUser?.role || propRole || "Super Admin";
      setRole(resolvedRole);

      if (storedAvatar) {
        if (CryptoService.isEncrypted(storedAvatar)) {
          setIsEncryptedAvatar(true);
          CryptoService.decryptImage(storedAvatar)
            .then((dec) => {
              setAvatar(dec);
            })
            .catch(() => {
              setAvatar(null);
              setIsEncryptedAvatar(false);
            });
        } else {
          setAvatar(storedAvatar);
          setIsEncryptedAvatar(false);
        }
      } else if (avatarUrl) {
        setAvatar(avatarUrl);
        setIsEncryptedAvatar(false);
      } else {
        setAvatar(null);
        setIsEncryptedAvatar(false);
      }

      // Sinkronisasi data paket langganan (Hanya jika Super Admin SUDAH LUNAS di database)
      const isPaid =
        (currentUser as any)?.isPaid === true ||
        (currentUser as any)?.paymentStatus === "Lunas" ||
        (currentUser as any)?.payment_status === "Lunas" ||
        localStorage.getItem("superadmin_paid") === "true";
      setIsPaidUser(isPaid);

      if (resolvedRole === "Super Admin" && isPaid) {
        try {
          const plan =
            localStorage.getItem("active_subscription_plan") ||
            (currentUser as any)?.paymentPackage ||
            (currentUser as any)?.payment_package ||
            localStorage.getItem("selected_checkout_plan");
          const billingCycle = localStorage.getItem("selected_billing_cycle");
          const durationDaysStored = localStorage.getItem("subscription_duration_days");

          // Cek tanggal dari database jika tersedia
          const expiryFromDb = (currentUser as any)?.expiryDate || (currentUser as any)?.expiry_date;
          const paidFromDb = (currentUser as any)?.paidAt || (currentUser as any)?.paid_at;
          let isDbYearly = false;
          let isDbMonthly = false;
          if (expiryFromDb && paidFromDb) {
            const diffDays = Math.round((new Date(expiryFromDb).getTime() - new Date(paidFromDb).getTime()) / (1000 * 60 * 60 * 24));
            if (diffDays > 60) isDbYearly = true;
            else if (diffDays > 0) isDbMonthly = true;
          }

          const rawCycle = String(billingCycle || (currentUser as any)?.billingCycle || "").toLowerCase();
          const isExplicitMonthly =
            rawCycle.includes("bulan") ||
            rawCycle.includes("month") ||
            durationDaysStored === "30" ||
            isDbMonthly;

          const isYearly =
            !isExplicitMonthly &&
            (rawCycle.includes("tahun") ||
              rawCycle.includes("year") ||
              rawCycle.includes("annual") ||
              rawCycle.includes("12") ||
              durationDaysStored === "365" ||
              isDbYearly);
          const durationDays = durationDaysStored ? parseInt(durationDaysStored, 10) : isYearly ? 365 : 30;

          const basePlanName = plan
            ? String(plan).toLowerCase().includes("lite")
              ? "Lite Plan"
              : String(plan).toLowerCase().includes("enterprise") || String(plan).toLowerCase().includes("pro")
              ? "Enterprise"
              : "Standard Plan"
            : "Standard Plan";

          setPurchasedPlan(`${basePlanName} (${isYearly ? "Tahunan" : "Bulanan"})`);

          // Tanggal mulai langganan (default ke waktu akun terdaftar / pembayaran)
          let start = new Date();
          const storedStart =
            (paidFromDb ? new Date(paidFromDb).toISOString() : null) ||
            localStorage.getItem("subscription_start_date") ||
            (currentUser?.email ? localStorage.getItem(`subscription_start_date_${currentUser.email}`) : null);

          if (storedStart) {
            const parsed = new Date(storedStart);
            if (!isNaN(parsed.getTime())) start = parsed;
          } else {
            localStorage.setItem("subscription_start_date", start.toISOString());
            if (currentUser?.email) {
              localStorage.setItem(`subscription_start_date_${currentUser.email}`, start.toISOString());
            }
          }
          setSubscriptionStartDate(start);

          // Tanggal berakhir (prioritaskan expiry dari database jika ada)
          let end = new Date(start);
          if (expiryFromDb && !isNaN(new Date(expiryFromDb).getTime())) {
            end = new Date(expiryFromDb);
          } else {
            end.setDate(end.getDate() + durationDays);
          }
          setSubscriptionEndDate(end);

          // Sisa hari aktif
          const now = new Date();
          const diffMs = end.getTime() - now.getTime();
          const days = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
          setDaysRemaining(days);
        } catch {}
      } else {
        setPurchasedPlan(null);
      }

      // Verifikasi status ke database PostgreSQL secara asinkron
      if (resolvedRole === "Super Admin") {
        ApiAuthService.getMe()
          .then((freshUser) => {
            if (freshUser) {
              const freshPaid =
                freshUser.isPaid === true ||
                freshUser.paymentStatus === "Lunas" ||
                freshUser.payment_status === "Lunas";
              setIsPaidUser(freshPaid);
              if (!freshPaid) {
                setPurchasedPlan(null);
              }
            }
          })
          .catch(() => {});
      }

      setIsEditingName(false);
    }
  }, [isOpen, propName, propEmail, propRole, avatarUrl]);

  // Handle image upload from file picker: Resize -> Encrypt AES-256 -> Simpan ke Database
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar (JPG, PNG, atau WEBP)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file foto maksimal 10MB");
      return;
    }

    try {
      toast.loading("Mengompresi & mengenkripsi foto profil...", { id: "profile-upload" });

      // 1. Resize proporsional & kompresi foto terlebih dahulu sebelum disimpan (maksimal 512x512)
      const resizedBase64 = await optimizeAndResizeImage(file, 512, 512, 0.85);
      if (!resizedBase64) {
        toast.error("Gagal memproses gambar foto profil.", { id: "profile-upload" });
        return;
      }

      // 2. Enkripsi foto hasil resize menggunakan algoritma AES-256-GCM
      const encrypted = await CryptoService.encryptImage(resizedBase64);

      // 3. Simpan foto hasil resize yang telah terenkripsi ke database server
      await ApiAuthService.updateProfile({ profilePicture: encrypted });

      // 4. Perbarui preview lokal, TopBar, dan storage setelah penyimpanan ke database berhasil
      if (typeof window !== "undefined") {
        localStorage.setItem("audit_pro_avatar", encrypted);
      }
      setAvatar(resizedBase64);
      setIsEncryptedAvatar(true);
      onUpdateProfile?.({ avatar: resizedBase64 });

      toast.success("Foto profil berhasil di-resize, dienkripsi (AES-256) & disimpan!", { id: "profile-upload" });
    } catch (err) {
      console.warn("Gagal memproses foto profil:", err);
      toast.error(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memproses foto profil.",
        { id: "profile-upload" }
      );
    } finally {
      e.target.value = "";
    }
  };

  // Handle removing uploaded photo
  const handleRemovePhoto = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      // Hapus foto profil dari database server terlebih dahulu
      await ApiAuthService.updateProfile({ profilePicture: null });

      setAvatar(null);
      setIsEncryptedAvatar(false);
      if (typeof window !== "undefined") {
        localStorage.removeItem("audit_pro_avatar");
      }
      onUpdateProfile?.({ avatar: null });
      toast.success("Foto profil berhasil dihapus");
    } catch (err) {
      console.warn("Gagal menghapus foto profil:", err);
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus foto profil dari database."
      );
    }
  };

  // Handle saving edited admin name
  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      toast.error("Nama admin tidak boleh kosong");
      return;
    }

    try {
      // Simpan nama baru ke database server terlebih dahulu
      await ApiAuthService.updateProfile({ name: trimmed });

      setCurrentName(trimmed);
      setIsEditingName(false);

      if (typeof window !== "undefined") {
        localStorage.setItem("audit_pro_admin_name", trimmed);
        const currentUser = AuthService.getCurrentUser();
        if (currentUser) {
          AuthService.setCurrentUser({ ...currentUser, fullName: trimmed });
        }
      }

      onUpdateProfile?.({ name: trimmed });
      toast.success("Nama admin berhasil disimpan!");
    } catch (err) {
      console.warn("Gagal menyimpan nama profil:", err);
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan nama profil ke database."
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[var(--color-scrim)] backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Box */}
      <div className="hm-app-card w-full max-w-lg relative flex flex-col overflow-hidden z-10 shadow-[var(--cast-stock-lift)]">
        {/* Header */}
        <div className="p-6 pb-4 relative border-b border-[var(--color-rule)] bg-[var(--color-paper)]">
          <button
            onClick={onClose}
            type="button"
            className="hm-app-icon-btn absolute top-5 right-5"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="pr-8">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="profile-modal-title" className="hm-app-title text-base">
                Profil Pengguna
              </h2>
              <span className="hm-app-badge hm-app-badge--success">
                <ShieldCheck className="w-3 h-3" />
                AES-256 Encrypted
              </span>
            </div>
            <p className="hm-app-subtitle mt-0.5">
              Informasi akun dan penugasan akses sistem
            </p>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 bg-[var(--color-cotton)]">
          {/* Baris Atas */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-stretch">
            {/* 1: Foto Profil */}
            <div className="sm:col-span-5 relative rounded-[var(--radius-card)] bg-[var(--color-paper-2)] border border-[var(--color-rule)] overflow-hidden flex flex-col items-center justify-center min-h-[175px] sm:min-h-[195px]">
              {avatar ? (
                <>
                  <DecryptedImage
                    src={avatar}
                    alt={currentName || "Foto Profil"}
                    className="w-full h-full object-cover"
                  />
                  {isEncryptedAvatar && (
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-[var(--radius-input)] bg-[var(--color-board)] text-[var(--color-board-type)] text-[11px] font-medium flex items-center gap-1 pointer-events-none">
                      <Lock className="w-3 h-3 text-[var(--color-paper-3)]" />
                      <span>Terenkripsi</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--color-board)] text-[var(--color-board-type)] p-4">
                  <div className="hm-app-num w-16 h-16 rounded-[var(--radius-card)] bg-[var(--color-midnight-line)] border border-white/15 flex items-center justify-center font-semibold text-2xl mb-2">
                    {getInitials(currentName) ? (
                      <span>{getInitials(currentName)}</span>
                    ) : (
                      <User className="w-8 h-8 stroke-[1.8] text-[var(--color-paper-3)]" />
                    )}
                  </div>
                  <span className="text-xs font-medium text-[var(--color-paper-3)]">
                    Belum ada foto
                  </span>
                </div>
              )}

              {/* Tombol Hapus Foto (jika ada foto) */}
              {avatar && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="hm-nav-focus absolute top-2 right-2 p-1.5 rounded-[var(--radius-input)] bg-[var(--color-board)] hover:bg-[var(--color-error)] text-[var(--color-board-type)] transition-colors cursor-pointer"
                  title="Hapus Foto Profil"
                  aria-label="Hapus Foto Profil"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Kolom Kanan: Nama, Email, Hak Akses */}
            <div className="sm:col-span-7 flex flex-col justify-between gap-2.5">
              {/* Nama Admin / Super Admin */}
              <div className="hm-app-well p-3 border border-[var(--color-rule)] flex flex-col justify-center min-h-[60px]">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    Nama
                  </span>
                  {!isEditingName && (
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(currentName);
                        setIsEditingName(true);
                      }}
                      className="text-[var(--color-muted)] hover:text-[var(--color-ink)] p-1 rounded-[var(--radius-input)] hover:bg-[var(--color-paper)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2"
                      title="Edit Nama"
                      aria-label="Edit Nama"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {!isEditingName ? (
                  <p className="text-xs sm:text-sm font-semibold text-[var(--color-ink)] truncate">
                    {currentName || "-"}
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5 mt-1">
                    <input
                      type="text"
                      aria-label="Edit nama pengguna"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveName();
                        if (e.key === "Escape") setIsEditingName(false);
                      }}
                      className="hm-app-input px-2.5 py-1 text-xs font-semibold w-full min-h-[32px]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      className="hm-app-btn hm-app-btn--primary hm-app-btn--sm px-2.5"
                      title="Simpan"
                      aria-label="Simpan nama"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingName(false)}
                      className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm px-2.5"
                      title="Batal"
                      aria-label="Batal edit nama"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Email */}
              <div className="hm-app-well p-3 border border-[var(--color-rule)] flex flex-col justify-center min-h-[60px]">
                <span className="text-xs font-medium text-[var(--color-muted)] mb-0.5">
                  Email
                </span>
                <p className="text-xs sm:text-sm font-medium text-[var(--color-ink)] truncate">
                  {email || "-"}
                </p>
              </div>

              {/* Hak Akses */}
              <div className="hm-app-well p-3 border border-[var(--color-rule)] flex items-center justify-between gap-2 min-h-[60px]">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-[var(--color-muted)] block mb-0.5">
                    Hak Akses
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-[var(--color-accent)] block truncate">
                    {role || "Super Admin"}
                  </span>
                  {role !== "Super Admin" && workspaceName && (
                    <span className="text-[11px] text-[var(--color-muted)] block truncate mt-0.5">
                      {workspaceName}
                    </span>
                  )}
                </div>
                <span className="hm-app-badge hm-app-badge--success shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  Aktif
                </span>
              </div>
            </div>
          </div>

          {/* Masa Periode Paket Langganan (Eksklusif Khusus Super Admin - Hanya Ditampilkan Jika Sudah Lunas) */}
          {role === "Super Admin" && isPaidUser && purchasedPlan && (
            <div className="rounded-[var(--radius-card)] bg-[var(--color-board)] text-[var(--color-board-type)] border border-[var(--color-midnight-line)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-[var(--color-paper-3)] block">
                    Paket Langganan Super Admin
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-[var(--color-board-type)] truncate block">
                    {purchasedPlan}
                  </span>
                </div>

                <span className="hm-app-badge hm-app-badge--board shrink-0">
                  <CheckCircle2 className="w-3 h-3 text-[var(--color-paper-3)]" />
                  Aktif &amp; Terverifikasi
                </span>
              </div>

              {/* Masa Periode Paket: Dari Kapan sampai Kapan */}
              <div className="p-3 rounded-[var(--radius-input)] bg-[var(--color-midnight-line)] border border-white/10 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-1 text-xs font-medium text-[var(--color-paper-3)] mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>Masa Mulai</span>
                  </div>
                  <p className="hm-app-num font-semibold text-[var(--color-board-type)] text-xs sm:text-[13px]">
                    {formatDateIndo(subscriptionStartDate)}
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-1 text-xs font-medium text-[var(--color-paper-3)] mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>Masa Berakhir</span>
                  </div>
                  <p className="hm-app-num font-semibold text-[var(--color-board-type)] text-xs sm:text-[13px]">
                    {formatDateIndo(subscriptionEndDate)}
                  </p>
                </div>
              </div>

              {/* Sisa Masa Aktif */}
              <div className="flex items-center justify-between text-xs text-[var(--color-paper-3)] pt-0.5 px-0.5">
                <span className="flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Sisa Waktu Aktif:</span>
                  <strong className="hm-app-badge hm-app-badge--board hm-app-num">
                    {daysRemaining} Hari
                  </strong>
                </span>
                <span className="text-xs font-medium opacity-85">
                  SparkPay Gateway
                </span>
              </div>
            </div>
          )}

          {/* Baris Bawah */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center pt-2 border-t border-[var(--color-rule)]">
            {/* Tombol Ganti Foto Profil */}
            <div className="sm:col-span-5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="hm-app-btn hm-app-btn--secondary w-full"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Ganti Foto</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {/* Spacer tengah */}
            <div className="hidden sm:block sm:col-span-3" />

            {/* Tombol Tutup Profil */}
            <div className="sm:col-span-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-6"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
