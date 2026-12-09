'use client';

// Bklit-Inspired Institutional Interactive Area Chart
// Zero-dependency SVG spline renderer (Fritsch-Carlson monotoneX cubic spline)
// featuring restrained gradient area fills, dashed projection tails, vertical crosshair
// + floating editorial tooltip, event markers, range selector, loading->ready clip-reveal
// choreography via Anime.js v4, keyboard navigation, and strict prefers-reduced-motion support.

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { animate, cleanInlineStyles } from 'animejs';
import { Loader2 } from 'lucide-react';
import {
  MOTION_TOKENS,
  isReducedMotionPreferred,
  usePrefersReducedMotion,
} from '@/lib/motion/animeMotion';

export interface BklitChartSeries {
  key: string;
  label: string;
  color: string;
  /** Top gradient fill opacity (default 0.22 for primary, 0.12 for secondary) */
  fillOpacity?: number;
  strokeWidth?: number;
  /** Render solid before this index and dashed (forecast/incomplete tail) from this index onward */
  dashedFromIndex?: number;
  /** Render as dashed line only (no fill) */
  dashed?: boolean;
  /** Value formatter override for tooltip */
  formatValue?: (val: number) => string;
}

export interface BklitChartPoint {
  label: string;
  sublabel?: string;
  values: Record<string, number | null | undefined>;
}

export interface BklitChartMarker {
  /** Data point index to anchor this marker */
  index: number;
  title: string;
  description?: string;
  color?: string;
  badge?: string;
}

export interface BklitReferenceLine {
  value: number;
  label: string;
  color?: string;
}

export interface BklitRangeOption {
  key: string;
  label: string;
  /** Slice data to first N points or custom start/end indices */
  startIndex?: number;
  endIndex?: number;
}

export interface BklitAreaChartProps {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  sourceNote?: string;
  data: BklitChartPoint[];
  series: BklitChartSeries[];
  markers?: BklitChartMarker[];
  referenceLine?: BklitReferenceLine | null;
  ranges?: BklitRangeOption[];
  defaultRangeKey?: string;
  /** Loading-to-ready choreography inspired by Bklit AreaChart */
  status?: 'loading' | 'ready';
  loadingLabel?: string;
  /** Calm non-blocking inline status indicator while updating existing curves */
  isUpdating?: boolean;
  /** Optional per-point categorical/editorial annotations shown inside the date tooltip */
  pointAnnotations?: Array<string | null>;
  height?: number;
  yAxisFormatter?: (val: number) => string;
  valueFormatter?: (val: number) => string;
  allowSeriesToggle?: boolean;
  ariaLabel?: string;
  className?: string;
}

interface Coord {
  x: number;
  y: number;
}

/**
 * Fritsch-Carlson Monotone Cubic Hermite Spline (equivalent to d3.curveMonotoneX).
 * Guarantees smooth institutional curves with zero synthetic overshoot between points.
 */
