"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import {
  User,
  Mail,
  Briefcase,
  Store,
  CheckCircle2,
  XCircle,
  Pencil,
} from "lucide-react";
import { StaffUser } from "@/types/staff";
import DecryptedImage from "@/components/DecryptedImage";

interface DetailStaffModalProps {
  isOpen: boolean;
  staff: StaffUser | null;
  onClose: () => void;
  onEdit?: (staff: StaffUser) => void;
}

export default function DetailStaffModal({
  isOpen,
  staff,
  onClose,
  onEdit,
}: DetailStaffModalProps) {
  if (!isOpen || !staff) return null;

  const isAktif = staff.status === "Aktif";
  const initials = staff.fullName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Detail Staff"
      subtitle="Informasi profil, penugasan toko, dan status operasional staf auditor."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Top Profile Summary Card */}
        <div className="hm-app-well border border-[var(--color-rule)] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold text-sm flex items-center justify-center shrink-0 overflow-hidden border border-[var(--color-rule)]">
              {staff.photo ? (
                <DecryptedImage
                  src={staff.photo}
                  alt={staff.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials || "ST"
              )}
            </div>
            <div>
              <h3 className="font-semibold text-[var(--color-ink)] text-sm font-[var(--font-display)]">
                {staff.fullName}
              </h3>
              <span className="hm-app-badge hm-app-badge--neutral mt-0.5">
                {staff.position}
              </span>
            </div>
          </div>

          <span
            className={`hm-app-badge ${
              isAktif ? "hm-app-badge--success" : "hm-app-badge--error"
            }`}
          >
            {staff.status}
          </span>
        </div>

        {/* 2x2 Information Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 gap-x-4 pt-1 text-xs">
          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              Nama Lengkap
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <User className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <span>{staff.fullName}</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              Email Staff
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <Mail className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <span className="break-all">{staff.email}</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              Posisi / Peran
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <Briefcase className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
              <span>{staff.position}</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              Status Akun
            </div>
            <div
              className={`flex items-center gap-1.5 font-semibold ${
                isAktif ? "text-[var(--color-success-ink)]" : "text-[var(--color-error-ink)]"
              }`}
            >
              {isAktif ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Aktif (Siap ditugaskan)</span>
                </>
              ) : (
                <>
                  <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Nonaktif</span>
                </>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              No. Telepon / WhatsApp
            </div>
            <div className="font-semibold text-[var(--color-ink)] hm-app-num">
              {staff.phone && staff.phone !== "-" ? staff.phone : "Belum dicantumkan"}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[var(--color-muted)] mb-1">
              Tanggal Ditugaskan
            </div>
            <div className="font-semibold text-[var(--color-ink)] hm-app-num">
              {staff.joinDate || "-"}
            </div>
          </div>
        </div>

        {/* Section: Penempatan Toko */}
        <div className="pt-1">
          <div className="text-xs font-semibold text-[var(--color-ink)] mb-2">
            Penempatan Toko
          </div>
          <div className="hm-app-well border border-[var(--color-rule)] p-3 flex items-center gap-3">
            <Store className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold text-[var(--color-ink)] leading-tight">
                {staff.storeName}
              </div>
              <div className="text-[11px] text-[var(--color-muted)] mt-0.5">
                {staff.storeLocation}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-4"
          >
            Tutup
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(staff);
              }}
              className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-4"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Data Staff</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
