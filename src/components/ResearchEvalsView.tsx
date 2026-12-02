'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle, FlaskConical, Search, Award, Clock } from 'lucide-react';
import { animateStaggerEntrance, gsap, prefersReducedMotion } from '@/lib/gsap';
import type { EvalCaseRow, EvalReport } from '@/lib/radar/types';

interface ResearchEvalsViewProps {
  evalReport: EvalReport;
}

const CATEGORY_LABELS: Record<EvalCaseRow['category'], { label: string; color: string }> = {
  'pre-consensus-gem': { label: 'Pre-Consensus Gem', color: '#2EC4B6' },
  'hype-trap': { label: 'Hype Trap', color: '#E63946' },
  'anti-thesis': { label: 'Anti-Thesis', color: '#E07A5F' },
  'live-harvest': { label: 'Live Harvest', color: '#D4A373' },
  'outreach-grounding': { label: 'Outreach Grounding', color: '#9B8AFB' },
};

const METRICS = [
  { key: 'precisionAt5Pct' as const, label: 'Precision@5', color: '#E07A5F' },
  { key: 'hypeRejectionPct' as const, label: 'Hype Rejection', color: '#E63946' },
  { key: 'antiThesisCatchPct' as const, label: 'Anti-Thesis Catch', color: '#D4A373' },
  { key: 'citationGroundingPct' as const, label: 'Citation Grounding', color: '#2EC4B6' },
];

