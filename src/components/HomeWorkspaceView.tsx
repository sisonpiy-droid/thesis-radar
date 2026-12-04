'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  FileSearch,
  FlaskConical,
  Globe2,
  Layers,
  Loader2,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeMarketSizingModel,
  computeVentureReturnModel,
} from '@/lib/radar/financialLab';
import type { ThesisProgressEvent } from '@/lib/radar/thesisGenerator';
import type {
  CurrencyCode,
  MarketSizingInput,
  ThesisDocument,
  VentureReturnInput,
} from '@/lib/radar/v3Types';
import type { ResearchModeV4 } from '@/lib/radar/v4Types';

export interface ThesisSummaryCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  preparedDate: string;
  version: number;
  provenance: string;
  provenanceDisclaimer?: string;
  isReferenceCase: boolean;
  readOnlyReference: boolean;
  industry: string;
  geography: string;
  researchMode?: string;
  investabilityVerdict?: string;
  convictionLevel: string;
  companiesCount: number;
  somBaseRevenue: number;
  expectedMoic: number;
  currencySymbol: string;
  unitLabel: string;
}

interface HomeWorkspaceViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onStartNewThesis: () => void;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onNavigateView: (view: string) => void;
  onThesisCreatedFromStream?: (thesis: ThesisDocument) => void;
  onOpenCompare?: () => void;
}

const GEOGRAPHY_OPTIONS = [
  { value: 'India', label: 'India', currency: 'INR_CR' as CurrencyCode },
  { value: 'United States', label: 'United States', currency: 'USD_M' as CurrencyCode },
  { value: 'Global', label: 'Global', currency: 'USD_M' as CurrencyCode },
  { value: 'Europe', label: 'Europe', currency: 'USD_M' as CurrencyCode },
  { value: 'Southeast Asia', label: 'Southeast Asia', currency: 'USD_M' as CurrencyCode },
] as const;

const DEPTH_OPTIONS: Array<{ value: ResearchModeV4; label: string; hint: string }> = [
  { value: 'quick_scan', label: 'Quick Scan', hint: '1 pass' },
  { value: 'deep_research', label: 'Deep Research', hint: '3 passes' },
  { value: 'ic_grade', label: 'IC-Grade', hint: '5 passes' },
];

const STARTER_CHIPS: Array<{ query: string; geography: string }> = [
  { query: 'Indian Preventive Pet Nutrition', geography: 'India' },
  { query: 'US Industrial Robotics Retrofit', geography: 'United States' },
  { query: 'SEA Cold-Chain Logistics', geography: 'Southeast Asia' },
  { query: 'Vertical AI for Healthcare RCM', geography: 'United States' },
];

interface PipelineStepBlueprint {
  stepIndex: number;
  stepId: string;
  label: string;
  shortName: string;
  role: string;
  inputs: string;
  guardrails: string;
  outputContract: string;
  highlight?: boolean;
}

const SEVEN_AGENTS: PipelineStepBlueprint[] = [
  {
    stepIndex: 0,
    stepId: 'tr_plan',
    label: '1. Research Planner',
    shortName: 'Planner',
    role: 'Vertical taxonomy, regulatory map & 23-category source routing',
    inputs: 'Industry question, geography, research depth budget & active Fund DNA mandate',
    guardrails: 'Blocks tech-only adapters (GitHub/HN) from non-software consumer/industrial verticals',
    outputContract: 'DynamicResearchPlanV4 with primary/secondary source routing & regulatory checklist',
  },
  {
    stepIndex: 1,
    stepId: 'tr_harvest',
    label: '2. Multi-Source Harvester',
    shortName: 'Harvester',
    role: 'Bounded multi-iteration evidence retrieval & syndication deduplication',
    inputs: 'Planned search queries, public adapters & optional user primary notes',
    guardrails: 'Deduplicates syndicated press-release wires and labels unlicensed private databases honestly',
    outputContract: 'Canonical RetrievedSourceItemV4 ledger with reliability & epistemic tiering',
  },
  {
    stepIndex: 2,
    stepId: 'tr_discover',
    label: '3. Startup Discovery',
    shortName: 'Discovery',
    role: 'Canonical startup entity resolution into living company profiles',
    inputs: 'Retrieved canonical sources, seed company lists & entity graph',
    guardrails: 'Strict zero-fabrication gate — never invents synthetic startups when coverage is sparse',
    outputContract: 'Normalized living CompanyIntelligenceProfileV4 universe with Safe-Bucket re-entry rules',
  },
  {
    stepIndex: 3,
    stepId: 'tr_finance',
    label: '4. Deterministic Financial Compiler',
    shortName: 'Financials',
    role: 'TypeScript TAM/SAM/SOM, zero-double-count unit economics & 6-outcome MOIC',
    inputs: 'Evidenced market/unit inputs & fund check/entry-valuation parameters',
    guardrails: 'Zero LLM arithmetic and zero hardcoded factual defaults — missing inputs stay explicitly unknown',
    outputContract: 'CompiledFinancialModelBundleV4 + 2D sensitivity matrices & denominator audit warning',
  },
  {
    stepIndex: 4,
    stepId: 'tr_score',
    label: '5. Evidence Scoring & Robustness',
    shortName: 'Scoring',
    role: 'Uncertainty-bounded rubric scoring & Mulberry32 Monte Carlo sensitivity',
    inputs: 'Company profiles, weighted investment rubric & deterministic financial outputs',
    guardrails: 'Stealth-protected [min–max] bands prevent unfair penalization of unknown metrics',
    outputContract: 'Ranked universe with rank-overlap guards, Monte Carlo rank probabilities & Tornado flip drivers',
  },
  {
    stepIndex: 5,
    stepId: 'tr_redteam',
    label: '6. Independent Thesis Critic',
    shortName: 'Adversarial Critic',
    role: 'Disproof stress test, DO NOT INVEST gate & Value-of-Information (VOI) ranking',
    inputs: 'Draft claims, compiled downside financials & counter-evidence checks',
    guardrails: 'Authorized to emit DO NOT INVEST (not_investable) when unit economics or fund math break',
    outputContract: 'ThesisAssassinationReportV4, 24 red-team IC objections & VOI-ranked diligence plan',
    highlight: true,
  },
  {
    stepIndex: 6,
    stepId: 'tr_synth',
    label: '7. IC Thesis Synthesis',
    shortName: 'Synthesis',
    role: '25-section IC thesis compilation, 9-tier Evidence Graph & export bundle',
    inputs: 'Verified outputs from Agents 1–6 & versioned workspace lineage',
    guardrails: 'Enforces inline [EV-xx] provenance & keeps unresolved contradictions visible to partners',
    outputContract: 'Durable ThesisDocument with PDF/DOCX/PPTX/XLSX/CSV exports & IC Prep Pack',
  },
];

