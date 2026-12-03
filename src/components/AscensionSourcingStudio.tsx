'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileWarning,
  GitBranch,
  Layers,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { openEvidenceInspector } from '@/components/platform/AscensionPlatformDock';
import type { EntityNode, UxLayer } from '@/lib/platform/types';
import type {
  DiscoveryPrecisionMetrics,
  MeridianFeedbackStatus,
  MeridianFeedbackToRadar,
  ThesisRadarMeridianHandoffPacket,
} from '@/lib/radar/handoff';
import type {
  EvaluatedOpportunity,
  ManualScoreOverride,
  MarketMapAndLanesResult,
  OpportunityWeights,
  PortfolioCompanyRecord,
  WeightProfilePreset,
  WeightSensitivityRow,
} from '@/lib/radar/opportunityEngine';

const DEFAULT_WEIGHT_PROFILES: WeightProfilePreset[] = [
  {
    id: 'balanced',
    label: 'Balanced Institutional',
    description: 'Balanced weighting across thesis fit, founder depth, technical shipping, and commercial pull.',
    weights: { founderStrength: 0.28, thesisAlignment: 0.30, technicalDepth: 0.22, commercialMomentum: 0.20 },
  },
  {
    id: 'founder_first',
    label: 'Pre-Seed Founder-First',
    description: 'Heavily weights technical/operator pedigree and architecture depth for stealth pre-traction teams.',
    weights: { founderStrength: 0.48, thesisAlignment: 0.22, technicalDepth: 0.22, commercialMomentum: 0.08 },
  },
  {
    id: 'traction_first',
    label: 'Commercial Traction-First',
    description: 'Prioritizes verified enterprise pilots, ARR/GMV velocity, and NRR over early stealth signals.',
    weights: { founderStrength: 0.16, thesisAlignment: 0.22, technicalDepth: 0.14, commercialMomentum: 0.48 },
  },
  {
    id: 'thesis_strict',
    label: 'Strict Mandate Discipline',
    description: 'Enforces tight sector/business-model/stage mandate alignment.',
    weights: { founderStrength: 0.16, thesisAlignment: 0.52, technicalDepth: 0.16, commercialMomentum: 0.16 },
  },
];
import type {
  MultiSourceHarvestReport,
  SourceAdapterKey,
  SourceHealthTelemetry,
} from '@/lib/radar/sourceAdapters';
import type {
  CompiledThesisRuleset,
  ThesisCritiqueReport,
  ThesisVersionDiff,
  ThesisVersionRecord,
} from '@/lib/radar/thesisStudio';
import type {
  RankedStartupDossier,
  SourcingMandate,
  StartupCandidateInput,
} from '@/lib/radar/types';

type StudioTab = 'thesis' | 'sources' | 'compare' | 'market_portfolio' | 'handoff';

interface AscensionSourcingStudioProps {
  mandate: SourcingMandate;
  dossiers: RankedStartupDossier[];
  candidates: StartupCandidateInput[];
  uxLayer: UxLayer;
  onAddCandidatesToWorkspace: (newCandidates: StartupCandidateInput[]) => void;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
  onShowToast: (text: string, tone?: 'ok' | 'err') => void;
}

const CONTRADICTORY_SAMPLE_THESIS =
  'Pre-Seed only US startups building world-class visionary disruptive B2B SaaS AI platforms with minimum $10M ARR. Exclude B2B SaaS and exclude AI startups.';

const SAMPLE_PORTFOLIO_CSV = `companyName,sector,subSector,geography,stage,description,keywords
NovaVoice Collections,Vertical Voice AI,Insurance Voice Runtime,India & US,Seed,Multilingual enterprise voice agent runtime for Indian insurance claims and banking collections,voice agent;insurance;claims;telephony;sip
ShieldKube Security,Cybersecurity,Cloud Workload Protection,US,Series A,Zero-trust runtime firewall for enterprise Kubernetes clusters,kubernetes;security;soc2;cloud`;

function triggerJsonDownload(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

type QuadrantKey = 'stealth_alpha' | 'tier1_meet' | 'hype_trap' | 'watchlist_pass';

const QUADRANT_META: Record<
  QuadrantKey,
  {
    title: string;
    shortTitle: string;
    subtitle: string;
    color: string;
    filterId: string;
    pillClass: string;
  }
> = {
  stealth_alpha: {
    title: 'STEALTH ALPHA',
    shortTitle: 'Stealth Alpha',
    subtitle: 'High Quality, Sparse Data',
    color: '#17694A',
    filterId: 'quad-glow-teal',
    pillClass: 'bg-[#17694A]/15 border-[#17694A]/45 text-[#17694A]',
  },
  tier1_meet: {
    title: 'TIER-1 MEET NOW',
    shortTitle: 'Tier-1 Meet Now',
    subtitle: 'Verified Conviction',
    color: '#D93A0F',
    filterId: 'quad-glow-copper',
    pillClass: 'bg-[#D93A0F]/15 border-[#D93A0F]/45 text-[#D93A0F]',
  },
  hype_trap: {
    title: 'HYPE / NOISE TRAP',
    shortTitle: 'Hype / Noise Trap',
    subtitle: 'High Exposure, Low Quality',
    color: '#E07A7A',
    filterId: 'quad-glow-rose',
    pillClass: 'bg-[#B3122A]/15 border-[#B3122A]/40 text-[#B3122A]',
  },
  watchlist_pass: {
    title: 'WATCHLIST / PASS',
    shortTitle: 'Watchlist / Pass',
    subtitle: 'Unproven / Early',
    color: '#626A66',
    filterId: 'quad-glow-muted',
    pillClass: 'bg-[#DFE6E2] border-[#A5B9AF] text-[#3F4542]',
  },
};

function classifyOpportunityQuadrant(op: EvaluatedOpportunity): QuadrantKey {
  const highQuality = op.opportunityQuality >= 65;
  const highConfidence = op.researchConfidence >= 60;
  if (!highConfidence && highQuality) return 'stealth_alpha';
  if (highConfidence && highQuality) return 'tier1_meet';
  if (highConfidence && !highQuality) return 'hype_trap';
  return 'watchlist_pass';
}

function formatChartLabel(companyName: string): string {
  if (companyName.length <= 24) return companyName;
  if (companyName.includes('(Stealth)')) {
    const base = companyName.replace('(Stealth)', '').trim();
    const trimmed = base.length > 14 ? `${base.slice(0, 14).trim()}…` : base;
    return `${trimmed} (Stealth)`;
  }
  return `${companyName.slice(0, 22).trim()}…`;
}

interface BoxRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: BoxRect, b: BoxRect, pad = 3): boolean {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  );
}

interface OpportunityQuadrantChartProps {
  opportunities: EvaluatedOpportunity[];
  selectedIds: string[];
  onToggleSelect: (startupId: string) => void;
  onSelectFeatured?: () => void;
  isLoading?: boolean;
}

