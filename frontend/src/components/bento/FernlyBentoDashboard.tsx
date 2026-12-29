"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";

// =============================================================================
// REUSABLE FERNLY BENTO DASHBOARD TYPES
// =============================================================================

export interface BentoActionButton {
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

export interface BentoKpiItem {
  id: string;
  title: string;
  value: string | number;
  badge?: string;
  badgeTone?: "emerald" | "neutral" | "amber" | "rose";
  subtitle: string;
  variant?: "hero" | "light";
  onClick?: () => void;
  actionTitle?: string;
}

export interface BentoPillBarItem {
  id: string;
  shortLabel: string;
  fullLabel: string;
  valueLabel: string;
  heightPct: number;
  variant: "dark" | "mid" | "hatched";
  tone?: "navy" | "teal" | "amber" | "rose";
  onClick?: () => void;
}

export interface BentoSpotlightConfig {
  title: string;
  statusBadge?: string;
  statusTone?: "emerald" | "amber" | "sky" | "rose";
  headline: string;
  description: string;
  metaText?: string;
  ctaLabel: string;
  ctaIcon?: React.ReactNode;
  onCtaClick: () => void;
}

export interface BentoQuickListItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  inactive?: boolean;
  badge?: string;
  badgeTone?: "emerald" | "rose" | "neutral" | "amber";
  actionIcon?: React.ReactNode;
  actionTitle?: string;
  onItemClick?: () => void;
  onActionClick?: () => void;
}

export interface BentoQuickListConfig {
  title: string;
  actionLabel?: string;
  actionDisabled?: boolean;
  onActionClick?: () => void;
  emptyText: string;
  items: BentoQuickListItem[];
}

export interface BentoPersonItem {
  id: string;
  name: string;
  initials: string;
  prefixText?: string;
  highlightText: string;
  statusLabel: string;
  statusTone: "emerald" | "amber" | "rose" | "neutral";
  onClick?: () => void;
}

export interface BentoPeopleConfig {
  title: string;
  actionLabel?: string;
  onActionClick?: () => void;
  emptyTitle: string;
  emptyDescription: string;
  items: BentoPersonItem[];
}

export interface BentoGaugeConfig {
  title: string;
  detailText: string;
  percentage: number;
  centerLabel: string;
  legends: [string, string, string];
}

export interface BentoDarkCardAction {
  icon: React.ReactNode;
  title: string;
  variant: "white" | "accent";
  onClick: () => void;
}

export interface BentoDarkClockConfig {
  title: string;
  roleBadge: string;
  roleBadgeIcon?: React.ReactNode;
  subtitle: string;
  actions: [BentoDarkCardAction, BentoDarkCardAction];
}

export interface FernlyBentoDashboardProps {
  title?: string;
  subtitle?: string;
  hideHeader?: boolean;
  kpiTone?: "board" | "light";
  primaryAction?: BentoActionButton;
  secondaryAction?: BentoActionButton;
  headerExtra?: React.ReactNode;
  kpis: BentoKpiItem[];
  analyticsTitle?: string;
  analyticsSubtitle?: string;
  analyticsBadge?: string;
  analyticsBars?: BentoPillBarItem[];
  spotlight?: BentoSpotlightConfig;
  quickList?: BentoQuickListConfig;
  people?: BentoPeopleConfig;
  gauge?: BentoGaugeConfig;
  darkClock?: BentoDarkClockConfig;
  isLoading?: boolean;
}

// =============================================================================
// SHARED STYLE TOKENS
// =============================================================================

export const BENTO_AVATAR_TONES = [
  "bg-[#f6d5c8] text-[#8a452d]",
  "bg-[#d2f1df] text-[#1f6b45]",
  "bg-[#d8e8fa] text-[#1e4f8a]",
  "bg-[#f5e6c4] text-[#856219]",
];

export const BENTO_ICON_TONES = [
  "bg-[#e6f3f6] text-[#0b4a5a]",
  "bg-[#e5f6ef] text-[#116b4a]",
  "bg-[#eef0fb] text-[#3f4ca8]",
  "bg-[#fef1e2] text-[#b45b12]",
  "bg-[#f5e9f7] text-[#7b2e8a]",
];