interface LiveAgentStepState {
  stepIndex: number;
  stepId: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail: string;
  summary?: string;
  durationMs?: number;
  metrics?: Record<string, string | number | boolean | null>;
}

const EPISTEMIC_TIERS = [
  {
    id: 'verified',
    label: 'Verified Filing',
    code: 'V',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
    sourceRule: 'Audited statutory filings (MCA21 / SEC EDGAR), verified primary customer surveys, or signed data rooms.',
    modelRule: 'Admitted directly into base-case TAM, revenue traction, and margin calculations.',
    icAdmissibility: 'IC-ready without caveat; drives highest evidence coverage weighting.',
  },
  {
    id: 'secondary',
    label: 'Secondary Estimate',
    code: 'S',
    color: '#1D4ED8',
    pillCls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
    sourceRule: 'Industry association reports, syndicated market sizing, or cross-checked analyst estimates.',
    modelRule: 'Scoped with explicit source attribution and checked for retail-vs-brand denominator mismatch.',
    icAdmissibility: 'Acceptable for directional sizing; triggers primary verification check for key underwriting gates.',
  },
  {
    id: 'company',
    label: 'Company Claim',
    code: 'F',
    color: '#475569',
    pillCls: 'bg-[#475569]/10 text-[#334155] border-[#475569]/30',
    sourceRule: 'Founder decks, press announcements, or unaudited company-reported GMV / repeat figures.',
    modelRule: 'Tagged distinctly from audited filings; never silently upgraded to verified fact.',
    icAdmissibility: 'Requires corroboration against bank statements, cohorts, or statutory filings before signing.',
  },
  {
    id: 'assumption',
    label: 'Assumption',
    code: 'A',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
    sourceRule: 'Explicit user-supplied scenario inputs or illustrative sensitivity parameters.',
    modelRule: 'Isolated in deterministic sensitivity labs; always clearly labeled as assumption-driven.',
    icAdmissibility: 'Must be paired with Tornado verdict-flip thresholds and a VOI verification test.',
  },
  {
    id: 'unknown',
    label: 'Unknown',
    code: 'U',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30',
    sourceRule: 'Unobserved private financials, unverified cohort retention, or unavailable market segments.',
    modelRule: 'Preserved explicitly as unknown / null — NEVER silently backfilled with invented numbers.',
    icAdmissibility: 'Expands uncertainty band [min–max] and queues top Value-of-Information diligence questions.',
  },
] as const;

type FlagshipLensId = 'lab' | 'epistemic' | 'agents';

