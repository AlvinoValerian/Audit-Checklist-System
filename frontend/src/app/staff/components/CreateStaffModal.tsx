"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  ChevronDown,
  CheckCircle2,
  Loader2,
  Phone,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import { StaffUser, StaffStatus } from "@/types/staff";
import { TokoService } from "@/services/toko.service";
import { AuthService } from "@/lib/auth";
import { toast } from "sonner";

export const POSITION_OPTIONS = [
  "Auditor Lapangan",
  "Senior Auditor",
  "Lead Auditor",
  "Quality Control",
  "Store Supervisor",
];

interface StoreOption {
  id: string;
  name: string;
  location: string;
}

interface CreateStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (staffData: Omit<StaffUser, "id">) => Promise<void> | void;
  staffToEdit?: StaffUser | null;
  isSubmitting?: boolean;
  workspaceId?: string;
}

export default function CreateStaffModal({
  isOpen,
  onClose,
  onSubmit,
  staffToEdit,
  isSubmitting = false,
  workspaceId,
}: CreateStaffModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [position, setPosition] = useState("Auditor Lapangan");
  const [selectedStoreName, setSelectedStoreName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [isLoadingStores, setIsLoadingStores] = useState(false);

  // Password & Konfirmasi Password
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const isEditMode = Boolean(staffToEdit);
  const activeWorkspace = AuthService.getActiveWorkspace();

  // Load toko dari backend
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const loadStores = async () => {
      setIsLoadingStores(true);
      try {
        const rawStores = await TokoService.fetchAll(workspaceId);
        if (isMounted) {
          const mapped: StoreOption[] = (rawStores || []).map((s) => ({
            id: s.id,
            name: s.name || s.storeName || `Toko #${s.id}`,
            location: s.city || s.address || "Indonesia",
          }));
          setStores(mapped);
        }
      } catch (err) {
        console.warn("⚠️ Gagal memuat daftar toko:", err);
      } finally {
        if (isMounted) setIsLoadingStores(false);
      }
    };

    loadStores();
    return () => {
      isMounted = false;
    };
  }, [isOpen, workspaceId]);

  useEffect(() => {
    if (staffToEdit && isOpen) {
      setFullName(staffToEdit.fullName || "");
      setEmail(staffToEdit.email || "");
      setPhone(staffToEdit.phone && staffToEdit.phone !== "-" ? staffToEdit.phone : "");
      setPosition(staffToEdit.position || "Auditor Lapangan");
      setSelectedStoreName(staffToEdit.storeName || "");
      setIsActive(staffToEdit.status === "Aktif");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
    } else if (isOpen) {
      setFullName("");
      setEmail("");
      setPhone("");
      setPosition("Auditor Lapangan");
      setSelectedStoreName("");
      setIsActive(true);
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
    }
  }, [staffToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!fullName.trim()) {
      toast.error("Nama lengkap staff wajib diisi.");
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      toast.error("Email staff valid wajib diisi.");
      return;
    }

    // Validasi Password
    if (!isEditMode) {
      // Tambah Staff Baru: Password Wajib
      if (!password.trim()) {
        toast.error("Password staff wajib diisi.");
        return;
      }
      if (password.length < 6) {
        toast.error("Password minimal 6 karakter.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Konfirmasi password tidak cocok.");
        return;
      }
    } else {
      // Edit Data Staff: Password Opsional
      if (password.trim() !== "") {
        if (password.length < 6) {
          toast.error("Password baru minimal 6 karakter.");
          return;
        }
        if (password !== confirmPassword) {
          toast.error("Konfirmasi password baru tidak cocok.");
          return;
        }
      }
    }

    if (!selectedStoreName) {
      toast.error("Silakan pilih penempatan toko.");
      return;
    }

    const matchedStore = stores.find((s) => s.name === selectedStoreName);
    const storeLocation = matchedStore
      ? matchedStore.location
      : staffToEdit?.storeLocation || "Indonesia";

    const status: StaffStatus = isActive ? "Aktif" : "Nonaktif";

    await onSubmit({
      fullName: fullName.trim(),
      email: email.trim(),
      storeId: matchedStore?.id || staffToEdit?.storeId,
      storeName: selectedStoreName,
      storeLocation,
      position,
      status,
      phone: phone.trim() || staffToEdit?.phone || "-",
      password: password.trim() ? password.trim() : undefined,
      workspaceId: workspaceId || staffToEdit?.workspaceId,
      joinDate:
        staffToEdit?.joinDate ||
        new Date().toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    });
  };

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditMode ? "Edit Data Staff" : "Tambah Staff Baru"}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      {/* Modal Container */}
      <div className="hm-modal-panel max-w-lg max-h-[92vh]">
        {/* Header */}
        <div className="hm-modal-head">
          <div>
            <h2 className="hm-modal-title">
              {isEditMode ? "Edit Data Staff" : "Tambah Staff Baru"}
            </h2>
            <p className="hm-modal-subtitle">
              {isEditMode
                ? `Perbarui informasi profil, penugasan toko, dan kredensial staf auditor di ${activeWorkspace?.name || "workspace ini"}.`
                : `Lengkapi data identitas, kredensial login, dan penugasan staf auditor baru ke dalam ${activeWorkspace?.name || "workspace ini"}.`}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            type="button"
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body - Scrollable */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="hm-modal-body space-y-3.5 flex-1">
            {/* Row 1: Nama Lengkap & Email Staff */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="hm-app-label">
                  Nama Lengkap <span className="text-[var(--color-error-ink)]">*</span>
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Dina Lestari"
                  disabled={isSubmitting}
                  className="hm-app-input w-full px-3 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                  required
                />
              </div>

              <div>
                <label className="hm-app-label">
                  Email Staff <span className="text-[var(--color-error-ink)]">*</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@perusahaan.com"
                  disabled={isSubmitting}
                  className="hm-app-input w-full px-3 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                  required
                />
              </div>
            </div>

            {/* Row 2: No. Telepon / WhatsApp & Posisi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="hm-app-label">
                  No. Telepon / WhatsApp
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081234567890"
                    disabled={isSubmitting}
                    className="hm-app-input hm-app-num w-full pl-9 pr-3 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                  />
                </div>
              </div>

              <div>
                <label className="hm-app-label">
                  Posisi / Peran <span className="text-[var(--color-error-ink)]">*</span>
                </label>
                <div className="relative">
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    disabled={isSubmitting}
                    className="hm-app-select w-full appearance-none px-3 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70 pr-8 cursor-pointer"
                  >
                    {POSITION_OPTIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--color-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* Row 3: Password & Konfirmasi Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 hm-app-well border border-[var(--color-rule)]">
              <div>
                <label className="hm-app-label flex items-center justify-between">
                  <span>
                    {isEditMode ? "Password Baru" : "Password"}{" "}
                    {!isEditMode && <span className="text-[var(--color-error-ink)]">*</span>}
                  </span>
                  {isEditMode && (
                    <span className="text-[11px] text-[var(--color-muted)] font-normal">Opsional</span>
                  )}
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEditMode ? "Kosongkan jika tak diubah" : "Minimal 6 karakter"}
                    disabled={isSubmitting}
                    className="hm-app-input w-full pl-9 pr-9 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                    required={!isEditMode}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)] hover:text-[var(--color-ink)] p-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="hm-app-label">
                  {isEditMode ? "Konfirmasi Password Baru" : "Konfirmasi Password"}{" "}
                  {(!isEditMode || Boolean(password)) && (
                    <span className="text-[var(--color-error-ink)]">*</span>
                  )}
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    disabled={isSubmitting}
                    className="hm-app-input w-full pl-9 pr-9 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                    required={!isEditMode || Boolean(password)}
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Sembunyikan konfirmasi password" : "Lihat konfirmasi password"}
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)] hover:text-[var(--color-ink)] p-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {isEditMode && (
                <div className="col-span-1 sm:col-span-2">
                  <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
                    Tips: Biarkan kolom password dan konfirmasi password kosong jika tidak ingin mengubah password staf.
                  </p>
                </div>
              )}
            </div>

            {/* Row 4: Penempatan Toko (Dynamic from DB) */}
            <div>
              <label className="hm-app-label flex items-center justify-between">
                <span>
                  Penempatan Toko <span className="text-[var(--color-error-ink)]">*</span>
                </span>
                {isLoadingStores && (
                  <span className="text-[11px] text-[var(--color-muted)] flex items-center gap-1 font-normal">
                    <Loader2 className="w-3 h-3 motion-safe:animate-spin" aria-hidden="true" /> Memuat toko…
                  </span>
                )}
              </label>
              <div className="relative">
                <select
                  value={selectedStoreName}
                  onChange={(e) => setSelectedStoreName(e.target.value)}
                  disabled={isSubmitting || isLoadingStores}
                  className="hm-app-select w-full appearance-none px-3 py-2 text-xs font-medium disabled:bg-[var(--color-paper-2)] disabled:opacity-70 pr-8 cursor-pointer"
                  required
                >
                  <option value="" disabled>
                    {isLoadingStores ? "Memuat data toko..." : "Pilih Penempatan Toko"}
                  </option>
                  {stores.map((store) => (
                    <option key={store.id} value={store.name}>
                      {store.name} ({store.location})
                    </option>
                  ))}
                  {selectedStoreName && !stores.some((s) => s.name === selectedStoreName) && (
                    <option value={selectedStoreName}>
                      {selectedStoreName} ({staffToEdit?.storeLocation || "Indonesia"})
                    </option>
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-[var(--color-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              </div>
            </div>

            {/* Row 5: Status Akun toggle */}
            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="text-xs font-semibold text-[var(--color-ink)]">
                  {isEditMode ? "Status Akun" : "Status Awal Akun"}
                </div>
                <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                  {isEditMode
                    ? isActive
                      ? "Staff aktif dan dapat ditugaskan jadwal audit"
                      : "Staff dinonaktifkan dari penugasan jadwal audit"
                    : "Staff langsung aktif dan dapat ditugaskan jadwal audit"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Status Akun Staff"
                disabled={isSubmitting}
                onClick={() => setIsActive(!isActive)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:opacity-50 ${
                  isActive ? "bg-[var(--color-accent)]" : "bg-[var(--color-rule-2)]"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--color-paper)] shadow transition duration-150 motion-reduce:transition-none ${
                    isActive ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-[var(--color-rule)] flex justify-end items-center gap-2.5 bg-[var(--color-paper)] shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--secondary px-4"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--primary px-4 min-w-[130px]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                  <span>Menyimpan…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isEditMode ? "Simpan Perubahan" : "Simpan Staff"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
