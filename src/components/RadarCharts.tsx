'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { gsap, prefersReducedMotion } from '@/lib/gsap';
import type {
  ConvictionTier,
  PipelineStatus,
  RankedStartupDossier,
  SourcingMandate,
} from '@/lib/radar/types';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const CHANNEL_META: Record<string, { label: string; color: string }> = {
  github: { label: 'GitHub Velocity', color: '#2EC4B6' },
  'live-web': { label: 'Live Web Harvest', color: '#E07A5F' },
  'stealth-departure': { label: 'Stealth Departure', color: '#D4A373' },
  'hiring-spike': { label: 'Hiring Spike', color: '#9B8AFB' },
  'csv-import': { label: 'CSV Import', color: '#7AA2F7' },
};

function tierColor(tier: ConvictionTier): string {
  if (tier === 'TIER_1_MEET_NOW') return '#E07A5F';
  if (tier === 'TIER_2_WATCHLIST') return '#D4A373';
  return '#E63946';
}

function tierLabel(tier: ConvictionTier): string {
  if (tier === 'TIER_1_MEET_NOW') return 'Tier 1 · Meet Now';
  if (tier === 'TIER_2_WATCHLIST') return 'Tier 2 · Watchlist';
  return 'Filtered Anti-Thesis';
}

/* -------------------------------------------------------------------------- */
/* Chart 1: ThesisVelocityMatrixChart (Interactive 4-Quadrant Bubble Scatter) */
/* -------------------------------------------------------------------------- */

interface ThesisVelocityMatrixChartProps {
  dossiers: RankedStartupDossier[];
  mandate: SourcingMandate;
  selectedId?: string | null;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
}