export function getBentoInitials(name?: string, fallback = "AP"): string {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const PILL_STATUS_TONES: Record<"emerald" | "amber" | "rose" | "neutral" | "sky", string> = {
  emerald: "bg-[#eefaf3] text-[#176b43] border-[#b6dfc9]",
  amber: "bg-[#fef7e6] text-[#9a6309] border-[#f0d89d]",
  rose: "bg-[#fef2f2] text-[#b42318] border-[#f2c6c6]",
  neutral: "bg-[#f4f7f8] text-[#3a5159] border-[#dce3e5]",
  sky: "bg-[#ebf6fa] text-[#0b5870] border-[#bfe2ee]",
};

// =============================================================================
// MAIN REUSABLE BENTO DASHBOARD COMPONENT
// =============================================================================

export default function FernlyBentoDashboard({
  title = "",
  subtitle = "",
  hideHeader = false,
  kpiTone = "light",
  primaryAction,
  secondaryAction,
  headerExtra,
  kpis,
  analyticsTitle,
  analyticsSubtitle,
  analyticsBadge,
  analyticsBars,
  spotlight,
  quickList,
  people,
  gauge,
  darkClock,
  isLoading = false,
}: FernlyBentoDashboardProps) {
  const gaugePatternId = useId().replace(/:/g, "");
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [clockText, setClockText] = useState<string>("--:--:--");

  // Jam operasional WIB real-time untuk kartu gelap kanan bawah
  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "Asia/Jakarta",
        })
          .format(new Date())
          .replace(/\./g, ":");
        setClockText(formatted);
      } catch {
        setClockText(new Date().toTimeString().slice(0, 8));
      }
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const safeAnalyticsBars = useMemo(() => analyticsBars ?? [], [analyticsBars]);

  // Semi-Circle Arc Geometry
  const clampedPct = Math.max(0, Math.min(100, Math.round(gauge?.percentage ?? 0)));
  const arcRadius = 78;
  const semiCircumference = Math.PI * arcRadius;
  const filledArcLen = (clampedPct / 100) * semiCircumference;
  const primarySegmentLen = filledArcLen * 0.58;

  const hasAnalytics = Boolean(analyticsTitle && safeAnalyticsBars.length > 0);
  const inlineDarkClockInRow2 = Boolean(
    hasAnalytics && !spotlight && !quickList && !people && !gauge && darkClock
  );
  const hasRow2 = Boolean(hasAnalytics || spotlight || quickList);
  const hasRow3 = Boolean(people || gauge || (darkClock && !inlineDarkClockInRow2));
  const analyticsColSpan = inlineDarkClockInRow2
    ? "lg:col-span-9"
    : !spotlight && !quickList
    ? "lg:col-span-12"
    : !spotlight || !quickList
    ? "lg:col-span-8"
    : "lg:col-span-5";

  const darkClockCard = darkClock ? (
    <div className="lg:col-span-3 relative overflow-hidden hm-app-card p-4 flex flex-col justify-between min-h-[168px]">
      <svg
        aria-hidden
        viewBox="0 0 300 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
      >
        <path
          d="M -20 40 C 60 10, 120 90, 210 55 C 260 35, 290 20, 320 40"
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth="1.1"
        />
        <path
          d="M -20 75 C 70 45, 130 125, 220 90 C 265 72, 295 58, 325 78"
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth="1.1"
        />
        <path
          d="M -20 115 C 65 85, 135 165, 225 130 C 270 112, 295 98, 325 118"
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth="1.1"
        />
        <path
          d="M -20 155 C 75 125, 145 200, 235 168 C 275 152, 300 140, 325 158"
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth="1.1"
        />
        <path
          d="M -20 192 C 80 165, 150 230, 240 200 C 280 186, 300 175, 325 190"
          fill="none"
          stroke="var(--color-rule)"
          strokeWidth="1.1"
        />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--color-muted)] truncate">
          {darkClock.title}
        </span>
        <span className="hm-app-badge hm-app-badge--neutral shrink-0">
          {darkClock.roleBadgeIcon}
          {darkClock.roleBadge}
        </span>
      </div>

      <div className="relative z-10 text-center my-2">
        <div className="hm-app-num text-[24px] sm:text-[26px] font-semibold leading-none text-[var(--color-ink)]">
          {clockText}
        </div>
        <p className="text-[11px] text-[var(--color-muted)] mt-1.5 truncate">
          {darkClock.subtitle}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-center gap-2.5">
        {darkClock.actions.map((act, idx) => (
          <button
            key={idx}
            type="button"
            onClick={act.onClick}
            title={act.title}
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer motion-reduce:transition-none motion-reduce:hover:translate-y-0 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
              act.variant === "white"
                ? "bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-2)]"
                : "bg-[var(--color-paper-2)] text-[var(--color-ink)] border border-[var(--color-rule)] hover:bg-[var(--color-accent-soft)]"
            }`}
          >
            {act.icon}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-3 sm:space-y-3.5 mb-4">
      {/* =====================================================================
          HEADER ROW
         ===================================================================== */}
      {!hideHeader && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-0.5">
          <div>
            <h1 className="hm-app-title text-xl sm:text-[24px] leading-tight">
              {title}
            </h1>
            <p className="hm-app-subtitle mt-0.5">{subtitle}</p>
          </div>

          {(primaryAction || secondaryAction) && (
            <div className="flex flex-wrap items-center gap-2">
              {primaryAction && (
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  disabled={primaryAction.disabled}
                  title={primaryAction.title}
                  className="hm-app-btn hm-app-btn--primary"
                >
                  {primaryAction.icon}
                  <span>{primaryAction.label}</span>
                  {primaryAction.badge && (
                    <span
                      className={`hm-app-num px-1.5 py-0.5 rounded text-[11px] font-medium ${
                        primaryAction.disabled
                          ? "bg-[var(--color-paper-2)] text-[var(--color-muted)]"
                          : "bg-white/15 text-[var(--color-board-type)]"
                      }`}
                    >
                      {primaryAction.badge}
                    </span>
                  )}
                </button>
              )}

              {secondaryAction && (
                <button
                  type="button"
                  onClick={secondaryAction.onClick}
                  disabled={secondaryAction.disabled}
                  title={secondaryAction.title}
                  className="hm-app-btn hm-app-btn--secondary"
                >
                  {secondaryAction.icon}
                  <span>{secondaryAction.label}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional extra toolbar (misal filter tanggal/toko untuk Admin) */}
      {headerExtra}

      {/* =====================================================================
          ROW 1: 4 BENTO KPI CARDS
         ===================================================================== */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {kpis.map((card) => {
          const isLightCard = kpiTone === "light";
          const badgeToneClass =
            card.badgeTone === "emerald"
              ? "hm-app-badge--success"
              : card.badgeTone === "amber"
              ? "hm-app-badge--warning"
              : card.badgeTone === "rose"
              ? "hm-app-badge--error"
              : "hm-app-badge--neutral";

          return (
            <div
              key={card.id}
              className={`${
                isLightCard ? "hm-app-card" : "hm-app-card--board"
              } relative overflow-hidden p-4 flex flex-col justify-between min-h-[118px]`}
            >
              <div className="flex items-center justify-between gap-2 relative z-10">
                <span
                  className={`text-xs font-medium tracking-tight ${
                    isLightCard ? "text-[var(--color-muted)]" : "text-[var(--color-paper-3)]"
                  }`}
                >
                  {card.title}
                </span>
                <button
                  type="button"
                  onClick={card.onClick}
                  title={card.actionTitle || card.title}
                  className={`hm-app-icon-btn ${
                    isLightCard ? "" : "hm-app-icon-btn--board hm-nav-focus"
                  } w-7 h-7 shrink-0`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.2]" />
                </button>
              </div>

              <div className="mt-2 relative z-10">
                <div
                  className={`hm-app-num text-[28px] sm:text-[32px] font-semibold tracking-tight leading-none ${
                    isLightCard ? "text-[var(--color-ink)]" : "text-[var(--color-board-type)]"
                  }`}
                >
                  {isLoading ? "—" : card.value}
                </div>
                <div
                  className={`mt-2 flex items-center gap-1.5 text-xs ${
                    isLightCard ? "text-[var(--color-muted)]" : "text-[var(--color-paper-3)]"
                  }`}
                >
                  {card.badge && (
                    <span
                      className={`hm-app-badge ${
                        isLightCard ? badgeToneClass : "hm-app-badge--board"
                      } hm-app-num shrink-0`}
                    >
                      {card.badge}
                    </span>
                  )}
                  <span className="truncate opacity-90">{card.subtitle}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* =====================================================================
          ROW 2: [Pill Bars] [Spotlight] [Quick List]
         ===================================================================== */}
      {hasRow2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* SaaS Vertical Column Bar Chart */}
          {hasAnalytics && (
            <div className={`${analyticsColSpan} hm-app-card p-4 flex flex-col justify-between`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
                    {analyticsTitle}
                  </h2>
                  {analyticsSubtitle && (
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">{analyticsSubtitle}</p>
                  )}
                </div>
                {analyticsBadge && (
                  <span className="hm-app-badge hm-app-badge--neutral hm-app-num shrink-0">
                    {analyticsBadge}
                  </span>
                )}
              </div>

              <div className="hm-app-well px-3.5 pt-4 pb-3">
                <div className="flex gap-2.5">
                  {/* Y-axis scale */}
                  <div
                    aria-hidden="true"
                    className="hm-app-num flex flex-col justify-between h-[148px] text-[10px] font-medium text-[var(--color-muted)] text-right pr-1 select-none shrink-0"
                  >
                    <span>100</span>
                    <span>75</span>
                    <span>50</span>
                    <span>25</span>
                    <span>0</span>
                  </div>

                  {/* Plot area + X-axis labels */}
                  <div className="flex-1 min-w-0">
                    <div className="relative h-[148px] border-b border-[var(--color-rule-2)] flex items-end justify-around gap-2 sm:gap-3 px-2">
                      {/* Horizontal dashed gridlines at 25%, 50%, 75%, 100% */}
                      {[0, 25, 50, 75].map((topPct) => (
                        <div
                          key={topPct}
                          aria-hidden="true"
                          style={{ top: `${topPct}%` }}
                          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--color-rule)]"
                        />
                      ))}

                      {safeAnalyticsBars.map((bar, idx) => {
                        const isHovered = hoveredBarIdx === idx;
                        const isClickable = Boolean(bar.onClick);
                        const clampedHeight = Math.max(4, Math.min(100, bar.heightPct));
                        const resolvedTone =
                          bar.tone ||
                          (bar.variant === "dark"
                            ? "navy"
                            : bar.variant === "mid"
                            ? "teal"
                            : "navy");

                        const barColorClass =
                          resolvedTone === "rose"
                            ? "bg-[var(--color-error-soft)]"
                            : resolvedTone === "amber"
                            ? "bg-[var(--color-warning)]"
                            : resolvedTone === "teal"
                            ? "bg-[var(--color-accent-mid)]"
                            : "bg-[var(--color-accent)]";

                        return (
                          <div
                            key={bar.id}
                            onMouseEnter={() => setHoveredBarIdx(idx)}
                            onMouseLeave={() => setHoveredBarIdx(null)}
                            className="relative z-10 flex-1 min-w-0 h-full flex flex-col items-center justify-end group"
                          >
                            {isHovered && (
                              <div className="hm-app-tooltip hm-app-num absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 text-[11px] font-medium z-20 pointer-events-none">
                                {bar.fullLabel}: {bar.valueLabel}
                              </div>
                            )}

                            {bar.variant !== "hatched" && (
                              <span
                                className={`hm-app-num text-[10px] font-semibold mb-1 leading-none transition-colors ${
                                  isHovered ? "text-[var(--color-ink)]" : "text-[var(--color-muted)]"
                                }`}
                              >
                                {bar.valueLabel}
                              </span>
                            )}

                            <button
                              type="button"
                              disabled={!isClickable}
                              onClick={bar.onClick}
                              title={`${bar.fullLabel} (${bar.valueLabel})`}
                              style={{ height: `${clampedHeight}%` }}
                              className={`w-full max-w-[44px] rounded-t-[6px] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 ${barColorClass} ${
                                isClickable ? "cursor-pointer" : "cursor-default"
                              } ${
                                hoveredBarIdx !== null && !isHovered ? "opacity-65" : "opacity-100"
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* X-axis store / category labels */}
                    <div className="flex items-start justify-around gap-2 sm:gap-3 px-2 pt-2">
                      {safeAnalyticsBars.map((bar, idx) => {
                        const isHovered = hoveredBarIdx === idx;
                        return (
                          <div
                            key={`${bar.id}-label`}
                            title={bar.fullLabel}
                            className={`flex-1 min-w-0 text-center text-[11px] font-medium truncate ${
                              isHovered ? "text-[var(--color-ink)]" : "text-[var(--color-muted)]"
                            }`}
                          >
                            {bar.shortLabel}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Middle (3 cols): Spotlight Card */}
          {spotlight && (
            <div className="lg:col-span-3 hm-app-card p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
                    {spotlight.title}
                  </h2>
                  {spotlight.statusBadge && (
                    <span
                      className={`hm-app-badge shrink-0 ${
                        spotlight.statusTone === "amber"
                          ? "hm-app-badge--warning"
                          : spotlight.statusTone === "rose"
                          ? "hm-app-badge--error"
                          : spotlight.statusTone === "sky"
                          ? "hm-app-badge--neutral"
                          : "hm-app-badge--success"
                      }`}
                    >
                      {spotlight.statusBadge}
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <p className="text-base sm:text-lg font-semibold text-[var(--color-ink)] leading-snug tracking-tight font-[var(--font-display)]">
                    {spotlight.headline}
                  </p>
                  <p className="text-xs text-[var(--color-muted)] mt-1 leading-relaxed">
                    {spotlight.description}
                  </p>
                  {spotlight.metaText && (
                    <p className="text-xs font-medium text-[var(--color-accent)] mt-1.5">
                      {spotlight.metaText}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={spotlight.onCtaClick}
                className="hm-app-btn hm-app-btn--primary mt-3.5 w-full"
              >
                {spotlight.ctaIcon}
                <span>{spotlight.ctaLabel}</span>
              </button>
            </div>
          )}

          {/* Right (4 cols): Quick List Card */}
          {quickList && (
            <div className="lg:col-span-4 hm-app-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
                  {quickList.title}
                </h2>
                {quickList.actionLabel && quickList.onActionClick && (
                  <button
                    type="button"
                    onClick={quickList.onActionClick}
                    disabled={quickList.actionDisabled}
                    className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{quickList.actionLabel}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 flex-1">
                {isLoading ? (
                  <div className="space-y-2 animate-pulse">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-8 rounded-[var(--radius-input)] bg-[var(--color-paper-2)]" />
                    ))}
                  </div>
                ) : quickList.items.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--color-muted)]">
                    {quickList.emptyText}
                  </div>
                ) : (
                  quickList.items.slice(0, 4).map((item, idx) => {
                    const iconTone = BENTO_ICON_TONES[idx % BENTO_ICON_TONES.length];
                    return (
                      <div
                        key={item.id}
                        onClick={item.onItemClick}
                        className={`hm-app-row flex items-center justify-between gap-2.5 p-1.5 -mx-1.5 group ${
                          item.onItemClick ? "cursor-pointer" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-[var(--radius-input)] flex items-center justify-center shrink-0 ${iconTone} ${
                              item.inactive ? "opacity-50 grayscale" : ""
                            }`}
                          >
                            {item.icon}
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-semibold truncate leading-tight ${
                                item.inactive
                                  ? "text-[var(--color-muted)] line-through"
                                  : "text-[var(--color-ink)] group-hover:text-[var(--color-accent)]"
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[var(--color-muted)] truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        {item.actionIcon && item.onActionClick ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              item.onActionClick?.();
                            }}
                            title={item.actionTitle}
                            className="hm-app-icon-btn w-7 h-7 shrink-0 text-[var(--color-muted)] hover:text-[var(--color-accent)]"
                          >
                            {item.actionIcon}
                          </button>
                        ) : item.badge ? (
                          <span
                            className={`hm-app-badge shrink-0 ${
                              item.badgeTone === "emerald"
                                ? "hm-app-badge--success"
                                : item.badgeTone === "amber"
                                ? "hm-app-badge--warning"
                                : item.badgeTone === "rose"
                                ? "hm-app-badge--error"
                                : "hm-app-badge--neutral"
                            }`}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
          {inlineDarkClockInRow2 && darkClockCard}
        </div>
      )}

      {/* =====================================================================
          ROW 3: [People/Collaboration] [Semi Gauge] [Dark Clock]
         ===================================================================== */}
      {hasRow3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Left (5 cols): People / Team Collaboration Card */}
          {people && (
            <div className="lg:col-span-5 hm-app-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
                  {people.title}
                </h2>
                {people.actionLabel && people.onActionClick && (
                  <button
                    type="button"
                    onClick={people.onActionClick}
                    className="hm-app-btn hm-app-btn--secondary hm-app-btn--sm"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{people.actionLabel}</span>
                  </button>
                )}
              </div>

              <div className="space-y-2 flex-1">
                {isLoading ? (
                  <div className="space-y-2 animate-pulse">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-8 rounded-[var(--radius-input)] bg-[var(--color-paper-2)]" />
                    ))}
                  </div>
                ) : people.items.length === 0 ? (
                  <div className="hm-app-well py-5 text-center px-3">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      {people.emptyTitle}
                    </p>
                    <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                      {people.emptyDescription}
                    </p>
                  </div>
                ) : (
                  people.items.slice(0, 4).map((person, idx) => {
                    const avatarTone = BENTO_AVATAR_TONES[idx % BENTO_AVATAR_TONES.length];
                    return (
                      <div
                        key={person.id}
                        onClick={person.onClick}
                        className={`hm-app-row flex items-center justify-between gap-2.5 p-1.5 -mx-1.5 ${
                          person.onClick ? "cursor-pointer" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${avatarTone}`}
                          >
                            {person.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                              {person.name}
                            </p>
                            <p className="text-[11px] text-[var(--color-muted)] truncate">
                              {person.prefixText ? `${person.prefixText} ` : ""}
                              <span className="font-medium text-[var(--color-ink-2)]">
                                {person.highlightText}
                              </span>
                            </p>
                          </div>
                        </div>

                        <span
                          className={`hm-app-badge shrink-0 ${
                            person.statusTone === "emerald"
                              ? "hm-app-badge--success"
                              : person.statusTone === "amber"
                              ? "hm-app-badge--warning"
                              : person.statusTone === "rose"
                              ? "hm-app-badge--error"
                              : "hm-app-badge--neutral"
                          }`}
                        >
                          {person.statusLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Middle (4 cols): Semi-Circle Progress Gauge */}
          {gauge && (
            <div className="lg:col-span-4 hm-app-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--color-ink)] tracking-tight font-[var(--font-display)]">
                  {gauge.title}
                </h2>
                <span className="text-[11px] font-medium text-[var(--color-muted)]">
                  {gauge.detailText}
                </span>
              </div>

              <div className="relative flex flex-col items-center justify-center my-1.5">
                <svg
                  viewBox="0 0 200 108"
                  className="w-full max-w-[185px] overflow-visible"
                  aria-label={`${clampedPct}% ${gauge.centerLabel}`}
                >
                  <defs>
                    <pattern
                      id={`fernly-hatch-${gaugePatternId}`}
                      width="6"
                      height="6"
                      patternTransform="rotate(45 0 0)"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect width="6" height="6" fill="var(--color-hatched-bg)" />
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="6"
                        stroke="var(--color-hatched-line)"
                        strokeWidth="2.2"
                      />
                    </pattern>
                  </defs>

                  <path
                    d="M 22 100 A 78 78 0 0 1 178 100"
                    fill="none"
                    stroke={`url(#fernly-hatch-${gaugePatternId})`}
                    strokeWidth="22"
                    strokeLinecap="butt"
                  />

                  {filledArcLen > 0 && (
                    <path
                      d="M 22 100 A 78 78 0 0 1 178 100"
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth="22"
                      strokeLinecap="butt"
                      strokeDasharray={`${filledArcLen} ${semiCircumference}`}
                    />
                  )}

                  {primarySegmentLen > 0 && (
                    <path
                      d="M 22 100 A 78 78 0 0 1 178 100"
                      fill="none"
                      stroke="var(--color-accent-mid)"
                      strokeWidth="22"
                      strokeLinecap="butt"
                      strokeDasharray={`${primarySegmentLen} ${semiCircumference}`}
                    />
                  )}
                </svg>

                <div className="-mt-9 text-center">
                  <div className="hm-app-num text-2xl sm:text-[26px] font-semibold text-[var(--color-ink)] tracking-tight leading-none">
                    {clampedPct}%
                  </div>
                  <p className="text-[11px] font-medium text-[var(--color-muted)] mt-1">
                    {gauge.centerLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-1.5 text-[11px] font-medium text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[var(--color-accent-mid)]" />
                  {gauge.legends[0]}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[var(--color-accent)]" />
                  {gauge.legends[1]}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full hm-app-hatch-track" />
                  {gauge.legends[2]}
                </span>
              </div>
            </div>
          )}

          {/* Right (3 cols): Dark Wavy-Contour Quick Action Card */}
          {!inlineDarkClockInRow2 && darkClockCard}
        </div>
      )}
    </div>
  );
}
