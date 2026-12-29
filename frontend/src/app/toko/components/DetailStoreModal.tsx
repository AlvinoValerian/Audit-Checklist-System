"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  X,
  ExternalLink,
  MapPin,
  Clock,
  Compass,
  Store,
  Pencil,
  AlertCircle,
  CheckCircle2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { StoreItem } from "@/types/toko";
import DecryptedImage from "@/components/DecryptedImage";

// Dynamic import Leaflet component to prevent SSR 'window is not defined' error
const GeofenceMap = dynamic(() => import("./GeofenceMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-52 sm:h-56 rounded-xl flex flex-col items-center justify-center bg-slate-50 border border-slate-200 text-slate-400 gap-2">
      <Compass className="w-6 h-6 animate-spin text-sky-600" />
      <span className="text-xs font-medium">Memuat peta geofence...</span>
    </div>
  ),
});

interface DetailStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: StoreItem | null;
  onEdit?: () => void;
}

export default function DetailStoreModal({
  isOpen,
  onClose,
  store,
  onEdit,
}: DetailStoreModalProps) {
  if (!isOpen || !store) return null;

  const initialLetter =
    store.name.replace(/toko\s*/i, "").charAt(0) || store.name.charAt(0);

  const googleMapsUrl =
    store.latitude && store.longitude
      ? `https://www.google.com/maps?q=${store.latitude},${store.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          store.address
        )}`;

  const geofenceRadius = store.geofenceRadius || 100;
  const latitude = store.latitude ?? -6.183418;
  const longitude = store.longitude ?? 106.823456;
  const timezoneText =
    store.timezoneLabel ||
    `${store.timezone}${store.timezone.includes("WIB") ? " - Asia/Jakarta" : store.timezone.includes("WITA") ? " - Asia/Makassar" : " - Asia/Jayapura"}`;
  const operationalHours =
    store.operationalHours || "Setiap hari • 10:00 - 22:00 WIB";
  const description =
    store.description ||
    `Gerai operasional ${store.name}, melayani pelanggan area ${store.city || "sekitar"}. Sesuai standar SOP Audit Pro.`;
  const registeredDate = store.createdAt || "12 Okt 2023";

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Toko"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hm-modal-panel max-w-xl max-h-[94vh]">
        {/* Modal Header */}
        <div className="hm-modal-head">
          <div>
            <h3 className="hm-modal-title">
              Detail Toko
            </h3>
            <p className="hm-modal-subtitle">
              Informasi lengkap toko, koordinat geofence, dan status audit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="hm-modal-body space-y-3.5">
          {/* Store Info Banner Card */}
          <div className="hm-app-well border border-[var(--color-rule)] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[var(--radius-input)] bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold text-base flex items-center justify-center shrink-0 border border-[var(--color-rule)] overflow-hidden relative">
                {store.storePicture ? (
                  <DecryptedImage
                    src={store.storePicture}
                    alt={store.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initialLetter.toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <h4 className="font-semibold text-[var(--color-ink)] text-sm sm:text-base leading-tight truncate font-[var(--font-display)]">
                  {store.name}
                </h4>
                <p className="text-xs text-[var(--color-muted)] mt-0.5 truncate">
                  {store.city || "Kota Malang"}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              {store.status === "Aktif" && (
                <span className="hm-app-badge hm-app-badge--success">Aktif</span>
              )}
              {store.status === "Maintenance" && (
                <span className="hm-app-badge hm-app-badge--warning">Maintenance</span>
              )}
              {store.status === "Nonaktif" && (
                <span className="hm-app-badge hm-app-badge--error">Nonaktif</span>
              )}
            </div>
          </div>

          {/* DOKUMENTASI FOTO GERAI TOKO */}
          {store.storePicture && (
            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[var(--color-muted)] flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dokumentasi Foto Gerai Toko</span>
                </div>
                <span className="hm-app-badge hm-app-badge--success">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  <span>Terenkripsi AES-256</span>
                </span>
              </div>
              <div className="relative w-full h-40 sm:h-48 rounded-[var(--radius-input)] overflow-hidden bg-[var(--color-board)] border border-[var(--color-rule)] group">
                <DecryptedImage
                  src={store.storePicture}
                  alt={store.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-102"
                />
                <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-[var(--radius-input)] bg-[var(--color-board)] text-[var(--color-board-type)] text-[11px]">
                  Outlet: {store.name}
                </div>
              </div>
            </div>
          )}

          {/* ALAMAT LENGKAP */}
          <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
            <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
              Alamat Lengkap
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-ink)] leading-relaxed">
              {store.address}
            </p>
          </div>

          {/* 2-Columns: TIMEZONE & RADIUS GEOFENCE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
              <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                Zona Waktu (Timezone)
              </div>
              <p className="text-xs sm:text-sm text-[var(--color-ink)]">
                {timezoneText}
              </p>
            </div>

            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
              <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                Radius Geofence
              </div>
              <p className="text-xs sm:text-sm text-[var(--color-ink)] hm-app-num">
                <span>{geofenceRadius} meter</span>{" "}
                <span className="text-[var(--color-muted)] text-xs font-sans">
                  (Auto-checkin)
                </span>
              </p>
            </div>
          </div>

          {/* TITIK KOORDINAT GPS */}
          <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-[var(--color-muted)]">
                Titik Koordinat GPS
              </span>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-2)] flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] rounded"
              >
                <span>Lihat di Google Maps</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-ink)] hm-app-num">
              Lat: {latitude}, Long: {longitude}
            </p>
          </div>

          {/* 2-Columns: TOTAL TEMUAN AUDIT & JADWAL OPERASIONAL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
              <div className="text-xs font-semibold text-[var(--color-muted)] mb-1.5">
                Total Temuan Audit
              </div>
              <div className="flex items-center gap-2">
                {store.findingsCount === 0 ? (
                  <>
                    <span className="hm-app-badge hm-app-badge--neutral hm-app-num">
                      0 Temuan
                    </span>
                    <span className="text-xs text-[var(--color-muted)]">Kondisi optimal</span>
                  </>
                ) : store.findingsCount <= 5 ? (
                  <>
                    <span className="hm-app-badge hm-app-badge--warning hm-app-num">
                      {store.findingsCount} Temuan
                    </span>
                    <span className="text-xs text-[var(--color-muted)]">Perlu tindak lanjut</span>
                  </>
                ) : (
                  <>
                    <span className="hm-app-badge hm-app-badge--error hm-app-num">
                      {store.findingsCount} Temuan
                    </span>
                    <span className="text-xs text-[var(--color-muted)]">Prioritas tinggi</span>
                  </>
                )}
              </div>
            </div>

            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
              <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
                Jadwal Operasional
              </div>
              <p className="text-xs sm:text-sm text-[var(--color-ink)]">
                {operationalHours}
              </p>
            </div>
          </div>

          {/* CATATAN / DESKRIPSI */}
          <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3">
            <div className="text-xs font-semibold text-[var(--color-muted)] mb-1">
              Catatan / Deskripsi
            </div>
            <p className="text-xs text-[var(--color-muted)] leading-relaxed">
              {description}
            </p>
          </div>

          {/* GEOFENCE VISUALIZER (Powered by Leaflet) */}
          <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3 sm:p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Geofence Visualizer</span>
              </div>
              <span className="hm-app-num text-xs text-[var(--color-muted)]">
                Radius: {geofenceRadius}m
              </span>
            </div>

            {/* Interactive Leaflet Geofence Map */}
            <GeofenceMap
              latitude={latitude}
              longitude={longitude}
              radius={geofenceRadius}
              storeName={store.name}
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-t border-[var(--color-rule)] shrink-0 bg-[var(--color-paper)]">
          <span className="text-xs text-[var(--color-muted)] hm-app-num">
            Terdaftar sejak {registeredDate}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="hm-app-btn hm-app-btn--secondary px-4"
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
                className="hm-app-btn hm-app-btn--primary px-4"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Toko</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
