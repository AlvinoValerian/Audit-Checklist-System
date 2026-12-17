"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Header from "@/components/layout/Header";
import {
  Brain,
  BookOpen,
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Loader2,
  AlertCircle,
  Power,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  AIKnowledgeEntry,
  AIKnowledgeFormValues,
  AIKnowledgeSection,
  SECTION_DESCRIPTIONS,
  SECTION_LABELS,
} from "@/types/aiKnowledge";
import { AIKnowledgeService } from "@/services/aiKnowledge.service";
import AIKnowledgeEditor from "./components/AIKnowledgeEditor";

const formatDate = (value?: string | null): string => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const sortEntries = (items: AIKnowledgeEntry[]): AIKnowledgeEntry[] =>
  [...items].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      a.title.localeCompare(b.title, "id")
  );

export default function AIKnowledgePage() {
  const [entries, setEntries] = useState<AIKnowledgeEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AIKnowledgeSection>("rule");
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AIKnowledgeEntry | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AIKnowledgeEntry | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const loadEntries = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setLoadError(null);
    try {
      const data = await AIKnowledgeService.fetchAll();
      setEntries(sortEntries(data));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal memuat data.";
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const counts = useMemo(() => {
    const activeRule = entries.filter(
      (entry) => entry.section === "rule" && entry.isActive
    ).length;
    const activeKnowledge = entries.filter(
      (entry) => entry.section === "knowledge" && entry.isActive
    ).length;
    return {
      rule: entries.filter((entry) => entry.section === "rule").length,
      knowledge: entries.filter((entry) => entry.section === "knowledge").length,
      activeRule,
      activeKnowledge,
    };
  }, [entries]);

  const visibleEntries = useMemo(
    () => sortEntries(entries.filter((entry) => entry.section === activeSection)),
    [entries, activeSection]
  );

  const openCreate = () => {
    setEditingEntry(null);
    setIsEditorOpen(true);
  };

  const openEdit = (entry: AIKnowledgeEntry) => {
    setEditingEntry(entry);
    setIsEditorOpen(true);
  };

  const handleSubmit = async (values: AIKnowledgeFormValues) => {
    setIsSubmitting(true);
    try {
      if (editingEntry) {
        const result = await AIKnowledgeService.update(editingEntry.id, values);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setEntries((prev) =>
          sortEntries(
            prev.map((item) => (item.id === result.data.id ? result.data : item))
          )
        );
        toast.success("Entri berhasil diperbarui.");
      } else {
        const result = await AIKnowledgeService.create(values);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setEntries((prev) => sortEntries([...prev, result.data]));
        setActiveSection(result.data.section);
        toast.success("Entri baru berhasil ditambahkan.");
      }
      setIsEditorOpen(false);
      setEditingEntry(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (entry: AIKnowledgeEntry) => {
    setBusyId(entry.id);
    try {
      const result = await AIKnowledgeService.toggleStatus(
        entry.id,
        !entry.isActive
      );
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setEntries((prev) =>
        prev.map((item) => (item.id === result.data.id ? result.data : item))
      );
      toast.success(
        result.data.isActive
          ? `"${result.data.title}" diaktifkan.`
          : `"${result.data.title}" dinonaktifkan.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    try {
      const result = await AIKnowledgeService.remove(confirmDelete.id);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setEntries((prev) => prev.filter((item) => item.id !== confirmDelete.id));
      toast.success("Entri berhasil dihapus.");
      setConfirmDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      const data = await AIKnowledgeService.restoreDefaults();
      setEntries(sortEntries(data));
      toast.success("Aturan & pengetahuan dikembalikan ke bawaan sistem.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memulihkan aturan default."
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const renderEntryCard = (entry: AIKnowledgeEntry) => {
    const Icon = entry.section === "rule" ? ShieldCheck : BookOpen;
    const isBusy = busyId === entry.id;

    return (
      <article
        key={entry.id}
        className={`relative bg-white rounded-2xl border ${
          entry.isActive ? "border-slate-200" : "border-dashed border-slate-300"
        } shadow-2xs overflow-hidden`}
      >
        <div
          className={`absolute left-0 top-0 h-full w-1 ${
            entry.isActive ? "bg-[#193f53]" : "bg-slate-300"
          }`}
        />

        <div className="pl-5 pr-4 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  entry.isActive
                    ? "bg-[#193f53]/8 text-[#193f53]"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 leading-snug">
                  {entry.title}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Urutan {entry.sortOrder} · diperbarui {formatDate(entry.updatedAt)}
                  {entry.updatedBy ? ` oleh ${entry.updatedBy}` : ""}
                </p>
              </div>
            </div>

            <span
              className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                entry.isActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              }`}
            >
              <Power className="w-2.5 h-2.5" />
              {entry.isActive ? "Aktif" : "Nonaktif"}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-wrap line-clamp-4">
            {entry.content}
          </p>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => handleToggle(entry)}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Power className="w-3 h-3" />
              )}
              {entry.isActive ? "Nonaktifkan" : "Aktifkan"}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEdit(entry)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#193f53] bg-[#193f53]/5 hover:bg-[#193f53]/10 rounded-lg transition-colors cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Ubah
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(entry)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Hapus
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <DashboardLayout>
      <Header
        title="Aturan & Pengetahuan AI"
        subtitle="Kelola instruksi dan basis pengetahuan Tanya AI langsung dari sistem, tanpa mengubah kode."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isRestoring) return;
                if (
                  window.confirm(
                    "Semua entri akan diganti dengan aturan bawaan sistem. Lanjutkan?"
                  )
                ) {
                  handleRestore();
                }
              }}
              disabled={isRestoring || isLoading}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {isRestoring ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              Pulihkan default
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#193f53] hover:bg-[#12303f] rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah entri
            </button>
          </div>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5">
        {/* Ringkasan konfigurasi yang sedang dipakai AI */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              label: "Aturan aktif",
              value: `${counts.activeRule} dari ${counts.rule}`,
              icon: ShieldCheck,
              tone: "bg-[#193f53]/8 text-[#193f53]",
            },
            {
              label: "Pengetahuan aktif",
              value: `${counts.activeKnowledge} dari ${counts.knowledge}`,
              icon: BookOpen,
              tone: "bg-sky-50 text-sky-700",
            },
            {
              label: "Total entri",
              value: String(entries.length),
              icon: Brain,
              tone: "bg-amber-50 text-amber-700",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3.5 shadow-2xs"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tone}`}
              >
                <item.icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {item.label}
                </p>
                <p className="text-sm font-bold text-slate-900">{item.value}</p>
              </div>
            </div>
          ))}
        </section>

        <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-sky-50/70 border border-sky-100">
          <Sparkles className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
          <p className="text-[11px] leading-relaxed text-slate-600">
            Entri <strong>aktif</strong> langsung menjadi bagian prompt Tanya AI
            pada permintaan berikutnya. Bila semua entri nonaktif atau dihapus,
            sistem kembali memakai aturan bawaan.
          </p>
        </div>

        {/* Tab jenis entri */}
        <div className="flex flex-wrap items-center gap-2">
          {(["rule", "knowledge"] as AIKnowledgeSection[]).map((section) => {
            const active = activeSection === section;
            const total =
              section === "rule" ? counts.rule : counts.knowledge;
            return (
              <button
                key={section}
                type="button"
                onClick={() => setActiveSection(section)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#193f53] text-white border-[#193f53]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {SECTION_LABELS[section]}
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                    active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {total}
                </span>
              </button>
            );
          })}
          <p className="text-[11px] text-slate-500 sm:ml-2">
            {SECTION_DESCRIPTIONS[activeSection]}
          </p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((key) => (
              <div
                key={key}
                className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 py-14 bg-white rounded-2xl border border-rose-200">
            <AlertCircle className="w-6 h-6 text-rose-500" />
            <p className="text-sm font-semibold text-slate-800">{loadError}</p>
            <button
              type="button"
              onClick={() => loadEntries()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#193f53] hover:bg-[#12303f] rounded-xl transition-colors cursor-pointer"
            >
              Coba lagi
            </button>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-14 bg-white rounded-2xl border border-dashed border-slate-300">
            <Brain className="w-7 h-7 text-slate-300" />
            <div className="text-center">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada {SECTION_LABELS[activeSection].toLowerCase()}.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Tambahkan entri agar AI memakai pedoman Anda sendiri.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#193f53] hover:bg-[#12303f] rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah entri
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleEntries.map(renderEntryCard)}
          </div>
        )}
      </div>

      <AIKnowledgeEditor
        isOpen={isEditorOpen}
        section={activeSection}
        entry={editingEntry}
        isSubmitting={isSubmitting}
        onClose={() => {
          if (isSubmitting) return;
          setIsEditorOpen(false);
          setEditingEntry(null);
        }}
        onSubmit={handleSubmit}
      />

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => (busyId ? null : setConfirmDelete(null))}
          />
          <div className="relative z-10 w-full max-w-sm bg-white rounded-3xl border border-slate-100 shadow-2xl p-5 space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Hapus entri?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                &ldquo;{confirmDelete.title}&rdquo; akan dihapus dari prompt AI.
                Tindakan ini tidak bisa dibatalkan.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={Boolean(busyId)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={Boolean(busyId)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {busyId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