function OpportunityQuadrantChart({
  opportunities,
  selectedIds,
  onToggleSelect,
  onSelectFeatured,
  isLoading = false,
}: OpportunityQuadrantChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const SVG_W = 860;
  const SVG_H = 440;
  const PAD_LEFT = 64;
  const PAD_RIGHT = 28;
  const PAD_TOP = 26;
  const PAD_BOTTOM = 54;
  const PLOT_W = SVG_W - PAD_LEFT - PAD_RIGHT;
  const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;

  const toX = (conf: number) =>
    PAD_LEFT + (Math.max(0, Math.min(100, conf)) / 100) * PLOT_W;
  const toY = (qual: number) =>
    PAD_TOP + ((100 - Math.max(0, Math.min(100, qual))) / 100) * PLOT_H;

  const splitX = toX(60);
  const splitY = toY(65);

  const quadrantCounts = useMemo(() => {
    const counts: Record<QuadrantKey, number> = {
      stealth_alpha: 0,
      tier1_meet: 0,
      hype_trap: 0,
      watchlist_pass: 0,
    };
    for (const op of opportunities) {
      counts[classifyOpportunityQuadrant(op)] += 1;
    }
    return counts;
  }, [opportunities]);

  const plottedPoints = useMemo(() => {
    const sorted = [...opportunities].sort((a, b) => {
      if (b.opportunityQuality !== a.opportunityQuality) {
        return b.opportunityQuality - a.opportunityQuality;
      }
      if (b.researchConfidence !== a.researchConfidence) {
        return b.researchConfidence - a.researchConfidence;
      }
      return a.startupId.localeCompare(b.startupId);
    });

    const placedDots: Array<{ x: number; y: number }> = [];
    const dotCandidates: Array<[number, number]> = [
      [0, 0],
      [-15, 7],
      [15, 7],
      [0, 16],
      [-15, -10],
      [15, -10],
      [-23, 0],
      [23, 0],
      [0, -18],
      [-19, 17],
      [19, 17],
      [-26, 14],
    ];

    const dotLayout = sorted.map((op) => {
      const rawX = toX(op.researchConfidence);
      const rawY = toY(op.opportunityQuality);
      let px = rawX;
      let py = rawY;
      for (const [dx, dy] of dotCandidates) {
        const cx = Math.max(PAD_LEFT + 12, Math.min(PAD_LEFT + PLOT_W - 12, rawX + dx));
        const cy = Math.max(PAD_TOP + 12, Math.min(PAD_TOP + PLOT_H - 12, rawY + dy));
        const collides = placedDots.some((d) => Math.hypot(d.x - cx, d.y - cy) < 16);
        if (!collides) {
          px = cx;
          py = cy;
          break;
        }
      }
      placedDots.push({ x: px, y: py });
      return {
        op,
        quadrant: classifyOpportunityQuadrant(op),
        rawX,
        rawY,
        px,
        py,
        label: formatChartLabel(op.companyName),
      };
    });

    // Reserve the 4 quadrant title boxes so startup labels never obscure quadrant headers
    const placedBoxes: BoxRect[] = [
      { x1: PAD_LEFT + 8, y1: PAD_TOP + 6, x2: PAD_LEFT + 225, y2: PAD_TOP + 46 },
      { x1: splitX + 8, y1: PAD_TOP + 6, x2: splitX + 195, y2: PAD_TOP + 46 },
      { x1: splitX + 8, y1: splitY + 8, x2: splitX + 195, y2: splitY + 48 },
      { x1: PAD_LEFT + 8, y1: PAD_TOP + PLOT_H - 46, x2: PAD_LEFT + 185, y2: PAD_TOP + PLOT_H - 6 },
    ];

    // Also reserve small circular zones around every placed dot
    for (const d of placedDots) {
      placedBoxes.push({ x1: d.x - 9, y1: d.y - 9, x2: d.x + 9, y2: d.y + 9 });
    }

    return dotLayout.map((item) => {
      const pillW = Math.max(66, Math.round(item.label.length * 6.05 + 16));
      const pillH = 19;
      const preferLeft = item.px > PAD_LEFT + PLOT_W - 175;

      const labelOffsets: Array<{ dx: number; dy: number; align: 'left' | 'right' | 'center' }> = preferLeft
        ? [
            { dx: -13, dy: 0, align: 'right' },
            { dx: -13, dy: -21, align: 'right' },
            { dx: -13, dy: 21, align: 'right' },
            { dx: 0, dy: -22, align: 'center' },
            { dx: 0, dy: 22, align: 'center' },
            { dx: -13, dy: 42, align: 'right' },
            { dx: -13, dy: -42, align: 'right' },
            { dx: 13, dy: 0, align: 'left' },
          ]
        : [
            { dx: 13, dy: 0, align: 'left' },
            { dx: 0, dy: -22, align: 'center' },
            { dx: 0, dy: 22, align: 'center' },
            { dx: -13, dy: 0, align: 'right' },
            { dx: 13, dy: -22, align: 'left' },
            { dx: 13, dy: 22, align: 'left' },
            { dx: -13, dy: -22, align: 'right' },
            { dx: -13, dy: 22, align: 'right' },
            { dx: 13, dy: 42, align: 'left' },
          ];

      let chosenBox: BoxRect | null = null;
      for (const cand of labelOffsets) {
        const bx1 =
          cand.align === 'left'
            ? item.px + cand.dx
            : cand.align === 'right'
              ? item.px + cand.dx - pillW
              : item.px + cand.dx - pillW / 2;
        const by1 = item.py + cand.dy - pillH / 2;
        const box: BoxRect = { x1: bx1, y1: by1, x2: bx1 + pillW, y2: by1 + pillH };
        const inBounds =
          box.x1 >= PAD_LEFT + 4 &&
          box.x2 <= PAD_LEFT + PLOT_W - 4 &&
          box.y1 >= PAD_TOP + 4 &&
          box.y2 <= PAD_TOP + PLOT_H - 4;
        if (!inBounds) continue;
        const hitsOther = placedBoxes.some((b) => boxesOverlap(box, b, 3));
        if (!hitsOther) {
          chosenBox = box;
          break;
        }
      }

      if (!chosenBox) {
        const fallbackX = preferLeft
          ? Math.max(PAD_LEFT + 6, item.px - 13 - pillW)
          : Math.min(PAD_LEFT + PLOT_W - 6 - pillW, item.px + 13);
        const fallbackY = Math.max(
          PAD_TOP + 6,
          Math.min(PAD_TOP + PLOT_H - 6 - pillH, item.py - pillH / 2)
        );
        chosenBox = {
          x1: fallbackX,
          y1: fallbackY,
          x2: fallbackX + pillW,
          y2: fallbackY + pillH,
        };
      }

      placedBoxes.push(chosenBox);
      const cx = (chosenBox.x1 + chosenBox.x2) / 2;
      const cy = (chosenBox.y1 + chosenBox.y2) / 2;
      const needsLeader = Math.hypot(cx - item.px, cy - item.py) > pillW / 2 + 16;

      return {
        ...item,
        labelBox: chosenBox,
        pillW,
        pillH,
        needsLeader,
      };
    });
  }, [opportunities, PAD_LEFT, PAD_TOP, PLOT_H, PLOT_W, splitX, splitY]);

  const inspectedOp = useMemo(() => {
    if (hoveredId) {
      return opportunities.find((o) => o.startupId === hoveredId) ?? null;
    }
    return null;
  }, [hoveredId, opportunities]);

  const xTicks = [0, 20, 40, 60, 80, 100];
  const yTicks = [0, 20, 40, 65, 80, 100];

  return (
    <div
      onMouseLeave={() => setHoveredId(null)}
      className="rounded-2xl bg-[#FBFAF6] border border-[#C6D4CD] p-4 sm:p-5 space-y-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
    >
      {/* Header & Live Quadrant Telemetry Badges */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-[#14171A] tracking-tight">
              2×2 Conviction Matrix — Opportunity Quality vs. Research Confidence
            </h2>
            {isLoading && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#17694A]">
                <Loader2 className="h-3 w-3 animate-spin" /> Syncing
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#626A66] mt-0.5">
            Decouples fundamental quality from public telemetry depth so stealth technical founders shine in Top-Left instead of being penalized. Click any glowing startup dot to toggle it in the Side-by-Side Comparison cards below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {(['stealth_alpha', 'tier1_meet', 'hype_trap', 'watchlist_pass'] as QuadrantKey[]).map(
            (qk) => {
              const meta = QUADRANT_META[qk];
              return (
                <span
                  key={qk}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold ${meta.pillClass}`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  {meta.shortTitle}: {quadrantCounts[qk]}
                </span>
              );
            }
          )}
          {onSelectFeatured && (
            <button
              type="button"
              onClick={onSelectFeatured}
              className="px-2.5 py-1 rounded-full bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] font-mono text-[10px] text-[#8A5A12] transition"
            >
              Reset Top + Stealth
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG 2x2 Quadrant Scatter Plot */}
      <div className="rounded-xl bg-[#E4EAE7] border border-[#D7E1DC] p-2 sm:p-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full min-w-[620px] h-auto select-none"
          role="img"
          aria-label="Interactive 2 by 2 quadrant scatter plot comparing Opportunity Quality versus Research Confidence"
        >
          <defs>
            <linearGradient id="quad-stealth-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#17694A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#17694A" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="quad-tier1-grad" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#D93A0F" stopOpacity="0.19" />
              <stop offset="100%" stopColor="#D93A0F" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="quad-hype-grad" x1="100%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#B3122A" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#8A5A12" stopOpacity="0.025" />
            </linearGradient>
            <linearGradient id="quad-watch-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#626A66" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#626A66" stopOpacity="0.015" />
            </linearGradient>

            <filter id="quad-glow-teal" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="quad-glow-copper" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="quad-glow-rose" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="quad-glow-muted" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 4 Shaded Quadrants */}
          {/* Top-Left: STEALTH ALPHA (C < 60, Q >= 65) */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={splitX - PAD_LEFT}
            height={splitY - PAD_TOP}
            fill="url(#quad-stealth-grad)"
          />
          {/* Top-Right: TIER-1 MEET NOW (C >= 60, Q >= 65) */}
          <rect
            x={splitX}
            y={PAD_TOP}
            width={PAD_LEFT + PLOT_W - splitX}
            height={splitY - PAD_TOP}
            fill="url(#quad-tier1-grad)"
          />
          {/* Bottom-Right: HYPE / NOISE TRAP (C >= 60, Q < 65) */}
          <rect
            x={splitX}
            y={splitY}
            width={PAD_LEFT + PLOT_W - splitX}
            height={PAD_TOP + PLOT_H - splitY}
            fill="url(#quad-hype-grad)"
          />
          {/* Bottom-Left: WATCHLIST / PASS (C < 60, Q < 65) */}
          <rect
            x={PAD_LEFT}
            y={splitY}
            width={splitX - PAD_LEFT}
            height={PAD_TOP + PLOT_H - splitY}
            fill="url(#quad-watch-grad)"
          />

          {/* Subtle Coordinate Gridlines */}
          {xTicks.map((tick) => {
            const x = toX(tick);
            if (tick === 60) return null;
            return (
              <line
                key={`gx-${tick}`}
                x1={x}
                y1={PAD_TOP}
                x2={x}
                y2={PAD_TOP + PLOT_H}
                stroke="#D7E1DC"
                strokeWidth={tick === 0 || tick === 100 ? 1.1 : 0.75}
                strokeDasharray={tick === 0 || tick === 100 ? undefined : '2 4'}
              />
            );
          })}
          {yTicks.map((tick) => {
            const y = toY(tick);
            if (tick === 65) return null;
            return (
              <line
                key={`gy-${tick}`}
                x1={PAD_LEFT}
                y1={y}
                x2={PAD_LEFT + PLOT_W}
                y2={y}
                stroke="#D7E1DC"
                strokeWidth={tick === 0 || tick === 100 ? 1.1 : 0.75}
                strokeDasharray={tick === 0 || tick === 100 ? undefined : '2 4'}
              />
            );
          })}

          {/* Outer Plot Frame */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_W}
            height={PLOT_H}
            fill="none"
            stroke="#B3C6BC"
            strokeWidth={1.2}
            rx={4}
          />

          {/* Threshold Crosshairs: C = 60% & Q = 65 */}
          <line
            x1={splitX}
            y1={PAD_TOP}
            x2={splitX}
            y2={PAD_TOP + PLOT_H}
            stroke="#17694A"
            strokeOpacity={0.45}
            strokeWidth={1.25}
            strokeDasharray="5 4"
          />
          <line
            x1={PAD_LEFT}
            y1={splitY}
            x2={PAD_LEFT + PLOT_W}
            y2={splitY}
            stroke="#D93A0F"
            strokeOpacity={0.5}
            strokeWidth={1.25}
            strokeDasharray="5 4"
          />

          {/* Threshold Markers */}
          <g>
            <rect
              x={splitX - 24}
              y={PAD_TOP - 16}
              width={48}
              height={14}
              rx={4}
              fill="#FBFAF6"
              stroke="#17694A"
              strokeOpacity={0.5}
              strokeWidth={0.8}
            />
            <text
              x={splitX}
              y={PAD_TOP - 6}
              textAnchor="middle"
              fill="#17694A"
              fontSize={9}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={600}
            >
              C = 60%
            </text>
          </g>
          <g>
            <rect
              x={PAD_LEFT + PLOT_W - 44}
              y={splitY - 16}
              width={40}
              height={14}
              rx={4}
              fill="#FBFAF6"
              stroke="#D93A0F"
              strokeOpacity={0.55}
              strokeWidth={0.8}
            />
            <text
              x={PAD_LEFT + PLOT_W - 24}
              y={splitY - 6}
              textAnchor="middle"
              fill="#D93A0F"
              fontSize={9}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={600}
            >
              Q = 65
            </text>
          </g>

          {/* Shaded Quadrant Labels */}
          {/* Top-Left: STEALTH ALPHA */}
          <g pointerEvents="none">
            <text
              x={PAD_LEFT + 14}
              y={PAD_TOP + 21}
              fill="#17694A"
              fontSize={11}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={700}
              letterSpacing="0.06em"
            >
              STEALTH ALPHA
            </text>
            <text
              x={PAD_LEFT + 14}
              y={PAD_TOP + 35}
              fill="#17694A"
              fillOpacity={0.78}
              fontSize={9.5}
              fontFamily="var(--font-inter), sans-serif"
            >
              High Quality, Sparse Data (C &lt; 60, Q ≥ 65)
            </text>
          </g>

          {/* Top-Right: TIER-1 MEET NOW */}
          <g pointerEvents="none">
            <text
              x={splitX + 12}
              y={PAD_TOP + 21}
              fill="#D93A0F"
              fontSize={11}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={700}
              letterSpacing="0.06em"
            >
              TIER-1 MEET NOW
            </text>
            <text
              x={splitX + 12}
              y={PAD_TOP + 35}
              fill="#D93A0F"
              fillOpacity={0.82}
              fontSize={9.5}
              fontFamily="var(--font-inter), sans-serif"
            >
              Verified Conviction (C ≥ 60, Q ≥ 65)
            </text>
          </g>

          {/* Bottom-Right: HYPE / NOISE TRAP */}
          <g pointerEvents="none">
            <text
              x={splitX + 12}
              y={splitY + 21}
              fill="#B3122A"
              fontSize={11}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={700}
              letterSpacing="0.06em"
            >
              HYPE / NOISE TRAP
            </text>
            <text
              x={splitX + 12}
              y={splitY + 35}
              fill="#8A5A12"
              fillOpacity={0.72}
              fontSize={9.5}
              fontFamily="var(--font-inter), sans-serif"
            >
              High Exposure, Low Quality (C ≥ 60, Q &lt; 65)
            </text>
          </g>

          {/* Bottom-Left: WATCHLIST / PASS */}
          <g pointerEvents="none">
            <text
              x={PAD_LEFT + 14}
              y={PAD_TOP + PLOT_H - 25}
              fill="#626A66"
              fontSize={11}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={700}
              letterSpacing="0.06em"
            >
              WATCHLIST / PASS
            </text>
            <text
              x={PAD_LEFT + 14}
              y={PAD_TOP + PLOT_H - 12}
              fill="#626A66"
              fontSize={9.5}
              fontFamily="var(--font-inter), sans-serif"
            >
              Sparse &amp; Below Threshold (C &lt; 60, Q &lt; 65)
            </text>
          </g>

          {/* X-Axis Tick Labels & Axis Title */}
          {xTicks.map((tick) => (
            <text
              key={`xt-${tick}`}
              x={toX(tick)}
              y={PAD_TOP + PLOT_H + 18}
              textAnchor="middle"
              fill={tick === 60 ? '#17694A' : '#626A66'}
              fontSize={10}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={tick === 60 ? 700 : 400}
            >
              {tick}%
            </text>
          ))}
          <text
            x={PAD_LEFT + PLOT_W / 2}
            y={SVG_H - 12}
            textAnchor="middle"
            fill="#3F4542"
            fontSize={10.5}
            fontFamily="var(--font-jetbrains-mono), monospace"
            fontWeight={600}
            letterSpacing="0.08em"
          >
            RESEARCH CONFIDENCE (0 → 100%)
          </text>

          {/* Y-Axis Tick Labels & Axis Title */}
          {yTicks.map((tick) => (
            <text
              key={`yt-${tick}`}
              x={PAD_LEFT - 10}
              y={toY(tick) + 3.5}
              textAnchor="end"
              fill={tick === 65 ? '#D93A0F' : '#626A66'}
              fontSize={10}
              fontFamily="var(--font-jetbrains-mono), monospace"
              fontWeight={tick === 65 ? 700 : 400}
            >
              {tick}
            </text>
          ))}
          <text
            x={18}
            y={PAD_TOP + PLOT_H / 2}
            textAnchor="middle"
            fill="#3F4542"
            fontSize={10.5}
            fontFamily="var(--font-jetbrains-mono), monospace"
            fontWeight={600}
            letterSpacing="0.08em"
            transform={`rotate(-90 18 ${PAD_TOP + PLOT_H / 2})`}
          >
            OPPORTUNITY QUALITY (0 → 100)
          </text>

          {/* Plotted Startup Dots & Interactive Labels */}
          {plottedPoints.map((pt) => {
            const meta = QUADRANT_META[pt.quadrant];
            const isSelected = selectedIds.includes(pt.op.startupId);
            const isHovered = hoveredId === pt.op.startupId;
            const dimmed = hoveredId !== null && !isHovered;
            const isStealthGem = pt.op.sparseDataStealthProtected || pt.quadrant === 'stealth_alpha';
            const dotRadius = isHovered ? 9 : isSelected ? 7.5 : 6;
            const labelCenterX = (pt.labelBox.x1 + pt.labelBox.x2) / 2;
            const labelCenterY = (pt.labelBox.y1 + pt.labelBox.y2) / 2;

            return (
              <g
                key={pt.op.startupId}
                role="button"
                tabIndex={0}
                aria-label={`${pt.op.companyName}: Opportunity Quality ${pt.op.opportunityQuality}, Research Confidence ${pt.op.researchConfidence} percent, ${meta.title}. ${isSelected ? 'Selected in comparison. Click to remove.' : 'Click to add to side-by-side comparison.'}`}
                onClick={() => onToggleSelect(pt.op.startupId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onToggleSelect(pt.op.startupId);
                  }
                }}
                onMouseEnter={() => setHoveredId(pt.op.startupId)}
                onFocus={() => setHoveredId(pt.op.startupId)}
                onBlur={() => setHoveredId(null)}
                style={{
                  cursor: 'pointer',
                  opacity: dimmed ? 0.45 : 1,
                  transition: 'opacity 160ms ease',
                }}
              >
                {/* Delicate leader line when label is stacked/offset */}
                {pt.needsLeader && (
                  <line
                    x1={pt.px}
                    y1={pt.py}
                    x2={labelCenterX}
                    y2={labelCenterY}
                    stroke={meta.color}
                    strokeOpacity={isHovered || isSelected ? 0.75 : 0.38}
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                )}

                {/* Animated Signal Teal Radar Ping for Sparse-Data Stealth Gems */}
                {isStealthGem && (
                  <circle
                    cx={pt.px}
                    cy={pt.py}
                    r={10}
                    fill="none"
                    stroke="#17694A"
                    strokeWidth={1.6}
                    opacity={0.55}
                  >
                    <animate
                      attributeName="r"
                      values="9;22;9"
                      dur="2.6s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.65;0.04;0.65"
                      dur="2.6s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                {/* Ambient Halo Glow */}
                <circle
                  cx={pt.px}
                  cy={pt.py}
                  r={isHovered ? 16 : isSelected ? 13 : 10}
                  fill={meta.color}
                  fillOpacity={isHovered ? 0.28 : isSelected ? 0.2 : 0.12}
                />

                {/* Selected Double Ring Indicator */}
                {isSelected && (
                  <circle
                    cx={pt.px}
                    cy={pt.py}
                    r={dotRadius + 3.2}
                    fill="none"
                    stroke="#14171A"
                    strokeWidth={1.5}
                    strokeOpacity={0.9}
                  />
                )}

                {/* Glowing Core Dot */}
                <circle
                  cx={pt.px}
                  cy={pt.py}
                  r={dotRadius}
                  fill={meta.color}
                  stroke="#E4EAE7"
                  strokeWidth={1.8}
                  filter={`url(#${meta.filterId})`}
                />

                {/* Crisp Center Specular Highlight */}
                <circle
                  cx={pt.px - dotRadius * 0.28}
                  cy={pt.py - dotRadius * 0.28}
                  r={dotRadius * 0.26}
                  fill="#14171A"
                  fillOpacity={0.75}
                  pointerEvents="none"
                />

                {/* Interactive Label Pill */}
                <g>
                  <rect
                    x={pt.labelBox.x1}
                    y={pt.labelBox.y1}
                    width={pt.pillW}
                    height={pt.pillH}
                    rx={5}
                    fill={isHovered || isSelected ? '#DFE6E2' : '#EAEFEC'}
                    fillOpacity={0.94}
                    stroke={isHovered ? '#14171A' : isSelected ? meta.color : '#B3C6BC'}
                    strokeWidth={isHovered || isSelected ? 1.2 : 0.85}
                  />
                  <text
                    x={labelCenterX}
                    y={labelCenterY + 3.5}
                    textAnchor="middle"
                    fill={isHovered || isSelected ? '#14171A' : '#C4D2CB'}
                    fontSize={9.6}
                    fontFamily="var(--font-inter), sans-serif"
                    fontWeight={isSelected || isHovered ? 600 : 500}
                  >
                    {pt.label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Inspection Readout / Legend Strip */}
      <div className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {inspectedOp ? (
          <>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold text-[#14171A]">{inspectedOp.companyName}</span>
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-[9.5px] font-semibold uppercase ${
                  QUADRANT_META[classifyOpportunityQuadrant(inspectedOp)].pillClass
                }`}
              >
                {QUADRANT_META[classifyOpportunityQuadrant(inspectedOp)].title}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#D93A0F]">
                Quality: <strong>{inspectedOp.opportunityQuality}/100</strong>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#17694A]">
                Confidence: <strong>{inspectedOp.researchConfidence}%</strong>
              </span>
              <span className="font-mono text-[10px] uppercase text-[#626A66]">
                ({inspectedOp.evidenceSufficiency} evidence)
              </span>
              {inspectedOp.sparseDataStealthProtected && (
                <span className="px-2 py-0.5 rounded bg-[#17694A]/15 border border-[#17694A]/45 font-mono text-[9.5px] font-semibold text-[#17694A]">
                  SPARSE-DATA PROTECTED
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {inspectedOp.evidenceLinks[0] && (
                <button
                  type="button"
                  onClick={() =>
                    openEvidenceInspector(
                      inspectedOp.evidenceLinks[0]?.id || inspectedOp.companyName
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] font-mono text-[10px] text-[#8A5A12] hover:text-[#17694A] transition"
                >
                  <FileCheck2 className="h-3 w-3" />
                  {inspectedOp.evidenceLinks[0].id}
                </button>
              )}
              <span className="font-mono text-[10px] text-[#3F4542]">
                {selectedIds.includes(inspectedOp.startupId)
                  ? 'Active in comparison · click dot to remove'
                  : 'Click dot to compare side-by-side'}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#3F4542]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D93A0F] ring-2 ring-[#14171A]/80" />
                White Halo = Selected in Side-by-Side Comparison ({selectedIds.length} active)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#17694A] shadow-[0_0_8px_#17694A]" />
                Pulsing Teal Ring = Sparse-Data Protected Stealth Alpha
              </span>
            </div>
            <span className="font-mono text-[10px] text-[#626A66]">
              Hover any dot for live breakdown · Click to toggle comparison below
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function AscensionSourcingStudio({
  mandate,
  dossiers,
  candidates,
  uxLayer,
  onAddCandidatesToWorkspace,
  onSelectDossier,
  onShowToast,
}: AscensionSourcingStudioProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('thesis');

  // --- (a) Thesis Studio & Critique State ---
  const [thesisTitle, setThesisTitle] = useState(mandate.mandateTitle);
  const [thesisText, setThesisText] = useState(
    `${mandate.stageFocus} ${mandate.geographyFocus} (${mandate.targetCheckRange}). ${mandate.thesisStatement} B2B SaaS or Usage-Based API business model preferred with paid enterprise pilots. Explore contrarian pre-consensus computational bio and deterministic developer infrastructure. Exclude ${mandate.antiThesisExclusions.join(', ')}.`
  );
  const [thesisVersions, setThesisVersions] = useState<ThesisVersionRecord[]>([]);
  const [compiledPreview, setCompiledPreview] = useState<CompiledThesisRuleset | null>(null);
  const [critiquePreview, setCritiquePreview] = useState<ThesisCritiqueReport | null>(null);
  const [diffPreview, setDiffPreview] = useState<ThesisVersionDiff | null>(null);
  const [isCompilingThesis, setIsCompilingThesis] = useState(false);
  const [isSavingThesis, setIsSavingThesis] = useState(false);

  // --- (b) Live Discovery & Source Health State ---
  const [sourcesHealth, setSourcesHealth] = useState<SourceHealthTelemetry[]>([]);
  const [startupTwins, setStartupTwins] = useState<EntityNode[]>([]);
  const [harvestQuery, setHarvestQuery] = useState('ai agent workflow sandbox');
  const [selectedSources, setSelectedSources] = useState<SourceAdapterKey[]>([
    'github_search',
    'hn_algolia',
  ]);
  const [websiteUrlsText, setWebsiteUrlsText] = useState('');
  const [structuredCsvText, setStructuredCsvText] = useState('');
  const [lastHarvestReport, setLastHarvestReport] = useState<MultiSourceHarvestReport | null>(null);
  const [isHarvesting, setIsHarvesting] = useState(false);

  // --- (c) Compare, Weights, Sensitivity & Overrides State ---
  const [weights, setWeights] = useState<OpportunityWeights>({
    ...DEFAULT_WEIGHT_PROFILES[0].weights,
  });
  const [evaluatedList, setEvaluatedList] = useState<EvaluatedOpportunity[]>([]);
  const [sensitivityRows, setSensitivityRows] = useState<WeightSensitivityRow[]>([]);
  const [marketMap, setMarketMap] = useState<MarketMapAndLanesResult | null>(null);
  const [portfolioCompanies, setPortfolioCompanies] = useState<PortfolioCompanyRecord[]>([]);
  const [restrictedPortfolioHidden, setRestrictedPortfolioHidden] = useState(0);
  const [scoreOverrides, setScoreOverrides] = useState<ManualScoreOverride[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isAnalyzingMatrix, setIsAnalyzingMatrix] = useState(false);

  // Manual override form
  const [overrideTargetId, setOverrideTargetId] = useState('');
  const [overrideScore, setOverrideScore] = useState('85');
  const [overrideReason, setOverrideReason] = useState('');
  const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);

  // Portfolio importer form
  const [portfolioCsvInput, setPortfolioCsvInput] = useState(SAMPLE_PORTFOLIO_CSV);
  const [isImportingPortfolio, setIsImportingPortfolio] = useState(false);

  // --- (e) MeridianVC Handoff & Feedback Loop State ---
  const [handoffPackets, setHandoffPackets] = useState<ThesisRadarMeridianHandoffPacket[]>([]);
  const [feedbackLog, setFeedbackLog] = useState<MeridianFeedbackToRadar[]>([]);
  const [precisionMetrics, setPrecisionMetrics] = useState<DiscoveryPrecisionMetrics | null>(null);
  const [promoteStartupId, setPromoteStartupId] = useState('');
  const [promoteCheckM, setPromoteCheckM] = useState('2.5');
  const [promoteEndpointUrl, setPromoteEndpointUrl] = useState('');
  const [latestPromotedPacket, setLatestPromotedPacket] =
    useState<ThesisRadarMeridianHandoffPacket | null>(null);
  const [isPromoting, setIsPromoting] = useState(false);

  // Feedback form
  const [fbPacketId, setFbPacketId] = useState('');
  const [fbCompanyName, setFbCompanyName] = useState('');
  const [fbStatus, setFbStatus] = useState<MeridianFeedbackStatus>('progressed');
  const [fbReason, setFbReason] = useState('');
  const [fbMissingEvidence, setFbMissingEvidence] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const loadThesisVersions = useCallback(async () => {
    try {
      const res = await fetch('/api/thesis/critique');
      if (res.ok) {
        const data = (await res.json()) as {
          versions: ThesisVersionRecord[];
          activeVersion: ThesisVersionRecord | null;
        };
        setThesisVersions(data.versions);
        if (data.activeVersion && !compiledPreview) {
          setCompiledPreview(data.activeVersion.compiledRules);
          setCritiquePreview(data.activeVersion.critique);
          setDiffPreview(data.activeVersion.diffFromPrevious ?? null);
        }
      }
    } catch {
      // Non-blocking
    }
  }, [compiledPreview]);

  const loadSourceTelemetry = useCallback(async () => {
    try {
      const res = await fetch('/api/sources/harvest');
      if (res.ok) {
        const data = (await res.json()) as {
          sourcesHealth: SourceHealthTelemetry[];
          startupTwins: EntityNode[];
        };
        setSourcesHealth(data.sourcesHealth);
        setStartupTwins(data.startupTwins);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const runOpportunityAnalysis = useCallback(
    async (customWeights?: OpportunityWeights) => {
      setIsAnalyzingMatrix(true);
      try {
        const res = await fetch('/api/portfolio-overlap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'analyze',
            mandate,
            candidates,
            weights: customWeights ?? weights,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            evaluatedOpportunities: EvaluatedOpportunity[];
            sensitivity: WeightSensitivityRow[];
            marketMap: MarketMapAndLanesResult;
            portfolioCompanies: PortfolioCompanyRecord[];
            restrictedHiddenCount: number;
            scoreOverrides: ManualScoreOverride[];
          };
          setEvaluatedList(data.evaluatedOpportunities);
          setSensitivityRows(data.sensitivity);
          setMarketMap(data.marketMap);
          setPortfolioCompanies(data.portfolioCompanies);
          setRestrictedPortfolioHidden(data.restrictedHiddenCount);
          setScoreOverrides(data.scoreOverrides);
          setCompareIds((prev) => {
            const valid = prev.filter((id) =>
              data.evaluatedOpportunities.some((e) => e.startupId === id)
            );
            if (valid.length >= 2) return valid;
            const stealthGem = data.evaluatedOpportunities.find(
              (e) => e.sparseDataStealthProtected
            );
            const top = data.evaluatedOpportunities.slice(0, 3).map((e) => e.startupId);
            if (stealthGem && !top.includes(stealthGem.startupId)) {
              return [...top.slice(0, 2), stealthGem.startupId];
            }
            return top;
          });
          setOverrideTargetId(
            (prev) => prev || data.evaluatedOpportunities[0]?.startupId || ''
          );
          setPromoteStartupId(
            (prev) => prev || data.evaluatedOpportunities[0]?.startupId || ''
          );
        }
      } catch {
        // Non-blocking
      } finally {
        setIsAnalyzingMatrix(false);
      }
    },
    [mandate, candidates, weights]
  );

  const loadHandoffState = useCallback(async () => {
    try {
      const res = await fetch('/api/handoff/feedback');
      if (res.ok) {
        const data = (await res.json()) as {
          packets: ThesisRadarMeridianHandoffPacket[];
          feedbackLog: MeridianFeedbackToRadar[];
          precisionMetrics: DiscoveryPrecisionMetrics;
        };
        setHandoffPackets(data.packets);
        setFeedbackLog(data.feedbackLog);
        setPrecisionMetrics(data.precisionMetrics);
        if (data.packets[0]) {
          setFbPacketId((prev) => prev || data.packets[0].packetId);
          setFbCompanyName((prev) => prev || data.packets[0].companyName);
        }
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadThesisVersions();
    void loadSourceTelemetry();
    void runOpportunityAnalysis();
    void loadHandoffState();
  }, [loadThesisVersions, loadSourceTelemetry, runOpportunityAnalysis, loadHandoffState]);

  // --- Handlers ---
  const handleCompileAndCritique = async (confirmSave: boolean) => {
    if (confirmSave) setIsSavingThesis(true);
    else setIsCompilingThesis(true);
    try {
      const res = await fetch('/api/thesis/critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: thesisTitle,
          naturalLanguageThesis: thesisText,
          ruleOverrides: confirmSave && compiledPreview ? compiledPreview : undefined,
          confirmSave,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'Thesis compilation failed', 'err');
        return;
      }
      if (confirmSave) {
        setThesisVersions(data.versions);
        setCompiledPreview(data.version.compiledRules);
        setCritiquePreview(data.version.critique);
        setDiffPreview(data.version.diffFromPrevious ?? null);
        onShowToast(`Saved Thesis v${data.version.version} (confirmed by user).`);
      } else {
        setCompiledPreview(data.compiledRules);
        setCritiquePreview(data.critique);
        setDiffPreview(data.diffPreview ?? null);
        onShowToast(
          `Critique complete: health ${data.critique.healthScore}/100 (${data.critique.issues.length} issue(s)) — preview only, not mutated.`
        );
      }
    } catch {
      onShowToast('Failed to reach Thesis Critique API.', 'err');
    } finally {
      setIsCompilingThesis(false);
      setIsSavingThesis(false);
    }
  };

  const handleRemoveCompiledRule = (
    category: 'mandatoryCriteria' | 'preferences' | 'exploratoryHypotheses',
    ruleId: string
  ) => {
    if (!compiledPreview) return;
    setCompiledPreview({
      ...compiledPreview,
      [category]: compiledPreview[category].filter((r) => r.id !== ruleId),
    });
  };

  const handleRunLiveHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsHarvesting(true);
    try {
      const websiteUrls = websiteUrlsText
        .split(/[\n,]+/)
        .map((u) => u.trim())
        .filter(Boolean);
      const sourcesToRun = new Set<SourceAdapterKey>(selectedSources);
      if (websiteUrls.length > 0) sourcesToRun.add('website_metadata');
      if (structuredCsvText.trim()) sourcesToRun.add('structured_intake');

      const res = await fetch('/api/sources/harvest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: harvestQuery,
          sources: Array.from(sourcesToRun),
          websiteUrls,
          structuredCsv: structuredCsvText.trim() || undefined,
          limitPerSource: 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'Multi-source harvest failed', 'err');
        return;
      }
      setLastHarvestReport(data.report);
      setSourcesHealth(data.report.sourcesHealth);
      await loadSourceTelemetry();
      onShowToast(
        `Harvest complete: ${data.report.canonicalEntities.length} canonical entity(s), ${data.evidenceCreatedCount} evidence record(s) persisted.`
      );
    } catch {
      onShowToast('Network error during multi-source harvest.', 'err');
    } finally {
      setIsHarvesting(false);
    }
  };

  const handlePushHarvestedToWorkspace = () => {
    if (!lastHarvestReport || lastHarvestReport.canonicalEntities.length === 0) return;
    const mapped: StartupCandidateInput[] = lastHarvestReport.canonicalEntities.map((ent) => ({
      id: `hrv-${ent.canonicalKey}-${Date.now().toString(36).slice(-4)}`,
      companyName: ent.companyName,
      websiteUrl: ent.websiteUrl,
      githubRepo: ent.githubRepo,
      sector: ent.primarySector,
      stage: ent.stage,
      geography: ent.geography,
      foundedYear: 2025,
      founderSummary: ent.founderSummary,
      priorCompanies: [],
      pitchDescription: ent.pitchSummary,
      githubStars: ent.observedMetrics.githubStars,
      hiringRolesOpen: ent.observedMetrics.hiringRolesOpen,
      tractionNote:
        typeof ent.observedMetrics.githubStars === 'number'
          ? `Observed live GitHub telemetry: ${ent.observedMetrics.githubStars} stars, ${ent.observedMetrics.githubForks ?? 0} forks (commercial revenue unverified).`
          : typeof ent.observedMetrics.hnPoints === 'number'
            ? `Observed live Show HN launch: ${ent.observedMetrics.hnPoints} points, ${ent.observedMetrics.hnComments ?? 0} comments (commercial revenue unverified).`
            : 'Harvested from public metadata; verify revenue in diligence.',
      sourceChannel: ent.githubRepo ? 'github' : 'live-web',
    }));
    onAddCandidatesToWorkspace(mapped);
    onShowToast(`Added ${mapped.length} harvested startup(s) into active Radar workspace.`);
  };

  const toggleCompareId = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const selectFeaturedComparison = () => {
    if (evaluatedList.length === 0) return;
    const stealthGem = evaluatedList.find((e) => e.sparseDataStealthProtected);
    const top = evaluatedList.slice(0, 3).map((e) => e.startupId);
    if (stealthGem && !top.includes(stealthGem.startupId)) {
      setCompareIds([...top.slice(0, 2), stealthGem.startupId]);
    } else {
      setCompareIds(top);
    }
  };

  const handleApplyWeightSlider = (key: keyof OpportunityWeights, pctVal: number) => {
    const next: OpportunityWeights = { ...weights, [key]: pctVal / 100 };
    setWeights(next);
  };

  const handleSubmitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = evaluatedList.find((item) => item.startupId === overrideTargetId);
    if (!target) return;
    setIsSubmittingOverride(true);
    try {
      const res = await fetch('/api/portfolio-overlap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'override_score',
          startupId: target.startupId,
          companyName: target.companyName,
          previousQualityScore: target.modelOpportunityQuality,
          overriddenQualityScore: Number(overrideScore),
          reason: overrideReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'Override rejected', 'err');
        return;
      }
      setOverrideReason('');
      await runOpportunityAnalysis();
      onShowToast(`Audited override recorded for ${target.companyName}.`);
    } catch {
      onShowToast('Failed to persist score override.', 'err');
    } finally {
      setIsSubmittingOverride(false);
    }
  };

  const handleImportPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolioCsvInput.trim()) return;
    setIsImportingPortfolio(true);
    try {
      const res = await fetch('/api/portfolio-overlap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'import_portfolio',
          portfolioCsv: portfolioCsvInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'Portfolio import failed', 'err');
        return;
      }
      await runOpportunityAnalysis();
      onShowToast(
        `Imported ${data.importedCount} portfolio holding(s) and refreshed Conflict/Synergy matrix.`
      );
    } catch {
      onShowToast('Portfolio import request failed.', 'err');
    } finally {
      setIsImportingPortfolio(false);
    }
  };

  const handlePromoteToMeridian = async (e: React.FormEvent) => {
    e.preventDefault();
    const ev = evaluatedList.find((x) => x.startupId === promoteStartupId);
    const dos = dossiers.find((d) => d.id === promoteStartupId);
    if (!ev && !dos) return;
    setIsPromoting(true);
    try {
      const res = await fetch('/api/handoff/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityId: ev?.startupId ?? dos?.id,
          companyName: ev?.companyName ?? dos?.candidate.companyName,
          websiteUrl: dos?.candidate.websiteUrl,
          githubRepo: dos?.candidate.githubRepo,
          sector: ev?.sector ?? dos?.candidate.sector,
          stage: ev?.stage ?? dos?.candidate.stage,
          geography: ev?.geography ?? dos?.candidate.geography,
          founderSummary: dos?.candidate.founderSummary ?? 'Technical founders sourced via ThesisRadar.',
          pitchSummary: dos?.candidate.pitchDescription ?? ev?.companyName,
          thesisMatchScore: ev?.opportunityQuality ?? dos?.thesisFitScore ?? 75,
          researchConfidence: ev?.researchConfidence ?? 70,
          signals: (dos?.signals ?? []).map((s) => ({
            id: s.id,
            channel: s.channel,
            label: s.label,
            evidence: s.evidence,
          })),
          knownUnknowns: ev?.knownUnknowns,
          researchPriorities: ev?.researchPriorities ?? dos?.diligenceHooks,
          recommendedCheckM: Number(promoteCheckM) || undefined,
          targetEndpointUrl: promoteEndpointUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'MeridianVC promotion failed', 'err');
        return;
      }
      setLatestPromotedPacket(data.packet);
      setFbPacketId(data.packet.packetId);
      setFbCompanyName(data.packet.companyName);
      await loadHandoffState();
      onShowToast(
        `Promoted ${data.packet.companyName} (${data.packet.packetId}) — ${data.dispatchResult.message}`
      );
    } catch {
      onShowToast('Failed to promote deal to MeridianVC.', 'err');
    } finally {
      setIsPromoting(false);
    }
  };

  const handleIngestMeridianFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbPacketId.trim() || !fbCompanyName.trim() || !fbReason.trim()) return;
    setIsSubmittingFeedback(true);
    try {
      const missingArr = fbMissingEvidence
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/handoff/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packetId: fbPacketId.trim(),
          companyName: fbCompanyName.trim(),
          status: fbStatus,
          reason: fbReason.trim(),
          missingEvidence: missingArr.length > 0 ? missingArr : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onShowToast(data.error || 'Feedback ingestion failed', 'err');
        return;
      }
      setFbReason('');
      setFbMissingEvidence('');
      await loadHandoffState();
      onShowToast(
        `Synced MeridianVC feedback (${fbStatus}) into sourcing memory & precision metrics.`
      );
    } catch {
      onShowToast('Failed to sync MeridianVC feedback.', 'err');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const comparedStartups = useMemo(
    () => evaluatedList.filter((e) => compareIds.includes(e.startupId)),
    [evaluatedList, compareIds]
  );

  const totalWeightsPct = useMemo(() => {
    const sum =
      weights.founderStrength +
      weights.thesisAlignment +
      weights.technicalDepth +
      weights.commercialMomentum;
    return {
      founder: Math.round((weights.founderStrength / (sum || 1)) * 100),
      thesis: Math.round((weights.thesisAlignment / (sum || 1)) * 100),
      tech: Math.round((weights.technicalDepth / (sum || 1)) * 100),
      commercial: Math.round((weights.commercialMomentum / (sum || 1)) * 100),
    };
  }, [weights]);

  return (
    <div className="space-y-5">
      {/* Top Studio Header */}
      <div className="rounded-2xl bg-[#FBFAF6] border border-[#C6D4CD] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D93A0F]/15 border border-[#D93A0F]/40 font-mono text-[10px] font-semibold text-[#D93A0F] uppercase tracking-wider">
              <Sparkles className="h-3 w-3" />
              Project Ascension · Sourcing OS
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#DFE6E2] border border-[#B3C6BC] font-mono text-[10px] text-[#8A5A12] uppercase">
              Disclosure: {uxLayer}
            </span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#14171A] tracking-tight">
            Thesis Studio, Live Discovery &amp; Institutional Compare
          </h1>
          <p className="text-xs text-[#3F4542] max-w-3xl">
            Compile and critique investment mandates without silent mutations, harvest real GitHub &amp; Show HN signals with honest rate-limit telemetry, compare Quality vs. Confidence side by side, audit portfolio overlaps, and close the MeridianVC handoff feedback loop.
          </p>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#EAEFEC] border border-[#D7E1DC]">
          {(
            [
              { id: 'thesis', label: 'Thesis & Critique', icon: GitBranch },
              { id: 'sources', label: 'Live Sources', icon: Radio },
              { id: 'compare', label: 'Compare & Weights', icon: Scale },
              { id: 'market_portfolio', label: 'Market & Portfolio', icon: Compass },
              { id: 'handoff', label: 'MeridianVC Sync', icon: ArrowRightLeft },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = studioTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setStudioTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                  active
                    ? 'bg-[#D93A0F] text-[#E4EAE7] font-semibold'
                    : 'text-[#3F4542] hover:text-[#14171A] hover:bg-[#DFE6E2]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: THESIS STUDIO & CRITIQUE AGENT                                 */}
      {/* ===================================================================== */}
      {studioTab === 'thesis' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left: NL Thesis Editor + Editable Compiled Rules */}
          <div className="xl:col-span-7 space-y-4">
            <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#14171A]">
                    Natural-Language Thesis Compiler
                  </h2>
                  <p className="text-[11px] text-[#626A66]">
                    Separates Mandatory Criteria, Preferences, and Exploratory Hypotheses. Never auto-mutates mandates.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setThesisTitle('Contradictory Stress-Test Mandate');
                      setThesisText(CONTRADICTORY_SAMPLE_THESIS);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-[11px] text-[#8A5A12]"
                  >
                    Load Adversarial Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setThesisTitle(mandate.mandateTitle);
                      setThesisText(
                        `${mandate.stageFocus} ${mandate.geographyFocus} (${mandate.targetCheckRange}). ${mandate.thesisStatement} B2B SaaS / Usage-Based API business model preferred. Explore contrarian pre-consensus computational bio & developer telemetry. Exclude ${mandate.antiThesisExclusions.join(', ')}.`
                      );
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-[11px] text-[#3F4542]"
                  >
                    Sync Active Mandate
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Thesis Title
                  </label>
                  <input
                    type="text"
                    value={thesisTitle}
                    onChange={(e) => setThesisTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Natural-Language Investment Thesis
                  </label>
                  <textarea
                    rows={4}
                    value={thesisText}
                    onChange={(e) => setThesisText(e.target.value)}
                    placeholder="Describe target stage, geography, sector, business model, preferences, exploratory hypotheses, and explicit exclusions..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A] leading-relaxed focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={isCompilingThesis}
                  onClick={() => void handleCompileAndCritique(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#D93A0F]/45 text-xs font-semibold text-[#D93A0F] disabled:opacity-50"
                >
                  {isCompilingThesis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Compile Rules &amp; Run Critique Agent (Preview)
                </button>

                <button
                  type="button"
                  disabled={isSavingThesis}
                  onClick={() => void handleCompileAndCritique(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
                >
                  {isSavingThesis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Explicitly Confirm &amp; Save New Version
                </button>
              </div>
            </div>

            {/* Inspectable & Editable Compiled Rules */}
            {compiledPreview && (
              <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#14171A]">
                    Inspectable &amp; Editable Compiled Rules
                  </h3>
                  <span className="font-mono text-[10px] text-[#626A66]">
                    Click × on any rule before confirming save
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Mandatory Criteria */}
                  <div className="rounded-xl bg-[#F6F4EE] border border-[#D93A0F]/30 p-3 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#D93A0F] font-semibold">
                      Mandatory Criteria ({compiledPreview.mandatoryCriteria.length})
                    </div>
                    <div className="space-y-1.5">
                      {compiledPreview.mandatoryCriteria.length === 0 ? (
                        <div className="text-[11px] text-[#626A66]">None extracted.</div>
                      ) : (
                        compiledPreview.mandatoryCriteria.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-start justify-between gap-1.5 rounded-lg bg-[#E3EAE6] border border-[#BECEC6] px-2 py-1.5 text-[11px]"
                          >
                            <div>
                              <span className="font-mono text-[9px] uppercase text-[#8A5A12]">
                                {r.operator} · {r.field}
                              </span>
                              <div className="text-[#14171A] font-medium">{r.value}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveCompiledRule('mandatoryCriteria', r.id)}
                              className="text-[#626A66] hover:text-[#B3122A] text-xs px-1"
                              title="Remove rule"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Preferences */}
                  <div className="rounded-xl bg-[#F6F4EE] border border-[#8A5A12]/30 p-3 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A12] font-semibold">
                      Preferences ({compiledPreview.preferences.length})
                    </div>
                    <div className="space-y-1.5">
                      {compiledPreview.preferences.length === 0 ? (
                        <div className="text-[11px] text-[#626A66]">None extracted.</div>
                      ) : (
                        compiledPreview.preferences.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-start justify-between gap-1.5 rounded-lg bg-[#E3EAE6] border border-[#BECEC6] px-2 py-1.5 text-[11px]"
                          >
                            <div>
                              <span className="font-mono text-[9px] uppercase text-[#3F4542]">
                                {r.field} {!r.measurable ? '· SUBJECTIVE' : ''}
                              </span>
                              <div className="text-[#14171A]">{r.value}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveCompiledRule('preferences', r.id)}
                              className="text-[#626A66] hover:text-[#B3122A] text-xs px-1"
                              title="Remove rule"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Exploratory Hypotheses */}
                  <div className="rounded-xl bg-[#F6F4EE] border border-[#17694A]/35 p-3 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#17694A] font-semibold">
                      Exploratory Hypotheses ({compiledPreview.exploratoryHypotheses.length})
                    </div>
                    <div className="space-y-1.5">
                      {compiledPreview.exploratoryHypotheses.length === 0 ? (
                        <div className="text-[11px] text-[#626A66]">None extracted.</div>
                      ) : (
                        compiledPreview.exploratoryHypotheses.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-start justify-between gap-1.5 rounded-lg bg-[#E3EAE6] border border-[#BECEC6] px-2 py-1.5 text-[11px]"
                          >
                            <div>
                              <span className="font-mono text-[9px] uppercase text-[#17694A]">
                                explore · {r.field}
                              </span>
                              <div className="text-[#14171A]">{r.value}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveCompiledRule('exploratoryHypotheses', r.id)
                              }
                              className="text-[#626A66] hover:text-[#B3122A] text-xs px-1"
                              title="Remove rule"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Critique Agent Report + Version History */}
          <div className="xl:col-span-5 space-y-4">
            {critiquePreview && (
              <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#14171A]">
                      Thesis Critique Agent Audit
                    </h3>
                    <p className="text-[10px] font-mono text-[#626A66]">
                      {critiquePreview.advisoryNotice}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-2xl font-bold tabular-nums text-[#14171A]">
                      {critiquePreview.healthScore}
                      <span className="text-xs text-[#626A66]">/100</span>
                    </div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-mono text-[9px] uppercase font-semibold ${
                        critiquePreview.verdict === 'institutional_ready'
                          ? 'bg-[#17694A]/15 text-[#17694A]'
                          : critiquePreview.verdict === 'contradictory_mandate'
                            ? 'bg-[#B3122A]/20 text-[#B3122A]'
                            : 'bg-[#8A5A12]/20 text-[#8A5A12]'
                      }`}
                    >
                      {critiquePreview.verdict.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                {critiquePreview.issues.length > 0 ? (
                  <div className="space-y-2">
                    {critiquePreview.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${
                          issue.severity === 'critical'
                            ? 'bg-[#F6E4E4] border-[#B3122A]/50'
                            : issue.severity === 'warning'
                              ? 'bg-[#EFE6D2] border-[#8A5A12]/45'
                              : 'bg-[#F6F4EE] border-[#BECEC6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#14171A]">{issue.title}</span>
                          <span
                            className={`font-mono text-[9px] uppercase px-1.5 py-0.5 rounded ${
                              issue.severity === 'critical'
                                ? 'bg-[#B3122A]/25 text-[#B3122A]'
                                : 'bg-[#8A5A12]/20 text-[#8A5A12]'
                            }`}
                          >
                            {issue.severity}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#3F4542]">{issue.detail}</p>
                        <p className="text-[11px] text-[#17694A]">
                          Suggestion: {issue.suggestion}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#EAEFEC] border border-[#17694A]/35 p-3 text-xs text-[#17694A]">
                    No critical contradictions or blind spots detected.
                  </div>
                )}

                {critiquePreview.strengths.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-[#D7E1DC]">
                    <div className="font-mono text-[10px] uppercase text-[#17694A]">
                      Verified Strengths
                    </div>
                    {critiquePreview.strengths.map((s, idx) => (
                      <div key={idx} className="text-[11px] text-[#3F4542]">
                        • {s}
                      </div>
                    ))}
                  </div>
                )}

                {diffPreview && (
                  <div className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3 text-[11px] space-y-1">
                    <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                      Version Diff Preview
                    </div>
                    <div className="text-[#14171A]">{diffPreview.summary}</div>
                    {uxLayer === 'advanced' && diffPreview.modifiedFields.length > 0 && (
                      <div className="space-y-0.5 pt-1 font-mono text-[10px] text-[#626A66]">
                        {diffPreview.modifiedFields.map((mf, i) => (
                          <div key={i}>
                            {mf.field}: [{mf.before}] → [{mf.after}]
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Version History */}
            <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14171A]">
                  Persisted Thesis Version History ({thesisVersions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadThesisVersions()}
                  className="p-1.5 rounded-lg bg-[#DFE6E2] border border-[#C6D4CD] text-[#3F4542]"
                  aria-label="Refresh versions"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {thesisVersions.map((v) => (
                  <div
                    key={v.id}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      v.status === 'active'
                        ? 'bg-[#DFE6E2] border-[#D93A0F]/50'
                        : 'bg-[#F6F4EE] border-[#D7E1DC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#14171A]">
                        v{v.version} · {v.title}
                      </span>
                      <span
                        className={`font-mono text-[9px] uppercase px-2 py-0.5 rounded-full ${
                          v.status === 'active'
                            ? 'bg-[#17694A]/15 text-[#17694A]'
                            : 'bg-[#DFE6E2] text-[#626A66]'
                        }`}
                      >
                        {v.status} · {v.critique.healthScore}/100
                      </span>
                    </div>
                    <div className="text-[11px] text-[#3F4542]">
                      {v.diffFromPrevious?.summary ?? 'Baseline thesis version.'}
                    </div>
                    <div className="font-mono text-[10px] text-[#626A66]">
                      Confirmed by {v.createdBy} · {v.createdAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: LIVE AUTONOMOUS DISCOVERY & SOURCE HEALTH CONSOLE              */}
      {/* ===================================================================== */}
      {studioTab === 'sources' && (
        <div className="space-y-5">
          {/* Source Health Telemetry Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {sourcesHealth.map((sh) => (
              <div
                key={sh.adapter}
                className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#14171A]">{sh.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[9px] uppercase font-semibold ${
                      sh.status === 'healthy'
                        ? 'bg-[#17694A]/15 text-[#17694A]'
                        : sh.status === 'rate_limited'
                          ? 'bg-[#8A5A12]/20 text-[#8A5A12]'
                          : sh.status === 'degraded' || sh.status === 'error'
                            ? 'bg-[#B3122A]/20 text-[#B3122A]'
                            : 'bg-[#DFE6E2] text-[#3F4542]'
                    }`}
                  >
                    {sh.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#3F4542] leading-snug">{sh.message}</p>
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-[#626A66] pt-1 border-t border-[#D7E1DC]">
                  <span>Items: {sh.itemCount}</span>
                  {typeof sh.latencyMs === 'number' && <span>{sh.latencyMs}ms</span>}
                  {typeof sh.rateLimitRemaining === 'number' && (
                    <span>Quota: {sh.rateLimitRemaining}</span>
                  )}
                  {sh.cacheHit && <span className="text-[#17694A]">CACHE HIT</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Multi-Source Harvest Control Form */}
            <form
              onSubmit={(e) => void handleRunLiveHarvest(e)}
              className="xl:col-span-5 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-[#14171A]">
                  1-Click Real Multi-Source Discovery
                </h2>
                <p className="text-[11px] text-[#626A66]">
                  Queries real permitted public APIs (GitHub Search + HN Algolia Show HN + SSRF-safe website metadata + CSV intake). Never invents revenue or stars on failure.
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Discovery Topic / Signal Query
                </label>
                <input
                  type="text"
                  value={harvestQuery}
                  onChange={(e) => setHarvestQuery(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'github_search', label: 'GitHub Public Search' },
                    { id: 'hn_algolia', label: 'Hacker News Show HN' },
                  ] as const
                ).map((src) => {
                  const checked = selectedSources.includes(src.id);
                  return (
                    <label
                      key={src.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs cursor-pointer ${
                        checked
                          ? 'bg-[#D7E1DC] border-[#D93A0F]/50 text-[#14171A]'
                          : 'bg-[#F6F4EE] border-[#BECEC6] text-[#626A66]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedSources((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, src.id]))
                              : prev.filter((x) => x !== src.id)
                          );
                        }}
                      />
                      {src.label}
                    </label>
                  );
                })}
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Optional Startup Website URLs (SSRF-Hardened, comma/newline separated)
                </label>
                <input
                  type="text"
                  value={websiteUrlsText}
                  onChange={(e) => setWebsiteUrlsText(e.target.value)}
                  placeholder="https://linear.app, https://vercel.com"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              {uxLayer !== 'executive' && (
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                    Optional Accelerator / Inbound CSV Batch
                  </label>
                  <textarea
                    rows={3}
                    value={structuredCsvText}
                    onChange={(e) => setStructuredCsvText(e.target.value)}
                    placeholder="companyName,websiteUrl,sector,stage,geography,pitchDescription"
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isHarvesting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
                >
                  {isHarvesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Radio className="h-3.5 w-3.5" />
                  )}
                  Execute Real Multi-Source Harvest
                </button>
                {lastHarvestReport && lastHarvestReport.canonicalEntities.length > 0 && (
                  <button
                    type="button"
                    onClick={handlePushHarvestedToWorkspace}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#17694A]/15 hover:bg-[#17694A]/25 border border-[#17694A]/45 text-xs font-semibold text-[#17694A]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Push {lastHarvestReport.canonicalEntities.length} to Radar
                  </button>
                )}
              </div>
            </form>

            {/* Startup Digital Twin Longitudinal Snapshots */}
            <div className="xl:col-span-7 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#14171A]">
                    Persisted Startup Digital Twins ({startupTwins.length})
                  </h2>
                  <p className="text-[11px] text-[#626A66]">
                    Deduplicated canonical entities with longitudinal snapshot history &amp; explicit epistemic unknowns.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadSourceTelemetry()}
                  className="p-1.5 rounded-lg bg-[#DFE6E2] border border-[#C6D4CD] text-[#3F4542]"
                  aria-label="Refresh digital twins"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {startupTwins.map((twin) => {
                  const attrs = (twin.attributes ?? {}) as Record<string, unknown>;
                  const unknowns = Array.isArray(attrs.knownUnknowns)
                    ? (attrs.knownUnknowns as string[])
                    : [];
                  return (
                    <div
                      key={twin.id}
                      className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-[#14171A]">{twin.name}</span>
                          <span className="ml-2 font-mono text-[10px] text-[#8A5A12]">
                            key:{twin.canonicalKey}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[#17694A]">
                            {twin.snapshots.length} longitudinal snapshot(s)
                          </span>
                          <button
                            type="button"
                            onClick={() => openEvidenceInspector(twin.name)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DFE6E2] hover:bg-[#D7E1DC] border border-[#B3C6BC] hover:border-[#17694A]/50 font-mono text-[9.5px] text-[#8A5A12] hover:text-[#17694A] transition"
                            title={`Inspect provenance ledger for ${twin.name}`}
                          >
                            <Search className="h-2.5 w-2.5" />
                            Inspect Evidence
                          </button>
                        </div>
                      </div>

                      {twin.aliases.length > 0 && (
                        <div className="font-mono text-[10px] text-[#626A66]">
                          Aliases: {twin.aliases.slice(0, 4).join(' · ')}
                        </div>
                      )}

                      <div className="space-y-1 border-l-2 border-[#B3C6BC] pl-2.5">
                        {twin.snapshots.slice(-3).map((snap, idx) => (
                          <div key={idx} className="text-[11px] text-[#3F4542]">
                            <button
                              type="button"
                              onClick={() => openEvidenceInspector(twin.name)}
                              className="font-mono text-[9.5px] text-[#8A5A12] hover:text-[#17694A] hover:underline mr-1.5 transition"
                              title="Open Evidence Provenance Inspector"
                            >
                              {snap.timestamp.slice(0, 10)} [{snap.sourceRef}]
                            </button>
                            {snap.summary}
                          </div>
                        ))}
                      </div>

                      {unknowns.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {unknowns.slice(0, 3).map((u, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded bg-[#EFE6D2] border border-[#8A5A12]/30 text-[10px] text-[#8A5A12]"
                            >
                              Unknown: {u}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SIDE-BY-SIDE COMPARE, WEIGHT SENSITIVITY & AUDITED OVERRIDES   */}
      {/* ===================================================================== */}
      {studioTab === 'compare' && (
        <div className="space-y-5">
          {/* Interactive SVG 2x2 Quadrant Scatter Plot */}
          <OpportunityQuadrantChart
            opportunities={evaluatedList}
            selectedIds={compareIds}
            onToggleSelect={toggleCompareId}
            onSelectFeatured={selectFeaturedComparison}
            isLoading={isAnalyzingMatrix}
          />

          {/* Startup Picker for 2-4 Side-by-Side Comparison */}
          <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#14171A]">
                  Side-by-Side Startup Comparison Workspace (Select 2–4 Startups)
                </h2>
                <p className="text-[11px] text-[#626A66]">
                  Explicitly separates Opportunity Quality from Research Confidence so stealth startups with sparse public footprints are never misclassified as low-quality.
                </p>
              </div>
              {isAnalyzingMatrix && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#17694A]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Recalculating...
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {evaluatedList.map((ev) => {
                const selected = compareIds.includes(ev.startupId);
                return (
                  <button
                    key={ev.startupId}
                    type="button"
                    onClick={() => toggleCompareId(ev.startupId)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition ${
                      selected
                        ? 'bg-[#D93A0F] text-[#E4EAE7] border-[#D93A0F] font-semibold'
                        : ev.sparseDataStealthProtected
                          ? 'bg-[#EAEFEC] text-[#17694A] border-[#17694A]/45 hover:border-[#17694A]'
                          : 'bg-[#F6F4EE] text-[#3F4542] border-[#BECEC6] hover:border-[#A5B9AF]'
                    }`}
                  >
                    {ev.sparseDataStealthProtected && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          selected ? 'bg-[#E4EAE7]' : 'bg-[#17694A]'
                        }`}
                      />
                    )}
                    {ev.companyName} · Q:{ev.opportunityQuality} / C:{ev.researchConfidence}
                  </button>
                );
              })}
            </div>

            {/* Comparison Columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
              {comparedStartups.map((st) => {
                const matchedDossier = dossiers.find((d) => d.id === st.startupId);
                const overlap = st.portfolioOverlap;
                return (
                  <div
                    key={st.startupId}
                    className="rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#14171A]">{st.companyName}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-[9px] uppercase ${
                              st.lane === 'mandate_match'
                                ? 'bg-[#17694A]/15 text-[#17694A]'
                                : st.lane === 'contrarian_outlier'
                                  ? 'bg-[#8A5A12]/20 text-[#8A5A12]'
                                  : 'bg-[#B3122A]/20 text-[#B3122A]'
                            }`}
                          >
                            {st.lane.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#626A66] mt-0.5">
                          {st.sector} · {st.stage} · {st.geography}
                        </div>
                      </div>

                      {/* Quality vs Confidence Split */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-[#EAEFEC] border border-[#BECEC6] p-2.5">
                          <div className="font-mono text-[9px] uppercase text-[#626A66]">
                            Opportunity Quality
                          </div>
                          <div className="text-lg font-bold tabular-nums text-[#D93A0F]">
                            {st.opportunityQuality}
                            <span className="text-[10px] text-[#626A66]">/100</span>
                          </div>
                          {st.activeOverride && (
                            <div className="font-mono text-[9px] text-[#8A5A12]">
                              Override (Model {st.modelOpportunityQuality})
                            </div>
                          )}
                        </div>
                        <div className="rounded-lg bg-[#EAEFEC] border border-[#BECEC6] p-2.5">
                          <div className="font-mono text-[9px] uppercase text-[#626A66]">
                            Research Confidence
                          </div>
                          <div className="text-lg font-bold tabular-nums text-[#17694A]">
                            {st.researchConfidence}
                            <span className="text-[10px] text-[#626A66]">/100</span>
                          </div>
                          <div className="font-mono text-[9px] uppercase text-[#3F4542]">
                            {st.evidenceSufficiency} evidence
                          </div>
                        </div>
                      </div>

                      {st.sparseDataStealthProtected && (
                        <div className="rounded-lg bg-[#EAEFEC] border border-[#17694A]/45 px-2.5 py-2 text-[10.5px] text-[#17694A] space-y-0.5">
                          <div className="font-mono text-[9.5px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#17694A] shadow-[0_0_6px_#17694A]" />
                            SPARSE-DATA PROTECTED
                          </div>
                          <div className="text-[#9BE4DC]">
                            Stealth Fairness Guard: sparse public telemetry lowered Confidence without collapsing Quality.
                          </div>
                        </div>
                      )}

                      {st.staleMomentumWarning && (
                        <div className="rounded-lg bg-[#231910] border border-[#8A5A12]/45 px-2.5 py-1.5 text-[10.5px] text-[#8A5A12]">
                          Stale Momentum Warning ({st.signalAgeDays}d old, -{st.momentumDecayPct}% decay)
                        </div>
                      )}

                      {/* 4 Dimensions */}
                      <div className="space-y-1 text-[11px] font-mono">
                        <div className="flex justify-between">
                          <span className="text-[#626A66]">Founder Strength</span>
                          <span className="text-[#14171A]">{st.dimensions.founderStrength}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#626A66]">Thesis Alignment</span>
                          <span className="text-[#14171A]">{st.dimensions.thesisAlignment}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#626A66]">Technical Depth</span>
                          <span className="text-[#14171A]">
                            {st.dimensions.technicalDepth !== null
                              ? st.dimensions.technicalDepth
                              : 'Unobserved'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#626A66]">Commercial Momentum</span>
                          <span className="text-[#14171A]">
                            {st.dimensions.commercialMomentum !== null
                              ? st.dimensions.commercialMomentum
                              : 'Unobserved'}
                          </span>
                        </div>
                      </div>

                      {/* Portfolio Conflict / Synergy */}
                      {overlap && (
                        <div
                          className={`rounded-lg border px-2.5 py-2 text-[10.5px] ${
                            overlap.relation === 'direct_conflict'
                              ? 'bg-[#F6E4E4] border-[#B3122A]/50 text-[#14171A]'
                              : overlap.relation === 'complementary_synergy'
                                ? 'bg-[#EAEFEC] border-[#17694A]/40 text-[#17694A]'
                                : overlap.relation === 'concentration_risk'
                                  ? 'bg-[#EFE6D2] border-[#8A5A12]/40 text-[#8A5A12]'
                                  : 'bg-[#FBFAF6] border-[#D7E1DC] text-[#626A66]'
                          }`}
                        >
                          <div className="font-mono text-[9px] uppercase font-bold mb-0.5">
                            Portfolio: {overlap.relation.replace(/_/g, ' ')}
                          </div>
                          {overlap.summary}
                        </div>
                      )}

                      {/* Contradictions */}
                      {st.contradictions.length > 0 && (
                        <div className="rounded-lg bg-[#F6E4E4] border border-[#B3122A]/45 p-2 text-[10.5px] text-[#B3122A] space-y-0.5">
                          <div className="font-mono text-[9px] uppercase font-bold flex items-center gap-1">
                            <FileWarning className="h-3 w-3" /> Contradiction Detected
                          </div>
                          {st.contradictions.map((ct, idx) => (
                            <div key={idx}>{ct.description}</div>
                          ))}
                        </div>
                      )}

                      {/* Clickable Evidence Provenance */}
                      <div className="space-y-1.5 pt-2 border-t border-[#D7E1DC]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-mono text-[9.5px] uppercase text-[#626A66]">
                            Evidence Provenance ({st.evidenceLinks.length})
                          </div>
                          <button
                            type="button"
                            onClick={() => openEvidenceInspector(st.companyName)}
                            className="inline-flex items-center gap-1 font-mono text-[9px] text-[#17694A] hover:underline"
                          >
                            <Search className="h-2.5 w-2.5" />
                            Inspect All
                          </button>
                        </div>
                        {st.evidenceLinks.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openEvidenceInspector(ev.id || st.companyName)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openEvidenceInspector(ev.id || st.companyName);
                              }
                            }}
                            title={`Inspect provenance for ${ev.id || st.companyName}`}
                            className="group rounded-lg bg-[#FBFAF6] hover:bg-[#DFE6E2] border border-[#D7E1DC] hover:border-[#17694A]/55 p-2 text-[10.5px] cursor-pointer transition"
                          >
                            <div className="flex items-center justify-between gap-1 font-mono text-[9px]">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEvidenceInspector(ev.id || st.companyName);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#DFE6E2] group-hover:bg-[#EAEFEC] border border-[#B3C6BC] group-hover:border-[#17694A]/50 text-[#8A5A12] group-hover:text-[#17694A] font-semibold transition"
                              >
                                <FileCheck2 className="h-2.5 w-2.5 shrink-0" />
                                {ev.id}
                              </button>
                              <div className="flex items-center gap-1.5">
                                {ev.sourceUrl ? (
                                  <a
                                    href={ev.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-0.5 text-[#17694A] hover:underline"
                                  >
                                    Source <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                ) : (
                                  <span className="text-[#626A66] group-hover:text-[#3F4542]">
                                    {ev.classification}
                                  </span>
                                )}
                                <span className="text-[#17694A] opacity-0 group-hover:opacity-100 transition">
                                  Inspect →
                                </span>
                              </div>
                            </div>
                            <div className="text-[#3F4542] group-hover:text-[#14171A] mt-1 line-clamp-2 transition">
                              {ev.excerpt}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {matchedDossier && (
                      <button
                        type="button"
                        onClick={() => onSelectDossier(matchedDossier)}
                        className="w-full py-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-[11px] font-medium text-[#14171A]"
                      >
                        Open Full Dossier Drawer
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Weight Sensitivity & Manual Override */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Weight Sliders + Live Sensitivity Table */}
            <div className="xl:col-span-7 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#14171A] flex items-center gap-1.5">
                    <Sliders className="h-4 w-4 text-[#D93A0F]" />
                    Configurable Fund Weights &amp; Live Sensitivity Analysis
                  </h3>
                  <p className="text-[11px] text-[#626A66]">
                    Inspect exact rank deltas across alternative institutional weighting profiles.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_WEIGHT_PROFILES.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => {
                        setWeights({ ...prof.weights });
                        void runOpportunityAnalysis(prof.weights);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-[10.5px] text-[#8A5A12]"
                    >
                      {prof.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    { key: 'founderStrength', label: 'Founder', pct: totalWeightsPct.founder },
                    { key: 'thesisAlignment', label: 'Thesis', pct: totalWeightsPct.thesis },
                    { key: 'technicalDepth', label: 'Tech Depth', pct: totalWeightsPct.tech },
                    { key: 'commercialMomentum', label: 'Momentum', pct: totalWeightsPct.commercial },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3 space-y-1.5"
                  >
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[#3F4542]">{item.label}</span>
                      <span className="text-[#D93A0F] font-bold">{item.pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={70}
                      value={item.pct}
                      onChange={(e) => handleApplyWeightSlider(item.key, Number(e.target.value))}
                      onMouseUp={() => void runOpportunityAnalysis()}
                      onTouchEnd={() => void runOpportunityAnalysis()}
                      className="w-full accent-[#D93A0F]"
                    />
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#D7E1DC] font-mono text-[10px] uppercase text-[#626A66]">
                      <th className="py-2 pr-3">Startup</th>
                      <th className="py-2 px-2">Base Rank</th>
                      <th className="py-2 px-2">Founder-1st Δ</th>
                      <th className="py-2 px-2">Traction-1st Δ</th>
                      <th className="py-2 px-2">Thesis-Strict Δ</th>
                      <th className="py-2 pl-2 text-right">Stability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFE6E2]">
                    {sensitivityRows.map((row) => {
                      const fDelta =
                        row.profileResults.find((p) => p.profileId === 'founder_first')
                          ?.rankDelta ?? 0;
                      const tDelta =
                        row.profileResults.find((p) => p.profileId === 'traction_first')
                          ?.rankDelta ?? 0;
                      const sDelta =
                        row.profileResults.find((p) => p.profileId === 'thesis_strict')
                          ?.rankDelta ?? 0;
                      const fmtDelta = (d: number) =>
                        d > 0 ? `+${d}` : d < 0 ? `${d}` : '0';
                      const deltaCls = (d: number) =>
                        d > 0
                          ? 'text-[#17694A]'
                          : d < 0
                            ? 'text-[#B3122A]'
                            : 'text-[#626A66]';
                      return (
                        <tr key={row.startupId} className="hover:bg-[#E1E8E4]">
                          <td className="py-2 pr-3 font-medium text-[#14171A]">
                            {row.companyName}
                          </td>
                          <td className="py-2 px-2 font-mono text-[#8A5A12]">
                            #{row.baseRank} ({row.baseQuality})
                          </td>
                          <td className={`py-2 px-2 font-mono ${deltaCls(fDelta)}`}>
                            {fmtDelta(fDelta)}
                          </td>
                          <td className={`py-2 px-2 font-mono ${deltaCls(tDelta)}`}>
                            {fmtDelta(tDelta)}
                          </td>
                          <td className={`py-2 px-2 font-mono ${deltaCls(sDelta)}`}>
                            {fmtDelta(sDelta)}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono text-[#14171A]">
                            {row.rankStabilityScore}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audited Manual Score Override Ledger */}
            <div className="xl:col-span-5 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-[#14171A]">
                  Audited Partner Score Override Ledger
                </h3>
                <p className="text-[11px] text-[#626A66]">
                  Partner/Admin only. Requires documented investment reasoning (&ge;12 chars) and preserves original model score.
                </p>
              </div>

              <form onSubmit={(e) => void handleSubmitOverride(e)} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={overrideTargetId}
                    onChange={(e) => setOverrideTargetId(e.target.value)}
                    className="col-span-2 px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                  >
                    {evaluatedList.map((e) => (
                      <option key={e.startupId} value={e.startupId}>
                        {e.companyName} (Model {e.modelOpportunityQuality})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={overrideScore}
                    onChange={(e) => setOverrideScore(e.target.value)}
                    placeholder="Score"
                    className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Documented partner reasoning (e.g. Backchannel confirmed 3 Fortune-500 LOIs not yet public)..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
                <button
                  type="submit"
                  disabled={isSubmittingOverride}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
                >
                  {isSubmittingOverride ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Commit Audited Partner Override
                </button>
              </form>

              <div className="space-y-2 pt-2 border-t border-[#D7E1DC] max-h-48 overflow-y-auto">
                {scoreOverrides.length === 0 ? (
                  <div className="text-[11px] text-[#626A66]">No manual overrides recorded yet.</div>
                ) : (
                  scoreOverrides.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-2.5 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold text-[#14171A]">{o.companyName}</span>
                        <span className="text-[#8A5A12]">
                          {o.previousQualityScore} → {o.overriddenQualityScore}
                        </span>
                      </div>
                      <div className="text-[#3F4542]">{o.reason}</div>
                      <div className="font-mono text-[9.5px] text-[#626A66]">
                        {o.actorEmail} ({o.actorRole}) · {o.active ? 'ACTIVE' : 'SUPERSEDED'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: PRE-CONSENSUS MARKET MAP, CONTRARIAN LANE & PORTFOLIO OVERLAP  */}
      {/* ===================================================================== */}
      {studioTab === 'market_portfolio' && (
        <div className="space-y-5">
          {/* Emerging Category Market Map */}
          {marketMap && (
            <>
              <div className="rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#14171A]">
                    Pre-Consensus Emerging Category Market Map
                  </h2>
                  <p className="text-[11px] text-[#626A66]">
                    Clusters discovered opportunities by technical/market architecture and distinguishes pre-consensus waves from crowded consensus.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {marketMap.clusters.map((cl) => (
                    <div
                      key={cl.clusterId}
                      className="rounded-xl bg-[#F6F4EE] border border-[#BECEC6] p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[#14171A]">{cl.clusterName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[9px] uppercase shrink-0 ${
                            cl.maturity === 'pre_consensus'
                              ? 'bg-[#17694A]/15 text-[#17694A]'
                              : cl.maturity === 'crowded'
                                ? 'bg-[#B3122A]/20 text-[#B3122A]'
                                : 'bg-[#8A5A12]/20 text-[#8A5A12]'
                          }`}
                        >
                          {cl.maturity.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-[#626A66]">
                        <span>Avg Q: {cl.avgQuality}</span>
                        <span>Avg C: {cl.avgConfidence}</span>
                        <span>Pre-Consensus: {cl.preConsensusRatioPct}%</span>
                      </div>
                      <div className="space-y-1 pt-1 border-t border-[#DFE6E2]">
                        {cl.startups.map((st) => (
                          <div
                            key={st.startupId}
                            className="flex items-center justify-between text-[11px]"
                          >
                            <span className="text-[#14171A] truncate pr-2">{st.companyName}</span>
                            <span className="font-mono text-[10px] text-[#8A5A12] shrink-0">
                              Q:{st.opportunityQuality} · C:{st.researchConfidence}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mandate Match Lane vs Contrarian Outlier Lane */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#FBFAF6] border border-[#17694A]/35 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#17694A]">
                      Mandate Match Lane ({marketMap.mandateMatchLane.length})
                    </h3>
                    <span className="font-mono text-[10px] text-[#626A66]">CORE MANDATE FIT</span>
                  </div>
                  <div className="space-y-2">
                    {marketMap.mandateMatchLane.map((item) => (
                      <div
                        key={item.startupId}
                        className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#14171A]">{item.companyName}</span>
                            {item.sparseDataStealthProtected && (
                              <span className="px-1.5 py-0.5 rounded bg-[#17694A]/15 border border-[#17694A]/40 font-mono text-[9px] text-[#17694A]">
                                SPARSE-DATA PROTECTED
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#626A66]">
                            <span>
                              {item.sector} · {item.stage} · {item.evidenceSufficiency} evidence
                            </span>
                            {item.evidenceLinks[0] && (
                              <button
                                type="button"
                                onClick={() =>
                                  openEvidenceInspector(
                                    item.evidenceLinks[0]?.id || item.companyName
                                  )
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E3EAE6] hover:bg-[#EAEFEC] border border-[#B3C6BC] hover:border-[#17694A]/50 font-mono text-[9px] text-[#8A5A12] hover:text-[#17694A] transition"
                                title={`Inspect provenance ${item.evidenceLinks[0].id}`}
                              >
                                <FileCheck2 className="h-2.5 w-2.5" />
                                {item.evidenceLinks[0].id}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono text-[11px] shrink-0">
                          <div className="text-[#D93A0F] font-bold">Q {item.opportunityQuality}</div>
                          <div className="text-[#17694A]">C {item.researchConfidence}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FBFAF6] border border-[#8A5A12]/40 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#8A5A12]">
                      Contrarian Outlier Lane ({marketMap.contrarianOutlierLane.length})
                    </h3>
                    <span className="font-mono text-[10px] text-[#626A66]">
                      DISTINCT FROM MANDATE MATCH
                    </span>
                  </div>
                  {marketMap.contrarianOutlierLane.length === 0 ? (
                    <div className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3 text-xs text-[#626A66]">
                      No contrarian outliers outside core keywords in this batch. Harvest adjacent sectors or add stealth founders to populate exploratory outliers.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {marketMap.contrarianOutlierLane.map((item) => (
                        <div
                          key={item.startupId}
                          className="rounded-xl bg-[#F6F4EE] border border-[#8A5A12]/30 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#14171A]">{item.companyName}</span>
                            <div className="flex items-center gap-2">
                              {item.evidenceLinks[0] && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEvidenceInspector(
                                      item.evidenceLinks[0]?.id || item.companyName
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E3EAE6] hover:bg-[#EAEFEC] border border-[#B3C6BC] hover:border-[#17694A]/50 font-mono text-[9px] text-[#8A5A12] hover:text-[#17694A] transition"
                                  title={`Inspect provenance ${item.evidenceLinks[0].id}`}
                                >
                                  <FileCheck2 className="h-2.5 w-2.5" />
                                  {item.evidenceLinks[0].id}
                                </button>
                              )}
                              <span className="font-mono text-[10px] text-[#8A5A12]">
                                Q {item.opportunityQuality} · Thesis {item.dimensions.thesisAlignment}
                              </span>
                            </div>
                          </div>
                          <p className="text-[11px] text-[#3F4542]">{item.contrarianRationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Portfolio-Aware Conflict & Synergy Importer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => void handleImportPortfolio(e)}
              className="xl:col-span-5 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-3"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-[#14171A] flex items-center gap-1.5">
                  <Upload className="h-4 w-4 text-[#D93A0F]" />
                  Import Fund Portfolio Companies (CSV)
                </h3>
                <p className="text-[11px] text-[#626A66]">
                  Compares every discovered startup for Direct Conflict, Concentration Risk, or Complementary Synergy while enforcing restricted-room ACLs.
                </p>
              </div>
              <textarea
                rows={5}
                value={portfolioCsvInput}
                onChange={(e) => setPortfolioCsvInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[11px] font-mono text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
              />
              <button
                type="submit"
                disabled={isImportingPortfolio}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
              >
                {isImportingPortfolio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Layers className="h-3.5 w-3.5" />
                )}
                Import Holdings &amp; Re-Run Conflict Matrix
              </button>
            </form>

            <div className="xl:col-span-7 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#14171A]">
                  Active Portfolio Holdings ({portfolioCompanies.length} Permitted)
                </h3>
                {restrictedPortfolioHidden > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EFE6D2] border border-[#8A5A12]/40 font-mono text-[10px] text-[#8A5A12]">
                    {restrictedPortfolioHidden} restricted holding(s) protected by ACL
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {portfolioCompanies.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[#14171A]">{p.companyName}</span>
                      {p.restrictedRoomId && (
                        <span className="px-1.5 py-0.5 rounded bg-[#B3122A]/15 font-mono text-[9px] text-[#B3122A]">
                          {p.restrictedRoomId}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#8A5A12]">
                      {p.sector} · {p.stage} · {p.geography}
                    </div>
                    <div className="text-[10.5px] text-[#626A66] line-clamp-2">{p.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: MERIDIANVC HANDOFF & FEEDBACK LOOP SYNC                        */}
      {/* ===================================================================== */}
      {studioTab === 'handoff' && (
        <div className="space-y-5">
          {/* Discovery Precision Telemetry Strip */}
          {precisionMetrics && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="rounded-xl bg-[#FBFAF6] border border-[#BECEC6] p-3.5">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  Promoted Packets
                </div>
                <div className="text-xl font-bold tabular-nums text-[#14171A]">
                  {precisionMetrics.totalPromoted}
                </div>
              </div>
              <div className="rounded-xl bg-[#FBFAF6] border border-[#BECEC6] p-3.5">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  IC Progression Rate
                </div>
                <div className="text-xl font-bold tabular-nums text-[#17694A]">
                  {precisionMetrics.icProgressionRatePct !== null
                    ? `${precisionMetrics.icProgressionRatePct}%`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#FBFAF6] border border-[#BECEC6] p-3.5">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  Thesis Precision
                </div>
                <div className="text-xl font-bold tabular-nums text-[#D93A0F]">
                  {precisionMetrics.thesisPrecisionPct !== null
                    ? `${precisionMetrics.thesisPrecisionPct}%`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#FBFAF6] border border-[#BECEC6] p-3.5">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  Missing Evidence Flags
                </div>
                <div className="text-xl font-bold tabular-nums text-[#8A5A12]">
                  {precisionMetrics.missingEvidenceCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#FBFAF6] border border-[#BECEC6] p-3.5">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  Feedback Synced
                </div>
                <div className="text-xl font-bold tabular-nums text-[#14171A]">
                  {precisionMetrics.totalFeedbackReceived}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Promote to MeridianVC */}
            <form
              onSubmit={(e) => void handlePromoteToMeridian(e)}
              className="xl:col-span-6 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-[#14171A]">
                  Promote Qualified Startup → MeridianVC
                </h2>
                <p className="text-[11px] text-[#626A66]">
                  Serializes &amp; persists an <code>ascension-handoff-1.0</code> packet with verified signals, knownUnknowns, and researchPriorities.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                    Startup to Promote
                  </label>
                  <select
                    value={promoteStartupId}
                    onChange={(e) => setPromoteStartupId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                  >
                    {evaluatedList.map((e) => (
                      <option key={e.startupId} value={e.startupId}>
                        {e.companyName} (Q:{e.opportunityQuality} · C:{e.researchConfidence})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                    Check ($M)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={promoteCheckM}
                    onChange={(e) => setPromoteCheckM(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Optional MeridianVC Live Endpoint URL (SSRF-Protected)
                </label>
                <input
                  type="text"
                  value={promoteEndpointUrl}
                  onChange={(e) => setPromoteEndpointUrl(e.target.value)}
                  placeholder="Leave blank for persistent transferable JSON packet"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                />
              </div>

              <button
                type="submit"
                disabled={isPromoting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
              >
                {isPromoting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Build &amp; Persist Handoff Packet
              </button>

              {latestPromotedPacket && (
                <div className="rounded-xl bg-[#F6F4EE] border border-[#17694A]/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#17694A]">
                      {latestPromotedPacket.packetId} · {latestPromotedPacket.schemaVersion}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEvidenceInspector(latestPromotedPacket.companyName)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EAEFEC] border border-[#17694A]/45 text-[10px] text-[#17694A] hover:bg-[#17694A]/20 transition"
                      >
                        <FileCheck2 className="h-3 w-3" /> Evidence
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            JSON.stringify(latestPromotedPacket, null, 2)
                          );
                          onShowToast('Copied ascension-handoff-1.0 packet JSON.');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#DFE6E2] text-[10px] text-[#14171A]"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerJsonDownload(
                            `${latestPromotedPacket.packetId}-meridian-handoff.json`,
                            latestPromotedPacket
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#DFE6E2] text-[10px] text-[#14171A]"
                      >
                        <Download className="h-3 w-3" /> JSON
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#3F4542]">
                    {latestPromotedPacket.companyName} · Match {latestPromotedPacket.thesisMatchScore}/100 · Confidence {latestPromotedPacket.researchConfidence}/100 · {latestPromotedPacket.signals.length} signal(s) · {latestPromotedPacket.knownUnknowns.length} unknown(s)
                  </div>
                  {uxLayer === 'advanced' && (
                    <pre className="max-h-40 overflow-auto rounded bg-black/40 p-2 font-mono text-[10px] text-[#3F4542]">
                      {JSON.stringify(latestPromotedPacket, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </form>

            {/* MeridianVC Feedback Ingestion */}
            <div className="xl:col-span-6 rounded-2xl bg-[#FBFAF6] border border-[#BECEC6] p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#14171A]">
                  MeridianVC IC Feedback Loop Ingestion
                </h2>
                <p className="text-[11px] text-[#626A66]">
                  Ingests <code>MeridianFeedbackToRadar</code> outcomes into org sourcing memory &amp; Loop E precision tracking.
                </p>
              </div>

              <form onSubmit={(e) => void handleIngestMeridianFeedback(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={fbPacketId}
                    onChange={(e) => setFbPacketId(e.target.value)}
                    placeholder="Packet ID (pkt_...)"
                    className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
                  />
                  <input
                    type="text"
                    value={fbCompanyName}
                    onChange={(e) => setFbCompanyName(e.target.value)}
                    placeholder="Company name"
                    className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                  />
                  <select
                    value={fbStatus}
                    onChange={(e) => setFbStatus(e.target.value as MeridianFeedbackStatus)}
                    className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                  >
                    <option value="progressed">progressed</option>
                    <option value="rejected">rejected</option>
                    <option value="thesis_mismatch">thesis_mismatch</option>
                    <option value="missing_evidence">missing_evidence</option>
                    <option value="mandate_update">mandate_update</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={fbReason}
                  onChange={(e) => setFbReason(e.target.value)}
                  placeholder="IC decision rationale (e.g. Progressed to deep diligence after verifying 138% NRR)"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                />
                <input
                  type="text"
                  value={fbMissingEvidence}
                  onChange={(e) => setFbMissingEvidence(e.target.value)}
                  placeholder="Optional missing evidence items (comma-separated)"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                />
                <button
                  type="submit"
                  disabled={isSubmittingFeedback}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] hover:bg-[#3AD5C7] text-xs font-semibold text-[#E4EAE7] disabled:opacity-50"
                >
                  {isSubmittingFeedback ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" />
                  )}
                  Sync Feedback into Sourcing Memory
                </button>
              </form>

              <div className="space-y-2 pt-2 border-t border-[#D7E1DC] max-h-56 overflow-y-auto">
                <div className="font-mono text-[10px] uppercase text-[#626A66]">
                  Recent Synced Feedback ({feedbackLog.length}) · Stored Packets ({handoffPackets.length})
                </div>
                {feedbackLog.length === 0 ? (
                  <div className="text-[11px] text-[#626A66]">
                    No MeridianVC feedback synced yet. Promote a startup and log an IC outcome above.
                  </div>
                ) : (
                  feedbackLog.map((fb, idx) => (
                    <div
                      key={`${fb.packetId}-${idx}`}
                      className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] p-2.5 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="font-bold text-[#14171A]">
                          {fb.companyName} ({fb.packetId})
                        </span>
                        <span
                          className={`uppercase px-1.5 py-0.5 rounded ${
                            fb.status === 'progressed'
                              ? 'bg-[#17694A]/15 text-[#17694A]'
                              : fb.status === 'missing_evidence' || fb.status === 'mandate_update'
                                ? 'bg-[#8A5A12]/20 text-[#8A5A12]'
                                : 'bg-[#B3122A]/20 text-[#B3122A]'
                          }`}
                        >
                          {fb.status}
                        </span>
                      </div>
                      <div className="text-[#3F4542]">{fb.reason}</div>
                      {fb.missingEvidence && fb.missingEvidence.length > 0 && (
                        <div className="text-[10px] text-[#8A5A12] flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          Missing: {fb.missingEvidence.join(', ')}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle safeguard notice */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#626A66] px-1">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-[#D93A0F]" />
          Ascension Epistemic Guard: Quality and Research Confidence are tracked independently; mandates never auto-mutate.
        </span>
      </div>
    </div>
  );
}
