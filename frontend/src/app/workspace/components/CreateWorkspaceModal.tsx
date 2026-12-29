"use client";

import React, { useState, useEffect } from "react";
import Modal from "@/components/ui/Modal";
import { ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSubmitting?: boolean;
  onSubmit: (formData: {
    name: string;
    companyName: string;
    category: string;
    description: string;
    headquartersAddress: string;
    picName: string;
    picPhone: string;
    status: "Aktif" | "Nonaktif";
  }) => void;
}

export default function CreateWorkspaceModal({
  isOpen,
  onClose,
  isSubmitting = false,
  onSubmit,
}: CreateWorkspaceModalProps) {
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    description: "",
    headquartersAddress: "",
    picName: "",
    picPhone: "",
    status: "Aktif" as "Aktif" | "Nonaktif",
  });

  useEffect(() => {
    if (isOpen) {
      setFormData({
        name: "",
        category: "",
        description: "",
        headquartersAddress: "",
        picName: "",
        picPhone: "",
        status: "Aktif",
      });
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!formData.name.trim()) {
      toast.error("Nama Workspace / Perusahaan wajib diisi!");
      return;
    }

    if (!formData.category.trim()) {
      toast.error("Kategori Perusahaan wajib diisi!");
      return;
    }

    if (!formData.description.trim()) {
      toast.error("Deskripsi Perusahaan wajib diisi!");
      return;
    }

    onSubmit({
      name: formData.name.trim(),
      companyName: formData.name.trim(),
      category: formData.category.trim(),
      description: formData.description.trim(),
      headquartersAddress: formData.headquartersAddress.trim() || "-",
      picName: formData.picName.trim() || "-",
      picPhone: formData.picPhone.trim() || "-",
      status: formData.status,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Tambah Workspace Baru"
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Row 1: Nama Workspace / Perusahaan & Kategori Perusahaan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hm-app-label">
              Nama Workspace / Perusahaan <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <input
              type="text"
              required
              disabled={isSubmitting}
              placeholder="Masukkan nama Perusahaan"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
            />
          </div>

          <div>
            <label className="hm-app-label">
              Kategori Perusahaan <span className="text-[var(--color-error-ink)] font-bold">*</span>
            </label>
            <input
              type="text"
              required
              disabled={isSubmitting}
              placeholder="Masukkan kategori perusahaan"
              value={formData.category}
              onChange={(e) =>
                setFormData({ ...formData, category: e.target.value })
              }
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
            />
          </div>
        </div>

        {/* Row 2: Deskripsi Perusahaan */}
        <div>
          <label className="hm-app-label">
            Deskripsi Perusahaan <span className="text-[var(--color-error-ink)] font-bold">*</span>
          </label>
          <input
            type="text"
            required
            disabled={isSubmitting}
            placeholder="Nama entitas perusahaan"
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Row 3: Alamat Kantor Pusat */}
        <div>
          <label className="hm-app-label">
            Alamat Kantor Pusat
          </label>
          <input
            type="text"
            disabled={isSubmitting}
            placeholder="Alamat kantor pusat"
            value={formData.headquartersAddress}
            onChange={(e) =>
              setFormData({ ...formData, headquartersAddress: e.target.value })
            }
            className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
          />
        </div>

        {/* Row 4: PIC Name & PIC Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hm-app-label">
              Nama PIC (Penanggung Jawab)
            </label>
            <input
              type="text"
              disabled={isSubmitting}
              placeholder="Contoh: Budi Santoso"
              value={formData.picName}
              onChange={(e) =>
                setFormData({ ...formData, picName: e.target.value })
              }
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
            />
          </div>

          <div>
            <label className="hm-app-label">
              Nomor Telepon / Kontak PIC
            </label>
            <input
              type="text"
              disabled={isSubmitting}
              placeholder="Contoh: 0812-3456-7890"
              value={formData.picPhone}
              onChange={(e) =>
                setFormData({ ...formData, picPhone: e.target.value })
              }
              className="hm-app-input w-full px-3.5 py-2 text-xs sm:text-sm disabled:bg-[var(--color-paper-2)] disabled:opacity-70 placeholder:text-[var(--color-muted)]"
            />
          </div>
        </div>

        {/* Row 5: Status Awal */}
        <div>
          <label className="hm-app-label">
            Status Awal
          </label>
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
            className="hm-app-btn hm-app-btn--primary w-full sm:w-auto px-5 py-2 min-w-[155px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                <span>Menyimpan…</span>
              </>
            ) : (
              <span>Simpan Workspace</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