export function ResearchEvalsView({ evalReport }: ResearchEvalsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | EvalCaseRow['category']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  useEffect(() => {
    const svg = chartRef.current;
    if (!svg || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const bars = svg.querySelectorAll('[data-ablation-bar]');
      if (!bars.length) return;
      gsap.fromTo(
        bars,
        { scaleY: 0, transformOrigin: 'bottom center' },
        {
          scaleY: 1,
          duration: 0.6,
          stagger: 0.035,
          ease: 'power2.out',
          clearProps: 'transform',
        }
      );
    }, svg);
    return () => ctx.revert();
  }, [evalReport.ablationStudy]);

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (evalReport.cases ?? []).filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (statusFilter === 'pass' && !c.passed) return false;
      if (statusFilter === 'fail' && c.passed) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.id.toLowerCase().includes(q) &&
        !c.expected.toLowerCase().includes(q) &&
        !c.observed.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evalReport.cases, categoryFilter, statusFilter, query]);

  const arms = evalReport.ablationStudy ?? [];

  // SVG chart dimensions
  const chartW = 720;
  const chartH = 270;
  const pad = { top: 24, right: 20, bottom: 54, left: 46 };
  const plotW = chartW - pad.left - pad.right;
  const plotH = chartH - pad.top - pad.bottom;

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header & KPI Strip */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#2EC4B6]/15 text-[#2EC4B6] border border-[#2EC4B6]/30">
              <FlaskConical className="h-3.5 w-3.5" />
              Empirical Ablation &amp; Benchmark Suite
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] mt-2.5 tracking-tight">
              Research &amp; Sourcing Evaluation Harness
            </h2>
            <p className="text-sm text-[#B8ADA0] mt-1.5 leading-relaxed">
              Verified 3-arm ablation study quantifying the lift from adding live GitHub/web
              signals and the Adversarial Skeptic Hype-Filter across 24 sourcing audit cases.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 font-mono tabular-nums shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
              <div className="text-[10px] text-[#857A6D]">PASS RATE</div>
              <div className="text-lg font-bold text-[#2EC4B6] mt-0.5">
                {evalReport.passRatePct}%
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
              <div className="text-[10px] text-[#857A6D]">AUDIT CASES</div>
              <div className="text-lg font-bold text-[#F5EFE6] mt-0.5">
                {evalReport.passedCases}/{evalReport.totalCases}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
              <div className="text-[10px] text-[#857A6D]">ENGINE</div>
              <div className="text-sm font-semibold text-[#D4A373] mt-1">
                v{evalReport.engineVersion}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Arm Ablation Comparison SVG Chart + Metrics Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div data-gsap-card className="xl:col-span-7 espresso-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                3-Arm Ablation Comparison (%)
              </h3>
              <p className="text-xs text-[#857A6D]">
                Keyword-only baseline vs Signal-Weighted vs Full ThesisRadar + Skeptic Filter
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#B8ADA0]">
              {METRICS.map((m) => (
                <span key={m.key} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: m.color }} />
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          {arms.length === 0 ? (
            <div className="h-[240px] rounded-xl bg-[#120F0D] border border-[#2A241E] flex flex-col items-center justify-center text-center px-6">
              <Award className="h-8 w-8 text-[#D4A373] mb-2 opacity-70" />
              <p className="text-sm text-[#F5EFE6] font-medium">
                Ablation study data will populate when <code className="font-mono text-[#E07A5F]">npm run eval</code> writes eval-results.json
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <svg
                ref={chartRef}
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-auto min-w-[520px]"
                role="img"
                aria-label="3-arm ablation study comparison chart"
              >
                {/* Y Grid Lines */}
                {[0, 25, 50, 75, 100].map((v) => {
                  const y = pad.top + plotH - (v / 100) * plotH;
                  return (
                    <g key={v}>
                      <line
                        x1={pad.left}
                        y1={y}
                        x2={pad.left + plotW}
                        y2={y}
                        stroke="#25201B"
                        strokeDasharray={v === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={pad.left - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#857A6D"
                        fontSize="10"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        {v}%
                      </text>
                    </g>
                  );
                })}

                {/* Grouped Bars per Arm */}
                {arms.map((arm, armIdx) => {
                  const groupW = plotW / arms.length;
                  const groupCenter = pad.left + armIdx * groupW + groupW / 2;
                  const barW = Math.min(26, (groupW - 36) / METRICS.length);
                  const totalBarsW = barW * METRICS.length + 6 * (METRICS.length - 1);
                  const startX = groupCenter - totalBarsW / 2;

                  return (
                    <g key={arm.id}>
                      {METRICS.map((m, mIdx) => {
                        const val = Math.max(0, Math.min(100, arm[m.key]));
                        const barH = (val / 100) * plotH;
                        const x = startX + mIdx * (barW + 6);
                        const y = pad.top + plotH - barH;
                        return (
                          <g key={m.key}>
                            <rect
                              data-ablation-bar
                              x={x}
                              y={y}
                              width={barW}
                              height={Math.max(2, barH)}
                              rx={4}
                              fill={m.color}
                              fillOpacity={0.9}
                            />
                            <text
                              x={x + barW / 2}
                              y={y - 5}
                              textAnchor="middle"
                              fill="#F5EFE6"
                              fontSize="9.5"
                              fontFamily="var(--font-jetbrains-mono), monospace"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}
                      <text
                        x={groupCenter}
                        y={pad.top + plotH + 18}
                        textAnchor="middle"
                        fill="#F5EFE6"
                        fontSize="11"
                        fontWeight="600"
                      >
                        {arm.label}
                      </text>
                      <text
                        x={groupCenter}
                        y={pad.top + plotH + 34}
                        textAnchor="middle"
                        fill="#857A6D"
                        fontSize="9.5"
                      >
                        {arm.subtitle.length > 34 ? `${arm.subtitle.slice(0, 33)}…` : arm.subtitle}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Metrics Summary Table */}
        <div data-gsap-card className="xl:col-span-5 espresso-card rounded-2xl p-5 flex flex-col">
          <h3 className="font-display text-base font-semibold text-[#F5EFE6] mb-1">
            Ablation Scorecard
          </h3>
          <p className="text-xs text-[#857A6D] mb-4">
            Generated {new Date(evalReport.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#2A241E] text-[#857A6D] font-mono text-[10px] uppercase">
                  <th className="py-2 pr-2">Arm</th>
                  <th className="py-2 px-1.5 text-right">P@5</th>
                  <th className="py-2 px-1.5 text-right">Hype Rej</th>
                  <th className="py-2 px-1.5 text-right">Anti-Th</th>
                  <th className="py-2 px-1.5 text-right">Cite</th>
                  <th className="py-2 pl-1.5 text-right">Lat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#221D18] font-mono tabular-nums">
                {arms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#857A6D] font-sans">
                      Awaiting ablation benchmark output.
                    </td>
                  </tr>
                ) : (
                  arms.map((arm, idx) => {
                    const isBest = idx === arms.length - 1;
                    return (
                      <tr
                        key={arm.id}
                        className={isBest ? 'bg-[#E07A5F]/10 text-[#F5EFE6]' : 'text-[#B8ADA0]'}
                      >
                        <td className="py-3 pr-2 font-sans">
                          <div className="font-semibold text-[#F5EFE6] flex items-center gap-1.5">
                            {arm.label}
                            {isBest && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#E07A5F] text-[#0E0C0A] font-bold">
                                PROD
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#857A6D] mt-0.5">{arm.subtitle}</div>
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#E07A5F] font-semibold">
                          {arm.precisionAt5Pct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#E63946]">
                          {arm.hypeRejectionPct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#D4A373]">
                          {arm.antiThesisCatchPct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#2EC4B6]">
                          {arm.citationGroundingPct}%
                        </td>
                        <td className="py-3 pl-1.5 text-right text-[#857A6D]">
                          {arm.avgLatencyMs}ms
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 24-Case Filterable Audit Table */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
              Evaluation Audit Cases ({filteredCases.length} of {evalReport.cases?.length ?? 0})
            </h3>
            <p className="text-xs text-[#857A6D]">
              Filter by test category or outcome to verify expected vs observed sourcing decisions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#857A6D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search case ID or rule..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
              />
            </div>
            <div className="inline-flex rounded-xl bg-[#211C17] border border-[#2A241E] p-0.5 text-xs">
              {(['all', 'pass', 'fail'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    statusFilter === st
                      ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                      : 'text-[#B8ADA0] hover:text-[#F5EFE6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
              categoryFilter === 'all'
                ? 'bg-[#E07A5F]/20 text-[#E07A5F] border-[#E07A5F]/50'
                : 'bg-[#211C17] text-[#B8ADA0] border-[#2A241E] hover:border-[#3A3128]'
            }`}
          >
            All Categories
          </button>
          {(Object.keys(CATEGORY_LABELS) as EvalCaseRow['category'][]).map((cat) => {
            const meta = CATEGORY_LABELS[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                  active
                    ? 'text-[#0E0C0A] font-semibold'
                    : 'bg-[#211C17] text-[#B8ADA0] border-[#2A241E] hover:border-[#3A3128]'
                }`}
                style={
                  active
                    ? { backgroundColor: meta.color, borderColor: meta.color }
                    : undefined
                }
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#2A241E] text-[#857A6D] font-mono text-[10px] uppercase">
                <th className="py-2.5 pr-3">Case</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Expected</th>
                <th className="py-2.5 px-3">Observed</th>
                <th className="py-2.5 px-3 text-right">Latency</th>
                <th className="py-2.5 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#221D18]">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#857A6D]">
                    {evalReport.cases?.length
                      ? 'No audit cases match your current filter.'
                      : 'No audit case records loaded yet.'}
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const cat = CATEGORY_LABELS[c.category] ?? {
                    label: c.category,
                    color: '#D4A373',
                  };
                  return (
                    <tr key={c.id} className="hover:bg-[#211C17]/60 transition">
                      <td className="py-3 pr-3">
                        <div className="font-mono text-[10px] text-[#857A6D]">{c.id}</div>
                        <div className="font-medium text-[#F5EFE6] mt-0.5">{c.name}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-medium"
                          style={{
                            backgroundColor: `${cat.color}1C`,
                            color: cat.color,
                            border: `1px solid ${cat.color}44`,
                          }}
                        >
                          {cat.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#B8ADA0] max-w-[230px]">{c.expected}</td>
                      <td className="py-3 px-3 text-[#F5EFE6] max-w-[240px]">{c.observed}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#857A6D] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {c.latencyMs}ms
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {c.passed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2EC4B6]/15 text-[#2EC4B6] font-mono text-[10px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" />
                            PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E63946]/15 text-[#E63946] font-mono text-[10px] font-semibold">
                            <XCircle className="h-3 w-3" />
                            FAIL
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
