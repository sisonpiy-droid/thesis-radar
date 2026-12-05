'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  FlaskConical,
  GitCompare,
  Layers,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import ascensionEvalData from '@/data/ascension-eval-results.json';
import flagshipEvalData from '@/data/flagship-eval-results.json';
import { animateStaggerEntrance, gsap, prefersReducedMotion } from '@/lib/gsap';
import type { EvalCaseRow, EvalReport } from '@/lib/radar/types';

interface ResearchEvalsViewProps {
  evalReport: EvalReport;
}

interface FlagshipCheckRow {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  expected: string;
  observed: string;
  latencyMs: number;
}

interface FlagshipIndustryRow {
  id: string;
  industry: string;
  geography: string;
  currency: string;
  archetype: string;
  researchMode: string;
  elapsedMs: number;
  timeToFirstInsightMs: number;
  evidenceCount: number;
  citationTraceabilityPct: number;
  valueChainLayers: number;
  nonObviousInsights: number;
  devilsAdvocateQuestions: number;
  voiQuestionsCount: number;
  investabilityVerdict: string;
  mandateFitScore: number;
  alignmentVerdict: string;
  estimatedCostUsd: number;
  gatewayMode: string;
  passed: boolean;
}

interface FlagshipMandateSide {
  fundName: string;
  overallFitScore: number;
  alignmentVerdict: string;
  recommendedAction: string;
  investabilityVerdict: string;
  excludedByMandate: boolean;
  elapsedMs: number;
}

interface FlagshipEvalReport {
  generatedAt: string;
  suite: string;
  schemaVersion: string;
  mode: string;
  summary: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    passRatePct: number;
    totalElapsedMs: number;
    avgIndustryElapsedMs: number;
    dualMandateFitScoreDelta: number;
    gatewayMode: string;
    estimatedCostUsd: number;
    perfCacheStats: {
      hits: number;
      misses: number;
      deduplicated: number;
      size: number;
    };
    gatewayUsage: {
      llmCallsCount: number;
      llmFallbackCount: number;
      promptTokens: number;
      completionTokens: number;
      estimatedCostUsd: number;
      gatewayMode: string;
      modelsUsed: string[];
    };
  };
  toysBenchmark: {
    passed: boolean;
    elapsedMs: number;
    companiesCount: number;
    evidenceCount: number;
    redTeamQuestionsCount: number;
    valueChainLayers: number;
    nonObviousInsights: number;
    devilsAdvocateQuestions: number;
    voiQuestionsCount: number;
    hasV4Assassination: boolean;
    mandateFitScore: number;
    alignmentVerdict: string;
    investabilityVerdict: string;
    expectedMoic: number;
  };
  industries: FlagshipIndustryRow[];
  dualMandateDivergence: {
    industry: string;
    geography: string;
    mandateA: FlagshipMandateSide;
    mandateB: FlagshipMandateSide;
    directEvaluateDelta: number;
    fitScoreDelta: number;
    divergedScoreGte50: boolean;
    divergedAlignmentVerdict: boolean;
    divergedRecommendedAction: boolean;
    divergedInvestabilityVerdict: boolean;
    passed: boolean;
  };
  discoveryAndScoring: {
    passed: boolean;
    elapsedMs: number;
    discoveredProfilesCount: number;
    verifiedSignalsCount: number;
    unverifiedSignalsCount: number;
    signalsCleanlySeparated: boolean;
    stealthOpportunityQuality: number | null;
    stealthEvidenceConfidence: number;
    stealthDisposition: string;
    stealthProtected: boolean;
    negatedExclusionFalsePositiveAvoided: boolean;
    verifiedExclusionRejected: boolean;
    overrideRequiresReason: boolean;
    overridePreservesOriginalScore: boolean;
  };
  sectionRefinement: {
    passed: boolean;
    elapsedMs: number;
    section: string;
    versionBefore: number;
    versionAfter: number;
    untouchedSectionPreserved: boolean;
    devilsAdvocateQuestions: number;
    citedEvidenceCount: number;
  };
  securityAndPolicy: {
    passed: boolean;
    directGeminiPolicyBlocked: boolean;
    nonGoogleModelRejected: boolean;
    openRouterGooglePinned: boolean;
    zeroConfidentialViolations: boolean;
    filesScanned: number;
    violationsCount: number;
  };
  checks: FlagshipCheckRow[];
}

