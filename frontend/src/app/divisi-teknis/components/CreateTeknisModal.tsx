"use client";

import React, { useState, useEffect } from "react";
import Modal from "@/components/ui/Modal";
import {
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Building2,
  CheckCircle2,
  Loader2,
  Cpu,
  ChevronDown,
} from "lucide-react";
import { TeknisUser } from "@/types/teknis";
import { Workspace } from "@/types/workspace";
import { toast } from "sonner";

interface CreateTeknisModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<TeknisUser, "id" | "rawId" | "createdAt"> & { password?: string }) => Promise<void>;
  workspaces?: Workspace[];
  isSubmitting?: boolean;
}

const SPECIALIZATION_PRESETS = [
  "IT Support & Helpdesk",
  "System Administrator",
  "Network & Security Engineer",
  "Hardware & IoT Specialist",
  "DevOps & Cloud Infrastructure",
  "Database & Backend Engineer",
  "Technical Lead / Full System",
];

export default function CreateTeknisModal({
  isOpen,
  onClose,
  onSubmit,
  workspaces = [],
  isSubmitting = false,
}: CreateTeknisModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [specialization, setSpecialization] = useState(SPECIALIZATION_PRESETS[0]);
  const [customSpec, setCustomSpec] = useState("");
  const [isCustomSpec, setIsCustomSpec] = useState(false);
  const [workspaceId, setWorkspaceId] = useState<string>("all");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"Aktif" | "Nonaktif">("Aktif");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFullName("");
      setEmail("");
      setPhone("");
      setSpecialization(SPECIALIZATION_PRESETS[0]);
      setCustomSpec("");
      setIsCustomSpec(false);
      setWorkspaceId("all");
      setPassword("");
      setConfirmPassword("");
      setStatus("Aktif");
      setShowPassword(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    // 1. Validasi Nama
    if (!trimmedName) {
      toast.error("Nama lengkap personil teknis wajib diisi.");
      return;
    }
    if (!/^[a-zA-Z\s.,']+$/.test(trimmedName)) {
      toast.error("Nama lengkap hanya boleh berisi huruf, spasi, dan tanda baca gelar.");
      return;
    }

    // 2. Validasi Email
    if (!trimmedEmail) {
      toast.error("Email teknis wajib diisi.");
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmedEmail)) {
      toast.error("Format email tidak valid (contoh: nama.teknis@perusahaan.com).");
      return;
    }

    // 3. Validasi Telepon
    if (trimmedPhone && !/^\d+$/.test(trimmedPhone)) {
      toast.error("Nomor telepon hanya boleh berisi angka.");
      return;
    }
    if (trimmedPhone && (trimmedPhone.length < 10 || trimmedPhone.length > 15)) {
      toast.error("Nomor telepon harus antara 10 hingga 15 digit angka.");
      return;
    }

    // 4. Validasi Password
    if (!password) {
      toast.error("Kata sandi wajib diisi.");
      return;
    }
    if (password.length < 8) {
      toast.error("Kata sandi minimal 8 karakter.");
      return;
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      toast.error("Kata sandi harus mengombinasikan huruf dan angka.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    const finalSpec = isCustomSpec ? customSpec.trim() || "IT Support" : specialization;

    try {
      await onSubmit({
        fullName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone || "-",
        specialization: finalSpec,
        role: "Divisi Teknis",
        status,
        workspaceName: "Divisi Teknis - Sandbox Testing",
        password,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menambahkan user teknis.";
      toast.error(msg);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Tambah User Divisi Teknis"
      subtitle="Akun ini memiliki hak akses penuh dan pemeliharaan teknis sistem."
      maxWidth="max-w-lg"
    >
      <form id="create-teknis-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* 1. Nama Lengkap */}
        <div>
          <label className="hm-app-label">
            Nama Lengkap Personil <span className="text-[var(--color-error-ink)] font-bold">*</span>
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Rian Hidayat, S.Kom"
              required
              disabled={isSubmitting}
              className="hm-app-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm disabled:opacity-70"
            />
          </div>
        </div>

        {/* 2. Email & Nomor Telepon */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="hm-app-label">
              Email Teknis <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teknis@auditcorp.com"
                required
                disabled={isSubmitting}
                className="hm-app-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm disabled:opacity-70"
              />
            </div>
          </div>

          <div>
            <label className="hm-app-label">
              Nomor Telepon
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081234567890"
                disabled={isSubmitting}
                className="hm-app-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm disabled:opacity-70"
              />
            </div>
          </div>
        </div>

        {/* 3. Spesialisasi Divisi Teknis */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="hm-app-label !mb-0">
              Spesialisasi / Bidang Teknis <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <button
              type="button"
              onClick={() => setIsCustomSpec(!isCustomSpec)}
              className="text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-2)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
            >
              {isCustomSpec ? "Pilih Preset" : "+ Ketik Manual"}
            </button>
          </div>

          {isCustomSpec ? (
            <div className="relative">
              <Cpu className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={customSpec}
                onChange={(e) => setCustomSpec(e.target.value)}
                placeholder="Ketik bidang keahlian teknis (contoh: Security Auditor)"
                disabled={isSubmitting}
                className="hm-app-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm disabled:opacity-70"
              />
            </div>
          ) : (
            <div className="relative">
              <select
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                disabled={isSubmitting}
                className="hm-app-select w-full appearance-none px-3.5 pr-9 py-2 text-xs sm:text-sm cursor-pointer disabled:opacity-70"
              >
                {SPECIALIZATION_PRESETS.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* 4. Lingkungan Khusus Divisi Teknis */}
        <div className="hm-app-well border border-[var(--color-rule)] p-3.5 flex items-start gap-2.5">
          <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Lingkungan Khusus Divisi Teknis
              </span>
              <span className="hm-app-badge hm-app-badge--neutral">
                Terisolasi
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted)] leading-relaxed">
              Data teknis hanya dimiliki oleh divisi teknis dan terisolasi secara mandiri dari data penyewa umum.
            </p>
          </div>
        </div>

        {/* 5. Kata Sandi & Konfirmasi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="hm-app-label">
              Kata Sandi <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 karakter"
                required
                disabled={isSubmitting}
                className="hm-app-input w-full pl-9 pr-9 py-2 text-xs sm:text-sm disabled:opacity-70"
              />
              <button
                type="button"
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)] hover:text-[var(--color-ink)] p-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div>
            <label className="hm-app-label">
              Konfirmasi Kata Sandi <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi"
                required
                disabled={isSubmitting}
                className="hm-app-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm disabled:opacity-70"
              />
            </div>
          </div>
        </div>

        {/* 6. Status Akun */}
        <div>
          <label className="hm-app-label">
            Status Awal Akun
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStatus("Aktif")}
              className={`hm-app-btn flex-1 ${
                status === "Aktif" ? "hm-app-btn--primary" : "hm-app-btn--secondary"
              }`}
            >
              Aktif (Dapat Login)
            </button>
            <button
              type="button"
              onClick={() => setStatus("Nonaktif")}
              className={`hm-app-btn flex-1 ${
                status === "Nonaktif" ? "hm-app-btn--danger" : "hm-app-btn--secondary"
              }`}
            >
              Nonaktif (Terkunci)
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                <span>Menyimpan User Teknis…</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Simpan User Teknis</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
