"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import {
  X,
  Search,
  Clock,
  Compass,
  UploadCloud,
  AlertCircle,
  Check,
  Navigation,
  Loader2,
} from "lucide-react";
import { StoreItem, StoreTimezone } from "@/types/toko";
import { toast } from "sonner";
import { optimizeAndResizeImage } from "@/lib/image-crypto";
import { CryptoService } from "@/lib/crypto";
import DecryptedImage from "@/components/DecryptedImage";

// Dynamic import Leaflet component to prevent SSR 'window is not defined' error
const AuditPointPickerMap = dynamic(
  () => import("./AuditPointPickerMap"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[270px] sm:h-[290px] rounded-xl flex flex-col items-center justify-center bg-slate-50 border border-slate-200 text-slate-400 gap-2">
        <Compass className="w-6 h-6 animate-spin text-sky-600" />
        <span className="text-xs font-medium">Memuat peta audit...</span>
      </div>
    ),
  }
);

interface CreateStoreModalProps {
  workspaceName?: string;
  workspaceId?: string;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (storeData: Omit<StoreItem, "id">) => void;
}

const TIMEZONE_OPTIONS = [
  { value: "WIB (UTC+7)", label: "WIB (UTC+7) - Jakarta, Sumatera, Barat" },
  { value: "WITA (UTC+8)", label: "WITA (UTC+8) - Bali, Kalimantan, Sulawesi" },
  { value: "WIT (UTC+9)", label: "WIT (UTC+9) - Maluku, Papua" },
];

const RADIUS_PRESETS = [100, 150, 200];

