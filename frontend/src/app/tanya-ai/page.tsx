"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Sparkles,
  Lock,
  Send,
  RotateCcw,
  Copy,
  Check,
  FileText,
  HelpCircle,
  Square,
  ArrowRight,
  Download,
} from "lucide-react";
import { AIService, getQuickPromptSuggestions } from "@/services/ai.service";
import { WorkspaceService } from "@/services/workspace.service";
import { AuthService } from "@/lib/auth";
import { ChatMessage, NoFindingsReport } from "@/types/ai";
import { generateNoFindingsPdfBlob } from "@/utils/noFindingsPdf";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion } from "motion/react";
import { LoadingState } from "@/components/ui/loading-state";


// Helper untuk membersihkan tanda pagar berulang di dalam judul heading
const stripLeadingHashes = (content: React.ReactNode): React.ReactNode => {
  if (typeof content === "string") return content.replace(/^#+\s*/, "");
  if (Array.isArray(content)) {
    return content.map((item, idx) =>
      idx === 0 && typeof item === "string" ? item.replace(/^#+\s*/, "") : item
    );
  }
  return content;
};

/** Deteksi permintaan laporan temuan jawaban 'NO' dari teks pertanyaan user. */
const isNoFindingsRequest = (text: string): boolean => {
  const t = text.toLowerCase();
  const asksReport = /(laporan|temuan|rekap|checklist|audit|pdf|dokumentasi)/.test(t);
  const asksNo = /(\bno\b|tidak sesuai|ketidaksesuaian|temuan no|jawaban no)/.test(t);
  return asksReport && asksNo;
};

export default function TanyaAIPage() {
  // Saat awal-awal default kosongan (tidak ada datanya)
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputPrompt, setInputPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [downloadingMessageId, setDownloadingMessageId] = useState<string | null>(null);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>("");
  const [isCheckingAccess, setIsCheckingAccess] = useState<boolean>(true);
  const [aiRestriction, setAiRestriction] = useState<{
    restricted: boolean;
    planLabel: string;
    message: string;
  } | null>(null);

  type RenderStage = "input-only" | "chat-entering" | "ready";

  const [renderStage, setRenderStage] = useState<RenderStage>("input-only");

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamingTargetRef = useRef<string>("");
  const streamingDisplayedLenRef = useRef<number>(0);
  const sessionLoadSeqRef = useRef<number>(0);
  const MAX_QUESTION_LENGTH = 1500;

  // Snapshot laporan temuan 'NO' per pesan chat, dipakai hanya bila data terbaru gagal diambil
  const noFindingsSnapshotsRef = useRef<Map<string, NoFindingsReport>>(new Map());
  // Pertanyaan user per pesan, agar PDF mengikuti bulan & toko yang diminta di chat itu
  const noFindingsQueriesRef = useRef<Map<string, string>>(new Map());

  // Scroll HANYA untuk container internal pesan obrolan (tidak menggulung halaman luar)
  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    if (scrollContainerRef.current && messages.length > 0) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior,
      });
    }
  };

  const stopTypingLoop = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    setRenderStage("ready");

    const loadActiveSession = async () => {
      const loadSeq = ++sessionLoadSeqRef.current;
      // Reset messages agar tidak ada sisa riwayat dari akun/workspace sebelumnya
      setMessages([]);

      const user = AuthService.getCurrentUser();
      const activeEmail = user?.email || "";
      setUserRole(user?.role || "");

      try {
        const quotaSnapshot = await WorkspaceService.fetchQuota(undefined, true);
        if (!isMountedRef.current || loadSeq !== sessionLoadSeqRef.current) return;

        if (quotaSnapshot && quotaSnapshot.aiEnabled === false) {
          const planLabel = quotaSnapshot.isDemo
            ? "Demo 7 Hari"
            : quotaSnapshot.isFreeTier
            ? "Free Tier"
            : quotaSnapshot.planName || "Lite Plan";
          const isSA = user?.role === "Super Admin";
          setAiRestriction({
            restricted: true,
            planLabel,
            message: isSA
              ? `Fitur Tanya AI tidak tersedia pada paket ${planLabel}. Upgrade ke Standard Plan atau Enterprise untuk mulai menggunakan Audit Assistant AI.`
              : `Fitur Tanya AI tidak tersedia pada paket ${planLabel}. Hubungi Super Admin/Owner perusahaan untuk upgrade ke Standard Plan atau Enterprise.`,
          });
          setMessages([]);
          setIsCheckingAccess(false);
          return;
        }
        setAiRestriction(null);
      } catch {
        // Biarkan pengecekan backend berjalan jika snapshot gagal diambil
      } finally {
        if (isMountedRef.current && loadSeq === sessionLoadSeqRef.current) {
          setIsCheckingAccess(false);
        }
      }

      AIService.getActiveSession()
        .then((savedMessages) => {
          if (isMountedRef.current && loadSeq === sessionLoadSeqRef.current) {
            const currentUserNow = AuthService.getCurrentUser();
            if (currentUserNow?.email === activeEmail) {
              setMessages(savedMessages || []);
            } else {
              setMessages([]);
            }
          }
        })
        .catch((err) => {
          console.warn("Gagal mengambil sesi aktif AI:", err);
          if (isMountedRef.current && loadSeq === sessionLoadSeqRef.current) {
            setMessages([]);
          }
        });
    };

    const handleWorkspaceChange = () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      stopTypingLoop();
      streamingTargetRef.current = "";
      streamingDisplayedLenRef.current = 0;
      setStreamingMessageId(null);
      setIsGenerating(false);
      loadActiveSession();
    };

    loadActiveSession();
    window.addEventListener("workspace-changed", handleWorkspaceChange);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener("workspace-changed", handleWorkspaceChange);
      stopTypingLoop();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Auto scroll hanya berjalan saat ada percakapan aktif
  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => {
        scrollToBottom(streamingMessageId ? "auto" : "smooth");
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [messages.length, isGenerating, streamingMessageId]);

  // Handle Stop AI generation
  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopTypingLoop();
    setStreamingMessageId(null);
    setIsGenerating(false);
    toast.info("Respon AI berhasil dihentikan.");
    setTimeout(() => {
      if (isMountedRef.current) {
        textareaRef.current?.focus({ preventScroll: true });
      }
    }, 100);
  };

  // Handle Send message (dengan SSE Streaming + Smooth Typing ala ChatGPT)
  const handleSend = async (customPrompt?: string) => {
    const promptToSend = customPrompt || inputPrompt;
    if (!promptToSend.trim() || isGenerating) return;
    if (promptToSend.trim().length > MAX_QUESTION_LENGTH) {
      toast.error(`Pertanyaan maksimal ${MAX_QUESTION_LENGTH} karakter.`);
      return;
    }

    const wantsNoFindingsReport = isNoFindingsRequest(promptToSend);

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      senderName: "Anda",
      timestamp: timeStr,
      content: promptToSend.trim(),
    };

    const MIN_LOADING_MS = 1500;
    const loadingStartedAt = performance.now();
    const tempAiId = `ai-stream-${Date.now()}`;
    if (wantsNoFindingsReport) {
      noFindingsQueriesRef.current.set(tempAiId, promptToSend.trim());
    }
    let hasInsertedAiBubble = false;
    let canRevealBubble = false;
    let streamFinished = false;
    let finalAiPayload: ChatMessage | null = null;

    streamingTargetRef.current = "";
    streamingDisplayedLenRef.current = 0;
    stopTypingLoop();

    setMessages((prev) => [...prev, userMessage]);
    setInputPrompt("");
    setIsGenerating(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const finalizeStreamingUi = () => {
      stopTypingLoop();
      if (!isMountedRef.current) return;

      if (finalAiPayload) {
        const settledMsg = finalAiPayload;
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === tempAiId);
          if (exists) {
            return prev.map((m) =>
              m.id === tempAiId
                ? { ...settledMsg, id: tempAiId, hasNoFindingsReport: wantsNoFindingsReport }
                : m
            );
          }
          return [...prev, { ...settledMsg, id: tempAiId, hasNoFindingsReport: wantsNoFindingsReport }];
        });
      }

      setStreamingMessageId(null);
      setIsGenerating(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setTimeout(() => {
        if (isMountedRef.current) {
          textareaRef.current?.focus({ preventScroll: true });
        }
      }, 100);
    };

    const ensureTypingLoopStarted = () => {
      if (rafIdRef.current !== null) return;

      const stepFrame = () => {
        rafIdRef.current = null;
        if (!isMountedRef.current || controller.signal.aborted) {
          return;
        }

        const targetText = streamingTargetRef.current;
        const currentLen = streamingDisplayedLenRef.current;

        if (currentLen < targetText.length) {
          const remaining = targetText.length - currentLen;
          // Exponential ease-out 60fps via requestAnimationFrame: sangat mulus & cepat seperti ChatGPT
          const baseStep = streamFinished
            ? Math.max(18, Math.ceil(remaining * 0.42))
            : Math.max(10, Math.ceil(remaining * 0.25));

          let nextLen = Math.min(targetText.length, currentLen + baseStep);
          // Snap ke batas spasi terdekat agar kemunculan kata tetap alami
          if (nextLen < targetText.length) {
            const nextSpace = targetText.indexOf(" ", nextLen);
            if (nextSpace !== -1 && nextSpace - nextLen <= 14) {
              nextLen = nextSpace + 1;
            }
          }

          streamingDisplayedLenRef.current = nextLen;
          const partialContent = targetText.slice(0, nextLen);

          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAiId ? { ...m, content: partialContent } : m
            )
          );

          if (scrollContainerRef.current) {
            const el = scrollContainerRef.current;
            const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            if (distanceFromBottom < 180) {
              el.scrollTop = el.scrollHeight;
            }
          }

          rafIdRef.current = requestAnimationFrame(stepFrame);
        } else if (streamFinished) {
          finalizeStreamingUi();
        }
      };

      rafIdRef.current = requestAnimationFrame(stepFrame);
    };

    const revealOutputBubble = () => {
      if (!isMountedRef.current || controller.signal.aborted) return;
      canRevealBubble = true;

      if (!hasInsertedAiBubble && streamingTargetRef.current.length > 0) {
        hasInsertedAiBubble = true;
        setStreamingMessageId(tempAiId);
        setMessages((prev) => [
          ...prev,
          {
            id: tempAiId,
            sender: "assistant",
            senderName: "Audit Pro Assistant",
            timestamp: timeStr,
            isDraft: finalAiPayload?.isDraft ?? false,
            content: "",
          },
        ]);
      }

      if (streamingTargetRef.current.length > 0) {
        ensureTypingLoopStarted();
      } else if (streamFinished) {
        finalizeStreamingUi();
      }
    };

    const scheduleOrReveal = () => {
      if (canRevealBubble) {
        revealOutputBubble();
        return;
      }
      const elapsed = performance.now() - loadingStartedAt;
      if (elapsed >= MIN_LOADING_MS) {
        revealOutputBubble();
      } else if (revealTimerRef.current === null) {
        revealTimerRef.current = setTimeout(() => {
          revealTimerRef.current = null;
          revealOutputBubble();
        }, Math.ceil(MIN_LOADING_MS - elapsed));
      }
    };

    try {
      const aiResponse = await AIService.streamResponse(promptToSend, {
        signal: controller.signal,
        onChunk: (chunk) => {
          if (!isMountedRef.current || controller.signal.aborted || !chunk) return;
          streamingTargetRef.current += chunk;
          scheduleOrReveal();
        },
      });

      if (!isMountedRef.current || controller.signal.aborted) return;

      finalAiPayload = aiResponse;
      if (aiResponse.content) {
        // Pastikan panjang target akhir sinkron dengan jawaban tersanitasi
        if (streamingTargetRef.current.length < aiResponse.content.length || streamingDisplayedLenRef.current === 0) {
          streamingTargetRef.current = aiResponse.content;
        }
      }

      streamFinished = true;
      scheduleOrReveal();

      // Simpan snapshot laporan temuan 'NO' untuk pesan ini (sesuai bulan & toko di pertanyaan)
      if (wantsNoFindingsReport) {
        AIService.getNoFindingsReport(promptToSend.trim()).then((snapshot) => {
          if (snapshot) noFindingsSnapshotsRef.current.set(tempAiId, snapshot);
        });
      }

      // Hanya finalize langsung jika waktu minimal loading terpenuhi dan seluruh teks selesai diketik
      if (canRevealBubble && streamingDisplayedLenRef.current >= streamingTargetRef.current.length) {
        finalizeStreamingUi();
      }
    } catch (err: any) {
      stopTypingLoop();
      if (err?.name === "AbortError" || controller.signal.aborted) {
        return;
      }
      if (!isMountedRef.current) return;
      setStreamingMessageId(null);
      setIsGenerating(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      toast.error("Gagal memproses pesan AI. Silakan coba lagi.");
    }
  };

  // Copy single message content
  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Respons berhasil disalin ke papan klip!");
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  // Reset conversation to initial state
  const handleResetSession = async () => {
    try {
      await AIService.resetSession();
    } catch (e) {
      console.warn("Gagal reset sesi backend:", e);
    }
    noFindingsSnapshotsRef.current.clear();
    noFindingsQueriesRef.current.clear();
    setDownloadingMessageId(null);
    setMessages([]);
    setInputPrompt("");
    toast.info("Sesi tanya jawab AI telah diatur ulang.");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    textareaRef.current?.focus({ preventScroll: true });
  };

  // Unduh rekap temuan jawaban 'NO' (dikelompokkan per toko) sebagai satu PDF.
  // Data selalu diambil ulang dari server saat tombol diklik agar tidak memakai data lama.
  // Snapshot chat hanya dipakai jika pengambilan data terbaru gagal.
  const handleDownloadNoFindingsPdf = async (messageId: string) => {
    if (downloadingMessageId || isGenerating) return;
    setDownloadingMessageId(messageId);
    try {
      const reportQuery = noFindingsQueriesRef.current.get(messageId) || "";
      let reportData: NoFindingsReport | null = null;
      try {
        reportData = await AIService.getNoFindingsReport(reportQuery);
      } catch (err) {
        console.warn("Gagal mengambil data temuan NO terbaru:", err);
      }
      if (!reportData) {
        reportData = noFindingsSnapshotsRef.current.get(messageId) || null;
      }
      if (!reportData) {
        toast.error("Gagal mengambil data temuan 'NO'. Silakan coba lagi.");
        return;
      }
      if (reportData.totalFindings === 0) {
        toast.info(`Tidak ada temuan jawaban 'NO' pada periode ${reportData.monthLabel}.`);
        return;
      }

      const { blob, fileName } = await generateNoFindingsPdfBlob(reportData);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      toast.success(
        `PDF ${reportData.totalFindings} temuan dari ${reportData.totalStores} toko (${reportData.monthLabel}) berhasil diunduh.`
      );
    } catch (err) {
      console.warn("Gagal membuat PDF temuan NO:", err);
      toast.error("Gagal membuat PDF temuan 'NO'.");
    } finally {
      setDownloadingMessageId(null);
    }
  };

  // Copy entire conversation history
  const handleCopyEntireHistory = () => {
    if (messages.length === 0) {
      toast.info("Belum ada riwayat percakapan untuk disalin.");
      return;
    }
    const historyText = messages
      .map(
        (m) =>
          `[${m.timestamp}] ${m.senderName}:\n${m.content}\n-------------------------`
      )
      .join("\n\n");
    navigator.clipboard.writeText(historyText);
    toast.success("Seluruh riwayat obrolan berhasil disalin!");
  };

  return (
    <DashboardLayout contentClassName="flex-1 overflow-hidden px-3.5 pt-2 pb-3 sm:px-6 sm:pt-2.5 sm:pb-3.5 w-full mx-auto max-w-7xl flex flex-col min-h-0">
      <div className="max-w-3xl mx-auto w-full flex-1 min-h-0 flex flex-col">
        {isCheckingAccess ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-sm space-y-3 animate-pulse">
              <div className="w-10 h-10 rounded-xl bg-slate-200/70 mx-auto" />
              <div className="h-4 w-48 bg-slate-200/70 rounded mx-auto" />
              <div className="h-3 w-64 bg-slate-200/50 rounded mx-auto" />
            </div>
          </div>
        ) : aiRestriction?.restricted ? (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
                  <Lock className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                    Paket Saat Ini: {aiRestriction.planLabel}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">
                    Tanya AI Khusus Standard &amp; Enterprise
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {aiRestriction.message}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3.5 space-y-2">
                {[
                  "Analisa kepatuhan & skor audit cabang per workspace",
                  "Ringkasan temuan prioritas lintas toko secara instan",
                  "Penyusunan draf memo & tindak lanjut perbaikan SOP",
                ].map((benefit) => (
                  <div key={benefit} className="flex items-center gap-2 text-xs text-slate-600">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{benefit}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => router.push("/dashboard-monitoring")}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Kembali ke Dashboard
                </button>
                {userRole === "Super Admin" && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem("checkout_return_url", "/tanya-ai");
                      } catch {}
                      router.push("/#pricing");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#193f53] hover:bg-[#123040] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Upgrade Paket</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

          </div>
        ) : (
          /* Main Chat Card Canvas (hanya tampil saat fitur AI aktif) */
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col flex-1 min-h-0">
            {/* Card Header Bar */}
            <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-bold text-slate-900 text-xs">Sesi Aktif</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-500 text-[11px]">
                  Audit Pro Assistant AI
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyEntireHistory}
                  disabled={messages.length === 0 || isGenerating}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Salin seluruh riwayat obrolan"
                >
                  <Copy className="w-3 h-3 text-slate-400" />
                  <span className="hidden sm:inline">Salin Riwayat</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetSession}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title={isGenerating ? "Menunggu respon AI selesai..." : "Reset sesi percakapan"}
                >
                  <RotateCcw className={`w-3 h-3 text-slate-400 ${isGenerating ? "animate-spin" : ""}`} />
                  <span>Reset Sesi</span>
                </button>
              </div>
            </div>

            {/* Canvas Tengah: Kolom Chat Messages Stream & ChatGPT-style Skeleton Placeholder */}
            <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
            {/* ChatGPT-style Loading Skeleton Placeholder saat Awal Buka Halaman (Tahap input-only) */}
            {renderStage === "input-only" && (
              <div className="absolute inset-0 p-6 flex flex-col items-center justify-center max-w-lg mx-auto bg-white z-10 animate-pulse">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 mb-2.5" />
                <div className="h-4 w-36 bg-slate-100 rounded-md mb-1.5" />
                <div className="h-3 w-56 bg-slate-100 rounded-md mb-5" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                  <div className="h-16 bg-slate-100/70 rounded-xl" />
                  <div className="h-16 bg-slate-100/70 rounded-xl" />
                  <div className="h-16 bg-slate-100/70 rounded-xl" />
                  <div className="h-16 bg-slate-100/70 rounded-xl" />
                </div>
              </div>
            )}

            {/* Kolom Chat Messages Stream (Scroll Container murni tanpa transform agar browser tidak membatalkan smooth scroll) */}
            <div
              ref={scrollContainerRef}
              className="p-3.5 sm:p-4 flex-1 space-y-4 overflow-y-auto flex flex-col"
            >
              <div
                className={`space-y-4 flex-1 flex flex-col transition-all duration-500 ease-out ${renderStage !== "input-only"
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-3 pointer-events-none"
                  }`}
              >
                {/* Security Banner */}
                <div className="flex items-center justify-center pt-0.5 pb-1 shrink-0">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50/70 border border-blue-100 text-[10.5px] text-slate-600 shadow-2xs text-center">
                    <Lock className="w-3 h-3 text-blue-600 shrink-0" />
                    <span>
                      Konteks audit data retail telah diamankan dan disinkronkan dengan database pusat.
                    </span>
                  </div>
                </div>

                {/* JIKA KOSONG: Hero Welcome State dengan Starter Prompt Cards */}
                {messages.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-4 text-center max-w-lg mx-auto my-auto animate-in fade-in duration-300">
                    <div className="w-11 h-11 rounded-2xl bg-[#193f53]/10 border border-[#193f53]/20 flex items-center justify-center mb-2.5 shadow-2xs">
                      <Sparkles className="w-5 h-5 text-[#193f53]" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                      Audit Pro Assistant
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
                      {userRole.toLowerCase() === "super admin"
                        ? "Asisten eksekutif untuk memantau kepatuhan antar cabang, rekap temuan audit, dan evaluasi operasional."
                        : userRole.toLowerCase().includes("teknis")
                        ? "Asisten teknis untuk memantau jadwal, laporan, template, dan temuan pada lingkungan sandbox."
                        : "Asisten cerdas untuk analisis data kepatuhan gerai, ringkasan temuan audit, atau pembuatan memo tindak lanjut CAPA."}
                    </p>

                    {/* Starter Suggestions Grid (disesuaikan dengan role aktif) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 w-full text-left">
                      {getQuickPromptSuggestions(userRole).slice(0, 4).map((sug, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSend(sug)}
                          disabled={isGenerating}
                          className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-[11px] text-slate-700 leading-snug transition-all text-left shadow-2xs cursor-pointer group flex flex-col justify-between"
                        >
                          <span className="font-medium text-slate-800 line-clamp-2">
                            {sug}
                          </span>
                          <span className="text-[10px] text-[#193f53] font-semibold mt-1.5 flex items-center gap-1 opacity-80 group-hover:opacity-100">
                            Tanyakan sekarang →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* Messages Stream */
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col transition-all duration-500 ease-out ${msg.sender === "user" ? "items-end" : "items-start"
                        }`}
                    >
                      {msg.sender === "user" ? (
                        /* User Message Bubble */
                        <div className="max-w-lg sm:max-w-xl">
                          <div className="bg-[#102d3c] text-white px-3.5 py-2.5 rounded-xl rounded-tr-xs text-xs leading-relaxed shadow-2xs font-normal">
                            {msg.content}
                          </div>
                          <p className="text-[10px] text-slate-400 text-right mt-1 font-medium">
                            {msg.timestamp} • {msg.senderName}
                          </p>
                        </div>
                      ) : (
                        /* Assistant Message Bubble */
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="flex items-start gap-2.5 max-w-xl sm:max-w-2xl w-full"
                        >
                          {/* Assistant Avatar */}
                          <div className="w-7 h-7 rounded-md bg-[#193f53] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                            <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="bg-white border border-slate-200 rounded-xl rounded-tl-xs p-3.5 shadow-2xs text-xs text-slate-800 leading-relaxed relative group">
                              {/* Message Content Rendered dengan Dukungan Markdown & Tabel Rapi */}
                              <div className="text-xs text-slate-800 leading-relaxed overflow-x-auto">
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm]}
                                  components={{
                                    // Judul Utama (### LAPORAN...)
                                    h3: ({ node, ...props }) => (
                                      <h3 className="text-sm font-bold text-slate-900 mt-3 mb-1.5 pb-1 border-b border-slate-100 flex items-center gap-1.5" {...props} />
                                    ),
                                    // Sub-judul (#### 1. Deskripsi...)
                                    h4: ({ node, ...props }) => (
                                      <h4 className="text-xs font-bold text-slate-800 mt-2.5 mb-1 text-[#193f53]" {...props} />
                                    ),
                                    // Paragraf
                                    p: ({ node, ...props }) => <p className="mb-2 leading-relaxed" {...props} />,
                                    // Garis Pembatas (---)
                                    hr: () => <hr className="my-2.5 border-slate-200" />,
                                    // Bullet list
                                    ul: ({ node, ...props }) => <ul className="list-disc list-inside space-y-1 my-1.5 pl-1" {...props} />,
                                    ol: ({ node, ...props }) => <ol className="list-decimal list-inside space-y-1 my-1.5 pl-1" {...props} />,
                                    li: ({ node, ...props }) => <li className="text-slate-700" {...props} />,
                                    // Tabel Otomatis Menjadi Card Rapi (seperti tabel Atribut Temuan)
                                    table: ({ node, ...props }) => (
                                      <div className="my-2.5 overflow-x-auto rounded-lg border border-slate-200 shadow-2xs">
                                        <table className="w-full text-left text-[11px] border-collapse bg-white" {...props} />
                                      </div>
                                    ),
                                    thead: ({ node, ...props }) => (
                                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold" {...props} />
                                    ),
                                    th: ({ node, ...props }) => (
                                      <th className="px-3 py-2 border-r border-slate-100 last:border-r-0 font-semibold text-slate-800" {...props} />
                                    ),
                                    td: ({ node, ...props }) => (
                                      <td className="px-3 py-1.5 border-b border-r border-slate-100 last:border-r-0 text-slate-600 align-top" {...props} />
                                    ),
                                    strong: ({ node, ...props }) => <strong className="font-semibold text-slate-900" {...props} />,
                                    code: ({ node, ...props }) => (
                                      <code className="px-1 py-0.5 rounded bg-slate-100 text-slate-800 text-[10.5px] font-mono" {...props} />
                                    ),
                                  }}
                                >
                                  {msg.content.replace(/^([#]{1,6})\s*(?:[#]{1,6}\s*)+/gm, '$1 ').replace(/([^\n])\n(#{1,6}\s+)/g, '$1\n\n$2')}
                                </ReactMarkdown>
                                {streamingMessageId === msg.id && (
                                  <span
                                    aria-hidden="true"
                                    className="inline-block w-2 h-3.5 ml-1 align-middle bg-[#193f53]/80 animate-pulse rounded-full"
                                  />
                                )}
                              </div>

                              {/* Message Action Footer */}
                              {streamingMessageId !== msg.id && (
                                <div className="pt-2.5 mt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                    >
                                      {copiedId === msg.id ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-600" />
                                          <span className="text-emerald-600">Tersalin</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3" />
                                          <span>Salin Jawaban</span>
                                        </>
                                      )}
                                    </button>

                                    {msg.hasNoFindingsReport && (
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadNoFindingsPdf(msg.id)}
                                        disabled={downloadingMessageId !== null || isGenerating}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#193f53]/25 bg-[#193f53] hover:bg-[#143343] text-white text-[10.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Unduh PDF temuan jawaban NO bulan ini (dikelompokkan per toko)"
                                      >
                                        <Download
                                          className={`w-3 h-3 ${
                                            downloadingMessageId === msg.id ? "animate-bounce" : ""
                                          }`}
                                        />
                                        <span>
                                          {downloadingMessageId === msg.id
                                            ? "Menyiapkan PDF..."
                                            : "Unduh PDF Temuan NO"}
                                        </span>
                                      </button>
                                    )}
                                  </div>

                                  {msg.isDraft && (
                                    <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                      <FileText className="w-3 h-3" />
                                      Format Memo Resmi
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Timestamp & Sender */}
                            <p className="text-[10px] text-slate-400 mt-1 pl-0.5 font-medium">
                              {msg.timestamp} • {msg.senderName}
                            </p>

                            {/* Follow-up Suggestions Chips */}
                            {streamingMessageId !== msg.id && msg.suggestions && msg.suggestions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-0.5">
                                {msg.suggestions.map((sug, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleSend(sug)}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
                                  >
                                    <Sparkles className="w-2.5 h-2.5 text-[#193f53]" />
                                    <span>{sug}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </div>
                  ))
                )}

                {/* AI Loading State (tampil bersih tanpa avatar AI sebelum output muncul) */}
                {isGenerating && !streamingMessageId && (
                  <div className="flex items-start max-w-xl sm:max-w-2xl">
                    <LoadingState
                      status="Menganalisis data audit..."
                      hint="Mengambil konteks laporan & menyusun jawaban"
                    />
                  </div>
                )}
              </div>

              {/* Anchor scroll pesan */}
              <div ref={messagesEndRef} className="h-px shrink-0" />
            </div>
          </div>

          {/* TAHAP 1: Field Ketikan (Tampil Langsung di Awal dan Siap Digunakan) */}
          <div
            ref={inputContainerRef}
            className="p-3 sm:p-3.5 bg-white border-t border-slate-100 shrink-0 animate-in fade-in duration-300"
          >
            <div className="border border-slate-200 rounded-lg p-2.5 bg-white focus-within:border-[#193f53] focus-within:ring-2 focus-within:ring-[#193f53]/15 transition-all shadow-2xs">
              <textarea
                ref={textareaRef}
                value={inputPrompt}
                maxLength={MAX_QUESTION_LENGTH}
                onChange={(e) => setInputPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                disabled={isGenerating}
                placeholder={isGenerating ? "Menunggu respon AI selesai..." : "Tanyakan apa saja seputar audit atau kepatuhan..."}
                rows={1}
                className="w-full bg-transparent resize-none text-xs text-slate-800 focus:outline-none placeholder:text-slate-400 disabled:opacity-50"
              />

              <div className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-slate-100">
                <div className="flex items-center gap-2 text-[10.5px] text-slate-400 font-medium">
                  <span className="hidden sm:inline">
                    {!isGenerating && (
                      <>
                        Tekan <kbd className="px-1 py-0.2 bg-slate-100 rounded text-[9.5px] border border-slate-200 font-mono">Enter ↵</kbd> untuk kirim
                      </>
                    )}
                  </span>
                  {inputPrompt.length > 1200 && (
                    <span
                      className={`font-mono ${
                        inputPrompt.length >= MAX_QUESTION_LENGTH
                          ? "text-rose-500 font-semibold"
                          : "text-amber-600"
                      }`}
                    >
                      {inputPrompt.length}/{MAX_QUESTION_LENGTH}
                    </span>
                  )}
                </div>

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="ml-auto flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 bg-[#193f53] hover:bg-[#143343] active:bg-[#0f2632] text-white rounded-md shadow-2xs transition-colors cursor-pointer"
                    title="Hentikan respon AI"
                    aria-label="Berhenti"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={!inputPrompt.trim()}
                    className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-[#193f53] hover:bg-[#143343] text-white rounded-md text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>Kirim Pesan</span>
                    <Send className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Security Subtitle */}
            <p className="text-[10px] text-slate-400 text-center mt-1.5">
              Audit Pro Assistant memproses data audit retail internal secara aman dan terenkripsi.
            </p>
          </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
