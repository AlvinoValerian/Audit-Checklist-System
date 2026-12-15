"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Loader2, ShieldCheck, BookOpen, Sparkles } from "lucide-react";
import {
  AIKnowledgeEntry,
  AIKnowledgeFormValues,
  AIKnowledgeSection,
  SECTION_LABELS,
} from "@/types/aiKnowledge";

interface AIKnowledgeEditorProps {
  isOpen: boolean;
  section: AIKnowledgeSection;
  entry: AIKnowledgeEntry | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: AIKnowledgeFormValues) => Promise<void>;
}

const MAX_TITLE = 160;
const MAX_CONTENT = 20000;

export default function AIKnowledgeEditor({
  isOpen,
  section,
  entry,
  isSubmitting,
  onClose,
  onSubmit,
}: AIKnowledgeEditorProps) {
  const [values, setValues] = useState<AIKnowledgeFormValues>({
    section,
    title: "",
    content: "",
    sortOrder: 1,
    isActive: true,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setValues({
      section: entry?.section || section,
      title: entry?.title || "",
      content: entry?.content || "",
      sortOrder: entry?.sortOrder ?? 1,
      isActive: entry?.isActive ?? true,
    });
  }, [isOpen, entry, section]);

  const isRule = values.section === "rule";
  const Icon = isRule ? ShieldCheck : BookOpen;

  const heading = useMemo(
    () => (entry ? "Ubah entri" : "Entri baru"),
    [entry]
  );

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!values.title.trim()) {
      setError("Judul wajib diisi.");
      return;
    }
    if (!values.content.trim()) {
      setError("Isi aturan atau pengetahuan wajib diisi.");
      return;
    }

    setError(null);
    await onSubmit(values);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
        onClick={isSubmitting ? undefined : onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-3xl border border-slate-100 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#193f53] text-white flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {SECTION_LABELS[values.section]}
              </p>
              <h3 className="text-sm font-bold text-slate-900">{heading}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jenis entri
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["rule", "knowledge"] as AIKnowledgeSection[]).map((item) => {
                const active = values.section === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setValues((prev) => ({ ...prev, section: item }))}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#193f53] text-white border-[#193f53]"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {SECTION_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Judul <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={values.title}
              maxLength={MAX_TITLE}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, title: event.target.value }))
              }
              placeholder="Contoh: Aturan penyajian tabel temuan"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#193f53]/15 focus:border-[#193f53]"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {values.title.length}/{MAX_TITLE} karakter
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Isi <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-slate-400">
                {values.content.length}/{MAX_CONTENT}
              </span>
            </div>
            <textarea
              value={values.content}
              rows={10}
              maxLength={MAX_CONTENT}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, content: event.target.value }))
              }
              placeholder={
                isRule
                  ? "Tulis instruksi wajib untuk AI, mis. bahasa jawaban, format tabel, larangan..."
                  : "Tulis standar atau pedoman audit, mis. target skor, kategori, SLA temuan..."
              }
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-[#193f53]/15 focus:border-[#193f53] resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Urutan tampil
              </label>
              <input
                type="number"
                min={0}
                max={999}
                value={values.sortOrder}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    sortOrder: Number(event.target.value) || 0,
                  }))
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#193f53]/15 focus:border-[#193f53]"
              />
            </div>

            <label className="flex items-start gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={values.isActive}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, isActive: event.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[#193f53] cursor-pointer"
              />
              <span>
                <span className="block text-xs font-semibold text-slate-800">
                  Aktif
                </span>
                <span className="block text-[11px] text-slate-500">
                  Entri aktif langsung dipakai AI.
                </span>
              </span>
            </label>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-sky-50/70 border border-sky-100">
            <Sparkles className="w-3.5 h-3.5 text-sky-600 mt-0.5 shrink-0" />
            <p className="text-[11px] leading-relaxed text-slate-600">
              Perubahan langsung dipakai saat pengguna membuka atau bertanya di
              Tanya AI.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#193f53] hover:bg-[#12303f] rounded-xl transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {entry ? "Simpan perubahan" : "Tambah entri"}
          </button>
        </div>
      </form>
    </div>
  );
}