export function ThesisVelocityMatrixChart({
  dossiers,
  mandate,
  selectedId,
  onSelectDossier,
}: ThesisVelocityMatrixChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const width = 640;
  const height = 370;
  const pad = { top: 28, right: 26, bottom: 44, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const velThreshold = Math.min(95, Math.max(20, mandate.minVelocityScore || 62));
  const fitThreshold = Math.min(95, Math.max(20, mandate.minThesisFitScore || 68));

  const xScale = (val: number) => pad.left + (Math.max(0, Math.min(100, val)) / 100) * plotW;
  const yScale = (val: number) =>
    pad.top + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;

  const splitX = xScale(velThreshold);
  const splitY = yScale(fitThreshold);

  const hoveredDossier = useMemo(
    () => dossiers.find((d) => d.id === hoveredId) ?? null,
    [dossiers, hoveredId]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const nodes = el.querySelectorAll('[data-matrix-node]');
      if (!nodes.length) return;
      gsap.fromTo(
        nodes,
        { opacity: 0, scale: 0.45, transformOrigin: 'center center' },
        {
          opacity: 1,
          scale: 1,
          duration: 0.55,
          stagger: 0.045,
          ease: 'back.out(1.4)',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [dossiers]);

  return (
    <div ref={containerRef} className="espresso-card rounded-2xl p-4 sm:p-5 relative overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#E07A5F] shadow-[0_0_8px_#E07A5F]" />
            <h3 className="font-display text-sm sm:text-base font-semibold text-[#F5EFE6] tracking-tight">
              Thesis Fit × Momentum Velocity Matrix
            </h3>
          </div>
          <p className="text-xs text-[#857A6D] mt-0.5">
            Click any startup node to inspect cited signals, hype audit &amp; warm-intro note
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#B8ADA0]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E07A5F]" />
            Tier 1 Meet Now
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6]" />
            Pre-Consensus Stealth
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D4A373]" />
            Watchlist
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E63946]" />
            Hype / Anti-Thesis
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Thesis Fit versus Momentum Velocity 4-quadrant bubble scatter plot"
        >
          <defs>
            <filter id="copperGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="quadTopRight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E07A5F" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#E07A5F" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="quadTopLeft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2EC4B6" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#2EC4B6" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="quadBottomRight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E63946" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#E63946" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Plot frame */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            rx={10}
            fill="#120F0D"
            stroke="#2A241E"
            strokeWidth={1}
          />

          {/* 4 Quadrant Subtle Fills */}
          {/* Top-Left: Pre-Consensus Gems */}
          <rect
            x={pad.left}
            y={pad.top}
            width={Math.max(0, splitX - pad.left)}
            height={Math.max(0, splitY - pad.top)}
            fill="url(#quadTopLeft)"
          />
          {/* Top-Right: Breakout Meet Now */}
          <rect
            x={splitX}
            y={pad.top}
            width={Math.max(0, pad.left + plotW - splitX)}
            height={Math.max(0, splitY - pad.top)}
            fill="url(#quadTopRight)"
          />
          {/* Bottom-Right: Crowded Hype Traps */}
          <rect
            x={splitX}
            y={splitY}
            width={Math.max(0, pad.left + plotW - splitX)}
            height={Math.max(0, pad.top + plotH - splitY)}
            fill="url(#quadBottomRight)"
          />

          {/* Subtle Grid Lines */}
          {[20, 40, 60, 80].map((tick) => (
            <g key={tick}>
              <line
                x1={xScale(tick)}
                y1={pad.top}
                x2={xScale(tick)}
                y2={pad.top + plotH}
                stroke="#231E19"
                strokeWidth={1}
                strokeDasharray="2 4"
              />
              <line
                x1={pad.left}
                y1={yScale(tick)}
                x2={pad.left + plotW}
                y2={yScale(tick)}
                stroke="#231E19"
                strokeWidth={1}
                strokeDasharray="2 4"
              />
            </g>
          ))}

          {/* Dynamic Mandate Threshold Crosshairs */}
          <line
            x1={splitX}
            y1={pad.top}
            x2={splitX}
            y2={pad.top + plotH}
            stroke="#D4A373"
            strokeOpacity={0.5}
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />
          <line
            x1={pad.left}
            y1={splitY}
            x2={pad.left + plotW}
            y2={splitY}
            stroke="#D4A373"
            strokeOpacity={0.5}
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />

          {/* Threshold Readout Pills */}
          <text
            x={splitX + 4}
            y={pad.top + plotH - 6}
            fill="#D4A373"
            fontSize="9.5"
            fontFamily="var(--font-jetbrains-mono), monospace"
            opacity={0.85}
          >
            VEL ≥ {velThreshold}
          </text>
          <text
            x={pad.left + 6}
            y={splitY - 5}
            fill="#D4A373"
            fontSize="9.5"
            fontFamily="var(--font-jetbrains-mono), monospace"
            opacity={0.85}
          >
            FIT ≥ {fitThreshold}
          </text>

          {/* 4 Quadrant Labels */}
          <text
            x={pad.left + 10}
            y={pad.top + 17}
            fill="#2EC4B6"
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="0.06em"
            opacity={0.9}
          >
            PRE-CONSENSUS GEMS
          </text>
          <text
            x={pad.left + plotW - 10}
            y={pad.top + 17}
            textAnchor="end"
            fill="#E07A5F"
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="0.06em"
            opacity={0.95}
          >
            BREAKOUT MEET NOW
          </text>
          <text
            x={pad.left + 10}
            y={pad.top + plotH - 10}
            fill="#857A6D"
            fontSize="10"
            fontWeight="600"
            letterSpacing="0.06em"
          >
            EARLY WATCHLIST
          </text>
          <text
            x={pad.left + plotW - 10}
            y={pad.top + plotH - 10}
            textAnchor="end"
            fill="#E63946"
            fontSize="10"
            fontWeight="600"
            letterSpacing="0.06em"
            opacity={0.9}
          >
            CROWDED HYPE TRAPS
          </text>

          {/* Axis Ticks & Labels */}
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={`axis-${v}`}>
              <text
                x={xScale(v)}
                y={height - 22}
                textAnchor="middle"
                fill="#857A6D"
                fontSize="10"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {v}
              </text>
              <text
                x={pad.left - 10}
                y={yScale(v) + 3}
                textAnchor="end"
                fill="#857A6D"
                fontSize="10"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {v}
              </text>
            </g>
          ))}

          <text
            x={pad.left + plotW / 2}
            y={height - 5}
            textAnchor="middle"
            fill="#B8ADA0"
            fontSize="11"
            fontWeight="500"
          >
            Momentum Velocity Score (0 – 100) →
          </text>
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fill="#B8ADA0"
            fontSize="11"
            fontWeight="500"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          >
            Thesis Fit Score (0 – 100)
          </text>

          {/* Startup Nodes */}
          {dossiers.map((d) => {
            const cx = xScale(d.momentumVelocityScore);
            const cy = yScale(d.thesisFitScore);
            const r = 7 + (Math.max(20, d.compositeConvictionScore) / 100) * 7.5;
            const isSelected = selectedId === d.id;
            const isHovered = hoveredId === d.id;
            const isPreConsensus =
              d.convictionTier !== 'FILTERED_ANTI_THESIS' &&
              d.timingWindow === 'PRE_CONSENSUS_STEALTH';
            const fill =
              d.convictionTier === 'FILTERED_ANTI_THESIS'
                ? '#E63946'
                : d.convictionTier === 'TIER_1_MEET_NOW'
                  ? '#E07A5F'
                  : isPreConsensus
                    ? '#2EC4B6'
                    : '#D4A373';
            const labelRight = cx < pad.left + plotW * 0.72;

            return (
              <g
                key={d.id}
                data-matrix-node
                className="cursor-pointer focus:outline-none"
                tabIndex={0}
                role="button"
                aria-label={`${d.candidate.companyName}: Fit ${d.thesisFitScore}, Velocity ${d.momentumVelocityScore}`}
                onClick={() => onSelectDossier(d)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDossier(d);
                  }
                }}
                onMouseEnter={() => setHoveredId(d.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === d.id ? null : prev))}
              >
                {/* Outer Stealth / Selection Halo */}
                {(isSelected || isHovered || isPreConsensus) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + (isSelected || isHovered ? 6 : 4)}
                    fill="none"
                    stroke={isSelected ? '#F5EFE6' : isPreConsensus ? '#2EC4B6' : fill}
                    strokeWidth={isSelected ? 2 : 1.3}
                    strokeOpacity={isSelected ? 0.95 : 0.55}
                    strokeDasharray={isPreConsensus && !isSelected ? '3 2' : undefined}
                  />
                )}

                {/* Main Glowing Bubble */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={fill}
                  fillOpacity={isHovered || isSelected ? 0.96 : 0.82}
                  stroke="#0E0C0A"
                  strokeWidth={1.8}
                  filter={
                    d.convictionTier === 'TIER_1_MEET_NOW' || isHovered ? 'url(#copperGlow)' : undefined
                  }
                />

                {/* Score inside larger bubbles */}
                <text
                  x={cx}
                  y={cy + 3.2}
                  textAnchor="middle"
                  fill="#0E0C0A"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {Math.round(d.compositeConvictionScore)}
                </text>

                {/* Company Label */}
                <text
                  x={labelRight ? cx + r + 6 : cx - r - 6}
                  y={cy + 3.5}
                  textAnchor={labelRight ? 'start' : 'end'}
                  fill={isHovered || isSelected ? '#F5EFE6' : '#B8ADA0'}
                  fontSize="10.5"
                  fontWeight={isHovered || isSelected ? '600' : '500'}
                >
                  {d.candidate.companyName.length > 20
                    ? `${d.candidate.companyName.slice(0, 19)}…`
                    : d.candidate.companyName}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Hover Inspection Footer */}
      <div className="mt-2 pt-2.5 border-t border-[#2A241E] flex flex-wrap items-center justify-between gap-2 text-xs min-h-[30px]">
        {hoveredDossier ? (
          <>
            <div className="flex items-center gap-2 text-[#F5EFE6]">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: tierColor(hoveredDossier.convictionTier) }}
              />
              <span className="font-semibold">{hoveredDossier.candidate.companyName}</span>
              <span className="text-[#857A6D]">·</span>
              <span className="text-[#B8ADA0]">{tierLabel(hoveredDossier.convictionTier)}</span>
              {hoveredDossier.hypeTrapFlags.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#E63946]/15 text-[#E63946] font-mono text-[10px]">
                  {hoveredDossier.hypeTrapFlags.length} Hype Flag
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-[#B8ADA0]">
              <span>
                FIT <strong className="text-[#F5EFE6]">{hoveredDossier.thesisFitScore}</strong>
              </span>
              <span>
                VEL <strong className="text-[#2EC4B6]">{hoveredDossier.momentumVelocityScore}</strong>
              </span>
              <span>
                SCORE <strong className="text-[#E07A5F]">{hoveredDossier.compositeConvictionScore}</strong>
              </span>
            </div>
          </>
        ) : (
          <span className="text-[#857A6D]">
            Hover a startup bubble for instant score telemetry · Dashed lines reflect your active Mandate thresholds
          </span>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Chart 2: SourceMixDonutChart (Animated SVG Donut)                          */
/* -------------------------------------------------------------------------- */

interface SourceMixDonutChartProps {
  sourceMix: Array<{ channel: string; count: number }>;
  totalScanned: number;
}

export function SourceMixDonutChart({ sourceMix, totalScanned }: SourceMixDonutChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const normalized = useMemo(() => {
    const items = sourceMix.filter((item) => item.count > 0);
    const total = items.reduce((acc, item) => acc + item.count, 0) || totalScanned || 1;
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return {
      total,
      radius,
      circumference,
      segments: items.map((item) => {
        const fraction = item.count / total;
        const length = fraction * circumference;
        const offset = cumulative;
        cumulative += length;
        const meta = CHANNEL_META[item.channel] ?? {
          label: item.channel,
          color: '#D4A373',
        };
        return {
          ...item,
          label: meta.label,
          color: meta.color,
          pct: Math.round(fraction * 100),
          dashArray: `${Math.max(0, length - 2)} ${circumference}`,
          dashOffset: -offset,
        };
      }),
    };
  }, [sourceMix, totalScanned]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const arcs = el.querySelectorAll('[data-donut-arc]');
      if (!arcs.length) return;
      gsap.fromTo(
        arcs,
        { opacity: 0, strokeWidth: 2 },
        {
          opacity: 1,
          strokeWidth: 13,
          duration: 0.65,
          stagger: 0.07,
          ease: 'power2.out',
          clearProps: 'transform,opacity,strokeWidth',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [normalized]);

  return (
    <div ref={containerRef} className="espresso-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">Signal Source Mix</h3>
        <span className="text-[11px] font-mono text-[#857A6D]">LIVE CHANNELS</span>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative shrink-0 w-[118px] h-[118px]">
          <svg viewBox="0 0 116 116" className="w-full h-full -rotate-90">
            <circle
              cx="58"
              cy="58"
              r={normalized.radius}
              fill="none"
              stroke="#241F1A"
              strokeWidth="13"
            />
            {normalized.segments.map((seg) => (
              <circle
                key={seg.channel}
                data-donut-arc
                cx="58"
                cy="58"
                r={normalized.radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="13"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="font-mono text-xl font-bold text-[#F5EFE6] tabular-nums leading-none">
              {totalScanned}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[#857A6D] mt-1">
              Scanned
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2 min-w-0">
          {normalized.segments.length === 0 ? (
            <p className="text-xs text-[#857A6D]">No channels harvested yet.</p>
          ) : (
            normalized.segments.map((seg) => (
              <div key={seg.channel} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-[#B8ADA0] truncate">{seg.label}</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
                  <span className="text-[#F5EFE6] font-semibold">{seg.count}</span>
                  <span className="text-[#857A6D] text-[10px]">({seg.pct}%)</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Chart 3: ConvictionFunnelChart (Animated Horizontal Funnel Bars)           */
/* -------------------------------------------------------------------------- */

interface ConvictionFunnelChartProps {
  totalScanned: number;
  dossiers: RankedStartupDossier[];
  pipelineStatuses: Record<string, PipelineStatus>;
}

export function ConvictionFunnelChart({
  totalScanned,
  dossiers,
  pipelineStatuses,
}: ConvictionFunnelChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const stages = useMemo(() => {
    const scanned = Math.max(totalScanned, dossiers.length);
    const thesisMatched = dossiers.filter((d) => d.antiThesisHits.length === 0).length;
    const skepticSurvived = dossiers.filter(
      (d) => d.convictionTier !== 'FILTERED_ANTI_THESIS'
    ).length;
    const tier1 = dossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW').length;
    const partnerCrm = dossiers.filter((d) => {
      const st = pipelineStatuses[d.id] ?? d.pipelineStatus;
      return st === 'PARTNER_MEETING' || st === 'SENT_TO_IC';
    }).length;

    const base = Math.max(1, scanned);
    return [
      { label: 'Scanned Universe', count: scanned, pct: 100, color: '#B8ADA0' },
      {
        label: 'Thesis Matched',
        count: thesisMatched,
        pct: Math.round((thesisMatched / base) * 100),
        color: '#D4A373',
      },
      {
        label: 'Skeptic Hype-Filtered',
        count: skepticSurvived,
        pct: Math.round((skepticSurvived / base) * 100),
        color: '#2EC4B6',
      },
      {
        label: 'Tier-1 Meet Now',
        count: tier1,
        pct: Math.round((tier1 / base) * 100),
        color: '#E07A5F',
      },
      {
        label: 'Partner Meeting CRM',
        count: partnerCrm,
        pct: Math.round((partnerCrm / base) * 100),
        color: '#F5EFE6',
      },
    ];
  }, [totalScanned, dossiers, pipelineStatuses]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const bars = el.querySelectorAll('[data-funnel-bar]');
      if (!bars.length) return;
      gsap.fromTo(
        bars,
        { scaleX: 0, opacity: 0.4, transformOrigin: 'left center' },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.6,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [stages]);

  return (
    <div ref={containerRef} className="espresso-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
          Sourcing Conviction Funnel
        </h3>
        <span className="text-[11px] font-mono text-[#857A6D]">CONVERSION</span>
      </div>

      <div className="space-y-2.5">
        {stages.map((stage) => (
          <div key={stage.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#B8ADA0]">{stage.label}</span>
              <span className="font-mono tabular-nums text-[#F5EFE6]">
                {stage.count}{' '}
                <span className="text-[#857A6D] text-[10px]">({stage.pct}%)</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#241F1A] overflow-hidden">
              <div
                data-funnel-bar
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(stage.count > 0 ? 6 : 0, stage.pct)}%`,
                  backgroundColor: stage.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Chart 4: MomentumSparkline (Crisp 6-Month Velocity SVG Sparkline)          */
/* -------------------------------------------------------------------------- */

interface MomentumSparklineProps {
  values: number[];
  tier?: ConvictionTier;
  width?: number;
  height?: number;
  showDelta?: boolean;
}

export function MomentumSparkline({
  values,
  tier = 'TIER_1_MEET_NOW',
  width = 88,
  height = 28,
  showDelta = true,
}: MomentumSparklineProps) {
  const safeValues = values && values.length >= 2 ? values : [40, 44, 48, 52, 56, 60];
  const min = Math.min(...safeValues, 0);
  const max = Math.max(...safeValues, 100);
  const span = Math.max(1, max - min);
  const padX = 3;
  const padY = 4;

  const points = safeValues.map((v, i) => {
    const x = padX + (i / (safeValues.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (v - min) / span) * (height - padY * 2);
    return { x, y, v };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - 1} L ${points[0].x.toFixed(1)} ${height - 1} Z`;

  const delta = Math.round(safeValues[safeValues.length - 1] - safeValues[0]);
  const stroke =
    tier === 'FILTERED_ANTI_THESIS'
      ? '#E63946'
      : delta >= 15
        ? '#2EC4B6'
        : tier === 'TIER_1_MEET_NOW'
          ? '#E07A5F'
          : '#D4A373';

  const uniqueId = useId();
  const gradId = `spark-${uniqueId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div className="inline-flex items-center gap-2">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible shrink-0"
        aria-label={`6-month velocity trend ${delta >= 0 ? '+' : ''}${delta} pts`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r={2.4}
          fill={stroke}
        />
      </svg>
      {showDelta && (
        <span
          className="text-[11px] font-mono tabular-nums font-medium"
          style={{ color: stroke }}
        >
          {delta >= 0 ? `+${delta}` : delta}
        </span>
      )}
    </div>
  );
}