export default function CreateStoreModal({
  workspaceName = "Workspace",
  workspaceId,
  isOpen,
  onClose,
  onSubmit,
}: CreateStoreModalProps) {
  // Form States
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState<StoreTimezone>("WIB (UTC+7)");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [geofenceRadius, setGeofenceRadius] = useState<number>(100);
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Map Coordinates
  const [latitude, setLatitude] = useState<number>(-6.183418);
  const [longitude, setLongitude] = useState<number>(106.823456);

  // Photo Upload State
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Locating State
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const latestGeocodeCoords = useRef<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName("");
      setTimezone("WIB (UTC+7)");
      setAddress("");
      setCity("");
      setGeofenceRadius(100);
      setDescription("");
      setIsActive(true);
      setLatitude(-6.183418);
      setLongitude(106.823456);
      setPhotoPreview(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Reverse Geocoding Helper: updates address & city from coordinates
  const reverseGeocode = async (lat: number, lng: number, showToast = false) => {
    latestGeocodeCoords.current = { lat, lng };

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          headers: {
            "Accept-Language": "id,en",
          },
        }
      );
      if (res.ok) {
        // Prevent race conditions: ensure response belongs to latest dragged pin
        if (
          latestGeocodeCoords.current?.lat !== lat ||
          latestGeocodeCoords.current?.lng !== lng
        ) {
          return;
        }

        const data = await res.json();
        if (data.display_name) {
          setAddress(data.display_name);
        }
        const detectedCity =
          data.address?.city ||
          data.address?.town ||
          data.address?.city_district ||
          data.address?.municipality ||
          data.address?.county;
        if (detectedCity) {
          setCity(detectedCity);
        }

        if (showToast) {
          toast.success("Alamat dan kota berhasil disesuaikan dengan posisi pin!");
        }
      }
    } catch (err) {
      console.error("Gagal reverse geocode:", err);
    }
  };

  const handleLocationChange = (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    reverseGeocode(lat, lng, true);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation tidak didukung oleh browser Anda.");
      return;
    }

    setIsLocating(true);
    toast.info("Mengambil titik lokasi GPS saat ini...");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLatitude(lat);
        setLongitude(lng);

        try {
          await reverseGeocode(lat, lng, false);
          toast.success("Titik GPS dan alamat lengkap toko berhasil diperbarui!");
        } catch {
          toast.success("Titik lokasi GPS berhasil disesuaikan dengan posisi Anda!");
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        toast.error(`Gagal mendapatkan lokasi: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar (JPG, PNG, atau WEBP)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file foto maksimal 10MB.");
      return;
    }

    try {
      toast.loading("Mengompresi & mengenkripsi foto toko...", { id: "create-store-photo" });

      // 1. Resize proporsional (max 1024x768, quality 0.82) agar ukuran file ringkas
      const resizedBase64 = await optimizeAndResizeImage(file, 1024, 768, 0.82);
      if (!resizedBase64) {
        toast.error("Gagal memproses gambar foto toko.", { id: "create-store-photo" });
        return;
      }

      // 2. Enkripsi foto toko menggunakan AES-256-GCM
      const encrypted = await CryptoService.encryptImage(resizedBase64);

      setPhotoPreview(encrypted);
      toast.success(`Foto ${file.name} berhasil di-resize & dienkripsi!`, { id: "create-store-photo" });
    } catch (err) {
      console.warn("Gagal memproses foto toko:", err);
      toast.error("Terjadi kesalahan saat memproses foto toko.", { id: "create-store-photo" });
    } finally {
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Nama toko wajib diisi.");
      return;
    }

    if (!address.trim()) {
      toast.error("Alamat lengkap toko wajib diisi.");
      return;
    }

    if (!city.trim()) {
      toast.error("Kota / Kabupaten wajib diisi.");
      return;
    }

    const matchedTz = TIMEZONE_OPTIONS.find((t) => t.value === timezone);

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        city: city.trim(),
        address: address.trim(),
        timezone,
        timezoneLabel: matchedTz?.label || `${timezone} - Asia/Jakarta`,
        geofenceRadius,
        latitude,
        longitude,
        operationalHours: "Setiap hari • 10:00 - 22:00 WIB",
        description: description.trim() || undefined,
        findingsCount: 0,
        status: isActive ? "Aktif" : "Nonaktif",
        workspace: workspaceName,
        workspaceId: workspaceId,
        storePicture: photoPreview || undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Data Toko"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="hm-modal-panel max-w-5xl max-h-[94vh]">
        {/* Modal Header */}
        <div className="hm-modal-head">
          <div>
            <h3 className="hm-modal-title">
              Tambah Data Toko
            </h3>
            <p className="hm-modal-subtitle">
              Tambahkan toko baru ke dalam {workspaceName} beserta titik koordinat audit presisi.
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
        <div className="hm-modal-body">
          <form id="create-store-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Two-Column Grid: Form Left (7/12) & Map Right (5/12) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* LEFT COLUMN: Informasi Utama Toko */}
              <div className="lg:col-span-7 bg-[var(--color-paper-2)] rounded-[var(--radius-stock)] border border-[var(--color-rule)] p-5 space-y-4">
                <div>
                  <h4 className="font-semibold text-[var(--color-ink)] text-sm sm:text-base leading-tight font-[var(--font-display)]">
                    Informasi Utama Toko
                  </h4>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    Lengkapi data identitas dan pengaturan operasional toko.
                  </p>
                </div>

                {/* Nama Toko */}
                <div>
                  <label className="hm-app-label">
                    Nama Toko <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Toko Kencana Thamrin"
                    className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm"
                    required
                  />
                </div>

                {/* Timezone Toko */}
                <div>
                  <label className="hm-app-label">
                    Timezone Toko <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value as StoreTimezone)}
                      className="hm-app-select w-full px-3.5 py-2 text-xs sm:text-sm appearance-none cursor-pointer pr-10"
                    >
                      {TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                    <Clock className="w-4 h-4 text-[var(--color-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* Alamat Lengkap */}
                <div>
                  <label className="hm-app-label">
                    Alamat Lengkap <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Jl. M.H. Thamrin No. 28, Gondangdia, Menteng, Jakarta Pusat"
                      className="hm-app-input w-full pl-10 pr-3.5 py-2 text-xs sm:text-sm"
                      required
                    />
                  </div>
                </div>

                {/* Kota / Kabupaten */}
                <div>
                  <label className="hm-app-label">
                    Kota / Kabupaten <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Contoh: Jakarta Pusat"
                    className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm"
                    required
                  />
                </div>

                {/* Radius Toleransi GPS Geofence */}
                <div>
                  <label className="hm-app-label">
                    Radius Toleransi GPS Geofence <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[130px]">
                      <input
                        type="number"
                        min="10"
                        max="1000"
                        value={geofenceRadius}
                        onChange={(e) =>
                          setGeofenceRadius(Math.max(10, parseInt(e.target.value) || 100))
                        }
                        className="hm-app-input hm-app-num w-full pl-3.5 pr-14 py-2 text-xs sm:text-sm font-semibold"
                        required
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[var(--color-muted)] pointer-events-none">
                        meter
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {RADIUS_PRESETS.map((preset) => {
                        const isSelected = geofenceRadius === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setGeofenceRadius(preset)}
                            className={`hm-app-btn hm-app-btn--sm hm-app-num ${
                              isSelected ? "hm-app-btn--primary" : "hm-app-btn--secondary"
                            }`}
                          >
                            {preset}m
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--color-muted)] mt-1.5 leading-relaxed">
                    Jarak toleransi absensi/audit surveyor di lokasi (rekomendasi: 100 - 200m).
                  </p>
                </div>

                {/* Deskripsi / Catatan Operasional */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="hm-app-label !mb-0">
                      Deskripsi / Catatan Operasional
                    </label>
                    <span className="text-[11px] text-[var(--color-muted)]">Opsional</span>
                  </div>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Catatan atau keterangan operasional toko (misal: gerai ada di lantai 2 samping eskalator)..."
                    rows={2}
                    className="hm-app-textarea w-full text-xs sm:text-sm resize-none"
                  />
                </div>

                {/* Foto Toko (Tampak Depan) */}
                <div>
                  <label className="hm-app-label">
                    Foto Toko (Tampak Depan)
                  </label>
                  <label className="relative border border-dashed border-[var(--color-rule-2)] hover:border-[var(--color-accent)] rounded-[var(--radius-stock)] p-4 bg-[var(--color-paper)] flex flex-col items-center justify-center text-center transition-colors cursor-pointer">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {photoPreview ? (
                      <div className="space-y-1.5">
                        <DecryptedImage
                          src={photoPreview}
                          alt="Preview Foto Toko"
                          className="w-28 h-16 object-cover rounded-[var(--radius-input)] border border-[var(--color-rule)] mx-auto"
                        />
                        <p className="text-xs text-[var(--color-success-ink)] font-semibold flex items-center justify-center gap-1">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Foto berhasil dipilih (Klik untuk ganti)
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="w-9 h-9 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center mb-1.5">
                          <UploadCloud className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="text-xs text-[var(--color-ink)] font-medium">
                          <span className="text-[var(--color-accent)] font-semibold underline">
                            Klik untuk unggah file
                          </span>{" "}
                          atau seret foto ke sini
                        </p>
                        <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                          Mendukung format PNG, JPG, JPEG hingga 5MB
                        </p>
                      </>
                    )}
                  </label>
                </div>

                {/* Status Operasional Toko (Toggle Switch) */}
                <div className="pt-1 flex items-center justify-between gap-3">
                  <div>
                    <h5 className="font-semibold text-xs sm:text-sm text-[var(--color-ink)] leading-tight">
                      Status Operasional Toko
                    </h5>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      Toko langsung aktif dan siap dijadwalkan jadwal checklist audit.
                    </p>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    aria-label="Status Operasional Toko"
                    onClick={() => setIsActive(!isActive)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                      isActive ? "bg-[var(--color-accent)]" : "bg-[var(--color-rule-2)]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--color-paper)] shadow transition-transform duration-150 motion-reduce:transition-none ${
                        isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* RIGHT COLUMN: Penetapan Titik Audit */}
              <div className="lg:col-span-5 bg-[var(--color-paper-2)] rounded-[var(--radius-stock)] border border-[var(--color-rule)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-[var(--color-ink)] text-sm sm:text-base leading-tight font-[var(--font-display)]">
                      Penetapan Titik Audit
                    </h4>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      Koordinat akurat lokasi toko fisik
                    </p>
                  </div>

                  {/* Gunakan Lokasi Saya Button */}
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={isLocating}
                    className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm shrink-0"
                  >
                    {isLocating ? (
                      <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                    ) : (
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isLocating ? "Mencari..." : "Lokasi Saya"}</span>
                  </button>
                </div>

                {/* Interactive Leaflet Point Picker Map */}
                <AuditPointPickerMap
                  latitude={latitude}
                  longitude={longitude}
                  radius={geofenceRadius}
                  onChangeLocation={handleLocationChange}
                />

                {/* Instruction Tip */}
                <div className="flex items-start gap-2 text-xs text-[var(--color-muted)] leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    Geser pin atau klik pada area peta untuk mengunci titik audit fisik toko
                    secara presisi.
                  </p>
                </div>

                {/* Latitude and Longitude Input Fields */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="hm-app-label">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={latitude}
                      onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                      className="hm-app-input hm-app-num w-full px-3 py-2 text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="hm-app-label">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={longitude}
                      onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                      className="hm-app-input hm-app-num w-full px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Modal Footer / Action Bar */}
        <div className="px-6 py-4 border-t border-[var(--color-rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--color-paper)] shrink-0">
          <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
            <AlertCircle className="w-4 h-4 text-[var(--color-warning)] shrink-0" aria-hidden="true" />
            <span>
              Pastikan semua data bertanda bintang (<span className="text-[var(--color-error-ink)]">*</span>) telah terisi dengan benar.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="hm-app-btn hm-app-btn--secondary px-5 py-2"
            >
              Batal
            </button>
            <button
              type="submit"
              form="create-store-form"
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--primary px-6 py-2"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Simpan Toko</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