function buildMonotoneSplinePath(pts: Coord[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  }

  const n = pts.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.0001, pts[i + 1].x - pts[i].x);
    const dyi = pts[i + 1].y - pts[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const mPrev = slopes[i - 1];
    const mNext = slopes[i];
    if (mPrev * mNext <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / mPrev + w2 / mNext);
    }
  }

  // Clamp tangents for strict monotonicity
  for (let i = 0; i < n - 1; i++) {
    const m = slopes[i];
    if (Math.abs(m) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m;
      const b = tangents[i + 1] / m;
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        tangents[i] = t * a * m;
        tangents[i + 1] = t * b * m;
      }
    }
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const cp1x = pts[i].x + step;
    const cp1y = pts[i].y + tangents[i] * step;
    const cp2x = pts[i + 1].x - step;
    const cp2y = pts[i + 1].y - tangents[i + 1] * step;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function buildAreaFromLine(pts: Coord[], baselineY: number): string {
  if (pts.length < 2) return '';
  const line = buildMonotoneSplinePath(pts);
  const last = pts[pts.length - 1];
  const first = pts[0];
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

function defaultFmt(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('en-IN');
  return Number(v.toFixed(1)).toLocaleString('en-IN');
}

export function BklitAreaChart({
  title,
  subtitle,
  eyebrow,
  sourceNote,
  data,
  series,
  markers = [],
  referenceLine = null,
  ranges,
  defaultRangeKey,
  status = 'ready',
  loadingLabel = 'Synthesising verified trajectory...',
  isUpdating = false,
  pointAnnotations,
  height = 248,
  yAxisFormatter = defaultFmt,
  valueFormatter = defaultFmt,
  allowSeriesToggle = true,
  ariaLabel,
  className = '',
}: BklitAreaChartProps) {
  const uid = useId().replace(/:/g, '');
  const reducedMotion = usePrefersReducedMotion();
  const clipRectRef = useRef<SVGRectElement | null>(null);
  const dataGroupRef = useRef<SVGGElement | null>(null);
  const hasRevealedRef = useRef<boolean>(false);
  const revealFingerprintRef = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeRangeKey, setActiveRangeKey] = useState<string>(
    defaultRangeKey ?? ranges?.[ranges.length - 1]?.key ?? 'all'
  );
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [lockedIdx, setLockedIdx] = useState<number | null>(null);

  const rangeSlice = useMemo(() => {
    if (!ranges || ranges.length === 0) return { start: 0, end: data.length };
    const found = ranges.find((r) => r.key === activeRangeKey);
    if (!found) return { start: 0, end: data.length };
    const start = Math.max(0, found.startIndex ?? 0);
    const end = Math.min(data.length, found.endIndex ?? data.length);
    return { start, end: Math.max(start + 1, end) };
  }, [activeRangeKey, data.length, ranges]);

  const visibleData = useMemo(
    () => data.slice(rangeSlice.start, rangeSlice.end),
    [data, rangeSlice]
  );

  const visiblePointAnnotations = useMemo(
    () => (pointAnnotations ? pointAnnotations.slice(rangeSlice.start, rangeSlice.end) : null),
    [pointAnnotations, rangeSlice]
  );

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys.has(s.key)),
    [hiddenKeys, series]
  );

  const visibleMarkers = useMemo(
    () =>
      markers
        .filter((m) => m.index >= rangeSlice.start && m.index < rangeSlice.end)
        .map((m) => ({ ...m, localIndex: m.index - rangeSlice.start })),
    [markers, rangeSlice]
  );

  // Clean responsive SVG coordinate box
  const VB_W = 760;
  const VB_H = Math.max(190, height);
  const PAD = { top: visibleMarkers.length > 0 ? 30 : 18, right: 20, bottom: 30, left: 56 };
  const plotW = VB_W - PAD.left - PAD.right;
  const plotH = VB_H - PAD.top - PAD.bottom;
  const baselineY = PAD.top + plotH;

  // Compute Y domain strictly from real values (+ optional reference line)
  const { minY, maxY, yTicks } = useMemo(() => {
    const vals: number[] = [];
    for (const row of visibleData) {
      for (const s of visibleSeries) {
        const v = row.values[s.key];
        if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      }
    }
    if (referenceLine && Number.isFinite(referenceLine.value)) {
      vals.push(referenceLine.value);
    }
    if (vals.length === 0) {
      return { minY: 0, maxY: 100, yTicks: [0, 25, 50, 75, 100] };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const low = rawMin < 0 ? rawMin * 1.12 : 0;
    const high = rawMax <= low ? low + 10 : rawMax * 1.12;
    const span = high - low;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => low + span * t);
    return { minY: low, maxY: high, yTicks: ticks };
  }, [referenceLine, visibleData, visibleSeries]);

  const xFor = (idx: number) => {
    if (visibleData.length <= 1) return PAD.left + plotW / 2;
    return PAD.left + (idx / (visibleData.length - 1)) * plotW;
  };

  const yFor = (val: number) => {
    const norm = (val - minY) / Math.max(1e-6, maxY - minY);
    return baselineY - Math.max(0, Math.min(1, norm)) * plotH;
  };

  // Build solid + dashed-tail path segments per series
  const seriesPaths = useMemo(() => {
    return visibleSeries.map((s) => {
      const allPts: Array<Coord & { idx: number; val: number }> = [];
      visibleData.forEach((row, idx) => {
        const v = row.values[s.key];
        if (typeof v === 'number' && Number.isFinite(v)) {
          allPts.push({ x: xFor(idx), y: yFor(v), idx, val: v });
        }
      });

      const localDashedFrom =
        s.dashedFromIndex !== undefined
          ? Math.max(0, s.dashedFromIndex - rangeSlice.start)
          : undefined;

      if (s.dashed) {
        return {
          series: s,
          allPts,
          solidLine: '',
          solidArea: '',
          dashedLine: buildMonotoneSplinePath(allPts),
          dashedArea: '',
        };
      }

      if (localDashedFrom !== undefined && localDashedFrom >= 0 && localDashedFrom < visibleData.length) {
        const solidPts = localDashedFrom > 0 ? allPts.filter((p) => p.idx <= localDashedFrom) : [];
        const tailPts = allPts.filter((p) => p.idx >= localDashedFrom);
        return {
          series: s,
          allPts,
          solidLine: solidPts.length >= 2 ? buildMonotoneSplinePath(solidPts) : '',
          solidArea: solidPts.length >= 2 ? buildAreaFromLine(solidPts, baselineY) : '',
          dashedLine: buildMonotoneSplinePath(tailPts),
          dashedArea: buildAreaFromLine(tailPts, baselineY),
        };
      }

      return {
        series: s,
        allPts,
        solidLine: buildMonotoneSplinePath(allPts),
        solidArea: buildAreaFromLine(allPts, baselineY),
        dashedLine: '',
        dashedArea: '',
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleData, visibleSeries, minY, maxY, rangeSlice.start, VB_H]);

  // Smooth transitions without unnecessary full re-animation:
  // 1) Play the 720ms left-to-right clipRect reveal ONCE on initial loading->ready (or mount->ready).
  // 2) On subsequent filter/range/series/data updates while already ready, keep clipRect at full VB_W
  //    and apply a restrained 200ms opacity cross-fade ([0.82, 1]) on dataGroupRef.
  //    Strictly 0ms under prefers-reduced-motion.
  const dataFingerprint = useMemo(() => {
    const seriesKeys = visibleSeries.map((s) => s.key).join(',');
    const valuesSig = visibleData
      .map((pt) => `${pt.label}:${visibleSeries.map((s) => pt.values[s.key] ?? '').join('/')}`)
      .join('|');
    return `${status}:${activeRangeKey}:${seriesKeys}:${valuesSig}`;
  }, [status, activeRangeKey, visibleData, visibleSeries]);

  useEffect(() => {
    const rect = clipRectRef.current;
    if (!rect) return;

    if (status === 'loading') {
      hasRevealedRef.current = false;
      revealFingerprintRef.current = null;
      rect.setAttribute('width', String(VB_W));
      if (dataGroupRef.current) {
        dataGroupRef.current.style.opacity = '';
      }
      return;
    }

    const isInitialReveal =
      !hasRevealedRef.current &&
      (revealFingerprintRef.current === null || revealFingerprintRef.current === dataFingerprint);

    if (isInitialReveal) {
      revealFingerprintRef.current = dataFingerprint;
      if (reducedMotion || isReducedMotionPreferred()) {
        rect.setAttribute('width', String(VB_W));
        hasRevealedRef.current = true;
        revealFingerprintRef.current = null;
        return;
      }
      rect.setAttribute('width', '0');
      const anim = animate(rect, {
        width: [0, VB_W],
        duration: MOTION_TOKENS.chartRevealMs,
        ease: MOTION_TOKENS.easeChartReveal,
        onComplete: () => {
          hasRevealedRef.current = true;
          revealFingerprintRef.current = null;
          rect.setAttribute('width', String(VB_W));
        },
      });
      return () => {
        anim.pause();
      };
    }

    // Subsequent update while already ready: keep full clip width + subtle 200ms cross-fade
    hasRevealedRef.current = true;
    revealFingerprintRef.current = null;
    rect.setAttribute('width', String(VB_W));

    const group = dataGroupRef.current;
    if (!group) return;
    if (reducedMotion || isReducedMotionPreferred()) {
      group.style.opacity = '';
      return;
    }
    const fadeAnim = animate(group, {
      opacity: [0.82, 1],
      duration: 200,
      ease: MOTION_TOKENS.easeEditorial,
      onComplete: () => cleanInlineStyles(fadeAnim),
    });
    return () => {
      fadeAnim.pause();
      cleanInlineStyles(fadeAnim);
    };
  }, [dataFingerprint, reducedMotion, status, VB_W]);

  // Reset hover/locked index if range shrinks or changes
  useEffect(() => {
    if (hoverIdx !== null && hoverIdx >= visibleData.length) {
      setHoverIdx(null);
    }
    if (lockedIdx !== null && lockedIdx >= visibleData.length) {
      setLockedIdx(null);
    }
  }, [hoverIdx, lockedIdx, visibleData.length]);

  useEffect(() => {
    setLockedIdx(null);
  }, [activeRangeKey]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (status === 'loading' || visibleData.length === 0) return;
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * VB_W;
    const clamped = Math.max(PAD.left, Math.min(PAD.left + plotW, relX));
    const ratio = visibleData.length > 1 ? (clamped - PAD.left) / plotW : 0;
    const idx = Math.round(ratio * (visibleData.length - 1));
    setHoverIdx(Math.max(0, Math.min(visibleData.length - 1, idx)));
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (status === 'loading' || visibleData.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setLockedIdx(null);
      setHoverIdx((prev) =>
        prev === null ? 0 : Math.min(visibleData.length - 1, prev + 1)
      );
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setLockedIdx(null);
      setHoverIdx((prev) =>
        prev === null ? visibleData.length - 1 : Math.max(0, prev - 1)
      );
    } else if (e.key === 'Escape') {
      setHoverIdx(null);
      setLockedIdx(null);
    }
  };

  const toggleSeries = (key: string) => {
    if (!allowSeriesToggle || status === 'loading') return;
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (series.length - next.size > 1) {
        // Keep at least one series visible
        next.add(key);
      }
      return next;
    });
  };

  const activeIdx = hoverIdx ?? lockedIdx;
  const activePoint = activeIdx !== null ? visibleData[activeIdx] : null;
  const activeX = activeIdx !== null ? xFor(activeIdx) : 0;
  const activeMarkersAtHover =
    activeIdx !== null ? visibleMarkers.filter((m) => m.localIndex === activeIdx) : [];
  const activeAnnotation =
    activeIdx !== null && visiblePointAnnotations
      ? visiblePointAnnotations[activeIdx] ?? null
      : null;

  // X-axis label thinning so labels never collide on mobile or long ranges
  const xTickIndices = useMemo(() => {
    const n = visibleData.length;
    if (n <= 6) return visibleData.map((_, i) => i);
    const step = Math.ceil((n - 1) / 5);
    const idxs: number[] = [];
    for (let i = 0; i < n; i += step) idxs.push(i);
    if (idxs[idxs.length - 1] !== n - 1) idxs.push(n - 1);
    return idxs;
  }, [visibleData]);

  // Smooth baseline loading wave path (static when reduced-motion is preferred)
  const loadingWavePath = useMemo(() => {
    const midY = PAD.top + plotH * 0.56;
    const pts: Coord[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const x = PAD.left + (i / steps) * plotW;
      const y = midY + Math.sin(i * 0.85) * 10;
      pts.push({ x, y });
    }
    return buildMonotoneSplinePath(pts);
  }, [PAD.left, PAD.top, plotH, plotW]);

  return (
    <div className={`espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5 ${className}`}>
      {/* Header Row: Title + Updating Pill + Range Selector + Series Toggles */}
      {(title || eyebrow || (ranges && ranges.length > 0) || series.length > 1 || isUpdating) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {eyebrow && (
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7D786F]">
                  {eyebrow}
                </div>
              )}
              {isUpdating && status === 'ready' && (
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#EEF2FF] border border-[#D6E0FF] font-mono text-[9.5px] font-medium text-[#254EDB]"
                >
                  <Loader2
                    className={`h-2.5 w-2.5 shrink-0 ${reducedMotion ? '' : 'animate-spin motion-reduce:animate-none'}`}
                    aria-hidden="true"
                  />
                  <span>Updating...</span>
                </span>
              )}
            </div>
            {title && (
              <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[#1C1B18] tracking-tight mt-0.5">
                {title}
              </h3>
            )}
            {subtitle && <p className="text-[11.5px] text-[#66625A] mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Series Legend Pills */}
            {series.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {series.map((s) => {
                  const hidden = hiddenKeys.has(s.key);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      disabled={!allowSeriesToggle || status === 'loading'}
                      onClick={() => toggleSeries(s.key)}
                      aria-pressed={!hidden}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-medium transition interactive-press disabled:opacity-70 ${
                        hidden
                          ? 'bg-[#FAF8F3] border-[#E6E1D6] text-[#9A948A] line-through'
                          : 'bg-white border-[#E6E1D6] text-[#4F4C45] hover:border-[#D5CEC0] hover:text-[#1C1B18]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: hidden ? '#CBC5B9' : s.color,
                        }}
                      />
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Range Selector */}
            {ranges && ranges.length > 1 && (
              <div
                role="group"
                aria-label="Chart range selector"
                className="inline-flex items-center rounded-lg bg-[#F2EFE8] p-0.5 border border-[#E6E1D6]"
              >
                {ranges.map((r) => {
                  const active = r.key === activeRangeKey;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setActiveRangeKey(r.key)}
                      aria-pressed={active}
                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] transition ${
                        active
                          ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                          : 'text-[#66625A] hover:text-[#1C1B18]'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Plot Container */}
      <div className="relative select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          role="img"
          aria-label={ariaLabel || title || 'Interactive area chart'}
          tabIndex={0}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={() => setLockedIdx(null)}
          onKeyDown={handleKeyDown}
          className="w-full h-auto block overflow-visible focus:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]/40 rounded-lg"
        >
          <desc>
            {title || 'Area chart'}: {visibleData.length} periods across{' '}
            {visibleSeries.map((s) => s.label).join(', ')}. Use Left and Right arrow keys to inspect values.
          </desc>

          <defs>
            <clipPath id={`clip-${uid}`}>
              <rect ref={clipRectRef} x="0" y="0" width={VB_W} height={VB_H} />
            </clipPath>
            {series.map((s, idx) => {
              const topOpacity = s.fillOpacity ?? (idx === 0 ? 0.22 : 0.14);
              const midOpacity = Number((topOpacity * (0.06 / 0.22)).toFixed(3));
              return (
                <React.Fragment key={s.key}>
                  <linearGradient id={`grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={topOpacity} />
                    <stop offset="55%" stopColor={s.color} stopOpacity={midOpacity} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id={`grad-tail-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={Number((topOpacity * 0.45).toFixed(3))} />
                    <stop offset="55%" stopColor={s.color} stopOpacity={Number((midOpacity * 0.45).toFixed(3))} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                </React.Fragment>
              );
            })}
          </defs>

          {/* Delicate Warm Horizontal Hairline Grid */}
          {yTicks.map((t, i) => {
            const y = yFor(t);
            return (
              <g key={i}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + plotW}
                  y2={y}
                  stroke={i === 0 ? '#E2DCD0' : '#EAE5DA'}
                  strokeWidth={1}
                  strokeDasharray={i === 0 ? undefined : '3 3'}
                />
                <text
                  x={PAD.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#8A847A] font-mono text-[10px]"
                >
                  {yAxisFormatter(t)}
                </text>
              </g>
            );
          })}

          {/* Optional Reference Target Line (e.g., Sauce ₹500 cr Bar or Required Exit Revenue) */}
          {status === 'ready' && referenceLine && Number.isFinite(referenceLine.value) && (
            <g>
              <line
                x1={PAD.left}
                y1={yFor(referenceLine.value)}
                x2={PAD.left + plotW}
                y2={yFor(referenceLine.value)}
                stroke={referenceLine.color || '#A15C07'}
                strokeWidth={1.15}
                strokeDasharray="4 4"
                opacity={0.72}
              />
              <text
                x={PAD.left + plotW - 2}
                y={Math.max(PAD.top + 10, yFor(referenceLine.value) - 5)}
                textAnchor="end"
                className="font-mono text-[9.5px] font-medium"
                fill={referenceLine.color || '#A15C07'}
              >
                {referenceLine.label}
              </text>
            </g>
          )}

          {/* Loading State Choreography (Bklit-inspired calm wave baseline) */}
          {status === 'loading' ? (
            <g>
              <path
                d={loadingWavePath}
                fill="none"
                stroke="#B4AEA3"
                strokeWidth={1.75}
                strokeDasharray="5 5"
                className={reducedMotion ? '' : 'bklit-loading-wave'}
              />
              {loadingLabel && (
                <text
                  x={PAD.left + plotW / 2}
                  y={PAD.top + plotH * 0.42}
                  textAnchor="middle"
                  className={`fill-[#8A847A] font-mono text-[11px] ${
                    reducedMotion ? '' : 'bklit-shimmer-text'
                  }`}
                >
                  {loadingLabel}
                </text>
              )}
            </g>
          ) : (
            <g ref={dataGroupRef} clipPath={`url(#clip-${uid})`}>
              {/* Filled Areas (back to front) */}
              {seriesPaths.map(({ series: s, solidArea, dashedArea }) => (
                <g key={`area-${s.key}`}>
                  {solidArea && (
                    <path d={solidArea} fill={`url(#grad-${uid}-${s.key})`} />
                  )}
                  {dashedArea && (
                    <path d={dashedArea} fill={`url(#grad-tail-${uid}-${s.key})`} />
                  )}
                </g>
              ))}

              {/* Crisp Monotone Lines + Dashed Projection Tails */}
              {seriesPaths.map(({ series: s, solidLine, dashedLine }, idx) => (
                <g key={`line-${s.key}`}>
                  {solidLine && (
                    <path
                      d={solidLine}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.strokeWidth ?? (idx === 0 ? 2.25 : 2)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {dashedLine && (
                    <path
                      d={dashedLine}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.strokeWidth ?? (idx === 0 ? 2 : 1.85)}
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.9}
                    />
                  )}
                </g>
              ))}
            </g>
          )}

          {/* Event Markers (enhanced r=10 transparent hit area + immediate hover/click lock) */}
          {status === 'ready' &&
            visibleMarkers.map((m, i) => {
              const mx = xFor(m.localIndex);
              const color = m.color || '#254EDB';
              const isHighlighted = activeIdx === m.localIndex;
              return (
                <g
                  key={`marker-${i}`}
                  className="cursor-pointer"
                  onPointerEnter={(e) => {
                    e.stopPropagation();
                    setHoverIdx(m.localIndex);
                  }}
                  onPointerMove={(e) => {
                    e.stopPropagation();
                    setHoverIdx(m.localIndex);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setLockedIdx((prev) => (prev === m.localIndex ? null : m.localIndex));
                    setHoverIdx(m.localIndex);
                  }}
                >
                  <line
                    x1={mx}
                    y1={PAD.top - 4}
                    x2={mx}
                    y2={baselineY}
                    stroke={color}
                    strokeWidth={isHighlighted ? 1.5 : 1}
                    strokeDasharray="2 3"
                    opacity={isHighlighted ? 0.85 : 0.42}
                    className="pointer-events-none"
                  />
                  {/* Generous transparent hit target (r=10) so hovering/clicking locks onto marker cleanly */}
                  <circle
                    cx={mx}
                    cy={PAD.top - 8}
                    r={10}
                    fill="transparent"
                    role="button"
                    tabIndex={0}
                    aria-label={`${m.title}${m.description ? `: ${m.description}` : ''}`}
                    onFocus={() => setHoverIdx(m.localIndex)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        setLockedIdx((prev) => (prev === m.localIndex ? null : m.localIndex));
                        setHoverIdx(m.localIndex);
                      }
                    }}
                  />
                  {isHighlighted && (
                    <circle
                      cx={mx}
                      cy={PAD.top - 8}
                      r={8.5}
                      fill={color}
                      opacity={0.14}
                      className="pointer-events-none"
                    />
                  )}
                  <circle
                    cx={mx}
                    cy={PAD.top - 8}
                    r={isHighlighted ? 5.5 : 4}
                    fill="#FFFFFF"
                    stroke={color}
                    strokeWidth={1.75}
                    className="pointer-events-none"
                  />
                  {m.badge && (
                    <text
                      x={mx + 8}
                      y={PAD.top - 5}
                      className="font-mono text-[9px] font-semibold pointer-events-none"
                      fill={color}
                    >
                      {m.badge}
                    </text>
                  )}
                </g>
              );
            })}

          {/* X-Axis Labels */}
          {xTickIndices.map((idx) => {
            const pt = visibleData[idx];
            if (!pt) return null;
            const anchor =
              idx === 0
                ? 'start'
                : idx === visibleData.length - 1
                  ? 'end'
                  : 'middle';
            return (
              <text
                key={`x-${idx}`}
                x={xFor(idx)}
                y={VB_H - 8}
                textAnchor={anchor}
                className={`font-mono text-[10px] ${
                  activeIdx === idx ? 'fill-[#1C1B18] font-semibold' : 'fill-[#8A847A]'
                }`}
              >
                {pt.label}
              </text>
            );
          })}

          {/* Interactive Vertical Crosshair & Focus Ring Dots */}
          {status === 'ready' && activeIdx !== null && activePoint && (
            <g className="pointer-events-none">
              <line
                x1={activeX}
                y1={PAD.top}
                x2={activeX}
                y2={baselineY}
                stroke="#1C1B18"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.28}
              />
              {visibleSeries.map((s) => {
                const v = activePoint.values[s.key];
                if (typeof v !== 'number' || !Number.isFinite(v)) return null;
                const cy = yFor(v);
                return (
                  <g key={`dot-${s.key}`}>
                    <circle cx={activeX} cy={cy} r={6.5} fill={s.color} opacity={0.16} />
                    <circle
                      cx={activeX}
                      cy={cy}
                      r={3.5}
                      fill="#FFFFFF"
                      stroke={s.color}
                      strokeWidth={2}
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {/* Floating Frosted Editorial Crosshair Tooltip */}
        {status === 'ready' && activeIdx !== null && activePoint && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-20 min-w-[194px] max-w-[272px] rounded-xl bg-white/95 backdrop-blur-md border border-[#E6E1D6] shadow-[0_14px_34px_-10px_rgba(28,27,24,0.16)] px-3.5 py-2.5 text-[11px]"
            style={{
              left:
                activeX / VB_W > 0.62
                  ? `max(8px, calc(${((activeX / VB_W) * 100).toFixed(1)}% - 234px))`
                  : `min(calc(100% - 234px), calc(${((activeX / VB_W) * 100).toFixed(1)}% + 14px))`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 mb-1.5 border-b border-[#EFECE4]">
              <span className="font-mono text-[10.5px] font-semibold text-[#1C1B18]">
                {activePoint.label}
              </span>
              {activePoint.sublabel && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F1EA] border border-[#E6E1D6] font-mono text-[9.5px] font-medium text-[#4F4C45] max-w-[150px] truncate">
                  {activePoint.sublabel}
                </span>
              )}
            </div>
            <div className="space-y-1">
              {visibleSeries.map((s) => {
                const v = activePoint.values[s.key];
                const isProjected =
                  s.dashed ||
                  (s.dashedFromIndex !== undefined &&
                    activeIdx + rangeSlice.start > s.dashedFromIndex);
                return (
                  <div key={s.key} className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-[#66625A] truncate">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate">{s.label}</span>
                      {isProjected && (
                        <span className="font-mono text-[8.5px] uppercase text-[#8A847A]">
                          est
                        </span>
                      )}
                    </span>
                    <span className="font-mono font-semibold text-[#1C1B18] tabular-nums shrink-0">
                      {typeof v === 'number' && Number.isFinite(v)
                        ? (s.formatValue ?? valueFormatter)(v)
                        : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
            {activeAnnotation && (
              <div className="mt-2 pt-1.5 border-t border-[#EFECE4] text-[10px] text-[#4F4C45] leading-snug">
                {activeAnnotation}
              </div>
            )}
            {activeMarkersAtHover.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-[#EFECE4] space-y-1">
                {activeMarkersAtHover.map((m, idx) => (
                  <div key={idx} className="text-[10px]">
                    <div className="font-semibold text-[#254EDB]">{m.title}</div>
                    {m.description && (
                      <div className="text-[#66625A] leading-snug">{m.description}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Provenance & Legend Footer */}
      {(sourceNote || series.some((s) => s.dashedFromIndex !== undefined)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#EFECE4] text-[10.5px] text-[#7D786F]">
          <span className="truncate">{sourceNote || ''}</span>
          {series.some((s) => s.dashedFromIndex !== undefined) && (
            <span className="inline-flex items-center gap-2 font-mono text-[9.5px] shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-3.5 h-0.5 bg-[#4F4C45]" />
                Observed / Base
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-3.5 border-t border-dashed border-[#4F4C45]" />
                Projected Horizon
              </span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
