"use client";

import React, { useState } from "react";
import { FindingsAnalysisData } from "@/services/dashboard.service";
import { BENTO_AVATAR_TONES, getBentoInitials } from "@/components/bento/FernlyBentoDashboard";

interface FindingsAnalysisProps {
  data?: FindingsAnalysisData;
}

function getPriorityColor(name: string, fallback: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("high") || lower.includes("kritikal")) return "var(--color-error-soft)";
  if (lower.includes("low") || lower.includes("rendah")) return "var(--color-warning)";
  return fallback || "var(--color-accent)";
}

export default function FindingsAnalysis({ data }: FindingsAnalysisProps) {
  const [hoveredPriority, setHoveredPriority] = useState<number | null>(null);

  const emptyPriorities = [
    { name: "High", count: 0, color: "var(--color-error-soft)", percentage: 0 },
    { name: "Low", count: 0, color: "var(--color-warning)", percentage: 0 },
  ];

  const priorities =
    data?.priorities && data.priorities.length > 0 ? data.priorities : emptyPriorities;
  const totalPriority = data ? data.totalFindings : 0;

  // Full 360° Donut Geometry
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  const renderedPrioritySlices = priorities.reduce<
    Array<{
      name: string;
      count: number;
      color: string;
      toneColor: string;
      percentage: number;
      strokeDash: number;
      startAngle: number;
      index: number;
    }>
  >((acc, p, idx) => {
    const strokeDash = totalPriority > 0 ? (p.count / totalPriority) * circumference : 0;
    const prevAngle =
      idx === 0
        ? 0
        : acc[idx - 1].startAngle +
          (totalPriority > 0 ? (acc[idx - 1].count / totalPriority) * 360 : 0);

    acc.push({
      ...p,
      toneColor: getPriorityColor(p.name, p.color),
      strokeDash,
      startAngle: prevAngle,
      index: idx,
    });
    return acc;
  }, []);

  const topStores = (data?.topStores || []).filter(
    (t) => Number(t.count || 0) > 0
  );
  const hasTopStores = topStores.length > 0;

  return (
    <div className="hm-app-card p-4 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
            Analisis Temuan
          </h3>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">
            Sebaran prioritas ketidaksesuaian &amp; toko dengan temuan terbanyak
          </p>
        </div>
        <span className="hm-app-badge hm-app-badge--neutral hm-app-num shrink-0">
          {totalPriority} Temuan
        </span>
      </div>

      {/* Sub-kolom: rata atas */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
        {/* ========================================================
            SUB-COL 1: Berdasarkan Prioritas (360° Donut Chart)
           ======================================================== */}
        <div
          className={`${
            hasTopStores ? "sm:col-span-5" : "sm:col-span-12"
          } hm-app-well p-3 flex flex-col items-center justify-start gap-3`}
        >
          <span className="text-[11px] font-semibold text-[var(--color-ink-2)] self-start">
            Berdasarkan Prioritas
          </span>

          <div className="relative flex items-center justify-center py-1">
            <svg
              viewBox="0 0 104 104"
              className="w-28 h-28 sm:w-30 sm:h-30 -rotate-90"
              aria-label="Distribusi prioritas temuan"
            >
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="transparent"
                stroke="var(--color-rule)"
                strokeWidth="14"
              />

              {totalPriority > 0 &&
                renderedPrioritySlices.map((slice) => {
                  if (slice.strokeDash <= 0) return null;
                  const isHovered = hoveredPriority === slice.index;
                  return (
                    <circle
                      key={slice.name}
                      cx="52"
                      cy="52"
                      r={radius}
                      fill="transparent"
                      stroke={slice.toneColor}
                      strokeWidth={isHovered ? 16 : 14}
                      strokeDasharray={`${slice.strokeDash} ${circumference - slice.strokeDash}`}
                      strokeDashoffset={0}
                      transform={`rotate(${slice.startAngle} 52 52)`}
                      className="transition-opacity duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredPriority(slice.index)}
                      onMouseLeave={() => setHoveredPriority(null)}
                    />
                  );
                })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              {hoveredPriority !== null && renderedPrioritySlices[hoveredPriority] ? (
                <div>
                  <span className="hm-app-num text-lg font-semibold text-[var(--color-ink)] block leading-none">
                    {renderedPrioritySlices[hoveredPriority].count}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-muted)] block mt-0.5">
                    {renderedPrioritySlices[hoveredPriority].name}
                  </span>
                </div>
              ) : (
                <div>
                  <span className="hm-app-num text-xl font-semibold text-[var(--color-ink)] block leading-none">
                    {totalPriority}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-muted)] block mt-0.5">
                    Temuan
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 text-[11px]">
            {renderedPrioritySlices.map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--color-paper)] border border-[var(--color-rule)] cursor-pointer hover:border-[var(--color-rule-2)] transition-colors"
                onMouseEnter={() => setHoveredPriority(item.index)}
                onMouseLeave={() => setHoveredPriority(null)}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.toneColor }}
                />
                <span className="hm-app-num text-[var(--color-ink-2)] font-medium">
                  {item.name} ({item.count})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ========================================================
            SUB-COL 2 (7 cols): Top 5 Toko Temuan Terbanyak
           ======================================================== */}
        {hasTopStores && (
          <div className="sm:col-span-7 hm-app-well p-3 flex flex-col justify-start gap-2.5">
            <span className="text-[11px] font-semibold text-[var(--color-ink-2)]">
              Top 5 Toko Temuan Terbanyak
            </span>

            <div className="space-y-1.5">
              {topStores.slice(0, 5).map((item, idx) => {
                const avatarTone = BENTO_AVATAR_TONES[idx % BENTO_AVATAR_TONES.length];
                const displayName = item.fullName || item.name;
                const count = Number(item.count || 0);

                const countBadgeTone =
                  count >= 3 ? "hm-app-badge--error" : "hm-app-badge--warning";

                return (
                  <div
                    key={`${displayName}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-[var(--radius-input)] bg-[var(--color-paper)] hover:bg-[var(--color-cotton)] transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${avatarTone}`}
                      >
                        {getBentoInitials(displayName, "TK")}
                      </div>
                      <div className="min-w-0">
                        <p
                          title={displayName}
                          className="text-xs font-semibold text-[var(--color-ink)] truncate leading-tight"
                        >
                          {displayName}
                        </p>
                        <p className="text-[11px] text-[var(--color-muted)] truncate leading-tight">
                          Status{" "}
                          <span className="font-medium text-[var(--color-ink-2)]">
                            Perlu Evaluasi
                          </span>
                        </p>
                      </div>
                    </div>

                    <span
                      className={`hm-app-badge hm-app-num shrink-0 ${countBadgeTone}`}
                    >
                      {count} Temuan
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
