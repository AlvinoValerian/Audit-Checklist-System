import React, { useState, useEffect } from "react";
import Modal from "@/components/ui/Modal";
import { RotateCcw, CalendarDays, Info, Loader2, AlertTriangle } from "lucide-react";
import { Holiday } from "@/types/holiday";

interface RestoreHolidayModalProps {
  isOpen: boolean;
  holiday: Holiday | null;
  conflictHoliday?: Holiday | null;
  onClose: () => void;
  onConfirm: () => void; 
  isSubmitting?: boolean;
}

export default function RestoreHolidayModal({
  isOpen,
  holiday,
  conflictHoliday,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RestoreHolidayModalProps) {
  const [isInternalSubmitting, setIsInternalSubmitting] = useState(false);
  const isLoading = isSubmitting || isInternalSubmitting;

  useEffect(() => {
    if (!isOpen) {
      setIsInternalSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen || !holiday) return null;

  const handleConfirm = async () => {
    if (conflictHoliday) return;
    setIsInternalSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setIsInternalSubmitting(false);
    }
  };

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formattedPeriod = holiday.startDate === holiday.endDate 
    ? formatDate(holiday.startDate)
    : `${formatDate(holiday.startDate)} - ${formatDate(holiday.endDate)}`;

  const diliburkanCount = holiday.liburType === "full" || !holiday.liburType 
    ? 4 
    : (holiday.schedules?.length || 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      title="Konfirmasi Pengaktifan Kembali"
      subtitle="Pemulihan penetapan libur operasional cabang toko yang dibatalkan."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin memulihkan penetapan libur untuk toko{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{holiday.storeName}</strong>? Jadwal audit akan kembali dinonaktifkan/diliburkan sesuai dengan pengaturan berikut.
        </p>

        <div className="hm-app-well border border-[var(--color-rule)] p-4">
          <div className="grid grid-cols-[120px_1fr] gap-y-2.5 text-xs">
            <div className="text-[var(--color-muted)] font-medium">Nama Toko:</div>
            <div className="font-semibold text-[var(--color-ink)]">
              {holiday.storeName}{" "}
              <span className="font-normal text-[var(--color-muted)] text-[11px]">({holiday.storeLocation})</span>
            </div>

            <div className="text-[var(--color-muted)] font-medium">Periode Libur:</div>
            <div className="font-semibold text-[var(--color-ink)] hm-app-num">
              {formattedPeriod}{" "}
              <span className="font-normal text-[var(--color-muted)] text-[11px] font-sans">({holiday.durationDays} Hari)</span>
            </div>

            <div className="text-[var(--color-muted)] font-medium">Tipe Libur:</div>
            <div className="font-semibold text-[var(--color-ink)]">
              {holiday.liburType === "partial" ? "Libur Sebagian (Partial)" : "Libur Toko Penuh (Full)"}
            </div>

            <div className="text-[var(--color-muted)] font-medium pt-0.5">Alasan:</div>
            <div className="font-semibold text-[var(--color-ink)] break-words max-h-24 overflow-y-auto pr-1">
              {holiday.reason}
            </div>

            <div className="text-[var(--color-muted)] font-medium mt-0.5">Dampak Jadwal:</div>
            <div className="font-semibold text-[var(--color-success-ink)] flex items-center gap-1.5 mt-0.5">
              <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hm-app-num">{diliburkanCount} Jadwal Audit akan kembali diliburkan</span>
            </div>
          </div>
        </div>

        {/* Peringatan Bentrok / Tabrakan Jadwal Libur */}
        {conflictHoliday ? (
          <div className="hm-app-well--danger flex items-start gap-3 p-4">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h4 className="text-xs font-semibold mb-1">
                Tidak Dapat Diaktifkan Kembali (Bentrok Jadwal)
              </h4>
              <p className="text-xs leading-relaxed">
                Cabang <strong>{conflictHoliday.storeName}</strong> sudah memiliki jadwal libur aktif pada rentang tanggal{" "}
                <strong>
                  {conflictHoliday.startDate === conflictHoliday.endDate
                    ? formatDate(conflictHoliday.startDate)
                    : `${formatDate(conflictHoliday.startDate)} - ${formatDate(conflictHoliday.endDate)}`}
                </strong>{" "}
                ({conflictHoliday.liburType === "partial" ? "Libur Sebagian" : "Libur Penuh"}: &quot;{conflictHoliday.reason}&quot;).
              </p>
              <p className="text-[11px] mt-1.5 font-medium">
                Harap batalkan atau ubah libur aktif tersebut terlebih dahulu sebelum mengaktifkan kembali jadwal ini.
              </p>
            </div>
          </div>
        ) : (
          <div className="hm-app-well--success flex items-start gap-2.5 p-3.5 text-xs leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Setelah dipulihkan, status jadwal akan kembali menjadi <strong>Terjadwal</strong> dan memengaruhi kalender audit cabang.
            </p>
          </div>
        )}

        <div className="hm-modal-footer flex-col-reverse sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="hm-app-btn hm-app-btn--secondary w-full sm:w-auto px-5"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading || Boolean(conflictHoliday)}
            title={conflictHoliday ? "Tidak dapat mengaktifkan: Bertabrakan dengan libur aktif lain" : undefined}
            className={`hm-app-btn w-full sm:w-auto px-5 ${
              conflictHoliday ? "hm-app-btn--secondary opacity-50 cursor-not-allowed" : "hm-app-btn--success"
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Memulihkan...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{conflictHoliday ? "Jadwal Bertabrakan" : "Ya, Aktifkan Kembali"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