const LENS_TABS: Array<{ id: FlagshipLensId; num: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'lab', num: '01', label: 'Market & Return Lab', icon: FlaskConical },
  { id: 'epistemic', num: '02', label: 'Evidence & Epistemic Rigor', icon: ShieldCheck },
  { id: 'agents', num: '03', label: '7-Agent & Critic Loop', icon: Layers },
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HomeWorkspaceView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onStartNewThesis,
  onOpenThesis,
  onCloneReference,
  onNavigateView,
  onThesisCreatedFromStream,
  onOpenCompare,
}: HomeWorkspaceViewProps) {
  // Pointer-tracked Cobalt studio light via rAF CSS custom vars (zero React re-renders)
  const heroRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const handleHeroPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return;
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--mx', `${xPct.toFixed(1)}%`);
      el.style.setProperty('--my', `${yPct.toFixed(1)}%`);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Live Perplexity-Style Streaming Omnibar state
  const omnibarInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [geography, setGeography] = useState<string>('India');
  const [depth, setDepth] = useState<ResearchModeV4>('deep_research');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamRunId, setStreamRunId] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [completedThesis, setCompletedThesis] = useState<ThesisDocument | null>(null);
  const [agentSteps, setAgentSteps] = useState<LiveAgentStepState[]>([]);
  const stepRailRef = useRef<HTMLDivElement | null>(null);

  // Flagship 3-Lens Stage state + GSAP sliding Cobalt indicator
  const [activeLens, setActiveLens] = useState<FlagshipLensId>('lab');
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<FlagshipLensId, HTMLButtonElement | null>>({
    lab: null,
    epistemic: null,
    agents: null,
  });
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const lensBodyRef = useRef<HTMLDivElement | null>(null);

  // Lens 01 Interactive Deterministic Sandbox (real financialLab.ts math!)
  const [baseMarketRetail, setBaseMarketRetail] = useState<number>(18900);
  const [samSegmentSharePct, setSamSegmentSharePct] = useState<number>(27);
  const [entryPostMoney, setEntryPostMoney] = useState<number>(60);

  // Lens 02 Interactive Epistemic Explorer
  const [selectedEpistemicId, setSelectedEpistemicId] = useState<string>('verified');
  const [auditDenominatorMode, setAuditDenominatorMode] = useState<'naive' | 'like_for_like'>('like_for_like');

  // Lens 03 Interactive 7-Agent Architecture Inspector
  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(5); // Highlight Independent Critic by default

  // Deterministic Market Sizing + 6-Outcome Venture Returns via real financialLab.ts
  const sandboxMarket = useMemo(() => {
    const input: MarketSizingInput = {
      currency: 'INR_CR',
      baseYear: 2026,
      horizonYear: 2034,
      baseMarketRetailValue: baseMarketRetail,
      baseMarketSourceNote: 'Interactive deterministic sandbox assumption',
      targetBrandNetRevenue: 1000,
      segmentName: 'Addressable Core Segment',
      totalPopulationM: 298,
      populationUnitLabel: 'target buyers',
      tiers: [
        { tier: 'Tier-1 Metro', sharePct: 18, spendPerUnit: 1400 },
        { tier: 'Tier-2 Urban', sharePct: 32, spendPerUnit: 650 },
        { tier: 'Rest of Market', sharePct: 50, spendPerUnit: 220 },
      ],
      scenarios: [
        {
          label: 'Conservative',
          cagrPct: 7.0,
          segmentShareStartPct: Math.max(8, samSegmentSharePct - 7),
          segmentShareEndPct: Math.max(10, samSegmentSharePct - 5),
          addressableHouseholdsPct: 75,
          accessibleChannelsPct: 55,
          leaderSomSharePct: 6,
          brandNetRealisationPct: 48,
        },
        {
          label: 'Base',
          cagrPct: 9.5,
          segmentShareStartPct: Math.max(10, samSegmentSharePct - 5),
          segmentShareEndPct: samSegmentSharePct,
          addressableHouseholdsPct: 80,
          accessibleChannelsPct: 60,
          leaderSomSharePct: 10,
          brandNetRealisationPct: 52,
        },
        {
          label: 'Aggressive',
          cagrPct: 12.0,
          segmentShareStartPct: Math.min(60, samSegmentSharePct - 2),
          segmentShareEndPct: Math.min(65, samSegmentSharePct + 6),
          addressableHouseholdsPct: 84,
          accessibleChannelsPct: 66,
          leaderSomSharePct: 14,
          brandNetRealisationPct: 55,
        },
      ],
      comparatorNote: 'Interactive deterministic model sandbox.',
    };
    return computeMarketSizingModel(input);
  }, [baseMarketRetail, samSegmentSharePct]);

  const sandboxReturns = useMemo(() => {
    const input: VentureReturnInput = {
      currencySymbol: '₹',
      unitLabel: 'cr',
      checkSize: 5,
      entryPostMoney,
      followOnCapital: 0,
      entryValSensitivities: [30, 45, 60, 90],
      fundSizes: [150, 300, 500],
      outcomes: [
        {
          id: 'write_off',
          outcome: 'Total Write-Off',
          probabilityPct: 30,
          exitRevenue: 0,
          evMultiple: 0,
          netDebt: 0,
          cumulativeDilutionPct: 0,
          yearsToExit: 4,
          dilutionNote: 'Capital lost',
        },
        {
          id: 'distressed',
          outcome: 'Distressed Asset Sale',
          probabilityPct: 15,
          exitRevenue: 25,
          evMultiple: 0.8,
          netDebt: 5,
          cumulativeDilutionPct: 25,
          yearsToExit: 5,
          liquidationPrefRecoveryFraction: 0.3,
          dilutionNote: 'Partial recovery',
        },
        {
          id: 'small_brand',
          outcome: 'Sustainable Small Brand',
          probabilityPct: 20,
          exitRevenue: 60,
          evMultiple: 1.0,
          netDebt: 0,
          cumulativeDilutionPct: 44,
          yearsToExit: 6,
          dilutionNote: 'Sub-1x outcome',
        },
        {
          id: 'strategic',
          outcome: 'Solid Strategic Exit',
          probabilityPct: 20,
          exitRevenue: 180,
          evMultiple: 1.5,
          netDebt: 0,
          cumulativeDilutionPct: 49,
          yearsToExit: 7,
          dilutionNote: 'Regional strategic acquisition',
        },
        {
          id: 'strong_exit',
          outcome: 'Strong Category Leader',
          probabilityPct: 12,
          exitRevenue: 450,
          evMultiple: 2.0,
          netDebt: 0,
          cumulativeDilutionPct: 46,
          yearsToExit: 8,
          dilutionNote: 'Scaled profitable leader',
        },
        {
          id: 'breakout',
          outcome: 'Breakout Fund Returner',
          probabilityPct: 3,
          exitRevenue: 1000,
          evMultiple: 2.2,
          netDebt: 0,
          cumulativeDilutionPct: 51,
          yearsToExit: 8,
          dilutionNote: 'Category IPO / marquee buyout',
        },
      ],
    };
    return computeVentureReturnModel(input);
  }, [entryPostMoney]);

  const baseScenario = sandboxMarket.scenarios[1];
  const lossProbabilityPct = useMemo(
    () =>
      Math.round(
        sandboxReturns.outcomes
          .filter((o) => o.moic <= 1.0)
          .reduce((acc, o) => acc + o.probabilityPct, 0) * 10
      ) / 10,
    [sandboxReturns.outcomes]
  );

  const maxWeightedProceeds = useMemo(() => {
    const vals = sandboxReturns.outcomes.map((o) => (o.probabilityPct / 100) * o.proceeds);
    return Math.max(0.5, ...vals);
  }, [sandboxReturns.outcomes]);

  // GSAP spring animation for sliding Cobalt tab indicator
  const syncTabIndicator = useCallback(
    (animate = true) => {
      const btn = tabRefs.current[activeLens];
      const bar = indicatorRef.current;
      const list = tabListRef.current;
      if (!btn || !bar || !list) return;
      const listRect = list.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const targetX = btnRect.left - listRect.left;
      const targetW = btnRect.width;
      if (!animate || prefersReducedMotion()) {
        gsap.set(bar, { x: targetX, width: targetW });
      } else {
        gsap.to(bar, {
          x: targetX,
          width: targetW,
          duration: 0.36,
          ease: 'back.out(1.25)',
        });
      }
    },
    [activeLens]
  );

  useEffect(() => {
    syncTabIndicator(true);
    const onResize = () => syncTabIndicator(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [syncTabIndicator]);

  useEffect(() => {
    if (!lensBodyRef.current || prefersReducedMotion()) return;
    gsap.fromTo(
      lensBodyRef.current,
      { opacity: 0.88, y: 5 },
      { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out' }
    );
  }, [activeLens]);

  // Animate active agent step when step updates
  const activeStepCount = useMemo(
    () => agentSteps.filter((s) => s.status === 'running' || s.status === 'completed').length,
    [agentSteps]
  );

  useEffect(() => {
    if (!stepRailRef.current || activeStepCount === 0 || prefersReducedMotion()) return;
    const cards = stepRailRef.current.querySelectorAll('[data-agent-card]');
    const target = cards[Math.min(activeStepCount - 1, cards.length - 1)];
    if (target) {
      gsap.fromTo(
        target,
        { opacity: 0.88, scale: 0.985 },
        { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(1.4)' }
      );
    }
  }, [activeStepCount]);

  function handleCancelInvestigation() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setStreamError('Investigation cancelled before completion.');
  }

  async function handleStartInvestigation(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isStreaming) return;

    const geoMeta = GEOGRAPHY_OPTIONS.find((g) => g.value === geography) ?? GEOGRAPHY_OPTIONS[0];
    const controller = new AbortController();
    abortRef.current = controller;

    setIsStreaming(true);
    setStreamError(null);
    setCompletedThesis(null);
    setStreamRunId(null);
    setAgentSteps(
      SEVEN_AGENTS.map((a) => ({
        stepIndex: a.stepIndex,
        stepId: a.stepId,
        label: a.label,
        status: 'pending',
        detail: a.role,
      }))
    );

    try {
      const res = await fetch('/api/theses/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          industry: trimmed,
          geography: geoMeta.value,
          currency: geoMeta.currency,
          researchMode: depth,
          enableLivePublicDiscovery: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let errText = `Stream request failed (HTTP ${res.status}).`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) errText = errJson.error;
        } catch {
          // ignore non-JSON error body
        }
        setStreamError(errText);
        setIsStreaming(false);
        return;
      }

      if (!res.body) {
        setStreamError('Streaming response body unavailable in this browser.');
        setIsStreaming(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processEvent = (ev: ThesisProgressEvent) => {
        if (ev.type === 'start') {
          setStreamRunId(ev.runId);
          if (Array.isArray(ev.steps) && ev.steps.length > 0) {
            setAgentSteps(
              ev.steps.map((st) => ({
                stepIndex: st.stepIndex,
                stepId: st.stepId,
                label: st.label,
                status: 'pending',
                detail: st.detail,
              }))
            );
          }
        } else if (ev.type === 'step_started') {
          setAgentSteps((prev) =>
            prev.map((s) =>
              s.stepIndex === ev.stepIndex || s.stepId === ev.stepId
                ? { ...s, status: 'running', detail: ev.detail }
                : s
            )
          );
        } else if (ev.type === 'step_completed') {
          setAgentSteps((prev) =>
            prev.map((s) =>
              s.stepIndex === ev.stepIndex || s.stepId === ev.stepId
                ? {
                    ...s,
                    status: ev.status === 'failed' ? 'failed' : 'completed',
                    summary: ev.summary,
                    durationMs: ev.durationMs,
                    metrics: ev.metrics,
                  }
                : s
            )
          );
        } else if (ev.type === 'complete') {
          setCompletedThesis(ev.thesis);
          setIsStreaming(false);
          if (onThesisCreatedFromStream) {
            onThesisCreatedFromStream(ev.thesis);
          } else {
            onOpenThesis(ev.thesis.id);
          }
        } else if (ev.type === 'error') {
          setStreamError(ev.error || 'Research stream terminated with an error.');
          setIsStreaming(false);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const trimmedLine = rawLine.trim();
          if (!trimmedLine) continue;
          try {
            const parsed = JSON.parse(trimmedLine) as ThesisProgressEvent;
            processEvent(parsed);
          } catch {
            // Skip malformed partial chunk
          }
        }
      }

      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer.trim()) as ThesisProgressEvent;
          processEvent(parsed);
        } catch {
          // ignore trailing noise
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setStreamError(err instanceof Error ? err.message : 'Network error streaming thesis investigation.');
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  }

  function applyStarterChip(chip: { query: string; geography: string }) {
    setQuery(chip.query);
    setGeography(chip.geography);
    setStreamError(null);
    setTimeout(() => omnibarInputRef.current?.focus(), 10);
  }

  const selectedEpistemic =
    EPISTEMIC_TIERS.find((t) => t.id === selectedEpistemicId) ?? EPISTEMIC_TIERS[0];
  const selectedAgent = SEVEN_AGENTS[selectedAgentIdx] ?? SEVEN_AGENTS[5];

  return (
    <div className="space-y-10 pb-8">
      {/* 1. CALM RESEARCH COMMAND HERO + LIVE STREAMING OMNIBAR */}
      <section
        ref={heroRef}
        onPointerMove={handleHeroPointerMove}
        className="hero-cobalt-stage pt-6 pb-4 sm:pt-10 sm:pb-6"
      >
        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6 archival-rise">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] shadow-sm">
            <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" />
            <span className="font-mono text-[11px] font-medium text-[#475569] tracking-tight">
              Institutional VC Research Intelligence · 7 Specialized Agents
            </span>
          </div>

          <h1 className="font-serif text-[clamp(2.65rem,5.4vw,4.5rem)] leading-[1.04] tracking-[-0.02em] text-[#0F172A] font-normal max-w-[19ch] mx-auto">
            Turn any market question into an{' '}
            <em className="italic text-[#1D4ED8] font-normal">IC-defensible thesis.</em>
          </h1>

          <p className="text-[15px] sm:text-base text-[#475569] max-w-2xl mx-auto leading-relaxed">
            Investigate any industry with 7 specialized agents, deterministic financial math, traceable evidence, and an independent thesis reviewer.
          </p>

          {/* Elevated Perplexity-Style Streaming Industry Research Omnibar */}
          <div className="max-w-3xl mx-auto pt-2 text-left space-y-3">
            <form onSubmit={(e) => void handleStartInvestigation(e)} className="flagship-omnibar rounded-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-4 sm:px-5 pt-4 pb-3">
                <Search className="h-5 w-5 text-[#1D4ED8] shrink-0" />
                <input
                  ref={omnibarInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  disabled={isStreaming}
                  placeholder="Enter any industry or investment question (e.g., Indian Preventive Pet Nutrition)..."
                  aria-label="Industry or investment thesis question"
                  className="w-full bg-transparent text-sm sm:text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:opacity-65"
                />
                {query && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="p-1 rounded-lg text-[#94A3B8] hover:text-[#475569] hover:bg-[#F3F4F6] transition"
                    aria-label="Clear query"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 bg-[#F9FAFB] border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Geography Select */}
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB]">
                    <Globe2 className="h-3.5 w-3.5 text-[#64748B]" />
                    <select
                      value={geography}
                      disabled={isStreaming}
                      onChange={(e) => setGeography(e.target.value)}
                      aria-label="Target geography"
                      className="bg-transparent text-xs font-medium text-[#0F172A] focus:outline-none pr-1"
                    >
                      {GEOGRAPHY_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Depth Selector */}
                  <div
                    className="inline-flex items-center p-0.5 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB]"
                    role="group"
                    aria-label="Research depth"
                  >
                    {DEPTH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => setDepth(opt.value)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                          depth === opt.value
                            ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm'
                            : 'text-[#64748B] hover:text-[#0F172A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleCancelInvestigation}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-semibold text-[#B91C1C] transition"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!query.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shadow-sm transition disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <span>Investigate</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* Starter Query Chips + Advanced Wizard Link */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px] text-[#64748B] mr-1">Try:</span>
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip.query}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => applyStarterChip(chip)}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] hover:border-[#CBD5E1] text-xs text-[#475569] hover:text-[#0F172A] transition"
                  >
                    {chip.query}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onStartNewThesis}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] hover:underline underline-offset-4 transition shrink-0"
              >
                <Sliders className="h-3.5 w-3.5" />
                Advanced 5-Step Wizard
              </button>
            </div>

            {/* Stream Error Banner */}
            {streamError && (
              <div className="rounded-xl border border-[#B91C1C]/30 bg-[#B91C1C]/[0.05] px-4 py-3 text-xs text-[#B91C1C] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{streamError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStreamError(null)}
                  className="text-[#B91C1C] hover:underline font-medium shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* 7-Agent Live Investigation Rail (Real Streaming NDJSON Events) */}
            {agentSteps.length > 0 && (
              <div
                ref={stepRailRef}
                className="rounded-2xl bg-white border border-[#E5E7EB] shadow-sm overflow-hidden archival-rise"
              >
                <div className="px-4 py-3 bg-[#F9FAFB] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isStreaming ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                    ) : completedThesis ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-[#B45309]" />
                    )}
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {isStreaming
                        ? `Live 7-Agent Investigation · ${query}`
                        : completedThesis
                          ? `Investigation Complete · ${completedThesis.title}`
                          : 'Investigation Log'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {streamRunId && (
                      <span className="font-mono text-[10px] text-[#64748B]">
                        run:{streamRunId.slice(0, 12)}
                      </span>
                    )}
                    {completedThesis && (
                      <button
                        type="button"
                        onClick={() => onOpenThesis(completedThesis.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition"
                      >
                        Open Thesis
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#E5E7EB]">
                  {agentSteps.map((st) => {
                    const metricPairs = st.metrics
                      ? Object.entries(st.metrics)
                          .filter(([, v]) => v !== null && v !== undefined && v !== '')
                          .slice(0, 3)
                      : [];
                    return (
                      <div
                        key={st.stepId}
                        data-agent-card
                        className={`px-4 py-3 flex items-start gap-3 transition ${
                          st.status === 'running' ? 'bg-[#1D4ED8]/[0.035]' : 'bg-white'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {st.status === 'completed' ? (
                            <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                          ) : st.status === 'running' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
                          ) : st.status === 'failed' ? (
                            <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />
                          ) : (
                            <span className="block h-4 w-4 rounded-full border border-[#CBD5E1] bg-[#F9FAFB]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                st.status === 'pending' ? 'text-[#64748B]' : 'text-[#0F172A]'
                              }`}
                            >
                              {st.label}
                            </span>
                            {typeof st.durationMs === 'number' && (
                              <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
                                {st.durationMs}ms
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#475569] leading-relaxed">
                            {st.summary ?? st.detail}
                          </p>
                          {metricPairs.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {metricPairs.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="px-2 py-0.5 rounded-md bg-[#F3F4F6] border border-[#E5E7EB] font-mono text-[10px] text-[#475569]"
                                >
                                  {k.replace(/([A-Z])/g, ' $1').toLowerCase()}:{' '}
                                  <strong className="text-[#0F172A]">{String(v)}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. SIGNATURE INTERACTIVE FLAGSHIP STAGE ("HOW THESISRADAR THINKS") */}
      <section className="rounded-2xl bg-white border border-[#E5E7EB] shadow-sm overflow-hidden">
        {/* Stage Header with GSAP Sliding Cobalt Tab Indicator */}
        <div className="px-5 sm:px-6 pt-5 pb-0 border-b border-[#E5E7EB] bg-[#F9FAFB]/70">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
                How ThesisRadar Thinks
              </div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#0F172A] mt-0.5">
                Inspect the Deterministic Engine Before Running Capital
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#64748B]">
              Zero LLM arithmetic · Client-side TypeScript engine
            </span>
          </div>

          <div ref={tabListRef} className="relative flex flex-wrap items-center gap-1" role="tablist">
            {LENS_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeLens === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveLens(tab.id)}
                  className={`relative z-10 inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-medium transition ${
                    isActive ? 'text-[#1D4ED8] font-semibold' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-70">{tab.num}</span>
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            <div
              ref={indicatorRef}
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[2px] bg-[#1D4ED8] rounded-full pointer-events-none"
            />
          </div>
        </div>

        {/* Lens Content Panel */}
        <div ref={lensBodyRef} className="p-5 sm:p-6">
          {/* LENS 01: MARKET & RETURN LAB (Real financialLab.ts deterministic math) */}
          {activeLens === 'lab' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                <span className="text-xs text-[#475569]">
                  <strong className="text-[#0F172A]">Interactive deterministic model sandbox</strong> — powered live by{' '}
                  <code className="font-mono text-[11px] text-[#1D4ED8]">financialLab.ts</code> (illustrative parameters for interactive sensitivity exploration).
                </span>
                <span className="font-mono text-[11px] text-[#0F766E]">
                  Prob sum: {sandboxReturns.probabilitySumPct}% ({sandboxReturns.probabilityValid ? 'Valid' : 'Check'})
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: 3 Buttery Cobalt Sliders */}
                <div className="lg:col-span-5 space-y-5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="slider-market" className="text-xs font-semibold text-[#0F172A]">
                        Base Market Retail Size
                      </label>
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        ₹{baseMarketRetail.toLocaleString()} cr
                      </span>
                    </div>
                    <input
                      id="slider-market"
                      type="range"
                      min={5000}
                      max={40000}
                      step={500}
                      value={baseMarketRetail}
                      onChange={(e) => setBaseMarketRetail(Number(e.target.value))}
                      className="w-full cobalt-slider"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-[#64748B]">
                      <span>₹5,000 cr</span>
                      <span>8-yr Horizon TAM: ₹{baseScenario.tamHorizonRetail.toLocaleString()} cr</span>
                      <span>₹40,000 cr</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="slider-sam" className="text-xs font-semibold text-[#0F172A]">
                        Addressable SAM Share %
                      </label>
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        {samSegmentSharePct}% segment
                      </span>
                    </div>
                    <input
                      id="slider-sam"
                      type="range"
                      min={10}
                      max={50}
                      step={1}
                      value={samSegmentSharePct}
                      onChange={(e) => setSamSegmentSharePct(Number(e.target.value))}
                      className="w-full cobalt-slider"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-[#64748B]">
                      <span>10%</span>
                      <span>Horizon SAM: ₹{baseScenario.samHorizonRetail.toLocaleString()} cr</span>
                      <span>50%</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="slider-entry" className="text-xs font-semibold text-[#0F172A]">
                        Entry Post-Money Valuation
                      </label>
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        ₹{entryPostMoney} cr
                      </span>
                    </div>
                    <input
                      id="slider-entry"
                      type="range"
                      min={20}
                      max={120}
                      step={5}
                      value={entryPostMoney}
                      onChange={(e) => setEntryPostMoney(Number(e.target.value))}
                      className="w-full cobalt-slider"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-[#64748B]">
                      <span>₹20 cr</span>
                      <span>Initial Own (₹5 cr cheque): {sandboxReturns.initialOwnershipPct}%</span>
                      <span>₹120 cr</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#64748B] leading-relaxed pt-2 border-t border-[#E5E7EB]">
                    {sandboxMarket.denominatorAuditWarning}
                  </p>
                </div>

                {/* Right: Real-Time KPI Readouts + Animated 6-Outcome Bar Chart */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                        LFL Share of SAM
                      </div>
                      <div className="font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                        {baseScenario.shareSamLikeForLikePct}%
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B]">
                        vs {baseScenario.shareWholeNaivePct}% naive
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                        Base Leader SOM
                      </div>
                      <div className="font-mono text-xl font-bold text-[#0F766E] tabular-nums">
                        ₹{baseScenario.somBrandNetRevenue.toLocaleString()} cr
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B]">
                        10% SAM @ 52% net
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                        Expected MOIC
                      </div>
                      <div
                        className={`font-mono text-xl font-bold tabular-nums ${
                          sandboxReturns.expectedMoic >= 2.5
                            ? 'text-[#0F766E]'
                            : sandboxReturns.expectedMoic >= 1.5
                              ? 'text-[#1D4ED8]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {sandboxReturns.expectedMoic.toFixed(2)}x
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B]">
                        E[Proceeds]: ₹{sandboxReturns.expectedProceeds.toFixed(1)} cr
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                        Loss Prob (≤1.0x)
                      </div>
                      <div
                        className={`font-mono text-xl font-bold tabular-nums ${
                          lossProbabilityPct >= 60 ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {lossProbabilityPct}%
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B]">
                        6-outcome weighted
                      </div>
                    </div>
                  </div>

                  {/* 6-Outcome Probability-Weighted Proceeds Bar Chart */}
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#475569] font-semibold">
                        6-Outcome Probability-Weighted Proceeds Breakdown
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        ₹5 cr cheque @ ₹{entryPostMoney} cr post
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {sandboxReturns.outcomes.map((o) => {
                        const weightedProceeds = (o.probabilityPct / 100) * o.proceeds;
                        const widthPct = Math.max(
                          weightedProceeds > 0 ? 4 : 0,
                          Math.min(100, (weightedProceeds / maxWeightedProceeds) * 100)
                        );
                        const barColor =
                          o.moic < 1
                            ? 'bg-[#B91C1C]/75'
                            : o.moic >= 4
                              ? 'bg-[#0F766E]'
                              : 'bg-[#1D4ED8]';
                        return (
                          <div key={o.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-[#0F172A] truncate">{o.outcome}</span>
                                <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                                  {o.probabilityPct}% prob
                                </span>
                              </div>
                              <div className="font-mono text-[11px] tabular-nums shrink-0 flex items-center gap-3">
                                <span className="text-[#64748B]">{o.moic.toFixed(2)}x</span>
                                <span className="font-semibold text-[#0F172A] w-16 text-right">
                                  ₹{weightedProceeds.toFixed(2)} cr
                                </span>
                              </div>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ease-out ${barColor}`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LENS 02: EVIDENCE & EPISTEMIC RIGOR */}
          {activeLens === 'epistemic' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: 5 Epistemic Class Explorer */}
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-[#475569] font-semibold">
                    Interactive Epistemic Provenance Ledger
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Every claim and financial input carries an explicit verification tier — click a tier to inspect its IC rule.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {EPISTEMIC_TIERS.map((tier) => {
                    const active = tier.id === selectedEpistemic.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedEpistemicId(tier.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition ${
                          active
                            ? `${tier.pillCls} ring-2 ring-offset-1 ring-[#1D4ED8]/20 font-semibold`
                            : 'bg-white border-[#E5E7EB] text-[#475569] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <span className="font-mono text-[10px] font-bold">[{tier.code}]</span>
                        <span>{tier.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-md border font-mono text-xs font-semibold ${selectedEpistemic.pillCls}`}>
                      [{selectedEpistemic.code}] {selectedEpistemic.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">
                      Strict Provenance Rule
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#0F172A]">Qualifying Sources: </span>
                      <span className="text-[#475569]">{selectedEpistemic.sourceRule}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#0F172A]">Deterministic Model Rule: </span>
                      <span className="text-[#475569]">{selectedEpistemic.modelRule}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#0F172A]">IC Admissibility: </span>
                      <span className="text-[#475569]">{selectedEpistemic.icAdmissibility}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Denominator Trap Toggle + Uncertainty-Bound Stealth Scoring */}
              <div className="lg:col-span-6 space-y-4">
                {/* 2x Naive-TAM Denominator Trap Interactive Toggle */}
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#B45309] font-semibold">
                      2× Naive-TAM Denominator Trap Audit
                    </span>
                    <div className="inline-flex p-0.5 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB]">
                      <button
                        type="button"
                        onClick={() => setAuditDenominatorMode('naive')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                          auditDenominatorMode === 'naive'
                            ? 'bg-white text-[#B91C1C] font-semibold shadow-sm'
                            : 'text-[#64748B]'
                        }`}
                      >
                        Naive Pitch Deck
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuditDenominatorMode('like_for_like')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                          auditDenominatorMode === 'like_for_like'
                            ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm'
                            : 'text-[#64748B]'
                        }`}
                      >
                        Like-for-Like SAM
                      </button>
                    </div>
                  </div>

                  {auditDenominatorMode === 'naive' ? (
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-[#475569]">Brand Net Revenue ÷ Whole Retail TAM</span>
                        <span className="font-mono text-2xl font-bold text-[#B91C1C] tabular-nums">2.6%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div className="h-full rounded-full bg-[#B91C1C] transition-all duration-300" style={{ width: '11%' }} />
                      </div>
                      <p className="text-xs text-[#B91C1C] leading-relaxed">
                        Denominator mismatch: divides brand net revenue (~50% realisation) directly by whole-market retail value, understating true required market capture by ~2× before even filtering for addressable households.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-[#475569]">Retail-Equivalent Target ÷ Addressable SAM</span>
                        <span className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">24.0%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300" style={{ width: '78%' }} />
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Like-for-like audit converts target brand revenue into retail-equivalent value and divides strictly by accessible SAM — revealing the real category share required to return the fund.
                      </p>
                    </div>
                  )}
                </div>

                {/* Uncertainty-Bound Stealth Scoring Card */}
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#0F766E] font-semibold">
                      Uncertainty-Bound Stealth Scoring
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                      76 <span className="text-[#1D4ED8]">[65–81]</span>
                    </span>
                  </div>
                  <div className="relative h-3 w-full rounded-full bg-[#E5E7EB]">
                    <div
                      className="absolute top-0 h-full rounded-full bg-[#1D4ED8]/25 border border-[#1D4ED8]/45"
                      style={{ left: '65%', width: '16%' }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-4 w-1.5 rounded-full bg-[#1D4ED8]"
                      style={{ left: '76%' }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B]">
                    <span>0</span>
                    <span>Min 65 (unknowns=1) · Centre 76 · Max 81 (unknowns=5)</span>
                    <span>100</span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Sparse-data stealth startups are never silently penalized with zero scores. Unknown criteria remain visible as a quantitative uncertainty band until primary diligence resolves them.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* LENS 03: 7-AGENT & CRITIC LOOP */}
          {activeLens === 'agents' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {SEVEN_AGENTS.map((agent) => {
                  const active = selectedAgentIdx === agent.stepIndex;
                  return (
                    <button
                      key={agent.stepId}
                      type="button"
                      onClick={() => setSelectedAgentIdx(agent.stepIndex)}
                      className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-[#1D4ED8]/[0.06] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20'
                          : agent.highlight
                            ? 'bg-[#B91C1C]/[0.03] border-[#B91C1C]/25 hover:border-[#B91C1C]/50'
                            : 'bg-[#F9FAFB] border-[#E5E7EB] hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`font-mono text-[10px] font-bold ${
                            active ? 'text-[#1D4ED8]' : agent.highlight ? 'text-[#B91C1C]' : 'text-[#64748B]'
                          }`}
                        >
                          0{agent.stepIndex + 1}
                        </span>
                        {agent.highlight && (
                          <ShieldAlert className="h-3.5 w-3.5 text-[#B91C1C]" />
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#0F172A] leading-tight">
                        {agent.shortName}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
                      Agent 0{selectedAgent.stepIndex + 1} Contract · {selectedAgent.stepId}
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
                      {selectedAgent.label}
                    </h3>
                  </div>
                  {selectedAgent.highlight && (
                    <span className="px-2.5 py-1 rounded-full bg-[#B91C1C]/10 border border-[#B91C1C]/25 font-mono text-[11px] font-semibold text-[#B91C1C]">
                      DO NOT INVEST Verdict Capable
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl bg-white border border-[#E5E7EB] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                      Deterministic Inputs
                    </div>
                    <p className="text-[#0F172A] leading-relaxed">{selectedAgent.inputs}</p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E5E7EB] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309]">
                      Epistemic Guardrails
                    </div>
                    <p className="text-[#0F172A] leading-relaxed">{selectedAgent.guardrails}</p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E5E7EB] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#0F766E]">
                      Output Contract
                    </div>
                    <p className="text-[#0F172A] leading-relaxed">{selectedAgent.outputContract}</p>
                  </div>
                </div>

                {selectedAgent.highlight && (
                  <div className="rounded-xl border border-[#1D4ED8]/20 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#475569]">
                      Ranks unresolved diligence gaps by <strong className="text-[#0F172A]">Value of Information (VOI)</strong> so partners spend primary research hours only on verdict-flipping questions.
                    </span>
                    <code className="font-mono text-[11px] text-[#1D4ED8] bg-[#1D4ED8]/[0.06] px-2.5 py-1 rounded-md">
                      VOI = (Impact × Uncertainty) ÷ Cost
                    </code>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. CLEAN PROGRESSIVE DISCLOSURE BOTTOM BAND — WORKSPACE THESES & REFERENCE STUDY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Your Workspace Theses */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E5E7EB] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                  Private Workspace Archive
                </div>
                <h2 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
                  Your Workspace Theses ({orgTheses.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {orgTheses.length >= 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenCompare) {
                        onOpenCompare();
                      } else {
                        onNavigateView('library');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8]/[0.07] hover:bg-[#1D4ED8]/[0.12] border border-[#1D4ED8]/20 text-xs font-semibold text-[#1D4ED8] transition"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    Compare Theses
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateView('library')}
                  className="text-xs font-medium text-[#475569] hover:text-[#1D4ED8] transition"
                >
                  View Library →
                </button>
              </div>
            </div>

            {orgTheses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-6 text-center space-y-3">
                <div className="mx-auto h-9 w-9 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center text-[#64748B]">
                  <FileSearch className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Your workspace is currently empty
                  </div>
                  <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">
                    Zero synthetic theses are pre-loaded into your workspace. Run a live investigation above, open the 5-step wizard, or clone the isolated Reference Study on the right.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => omnibarInputRef.current?.focus()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Start Investigation Above
                  </button>
                  <button
                    type="button"
                    onClick={onStartNewThesis}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition"
                  >
                    Open 5-Step Wizard
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] overflow-hidden">
                {orgTheses.slice(0, 5).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onOpenThesis(th.id)}
                    className="w-full px-4 py-3 bg-white hover:bg-[#F9FAFB] transition text-left flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] truncate transition">
                          {th.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] border border-[#E5E7EB] font-mono text-[10px] text-[#475569] shrink-0">
                          v{th.version}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span>{th.geography}</span>
                        <span>·</span>
                        <span>
                          SOM:{' '}
                          {th.somBaseRevenue > 0
                            ? `${th.currencySymbol}${th.somBaseRevenue.toLocaleString()} ${th.unitLabel}`
                            : 'unknown'}
                        </span>
                        <span>·</span>
                        <span>MOIC: {th.expectedMoic.toFixed(2)}x</span>
                        <span>·</span>
                        <span>{th.companiesCount} cos</span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Isolated Reference Benchmark Card */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E5E7EB] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#B45309]/10 border border-[#B45309]/25 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B45309]">
                Reference Study · Read-Only
              </span>
              <span className="font-mono text-[11px] text-[#64748B]">
                Isolated Baseline · v{referenceCase.version}
              </span>
            </div>

            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Indian Kids&apos; Toys &amp; Learning Play · Reference Study
              </h2>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                Complete 25-section institutional benchmark: 32-company uncertainty-bounded funnel, bottom-up TAM/SAM/SOM, zero-double-count unit economics, 6-outcome MOIC model, and 24 red-team IC questions.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
              <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-2.5">
                <div className="text-[10px] uppercase text-[#64748B]">Universe</div>
                <div className="text-sm font-bold text-[#0F172A] tabular-nums mt-0.5">
                  {referenceCase.companiesCount} cos
                </div>
              </div>
              <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-2.5">
                <div className="text-[10px] uppercase text-[#64748B]">Base SOM</div>
                <div className="text-sm font-bold text-[#0F766E] tabular-nums mt-0.5">
                  {referenceCase.currencySymbol}{referenceCase.somBaseRevenue} {referenceCase.unitLabel}
                </div>
              </div>
              <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-2.5">
                <div className="text-[10px] uppercase text-[#64748B]">Exp MOIC</div>
                <div className="text-sm font-bold text-[#1D4ED8] tabular-nums mt-0.5">
                  {referenceCase.expectedMoic.toFixed(2)}x
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => onOpenThesis(referenceCase.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open Reference Thesis
            </button>
            <button
              type="button"
              disabled={isCloningRef}
              onClick={onCloneReference}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition disabled:opacity-60"
            >
              {isCloningRef ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
              )}
              {isCloningRef ? 'Cloning...' : 'Clone to Workspace'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
