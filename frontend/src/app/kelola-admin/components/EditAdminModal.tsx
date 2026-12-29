"use client";

import React, { useState, useEffect, useMemo } from "react";
import Modal from "@/components/ui/Modal";
import { AdminUser, AdminRole } from "@/types/admin";
import { Workspace } from "@/types/workspace";
import { Pencil, Eye, EyeOff, Info, ChevronDown, Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface EditAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  admin: AdminUser | null;
  workspaces: Workspace[];
  isSubmitting?: boolean;
  onSubmit: (formData: {
    fullName: string;
    email: string;
    role: AdminRole;
    workspaceName: string;
    companyName?: string;
    status: "Aktif" | "Nonaktif";
    password?: string;
  }) => void;
}

export default function EditAdminModal({
  isOpen,
  onClose,
  admin,
  workspaces,
  isSubmitting = false,
  onSubmit,
}: EditAdminModalProps) {
  const isSuperAdmin = admin?.role === "Super Admin";

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    role: "Admin" as AdminRole,
    workspaceName: "",
    companyName: "",
    status: "Aktif" as "Aktif" | "Nonaktif",
    newPassword: "",
    confirmNewPassword: "",
  });

  // Pisahkan workspace aktif di atas, nonaktif di bawah sendiri
  const activeWorkspaces = useMemo(
    () => workspaces.filter((ws) => ws.status === "Aktif"),
    [workspaces]
  );
  const inactiveWorkspaces = useMemo(
    () => workspaces.filter((ws) => ws.status !== "Aktif"),
    [workspaces]
  );

  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (admin && isOpen) {
      setFormData({
        fullName: admin.fullName || "",
        email: admin.email || "",
        role: admin.role || "Admin",
        workspaceName: admin.workspaceName || "",
        companyName: admin.companyName || "",
        status: admin.status || "Aktif",
        newPassword: "",
        confirmNewPassword: "",
      });
      setShowPasswordSection(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    }
  }, [admin, isOpen]);

  if (!admin) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!formData.fullName.trim()) {
      toast.error("Nama lengkap wajib diisi!");
      return;
    }

    if (!formData.email.trim()) {
      toast.error("Email wajib diisi!");
      return;
    }

    if (showPasswordSection && formData.newPassword) {
      if (formData.newPassword.length < 8) {
        toast.error("Password baru minimal 8 karakter!");
        return;
      }
      if (formData.newPassword !== formData.confirmNewPassword) {
        toast.error("Konfirmasi password baru tidak cocok!");
        return;
      }
    }

    if (isSuperAdmin) {
      onSubmit({
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        role: "Super Admin", // Role Super Admin tidak bisa berubah
        workspaceName: admin.workspaceName || "All Workspaces (Central)", // Workspace Super Admin tidak bisa berubah
        companyName: formData.companyName.trim() || undefined,
        status: "Aktif",
        password: showPasswordSection && formData.newPassword ? formData.newPassword : undefined,
      });
      return;
    }

    if (!formData.workspaceName) {
      toast.error("Silakan pilih workspace penugasan!");
      return;
    }

    const chosenWs = workspaces.find((w) => w.name === formData.workspaceName);
    if (chosenWs && chosenWs.status === "Nonaktif" && chosenWs.name !== admin.workspaceName) {
      toast.error("Workspace yang dipilih berstatus Nonaktif dan tidak dapat dipilih!");
      return;
    }

    onSubmit({
      fullName: formData.fullName.trim(),
      email: formData.email.trim(),
      role: admin.role,
      workspaceName: formData.workspaceName,
      status: formData.status,
      password: showPasswordSection && formData.newPassword ? formData.newPassword : undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Edit Admin"
      subtitle="Perbarui profil, hak akses, dan status akun admin"
      icon={<Pencil className="w-5 h-5 text-sky-600" />}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Nama Lengkap */}
        <div>
          <label className="hm-app-label">
            Nama Lengkap <span className="text-[var(--color-error-ink)] font-bold">*</span>
          </label>
          <input
            type="text"
            required
            disabled={isSubmitting}
            placeholder="Masukkan nama lengkap admin"
            value={formData.fullName}
            onChange={(e) =>
              setFormData({ ...formData, fullName: e.target.value })
            }
            className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Email */}
        <div>
          <label className="hm-app-label">
            Email <span className="text-[var(--color-error-ink)] font-bold">*</span>
          </label>
          <input
            type="email"
            required
            disabled={isSubmitting}
            placeholder="contoh@perusahaan.com"
            value={formData.email}
            onChange={(e) =>
              setFormData({ ...formData, email: e.target.value })
            }
            className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Workspace Penugasan & Role */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Workspace Penugasan */}
          <div>
            <label className="hm-app-label">
              Workspace Penugasan <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <div className="relative">
              {isSuperAdmin ? (
                <input
                  type="text"
                  value={admin.workspaceName || "All Workspaces (Central)"}
                  readOnly
                  disabled
                  title="Workspace Super Admin mencakup seluruh sistem dan tidak dapat diubah"
                  className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm bg-[var(--color-paper-2)] text-[var(--color-muted)] font-medium cursor-not-allowed select-none"
                />
              ) : (
                <>
                  <select
                    required
                    disabled={isSubmitting}
                    value={formData.workspaceName}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        workspaceName: e.target.value,
                      })
                    }
                    className="hm-app-select w-full appearance-none px-3.5 py-2 pr-10 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 cursor-pointer"
                  >
                    <option value="" disabled>
                      Pilih workspace
                    </option>
                    {/* Workspace Aktif di Bagian Atas */}
                    {activeWorkspaces.map((ws) => (
                      <option key={ws.id} value={ws.name}>
                        {ws.name}
                      </option>
                    ))}

                    {/* Workspace Nonaktif di Bagian Bawah Sendiri */}
                    {inactiveWorkspaces.map((ws) => {
                      const isCurrentWs = ws.name === admin.workspaceName;
                      return (
                        <option
                          key={ws.id}
                          value={ws.name}
                          disabled={!isCurrentWs}
                          className={!isCurrentWs ? "text-[var(--color-muted)] bg-[var(--color-paper-2)]" : ""}
                        >
                          {ws.name} (Nonaktif - Tidak dapat dipilih)
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--color-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                </>
              )}
            </div>
          </div>

          {/* Role Akun (Permanen, Tanpa Dropdown) */}
          <div>
            <label className="hm-app-label">
              Role Akun
            </label>
            <input
              type="text"
              value={admin.role}
              readOnly
              disabled
              title={`Role ${admin.role} bersifat permanen dan tidak dapat diubah`}
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm bg-[var(--color-paper-2)] text-[var(--color-muted)] font-semibold cursor-not-allowed select-none"
            />
          </div>
        </div>

        {/* Nama Perusahaan / Unit (khusus Super Admin) */}
        {isSuperAdmin && (
          <div>
            <label className="hm-app-label">
              Nama Perusahaan / Unit
            </label>
            <input
              type="text"
              disabled={isSubmitting}
              placeholder="Contoh: Divisi Audit Regional / Unit Partner"
              value={formData.companyName}
              onChange={(e) =>
                setFormData({ ...formData, companyName: e.target.value })
              }
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
            />
          </div>
        )}

        {/* Status Akun */}
        <div>
          <label className="hm-app-label">
            Status Akun
          </label>
          {isSuperAdmin ? (
            <input
              type="text"
              value="Aktif (Permanen)"
              readOnly
              disabled
              title="Akun Super Admin selalu berstatus aktif dan bersifat permanen"
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm bg-[var(--color-paper-2)] text-[var(--color-success-ink)] font-semibold cursor-not-allowed select-none"
            />
          ) : (
            <div className="relative">
              <select
                disabled={isSubmitting}
                value={formData.status}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    status: e.target.value as "Aktif" | "Nonaktif",
                  })
                }
                className="hm-app-select w-full appearance-none px-3.5 py-2 pr-10 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 cursor-pointer"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
              <ChevronDown className="w-4 h-4 text-[var(--color-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Toggle Ganti Password */}
        <div className="pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowPasswordSection(!showPasswordSection)}
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-2)] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {showPasswordSection
                ? "Batal Ubah Password"
                : "Ubah Password Admin (Opsional)"}
            </span>
          </button>
        </div>

        {/* Ganti Password Section */}
        {showPasswordSection && (
          <div className="hm-app-well border border-[var(--color-rule)] p-3.5 space-y-3">
            <p className="text-xs text-[var(--color-muted)]">
              Isi field di bawah hanya jika ingin mengubah atau me-reset password akun admin ini.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="hm-app-label">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    disabled={isSubmitting}
                    placeholder="Minimal 8 karakter"
                    value={formData.newPassword}
                    onChange={(e) =>
                      setFormData({ ...formData, newPassword: e.target.value })
                    }
                    className="hm-app-input w-full pl-3 pr-9 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                  />
                  <button
                    type="button"
                    aria-label={showNewPassword ? "Sembunyikan password baru" : "Lihat password baru"}
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="text-[var(--color-muted)] hover:text-[var(--color-ink)] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
                  >
                    {showNewPassword ? (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="hm-app-label">
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    disabled={isSubmitting}
                    placeholder="Ulangi password baru"
                    value={formData.confirmNewPassword}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        confirmNewPassword: e.target.value,
                      })
                    }
                    className="hm-app-input w-full pl-3 pr-9 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Sembunyikan konfirmasi password" : "Lihat konfirmasi password"}
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="text-[var(--color-muted)] hover:text-[var(--color-ink)] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
                  >
                    {showConfirmPassword ? (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Info Alert Box */}
        <div className="hm-app-well border border-[var(--color-rule)] p-3 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            Perubahan hak akses dan penugasan workspace akan langsung berlaku saat disimpan.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-5 py-2"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-5 py-2 min-w-[160px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>Simpan Perubahan</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
