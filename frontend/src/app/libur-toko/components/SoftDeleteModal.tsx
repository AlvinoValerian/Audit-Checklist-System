import React from "react";
import Modal from "@/components/ui/Modal";
import { Trash2, CalendarDays, AlertCircle, Loader2 } from "lucide-react";
import { Holiday } from "@/types/holiday";

interface SoftDeleteModalProps {
  isOpen: boolean;
  holiday: Holiday | null;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
}

export default function SoftDeleteModal({
  isOpen,
  holiday,
  onClose,
  onConfirm,
  isSubmitting = false,
}: SoftDeleteModalProps) {
  const [isInternalSubmitting, setIsInternalSubmitting] = React.useState(false);
  const isLoading = isSubmitting || isInternalSubmitting;

  React.useEffect(() => {
    if (!isOpen) {
      setIsInternalSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen || !holiday) return null;

  const handleConfirm = async () => {
    setIsInternalSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setIsInternalSubmitting(false);
    }
  };

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formattedPeriod = holiday.startDate === holiday.endDate 
    ? formatDate(holiday.startDate)
    : `${formatDate(holiday.startDate)} - ${formatDate(holiday.endDate)}`;

  const diliburkanCount = holiday.schedules && holiday.schedules.length > 0
    ? holiday.schedules.length 
    : holiday.liburType === "full" || !holiday.liburType 
    ? 4 
    : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      title="Konfirmasi Batalkan Libur Toko"
      subtitle="Penonaktifan atau pembatalan penetapan libur operasional cabang toko."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          Apakah Anda yakin ingin membatalkan penetapan libur untuk toko{" "}
          <strong className="font-semibold text-[var(--color-ink)]">{holiday.storeName}</strong>? Jadwal audit yang sebelumnya dinonaktifkan/diliburkan akan diaktifkan kembali sesuai jadwal reguler.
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
            <div className="font-semibold text-[var(--color-accent)] flex items-center gap-1.5 mt-0.5">
              <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hm-app-num">{diliburkanCount} Jadwal Audit akan kembali aktif</span>
            </div>
          </div>
        </div>

        <div className="hm-app-well--warning flex items-start gap-2.5 p-3.5 text-xs leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Tindakan ini adalah <strong>soft delete</strong> dan dapat dipulihkan atau dijadwalkan ulang kembali oleh Admin kapan saja.
          </p>
        </div>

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
            disabled={isLoading}
            className="hm-app-btn hm-app-btn--danger w-full sm:w-auto px-5"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Membatalkan...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Ya, Batalkan Libur Toko</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
