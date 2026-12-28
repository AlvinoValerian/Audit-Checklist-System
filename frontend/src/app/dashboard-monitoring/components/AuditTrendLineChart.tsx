"use client";

import React, { useId, useState } from "react";
import { WeeklyTrendItem } from "@/services/dashboard.service";

interface AuditTrendLineChartProps {
  data?: WeeklyTrendItem[];
  monthLabel?: string;
}

export default function AuditTrendLineChart({
  data,
  monthLabel = "Bulan Ini",
}: AuditTrendLineChartProps) {
  const [activePoint, setActivePoint] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, "");

  const emptyTrend: WeeklyTrendItem[] = [
    { week: "Minggu 1", score: 0 },
    { week: "Minggu 2", score: 0 },
    { week: "Minggu 3", score: 0 },
    { week: "Minggu 4", score: 0 },
  ];

  const chartData = data && data.length > 0 ? data : emptyTrend;

  // Aturan sumbu Y adaptif tetap sama
  const rawMin = Math.min(...chartData.map((d) => d.score));
  const minY = rawMin < 50 ? 0 : 50;
  const maxY = 100;
  const step = minY === 0 ? 20 : 10;
  const yValues: number[] = [];
  for (let v = maxY; v >= minY; v -= step) {
    yValues.push(v);
  }

  // SVG Chart Dimensions (ruang kanan luas agar "Minggu 4" tampil penuh)
  const svgWidth = 480;
  const svgHeight = 148;
  const paddingLeft = 34;
  const paddingRight = 32;
  const paddingTop = 22;
  const paddingBottom = 24;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const points = chartData.map((d, i) => {
    const x =
      paddingLeft +
      (chartData.length > 1
        ? (i / (chartData.length - 1)) * chartWidth
        : chartWidth / 2);
    const range = maxY - minY || 1;
    const y =
      paddingTop +
      chartHeight -
      ((Math.min(maxY, Math.max(minY, d.score)) - minY) / range) * chartHeight;
    return { ...d, x, y };
  });

  const createSmoothPath = (pts: typeof points) => {
    if (pts.length < 2) return pts.length === 1 ? `M ${pts[0].x},${pts[0].y}` : "";
    let path = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cy1 = p0.y;
      const cx2 = p1.x - (p1.x - p0.x) * 0.45;
      const cy2 = p1.y;
      path += ` C ${cx1},${cy1} ${cx2},${cy2} ${p1.x},${p1.y}`;
    }
    return path;
  };

  const linePath = createSmoothPath(points);
  const lastPointX = points[points.length - 1]?.x || paddingLeft;
  const firstPointX = points[0]?.x || paddingLeft;
  const areaPath =
    points.length > 1
      ? `${linePath} L ${lastPointX},${paddingTop + chartHeight} L ${firstPointX},${paddingTop + chartHeight} Z`
      : "";

  return (
    <div className="hm-app-card p-4 flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
            Tren Hasil Audit
          </h3>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">
            Pergerakan rata-rata skor kepatuhan mingguan
          </p>
        </div>
        <span className="hm-app-badge hm-app-badge--neutral truncate max-w-[160px] shrink-0">
          {monthLabel}
        </span>
      </div>

      {/* Inset Surface */}
      <div className="hm-app-well px-2.5 py-1.5 my-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          aria-label={`Tren hasil audit ${monthLabel}`}
          className="w-full h-auto overflow-visible select-none"
        >
          <defs>
            <linearGradient id={`auditTrendGrad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent-mid)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--color-accent-mid)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-axis labels */}
          {yValues.map((val) => {
            const range = maxY - minY || 1;
            const y = paddingTop + chartHeight - ((val - minY) / range) * chartHeight;
            return (
              <g key={val}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={svgWidth - paddingRight}
                  y2={y}
                  stroke="var(--color-rule)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={paddingLeft - 9}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  className="fill-[var(--color-muted)] font-medium"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Soft Area Fill */}
          {areaPath && <path d={areaPath} fill={`url(#auditTrendGrad-${gradId})`} />}

          {/* Harbor Navy Smooth Curve */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}

          {/* Interactive Data Points */}
          {points.map((p, i) => {
            const isActive = activePoint === i;
            return (
              <g key={p.week} className="cursor-pointer">
                {isActive && (
                  <line
                    x1={p.x}
                    y1={paddingTop}
                    x2={p.x}
                    y2={paddingTop + chartHeight}
                    stroke="var(--color-accent-mid)"
                    strokeOpacity="0.25"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}

                {isActive && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="8"
                    fill="var(--color-accent-mid)"
                    fillOpacity="0.16"
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? "5" : "3.8"}
                  fill="var(--color-paper)"
                  stroke="var(--color-accent)"
                  strokeWidth={isActive ? "2.6" : "2.2"}
                  className="transition-transform duration-150"
                />

                <circle
                  cx={p.x}
                  cy={p.y}
                  r="18"
                  fill="transparent"
                  onMouseEnter={() => setActivePoint(i)}
                  onMouseLeave={() => setActivePoint(null)}
                />

                <text
                  x={p.x}
                  y={svgHeight - 7}
                  textAnchor="middle"
                  fontSize="9.5"
                  className={`transition-colors select-none ${
                    isActive
                      ? "fill-[var(--color-ink)] font-bold"
                      : "fill-[var(--color-muted)] font-medium"
                  }`}
                >
                  {p.week}
                </text>

                {/* Floating Pill Tooltip */}
                {isActive && (
                  <g>
                    <rect
                      x={p.x - 24}
                      y={p.y - 28}
                      width="48"
                      height="20"
                      rx="10"
                      fill="var(--color-paper)"
                      stroke="var(--color-rule-2)"
                      strokeWidth="1"
                    />
                    <text
                      x={p.x}
                      y={p.y - 15}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--color-accent)"
                      fontWeight="bold"
                    >
                      {p.score}%
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
