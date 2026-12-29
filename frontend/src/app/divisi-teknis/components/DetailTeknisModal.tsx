"use client";

import React from "react";
import {
  X,
  Wrench,
  User,
  Mail,
  Phone,
  Building2,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  Cpu,
  Pencil,
  Terminal,
} from "lucide-react";
import { TeknisUser } from "@/types/teknis";

interface DetailTeknisModalProps {
  user: TeknisUser | null;
  onClose: () => void;
  onEdit?: () => void;
}

export default function DetailTeknisModal({
  user,
  onClose,
  onEdit,
}: DetailTeknisModalProps) {
  if (!user) return null;

  const isActive = user.status === "Aktif";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--color-scrim)] backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Profil Divisi Teknis"
        className="w-full max-w-md bg-[var(--color-paper)] h-full flex flex-col border-l border-[var(--color-rule)] shadow-xl z-50"
      >
        {/* Header */}
        <header className="px-6 pt-6 pb-4 border-b border-[var(--color-rule)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-accent)]">
              Profil Divisi Teknis
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="hm-app-icon-btn hm-app-icon-btn--ghost"
              title="Tutup"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-4 mt-4">
            <div className="w-12 h-12 rounded-[var(--radius-card)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] flex items-center justify-center font-semibold text-lg shrink-0">
              {user.fullName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-ink)] leading-tight font-[var(--font-display)]">
                {user.fullName}
              </h2>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="hm-app-badge hm-app-badge--neutral">
                  <Wrench className="w-3 h-3" aria-hidden="true" />
                  Divisi Teknis
                </span>
                <span
                  className={`hm-app-badge ${
                    isActive ? "hm-app-badge--success" : "hm-app-badge--error"
                  }`}
                >
                  {user.status}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {/* 1. Bidang Spesialisasi */}
          <div className="hm-app-well border border-[var(--color-rule)] p-3.5 flex items-center gap-3">
            <Cpu className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)]">
                Spesialisasi &amp; Tanggung Jawab
              </p>
              <p className="text-xs font-semibold text-[var(--color-ink)] mt-0.5">
                {user.specialization}
              </p>
            </div>
          </div>

          {/* 2. Informasi Kontak & Akun */}
          <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-3">
            <p className="text-xs font-semibold text-[var(--color-ink)]">
              Informasi Kontak
            </p>

            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-[var(--color-muted)] block text-[11px]">Email Sistem</span>
                <span className="font-semibold text-[var(--color-ink)] break-all">{user.email}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[var(--color-muted)] block text-[11px]">Nomor Telepon</span>
                <span className="font-semibold text-[var(--color-ink)] hm-app-num">{user.phone || "-"}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Building2 className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[var(--color-muted)] block text-[11px]">Lingkungan Kerja</span>
                <span className="font-semibold text-[var(--color-ink)]">
                  Sandbox Internal Divisi Teknis
                </span>
                <span className="ml-1.5 hm-app-badge hm-app-badge--neutral">
                  Terisolasi
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[var(--color-muted)] block text-[11px]">Terdaftar Sejak</span>
                <span className="font-semibold text-[var(--color-ink)] hm-app-num">{user.createdAt || "-"}</span>
              </div>
            </div>
          </div>

          {/* 3. Hak Akses & Privilese Sistem */}
          <div className="hm-app-well border border-[var(--color-rule)] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-success-ink)]" aria-hidden="true" />
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Hak Akses Sistem (Kontrol Penuh)
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted)] leading-relaxed">
              Sebagai personil Divisi Teknis, user ini memiliki izin operasional penuh:
            </p>
            <ul className="space-y-1.5 text-xs text-[var(--color-ink)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                <span>Monitoring Realtime &amp; Ekspor Laporan Seluruh Toko</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                <span>Kelola Jadwal Audit, Pengecualian &amp; Libur Toko</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                <span>Kelola SOP Template Checklist &amp; Parameter Audit</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                <span>Akses Manajemen Akun Admin, Staff, &amp; User Teknis Baru</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success-ink)] shrink-0" aria-hidden="true" />
                <span>Integrasi Asisten AI Tanya AI &amp; Pengaturan Workspace</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <footer className="px-6 py-4 border-t border-[var(--color-rule)] flex items-center justify-end gap-2.5 bg-[var(--color-paper)]">
          <button
            type="button"
            onClick={onClose}
            className="hm-app-btn hm-app-btn--secondary"
          >
            Tutup
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit();
              }}
              className="hm-app-btn hm-app-btn--primary"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit User Teknis</span>
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