interface AscensionEvalReport {
  generatedAt: string;
  suite: string;
  schemaVersion: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  passRatePct: number;
  avgLatencyMs: number;
  cases: Array<{
    id: string;
    category: string;
    name: string;
    passed: boolean;
    expected: string;
    observed: string;
    latencyMs: number;
  }>;
}

const CATEGORY_LABELS: Record<EvalCaseRow['category'], { label: string; color: string }> = {
  'pre-consensus-gem': { label: 'Pre-Consensus Gem', color: '#0F766E' },
  'hype-trap': { label: 'Hype Trap', color: '#B91C1C' },
  'anti-thesis': { label: 'Anti-Thesis', color: '#B45309' },
  'live-harvest': { label: 'Live Harvest', color: '#1D4ED8' },
  'outreach-grounding': { label: 'Outreach Grounding', color: '#4338CA' },
};

const METRICS = [
  { key: 'precisionAt5Pct' as const, label: 'Precision@5', color: '#1D4ED8' },
  { key: 'hypeRejectionPct' as const, label: 'Hype Rejection', color: '#B91C1C' },
  { key: 'antiThesisCatchPct' as const, label: 'Anti-Thesis Catch', color: '#B45309' },
  { key: 'citationGroundingPct' as const, label: 'Citation Grounding', color: '#0F766E' },
];

function formatVerdictLabel(raw: string): string {
  return raw.replace(/_/g, ' ');
}

function verdictBadgeClass(verdict: string): string {
  if (verdict === 'investable_high_conviction' || verdict === 'strong_mandate_fit') {
    return 'bg-[#0F766E]/12 text-[#0F766E] border-[#0F766E]/30';
  }
  if (verdict === 'investable_conditional' || verdict === 'conditional_mandate_fit') {
    return 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30';
  }
  if (verdict === 'monitor_only' || verdict === 'weak_mandate_fit') {
    return 'bg-[#B45309]/12 text-[#B45309] border-[#B45309]/30';
  }
  return 'bg-[#B91C1C]/12 text-[#B91C1C] border-[#B91C1C]/30';
}

function formatIsoTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function ResearchEvalsView({ evalReport }: ResearchEvalsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | EvalCaseRow['category']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [query, setQuery] = useState('');
  const [showAscensionCases, setShowAscensionCases] = useState(false);

  const flagship = flagshipEvalData as FlagshipEvalReport;
  const ascension = ascensionEvalData as AscensionEvalReport;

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

  const divergence = flagship.dualMandateDivergence;
  const discovery = flagship.discoveryAndScoring;
  const refinement = flagship.sectionRefinement;
  const security = flagship.securityAndPolicy;

  return (
    <div ref={containerRef} className="space-y-6">
      {/* =================================================================== */}
      {/* 1. FLAGSHIP V5 MULTI-INDUSTRY & DUAL-MANDATE LIVING BENCHMARK       */}
      {/* =================================================================== */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#0F766E]/12 text-[#0F766E] border border-[#0F766E]/30">
                <FlaskConical className="h-3.5 w-3.5" />
                Flagship V5 Living Benchmark
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#F3F4F6] text-[#475569] border border-[#E5E7EB]">
                <Clock className="h-3 w-3" />
                Measured {formatIsoTimestamp(flagship.generatedAt)}
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mt-2.5 tracking-tight">
              Multi-Industry &amp; Dual-Mandate Evaluation Suite
            </h2>
            <p className="text-sm text-[#475569] mt-1.5 leading-relaxed">
              Reproducible temp-dir benchmark executing real autonomous thesis pipelines across 4
              sectors, dual VC mandate divergence, startup discovery explainability, V5 section
              refinement, and OpenRouter Google-only policy checks ({flagship.mode}).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">FLAGSHIP PASS</div>
              <div className="text-lg font-bold text-[#0F766E] mt-0.5">
                {flagship.summary.passedChecks}/{flagship.summary.totalChecks}
              </div>
              <div className="text-[10px] text-[#475569]">{flagship.summary.passRatePct}%</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">AVG INDUSTRY</div>
              <div className="text-lg font-bold text-[#0F172A] mt-0.5">
                {flagship.summary.avgIndustryElapsedMs}ms
              </div>
              <div className="text-[10px] text-[#475569]">total {flagship.summary.totalElapsedMs}ms</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">MANDATE DELTA</div>
              <div className="text-lg font-bold text-[#1D4ED8] mt-0.5">
                +{flagship.summary.dualMandateFitScoreDelta}pts
              </div>
              <div className="text-[10px] text-[#475569]">same industry</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">GATEWAY / COST</div>
              <div className="text-sm font-bold text-[#0F172A] mt-1">
                ${flagship.summary.estimatedCostUsd.toFixed(4)}
              </div>
              <div className="text-[10px] text-[#475569] truncate max-w-[110px]">
                {flagship.summary.gatewayMode}
              </div>
            </div>
          </div>
        </div>

        {/* 3-Industry + Toys Benchmark Table */}
        <div className="mt-5 pt-5 border-t border-[#E5E7EB]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#1D4ED8]" />
              4-Sector Measured Pipeline Telemetry (Toys Benchmark + 3 Autonomous Industries)
            </h3>
            <span className="text-[11px] font-mono text-[#64748B]">
              PerfCache: hits={flagship.summary.perfCacheStats.hits} · misses=
              {flagship.summary.perfCacheStats.misses} · dedup=
              {flagship.summary.perfCacheStats.deduplicated}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B] font-mono text-[10px] uppercase">
                  <th className="py-2 pr-3">Sector / Benchmark</th>
                  <th className="py-2 px-2">Geo / Archetype</th>
                  <th className="py-2 px-2 text-right">Elapsed / TTFI</th>
                  <th className="py-2 px-2 text-right">Evidence (Cited)</th>
                  <th className="py-2 px-2 text-right">VC / Insights</th>
                  <th className="py-2 px-2 text-right">DA / VOI</th>
                  <th className="py-2 px-2 text-right">Mandate Fit</th>
                  <th className="py-2 pl-2 text-right">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] font-mono tabular-nums">
                <tr className="bg-[#F9FAFB]/80">
                  <td className="py-2.5 pr-3 font-sans">
                    <div className="font-semibold text-[#0F172A]">
                      Toys Reference Case (IC Benchmark)
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {flagship.toysBenchmark.companiesCount} companies ·{' '}
                      {flagship.toysBenchmark.redTeamQuestionsCount} red-team Qs · MOIC{' '}
                      {flagship.toysBenchmark.expectedMoic}x
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-[#475569]">India · consumer_repeat_cpg</td>
                  <td className="py-2.5 px-2 text-right text-[#475569]">
                    {flagship.toysBenchmark.elapsedMs}ms
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0F172A]">
                    {flagship.toysBenchmark.evidenceCount} rows
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0F172A]">
                    {flagship.toysBenchmark.valueChainLayers} / {flagship.toysBenchmark.nonObviousInsights}
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0F172A]">
                    {flagship.toysBenchmark.devilsAdvocateQuestions} / {flagship.toysBenchmark.voiQuestionsCount}
                  </td>
                  <td className="py-2.5 px-2 text-right font-semibold text-[#0F766E]">
                    {flagship.toysBenchmark.mandateFitScore}/100
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] border capitalize ${verdictBadgeClass(flagship.toysBenchmark.investabilityVerdict)}`}
                    >
                      {formatVerdictLabel(flagship.toysBenchmark.investabilityVerdict)}
                    </span>
                  </td>
                </tr>

                {flagship.industries.map((ind) => (
                  <tr key={ind.id} className="hover:bg-[#F9FAFB] transition">
                    <td className="py-2.5 pr-3 font-sans">
                      <div className="font-semibold text-[#0F172A]">{ind.industry}</div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        {ind.researchMode} · {ind.currency} · ${ind.estimatedCostUsd}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-[#475569]">
                      {ind.geography} · {ind.archetype}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#0F172A]">
                      {ind.elapsedMs}ms / {ind.timeToFirstInsightMs}ms
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#0F766E]">
                      {ind.evidenceCount} ({ind.citationTraceabilityPct}%)
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#0F172A]">
                      {ind.valueChainLayers} / {ind.nonObviousInsights}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#0F172A]">
                      {ind.devilsAdvocateQuestions} / {ind.voiQuestionsCount}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#1D4ED8]">
                      {ind.mandateFitScore}/100
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] border capitalize ${verdictBadgeClass(ind.investabilityVerdict)}`}
                      >
                        {formatVerdictLabel(ind.investabilityVerdict)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Dual-Mandate Divergence Proof + Explainability / Refinement / Security Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-5 pt-5 border-t border-[#E5E7EB]">
          {/* Dual-Mandate Divergence Proof */}
          <div className="lg:col-span-6 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <GitCompare className="h-4 w-4 text-[#1D4ED8]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Dual-Mandate Divergence Proof
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#0F766E]/12 text-[#0F766E] border border-[#0F766E]/30">
                +{divergence.fitScoreDelta} pt Fit Spread
              </span>
            </div>
            <p className="text-xs text-[#475569] mb-3">
              Exact same industry (<strong>{divergence.industry}</strong>, {divergence.geography})
              evaluated end-to-end against two distinct VC fund mandates:
            </p>
            <div className="space-y-2.5">
              {[divergence.mandateA, divergence.mandateB].map((side) => (
                <div
                  key={side.fundName}
                  className="rounded-lg bg-white border border-[#E5E7EB] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A]">{side.fundName}</span>
                    <span className="font-mono text-xs font-bold text-[#0F172A]">
                      {side.overallFitScore}/100
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E5E7EB] overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, Math.min(100, side.overallFitScore))}%`,
                        backgroundColor: side.excludedByMandate ? '#B91C1C' : '#0F766E',
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 font-mono text-[10px]">
                    <span
                      className={`px-2 py-0.5 rounded-full border capitalize ${verdictBadgeClass(side.alignmentVerdict)}`}
                    >
                      {formatVerdictLabel(side.alignmentVerdict)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border capitalize ${verdictBadgeClass(side.investabilityVerdict)}`}
                    >
                      verdict: {formatVerdictLabel(side.investabilityVerdict)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#475569] border border-[#E5E7EB]">
                      action: {formatVerdictLabel(side.recommendedAction)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Discovery Explainability + Refinement + Policy Compliance */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Discovery &amp; Scoring Explainability
                  </span>
                  <span className="text-[10px] font-mono text-[#0F766E] font-semibold">
                    {discovery.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-[#475569] font-mono">
                  <li>
                    Signals: {discovery.verifiedSignalsCount} verified /{' '}
                    {discovery.unverifiedSignalsCount} unverified
                  </li>
                  <li>
                    Stealth: Q={discovery.stealthOpportunityQuality ?? 'N/A'} vs C=
                    {discovery.stealthEvidenceConfidence} ({discovery.stealthDisposition})
                  </li>
                  <li>
                    Negation-safe exclusion:{' '}
                    {discovery.negatedExclusionFalsePositiveAvoided ? 'verified' : 'failed'}
                  </li>
                  <li>
                    Audited override:{' '}
                    {discovery.overrideRequiresReason && discovery.overridePreservesOriginalScore
                      ? 'reason + baseline preserved'
                      : 'failed'}
                  </li>
                </ul>
              </div>
              <div className="text-[10px] font-mono text-[#64748B] mt-3">
                Measured in {discovery.elapsedMs}ms
              </div>
            </div>

            <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                    Policy &amp; V5 Refinement
                  </span>
                  <span className="text-[10px] font-mono text-[#0F766E] font-semibold">
                    {security.passed && refinement.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-[#475569] font-mono">
                  <li>
                    Direct Gemini API:{' '}
                    {security.directGeminiPolicyBlocked ? 'POLICY_BLOCKED' : 'exposed'}
                  </li>
                  <li>
                    Non-Google models:{' '}
                    {security.nonGoogleModelRejected ? 'rejected' : 'allowed'}
                  </li>
                  <li>
                    Confidentiality scan: {security.violationsCount} issues (
                    {security.filesScanned} files)
                  </li>
                  <li>
                    Refinement ({refinement.section}): v{refinement.versionBefore}→v
                    {refinement.versionAfter} ({refinement.citedEvidenceCount} cites,{' '}
                    {refinement.elapsedMs}ms)
                  </li>
                </ul>
              </div>
              <div className="text-[10px] font-mono text-[#64748B] mt-3">
                Untouched sections preserved: {String(refinement.untouchedSectionPreserved)}
              </div>
            </div>

            {/* Compact Flagship Check Matrix spanning both columns */}
            <div className="sm:col-span-2 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#64748B] mb-2">
                Flagship Check Verifications ({flagship.summary.passedChecks}/
                {flagship.summary.totalChecks})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {flagship.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="rounded-lg bg-white border border-[#E5E7EB] px-2.5 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] text-[#64748B]">
                        {chk.id} · {chk.latencyMs}ms
                      </div>
                      <div className="text-[11px] font-medium text-[#0F172A] truncate" title={chk.name}>
                        {chk.name}
                      </div>
                    </div>
                    {chk.passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. ASCENSION INDEPENDENT UNSEEN ADVERSARIAL SUITE SUMMARY           */}
      {/* =================================================================== */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#1D4ED8]/10 text-[#1D4ED8] border border-[#1D4ED8]/25">
                {ascension.schemaVersion}
              </span>
              <span className="text-[11px] font-mono text-[#64748B]">
                Measured {formatIsoTimestamp(ascension.generatedAt)}
              </span>
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A] mt-1.5">
              {ascension.suite}
            </h3>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-semibold">
              {ascension.passedCases}/{ascension.totalCases} PASS ({ascension.passRatePct}%)
            </span>
            <span className="text-[#64748B]">avg {ascension.avgLatencyMs}ms</span>
            <button
              type="button"
              onClick={() => setShowAscensionCases((prev) => !prev)}
              className="px-3 py-1 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#0F172A] border border-[#E5E7EB] transition"
            >
              {showAscensionCases ? 'Hide Cases' : 'Inspect 16 Cases'}
            </button>
          </div>
        </div>

        {showAscensionCases && (
          <div className="mt-4 pt-4 border-t border-[#E5E7EB] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B] font-mono text-[10px] uppercase">
                  <th className="py-2 pr-3">Case</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Observed</th>
                  <th className="py-2 px-2 text-right">Latency</th>
                  <th className="py-2 pl-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {ascension.cases.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3">
                      <span className="font-mono text-[10px] text-[#64748B] mr-1.5">{c.id}</span>
                      <span className="font-medium text-[#0F172A]">{c.name}</span>
                    </td>
                    <td className="py-2 px-2 font-mono text-[10px] text-[#475569]">{c.category}</td>
                    <td className="py-2 px-2 text-[#475569] max-w-[300px]">{c.observed}</td>
                    <td className="py-2 px-2 text-right font-mono text-[#64748B]">
                      {c.latencyMs}ms
                    </td>
                    <td className="py-2 pl-2 text-right">
                      {c.passed ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F766E]/12 text-[#0F766E] font-mono text-[10px] font-semibold">
                          <CheckCircle2 className="h-3 w-3" />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B91C1C]/12 text-[#B91C1C] font-mono text-[10px] font-semibold">
                          <XCircle className="h-3 w-3" />
                          FAIL
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 3. EXISTING 3-ARM ABLATION & 24-CASE SOURCING AUDIT HARNESS         */}
      {/* =================================================================== */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#0F766E]/12 text-[#0F766E] border border-[#0F766E]/30">
              <FlaskConical className="h-3.5 w-3.5" />
              Empirical Ablation &amp; Sourcing Harness
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] mt-2 tracking-tight">
              Research &amp; Sourcing Evaluation Harness
            </h2>
            <p className="text-sm text-[#475569] mt-1 leading-relaxed">
              Verified 3-arm ablation study quantifying the lift from adding live GitHub/web
              signals and the Adversarial Skeptic Hype-Filter across {evalReport.totalCases} sourcing
              audit cases.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 font-mono tabular-nums shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">PASS RATE</div>
              <div className="text-lg font-bold text-[#0F766E] mt-0.5">
                {evalReport.passRatePct}%
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">AUDIT CASES</div>
              <div className="text-lg font-bold text-[#0F172A] mt-0.5">
                {evalReport.passedCases}/{evalReport.totalCases}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
              <div className="text-[10px] text-[#64748B]">ENGINE</div>
              <div className="text-sm font-semibold text-[#B45309] mt-1">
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
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                3-Arm Ablation Comparison (%)
              </h3>
              <p className="text-xs text-[#64748B]">
                Keyword-only baseline vs Signal-Weighted vs Full ThesisRadar + Skeptic Filter
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#475569]">
              {METRICS.map((m) => (
                <span key={m.key} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: m.color }} />
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          {arms.length === 0 ? (
            <div className="h-[240px] rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col items-center justify-center text-center px-6">
              <Award className="h-8 w-8 text-[#B45309] mb-2 opacity-70" />
              <p className="text-sm text-[#0F172A] font-medium">
                Ablation study data will populate when{' '}
                <code className="font-mono text-[#1D4ED8]">npm run eval</code> writes eval-results.json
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
                        stroke="#CBD5E1"
                        strokeDasharray={v === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={pad.left - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#64748B"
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
                              fill="#0F172A"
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
                        fill="#0F172A"
                        fontSize="11"
                        fontWeight="600"
                      >
                        {arm.label}
                      </text>
                      <text
                        x={groupCenter}
                        y={pad.top + plotH + 34}
                        textAnchor="middle"
                        fill="#64748B"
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
          <h3 className="font-display text-base font-semibold text-[#0F172A] mb-1">
            Ablation Scorecard
          </h3>
          <p className="text-xs text-[#64748B] mb-4">
            Generated {formatIsoTimestamp(evalReport.generatedAt)}
          </p>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B] font-mono text-[10px] uppercase">
                  <th className="py-2 pr-2">Arm</th>
                  <th className="py-2 px-1.5 text-right">P@5</th>
                  <th className="py-2 px-1.5 text-right">Hype Rej</th>
                  <th className="py-2 px-1.5 text-right">Anti-Th</th>
                  <th className="py-2 px-1.5 text-right">Cite</th>
                  <th className="py-2 pl-1.5 text-right">Lat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] font-mono tabular-nums">
                {arms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B] font-sans">
                      Awaiting ablation benchmark output.
                    </td>
                  </tr>
                ) : (
                  arms.map((arm, idx) => {
                    const isBest = idx === arms.length - 1;
                    return (
                      <tr
                        key={arm.id}
                        className={isBest ? 'bg-[#1D4ED8]/6 text-[#0F172A]' : 'text-[#475569]'}
                      >
                        <td className="py-3 pr-2 font-sans">
                          <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                            {arm.label}
                            {isBest && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#1D4ED8] text-white font-bold">
                                PROD
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5">{arm.subtitle}</div>
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#1D4ED8] font-semibold">
                          {arm.precisionAt5Pct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#B91C1C]">
                          {arm.hypeRejectionPct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#B45309]">
                          {arm.antiThesisCatchPct}%
                        </td>
                        <td className="py-3 px-1.5 text-right text-[#0F766E]">
                          {arm.citationGroundingPct}%
                        </td>
                        <td className="py-3 pl-1.5 text-right text-[#64748B]">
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
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Evaluation Audit Cases ({filteredCases.length} of {evalReport.cases?.length ?? 0})
            </h3>
            <p className="text-xs text-[#64748B]">
              Filter by test category or outcome to verify expected vs observed sourcing decisions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search case ID or rule..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] text-xs text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div className="inline-flex rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] p-0.5 text-xs">
              {(['all', 'pass', 'fail'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    statusFilter === st
                      ? 'bg-[#1D4ED8] text-white font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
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
                ? 'bg-[#1D4ED8]/12 text-[#1D4ED8] border-[#1D4ED8]/40'
                : 'bg-[#F3F4F6] text-[#475569] border-[#E5E7EB] hover:border-[#D1D5DB]'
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
                    ? 'text-white font-semibold'
                    : 'bg-[#F3F4F6] text-[#475569] border-[#E5E7EB] hover:border-[#D1D5DB]'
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
              <tr className="border-b border-[#E5E7EB] text-[#64748B] font-mono text-[10px] uppercase">
                <th className="py-2.5 pr-3">Case</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Expected</th>
                <th className="py-2.5 px-3">Observed</th>
                <th className="py-2.5 px-3 text-right">Latency</th>
                <th className="py-2.5 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    {evalReport.cases?.length
                      ? 'No audit cases match your current filter.'
                      : 'No audit case records loaded yet.'}
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const cat = CATEGORY_LABELS[c.category] ?? {
                    label: c.category,
                    color: '#B45309',
                  };
                  return (
                    <tr key={c.id} className="hover:bg-[#F9FAFB] transition">
                      <td className="py-3 pr-3">
                        <div className="font-mono text-[10px] text-[#64748B]">{c.id}</div>
                        <div className="font-medium text-[#0F172A] mt-0.5">{c.name}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-medium"
                          style={{
                            backgroundColor: `${cat.color}18`,
                            color: cat.color,
                            border: `1px solid ${cat.color}40`,
                          }}
                        >
                          {cat.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#475569] max-w-[230px]">{c.expected}</td>
                      <td className="py-3 px-3 text-[#0F172A] max-w-[240px]">{c.observed}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {c.latencyMs}ms
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {c.passed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F766E]/12 text-[#0F766E] font-mono text-[10px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" />
                            PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B91C1C]/12 text-[#B91C1C] font-mono text-[10px] font-semibold">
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
