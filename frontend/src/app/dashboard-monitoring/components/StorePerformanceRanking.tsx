"use client";

import React, { useState } from "react";
import { StoreRankingItem } from "@/services/dashboard.service";
import { BENTO_AVATAR_TONES, getBentoInitials } from "@/components/bento/FernlyBentoDashboard";

interface StorePerformanceRankingProps {
  data?: StoreRankingItem[];
}

export default function StorePerformanceRanking({ data }: StorePerformanceRankingProps) {
  const [hoveredStore, setHoveredStore] = useState<string | null>(null);

  const stores = data && data.length > 0 ? data : [];
  const scaleMarks = [0, 20, 40, 60, 80, 100];

  return (
    <div className="hm-app-card p-4 flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
            Performa Audit per Toko
          </h3>
          <p className="text-[11px] text-[var(--color-muted)] mt-0.5 leading-relaxed">
            Poin Awal 100 | Terlambat (-2), Kritikal (-1), Low (-0.5), Tidak Mengerjakan (-5)
          </p>
        </div>
        <span className="hm-app-badge hm-app-badge--neutral hm-app-num shrink-0">
          {stores.length} Gerai
        </span>
      </div>

      {/* Daftar Performa */}
      {stores.length === 0 ? (
        <div className="hm-app-well h-28 flex flex-col items-center justify-center text-[var(--color-muted)] text-xs">
          <span>Belum ada data gerai atau audit di workspace ini</span>
        </div>
      ) : (
        <div className="space-y-1.5 my-auto overflow-visible py-0.5">
          {stores.map((store, idx) => {
            const isHovered = hoveredStore === store.name;
            const avatarTone = BENTO_AVATAR_TONES[idx % BENTO_AVATAR_TONES.length];

            // Format label toko agar rapi dan ringkas (aturan tetap sama)
            const shortName = store.name
              .replace(/^Mie Gacoan - /i, "")
              .replace(/^Bakso Gacoan - /i, "")
              .replace(/^Jaya Abadi - /i, "")
              .replace(/^Dikichi Chicken - /i, "")
              .replace(/^(Malang|Surabaya|Jakarta|Bandung)\s+/i, "");

            // Warna bar & pill berdasarkan ambang batas yang sama (<60, <80, >=80)
            let barColor = "bg-[var(--color-accent)]";
            let badgeStyle = "hm-app-badge--success";
            if (store.score < 60) {
              barColor = "bg-[var(--color-error-soft)]";
              badgeStyle = "hm-app-badge--error";
            } else if (store.score < 80) {
              barColor = "bg-[var(--color-warning)]";
              badgeStyle = "hm-app-badge--warning";
            }

            const isNearTop = idx === 0;

            return (
              <div
                key={store.name}
                className={`hm-app-row relative flex items-center gap-2 px-1.5 py-1 -mx-1.5 cursor-pointer ${
                  isHovered ? "bg-[var(--color-paper-2)] z-30" : "z-10"
                }`}
                onMouseEnter={() => setHoveredStore(store.name)}
                onMouseLeave={() => setHoveredStore(null)}
              >
                {/* Avatar Inisial */}
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${avatarTone}`}
                >
                  {getBentoInitials(shortName, "TK")}
                </div>

                {/* Nama Toko */}
                <span
                  className="w-24 sm:w-28 text-[var(--color-ink)] text-xs font-semibold shrink-0 truncate"
                  title={store.name}
                >
                  {shortName}
                </span>

                {/* Hatched Track & Pill Bar */}
                <div className="hm-app-hatch-track flex-1 rounded-full h-2 relative overflow-hidden">
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${barColor}`}
                    style={{ transform: `scaleX(${Math.max(0.04, store.score / 100)})` }}
                  />
                </div>

                {/* Pill Skor */}
                <span
                  className={`hm-app-badge hm-app-num min-w-[42px] justify-center transition-transform ${badgeStyle} ${
                    isHovered ? "scale-105" : ""
                  }`}
                >
                  {store.score}%
                </span>

                {/* Tooltip Rincian Penalti Poin saat Hover (Aturan tetap sama persis) */}
                {isHovered && (
                  <div
                    className={`hm-app-tooltip absolute left-12 sm:left-36 ${
                      isNearTop ? "top-11" : "-top-14"
                    } z-50 px-3.5 py-2 text-[11px] pointer-events-none whitespace-nowrap`}
                  >
                    <p className="font-semibold text-[var(--color-paper-3)] border-b border-white/15 pb-1 mb-1 relative z-10 text-[11px]">
                      {store.name}
                    </p>
                    <div className="flex items-center gap-2 text-[var(--color-board-type)] relative z-10 text-[10px]">
                      {store.totalDeduction === 0 ? (
                        <span className="text-[var(--color-paper-3)] font-semibold">
                          Performa Sempurna (100%), Tidak Ada Pelanggaran Poin
                        </span>
                      ) : (
                        <>
                          <span>
                            Terlambat:{" "}
                            <strong className="text-[var(--color-warning-rule)]">
                              {store.lateCount}x
                            </strong>{" "}
                            (-{store.lateCount * 2}p)
                          </span>
                          <span>
                            Kritikal:{" "}
                            <strong className="text-[var(--color-error-rule)]">
                              {store.criticalIssueCount}x
                            </strong>{" "}
                            (-{store.criticalIssueCount * 1}p)
                          </span>
                          <span>
                            Low:{" "}
                            <strong className="text-[var(--color-warning-rule)]">
                              {store.lowIssueCount}x
                            </strong>{" "}
                            (-{store.lowIssueCount * 0.5}p)
                          </span>
                          <span>
                            Tidak Kerja:{" "}
                            <strong className="text-[var(--color-error-rule)]">
                              {store.missedCount}x
                            </strong>{" "}
                            (-{store.missedCount * 5}p)
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Scale Marks (0, 20, 40, 60, 80, 100) */}
      <div className="pt-2 border-t border-[var(--color-rule)] mt-2">
        <div className="hm-app-num flex items-center justify-between pl-32 sm:pl-36 pr-12 text-[10px] text-[var(--color-muted)] font-medium">
          {scaleMarks.map((mark) => (
            <span key={mark} className="text-center">
              {mark}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
