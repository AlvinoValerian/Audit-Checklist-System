"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import {
  X,
  Search,
  Clock,
  Compass,
  UploadCloud,
  Check,
  Navigation,
  Trash2,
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

interface EditStoreModalProps {
  isOpen: boolean;
  store: StoreItem | null;
  onClose: () => void;
  onSubmit: (updatedData: Partial<StoreItem>) => Promise<void> | void;
}

const TIMEZONE_OPTIONS = [
  { value: "WIB (UTC+7)", label: "WIB (UTC+7) - Waktu Indonesia Barat" },
  { value: "WITA (UTC+8)", label: "WITA (UTC+8) - Waktu Indonesia Tengah" },
  { value: "WIT (UTC+9)", label: "WIT (UTC+9) - Waktu Indonesia Timur" },
];

const RADIUS_PRESETS = [100, 150, 200];

export default function EditStoreModal({
  isOpen,
  store,
  onClose,
  onSubmit,
}: EditStoreModalProps) {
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

  // Photo State
  const [photoInfo, setPhotoInfo] = useState<{
    fileName: string;
    fileSize: string;
    previewUrl: string;
  } | null>(null);
  const [isPhotoDeleted, setIsPhotoDeleted] = useState<boolean>(false);
  const [isPhotoChanged, setIsPhotoChanged] = useState<boolean>(false);

  // Submitting state for loading animation
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Locating State
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const latestGeocodeCoords = useRef<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (store && isOpen) {
      setName(store.name || "");
      setTimezone(store.timezone || "WIB (UTC+7)");
      setAddress(store.address || "");
      setCity(store.city || "Jakarta Pusat");
      setGeofenceRadius(store.geofenceRadius ?? 100);
      setDescription(
        store.description ||
          "Gerai utama di lantai ground floor, akses lobi barat. Operasional setiap hari 10:00 - 22:00 WIB."
      );
      setIsActive(store.status === "Aktif");
      setLatitude(store.latitude ?? -6.183418);
      setLongitude(store.longitude ?? 106.823456);
      setIsSubmitting(false);
      setIsPhotoDeleted(false);
      setIsPhotoChanged(false);

      if (store.storePicture) {
        const cleanName = store.name.toLowerCase().replace(/\s+/g, "_");
        setPhotoInfo({
          fileName: `foto_outlet_${cleanName}.jpg`,
          fileSize: "Foto Gerai Aktif",
          previewUrl: store.storePicture,
        });
      } else {
        setPhotoInfo(null);
      }
    }
  }, [store, isOpen]);

  if (!isOpen || !store) return null;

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
    reverseGeocode(lat, lng, false);
  };

  // HTML5 Browser Geolocation GPS Checkin
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Browser Anda tidak mendukung deteksi lokasi otomatis (Geolocation).");
      return;
    }

    setIsLocating(true);
    const toastId = toast.loading("Mendeteksi koordinat GPS perangkat Anda...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = parseFloat(position.coords.latitude.toFixed(6));
        const userLng = parseFloat(position.coords.longitude.toFixed(6));

        setLatitude(userLat);
        setLongitude(userLng);
        setIsLocating(false);
        toast.dismiss(toastId);
        toast.success(`Lokasi GPS berhasil dikunci: ${userLat}, ${userLng}`);

        reverseGeocode(userLat, userLng, true);
      },
      (error) => {
        setIsLocating(false);
        toast.dismiss(toastId);
        let errorMsg = "Gagal mengambil lokasi GPS saat ini.";
        if (error.code === error.PERMISSION_DENIED) {
          errorMsg = "Izin akses lokasi ditolak oleh pengguna/browser.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg = "Sinyal GPS / informasi lokasi tidak tersedia.";
        } else if (error.code === error.TIMEOUT) {
          errorMsg = "Waktu permintaan lokasi GPS habis (timeout).";
        }
        toast.error(errorMsg);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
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
      toast.loading("Mengompresi & mengenkripsi foto toko...", { id: "edit-store-photo" });

      // 1. Resize proporsional (max 1024x768, quality 0.82) agar ukuran file ringkas
      const resizedBase64 = await optimizeAndResizeImage(file, 1024, 768, 0.82);
      if (!resizedBase64) {
        toast.error("Gagal memproses gambar foto toko.", { id: "edit-store-photo" });
        return;
      }

      // 2. Enkripsi foto toko menggunakan AES-256-GCM
      const encrypted = await CryptoService.encryptImage(resizedBase64);

      setPhotoInfo({
        fileName: file.name,
        fileSize: "Di-resize & Terenkripsi AES-256",
        previewUrl: encrypted,
      });
      setIsPhotoDeleted(false);
      setIsPhotoChanged(true);
      toast.success(`Foto ${file.name} berhasil di-resize & dienkripsi!`, { id: "edit-store-photo" });
    } catch (err) {
      console.warn("Gagal memproses foto toko:", err);
      toast.error("Terjadi kesalahan saat memproses foto toko.", { id: "edit-store-photo" });
    } finally {
      e.target.value = "";
    }
  };

  const handleRemovePhoto = () => {
    setPhotoInfo(null);
    setIsPhotoDeleted(true);
    setIsPhotoChanged(true);
    toast.info("Foto toko telah dihapus. Klik 'Simpan Perubahan' untuk mengonfirmasi.");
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

    // Hanya kirim storePicture jika foto benar-benar diubah oleh user (upload baru atau hapus)
    // Mencegah pengiriman ulang string gambar base64 besar yang tidak perlu saat hanya mengedit nama/alamat
    const finalStorePicture = isPhotoChanged
      ? isPhotoDeleted
        ? null
        : photoInfo?.previewUrl
      : undefined;

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        city: city.trim(),
        address: address.trim(),
        timezone,
        timezoneLabel: matchedTz?.label || `${timezone} - Waktu Indonesia Barat`,
        geofenceRadius,
        latitude,
        longitude,
        description: description.trim() || undefined,
        status: isActive ? "Aktif" : "Nonaktif",
        storePicture: finalStorePicture,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan perubahan";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="hm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Data Toko"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="hm-modal-panel max-w-5xl max-h-[94vh]">
        {/* Modal Header */}
        <div className="hm-modal-head">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="hm-modal-title">
                Edit Data Toko
              </h3>
              <span
                className={`hm-app-badge ${
                  isActive ? "hm-app-badge--success" : "hm-app-badge--error"
                }`}
              >
                {isActive ? "Aktif" : "Nonaktif"}
              </span>
            </div>
            <p className="hm-modal-subtitle">
              Perbarui rincian outlet, koordinat geofence, dan foto profil toko.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup dialog"
            className="hm-app-icon-btn hm-app-icon-btn--ghost shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="hm-modal-body">
          <form id="edit-store-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Two-Column Grid: Form Left (7/12) & Map Right (5/12) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* LEFT COLUMN: Informasi Utama Toko */}
              <div className="lg:col-span-7 bg-[var(--color-paper-2)] rounded-[var(--radius-stock)] border border-[var(--color-rule)] p-5 space-y-4">
                <div>
                  <h4 className="font-semibold text-[var(--color-ink)] text-sm sm:text-base leading-tight font-[var(--font-display)]">
                    Informasi Utama Toko
                  </h4>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    Perbarui identitas dan parameter operasional toko.
                  </p>
                </div>

                {/* Nama Toko */}
                <div>
                  <label className="hm-app-label">
                    Nama Toko <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Toko Sudirman"
                    className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm"
                  />
                </div>

                {/* Zona Waktu (Timezone) */}
                <div>
                  <label className="hm-app-label">
                    Zona Waktu (Timezone) <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value as StoreTimezone)}
                      className="hm-app-select w-full px-3.5 py-2 text-xs sm:text-sm appearance-none cursor-pointer pr-10"
                    >
                      {TIMEZONE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <Clock className="w-4 h-4 text-[var(--color-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* Alamat Lengkap */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="hm-app-label !mb-0">
                      Alamat Lengkap <span className="text-[var(--color-error-ink)]">*</span>
                    </label>
                    <span className="text-[11px] text-[var(--color-muted)]">
                      Terhubung otomatis via pin peta
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--color-muted)] absolute left-3.5 top-3 pointer-events-none" aria-hidden="true" />
                    <textarea
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Masukkan alamat lengkap toko beserta nomor, jalan, kelurahan, dan kecamatan..."
                      rows={2}
                      className="hm-app-textarea w-full pl-10 pr-3.5 text-xs sm:text-sm resize-none"
                    />
                  </div>
                </div>

                {/* Kota / Kabupaten */}
                <div>
                  <label className="hm-app-label">
                    Kota / Wilayah Operasional <span className="text-[var(--color-error-ink)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Contoh: Kota Malang atau Jakarta Pusat"
                    className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm"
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
                    placeholder="Catatan atau keterangan operasional toko (misal: gerai ada di lantai ground floor, akses lobi barat)..."
                    rows={2}
                    className="hm-app-textarea w-full text-xs sm:text-sm resize-none"
                  />
                </div>

                {/* Foto Toko (Tampak Depan) */}
                <div>
                  <label className="hm-app-label">
                    Foto Toko (Tampak Depan)
                  </label>

                  {photoInfo ? (
                    <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <DecryptedImage
                          src={photoInfo.previewUrl}
                          alt={photoInfo.fileName}
                          className="w-12 h-12 rounded-[var(--radius-input)] object-cover border border-[var(--color-rule)] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                            {photoInfo.fileName}
                          </p>
                          <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                            {photoInfo.fileSize}
                          </p>
                          <p className="text-[10px] text-[var(--color-success-ink)] font-semibold flex items-center gap-1 mt-0.5">
                            <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                            <span>Format terverifikasi</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <label className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm cursor-pointer">
                          <span>Ganti Foto</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          aria-label="Hapus Foto"
                          className="hm-app-icon-btn hm-app-icon-btn--ghost hm-app-icon-btn--danger"
                          title="Hapus Foto"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="relative border border-dashed border-[var(--color-rule-2)] hover:border-[var(--color-accent)] rounded-[var(--radius-stock)] p-4 bg-[var(--color-paper)] flex flex-col items-center justify-center text-center transition-colors cursor-pointer">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <div className="w-10 h-10 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-rule)] flex items-center justify-center mb-2">
                        <UploadCloud className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-semibold text-[var(--color-ink)]">
                        Unggah Foto Toko (Tampak Depan)
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                        PNG, JPG atau WEBP hingga 5MB
                      </p>
                    </label>
                  )}
                </div>

                {/* Status Toggle Card */}
                <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-[var(--radius-input)] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <h5 className="text-xs font-semibold text-[var(--color-ink)]">
                      Status Operasional Toko
                    </h5>
                    <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                      {isActive
                        ? "Toko dapat ditugaskan untuk audit & inspeksi rutin"
                        : "Toko nonaktif sementara tidak dapat menerima penugasan baru"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    aria-label="Status Operasional Toko"
                    onClick={() => setIsActive(!isActive)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                      isActive ? "bg-[var(--color-accent)]" : "bg-[var(--color-rule-2)]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-[var(--color-paper)] transition-transform ${
                        isActive ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* RIGHT COLUMN: Peta Lokasi & Geofence Interaktif */}
              <div className="lg:col-span-5 bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-[var(--radius-stock)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-[var(--color-accent)]" aria-hidden="true" />
                    <h4 className="font-semibold text-[var(--color-ink)] text-sm sm:text-base leading-tight font-[var(--font-display)]">
                      Titik Fisik Audit Toko
                    </h4>
                  </div>

                  {/* HTML5 Geolocation Button */}
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={isLocating}
                    className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm shrink-0"
                  >
                    {isLocating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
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
                  <Compass className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" aria-hidden="true" />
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
          <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hm-app-num">
              Terakhir diperbarui: {store.createdAt || "12 Okt 2023"}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--secondary px-5 py-2"
            >
              Batal
            </button>
            <button
              type="submit"
              form="edit-store-form"
              disabled={isSubmitting}
              className="hm-app-btn hm-app-btn--primary px-6 py-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan Perubahan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
