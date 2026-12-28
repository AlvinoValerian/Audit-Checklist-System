"use client";

import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";

export interface AuditStatusSegment {
  name: string;
  value: number;
  color: string;
}

interface AuditStatusDonutChartProps {
  data?: AuditStatusSegment[];
  onNavigate?: () => void;
}

function getStatusColor(name: string, fallback: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("selesai")) return "var(--color-accent-mid)";
  if (lower.includes("terlambat")) return "var(--color-warning)";
  if (lower.includes("tidak")) return "var(--color-error-soft)";
  return fallback || "var(--color-accent)";
}

export default function AuditStatusDonutChart({
  data,
  onNavigate,
}: AuditStatusDonutChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const emptySegments: AuditStatusSegment[] = [
    { name: "Selesai", value: 0, color: "var(--color-accent-mid)" },
    { name: "Tidak Mengerjakan", value: 0, color: "var(--color-error-soft)" },
    { name: "Terlambat", value: 0, color: "var(--color-warning)" },
  ];

  const segments = data && data.length > 0 ? data : emptySegments;
  const total = segments.reduce((acc, curr) => acc + curr.value, 0);

  // Full 360° Donut Geometry
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const renderedSlices = segments.reduce<
    Array<
      AuditStatusSegment & {
        toneColor: string;
        percentage: number;
        strokeDash: number;
        startAngle: number;
        index: number;
      }
    >
  >((acc, seg, idx) => {
    const strokeDash = total > 0 ? (seg.value / total) * circumference : 0;
    const sliceAngle = total > 0 ? (seg.value / total) * 360 : 0;
    const startAngle =
      idx === 0
        ? 0
        : acc[idx - 1].startAngle +
          (total > 0 ? (acc[idx - 1].value / total) * 360 : 0);
    const percentage = total > 0 ? Math.round((seg.value / total) * 100) : 0;

    acc.push({
      ...seg,
      toneColor: getStatusColor(seg.name, seg.color),
      percentage,
      strokeDash,
      startAngle,
      index: idx,
    });
    return acc;
  }, []);

  const activeSlice =
    hoveredIndex !== null && renderedSlices[hoveredIndex]
      ? renderedSlices[hoveredIndex]
      : null;

  return (
    <div className="hm-app-card p-4 flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
            Status Audit Seluruh Toko
          </h3>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">
            Proporsi penyelesaian audit pada periode terpilih
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hm-app-badge hm-app-badge--neutral hm-app-num">
            {total} Audit
          </span>
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              title="Buka laporan audit"
              className="hm-app-icon-btn w-7 h-7"
            >
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[2]" />
            </button>
          )}
        </div>
      </div>

      {/* 360° Donut Chart Visual */}
      <div className="relative flex items-center justify-center py-2 my-auto">
        <svg
          viewBox="0 0 140 140"
          className="w-36 h-36 sm:w-40 sm:h-40 -rotate-90"
          aria-label={`Status Audit Seluruh Toko: ${total} Audit`}
        >
          {/* Background Track */}
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="transparent"
            stroke="var(--color-paper-2)"
            strokeWidth="20"
          />

          {/* Slices */}
          {total > 0 &&
            renderedSlices.map((slice) => {
              if (slice.strokeDash <= 0) return null;
              const isHovered = hoveredIndex === slice.index;
              return (
                <circle
                  key={slice.name}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke={slice.toneColor}
                  strokeWidth={isHovered ? 23 : 20}
                  strokeDasharray={`${slice.strokeDash} ${circumference - slice.strokeDash}`}
                  strokeDashoffset={0}
                  transform={`rotate(${slice.startAngle} 70 70)`}
                  className="transition-opacity duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(slice.index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                />
              );
            })}
        </svg>

        {/* Center Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
          {activeSlice ? (
            <div>
              <span className="hm-app-num text-xl font-semibold text-[var(--color-ink)] block leading-none">
                {activeSlice.value}
              </span>
              <span className="text-[11px] font-medium text-[var(--color-muted)] block mt-1">
                {activeSlice.name} ({activeSlice.percentage}%)
              </span>
            </div>
          ) : (
            <div>
              <span className="hm-app-num text-2xl font-semibold text-[var(--color-ink)] block leading-none">
                {total}
              </span>
              <span className="text-[11px] font-medium text-[var(--color-muted)] block mt-1">
                Total Audit
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 pt-2.5 border-t border-[var(--color-rule)] mt-1.5 text-[11px]">
        {renderedSlices.map((seg) => {
          const isHovered = hoveredIndex === seg.index;
          return (
            <button
              type="button"
              key={seg.name}
              onMouseEnter={() => setHoveredIndex(seg.index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 ${
                isHovered
                  ? "bg-[var(--color-accent-soft)] border-[var(--color-rule-2)] text-[var(--color-ink)]"
                  : "bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-ink-2)] hover:bg-[var(--color-accent-soft)]"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.toneColor }}
              />
              <span className="hm-app-num font-semibold">
                {seg.name} ({seg.value})
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
