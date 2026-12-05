'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Dna,
  FileSearch,
  Globe2,
  Layers,
  Loader2,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  Sliders,
  Terminal,
  X,
} from 'lucide-react';
import type { ThesisProgressEvent } from '@/lib/radar/thesisGenerator';
import type { CurrencyCode, ThesisDocument } from '@/lib/radar/v3Types';
import type {
  FundDnaMandateV4,
  FundDnaParameters23,
  ResearchModeV4,
} from '@/lib/radar/v4Types';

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
  mandateFitScore?: number;
  mandateAlignmentVerdict?: string;
  updatedAt?: string;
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

interface FundDnaApiResponse {
  activeMandate?: FundDnaMandateV4 | null;
  defaultParameters?: FundDnaParameters23 | null;
  mandates?: FundDnaMandateV4[];
}

interface HealthApiResponse {
  status?: string;
  storageMode?: string;
  databaseStatus?: {
    engine?: string;
    databaseConfigured?: boolean;
    durableProduction?: boolean;
    warning?: string;
  };
  openRouterConfigured?: boolean;
  openRouterDefaultModel?: string;
  sourceAdapters?: Array<{
    adapter?: string;
    label?: string;
    status?: string;
    tokenConfigured?: boolean;
  }>;
}

const GEOGRAPHY_OPTIONS = [
  { value: 'India', label: 'India', currency: 'INR_CR' as CurrencyCode },
  { value: 'United States', label: 'United States', currency: 'USD_M' as CurrencyCode },
  { value: 'Global', label: 'Global', currency: 'USD_M' as CurrencyCode },
  { value: 'Europe', label: 'Europe', currency: 'USD_M' as CurrencyCode },
  { value: 'Southeast Asia', label: 'Southeast Asia', currency: 'USD_M' as CurrencyCode },
] as const;

const DEPTH_OPTIONS: Array<{
  value: ResearchModeV4;
  label: string;
  passes: string;
  compact: string;
}> = [
  { value: 'quick_scan', label: 'Quick Scan', passes: '1 pass', compact: '1p' },
  { value: 'deep_research', label: 'Deep Research', passes: '3 passes', compact: '3p' },
  { value: 'ic_grade', label: 'IC-Grade', passes: '5 passes', compact: '5p' },
];

const EXAMPLE_VERTICALS: Array<{
  query: string;
  geography: string;
  tag: string;
}> = [
  {
    query: 'Indian Preventive Pet Nutrition',
    geography: 'India',
    tag: 'Consumer · India',
  },
  {
    query: 'Healthcare RCM Vertical AI',
    geography: 'United States',
    tag: 'Vertical AI · US',
  },
  {
    query: 'US Industrial Robotics Retrofit',
    geography: 'United States',
    tag: 'Deep Tech · US',
  },
];

interface PipelineStepBlueprint {
  stepIndex: number;
  stepId: string;
  label: string;
  shortName: string;
  role: string;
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
    role: 'Vertical taxonomy, regulatory checklist & 23-category source routing',
    guardrails: 'Blocks software-only adapters from non-tech consumer and industrial verticals',
    outputContract: 'DynamicResearchPlanV4 bound to active Fund DNA parameters',
  },
  {
    stepIndex: 1,
    stepId: 'tr_harvest',
    label: '2. Multi-Source Harvester',
    shortName: 'Harvester',
    role: 'Parallel evidence retrieval, syndication dedup & source tiering',
    guardrails: 'Separates verified filings, secondary estimates, company claims & unknowns',
    outputContract: 'Canonical RetrievedSourceItemV4 ledger with epistemic classification',
  },
  {
    stepIndex: 2,
    stepId: 'tr_discover',
    label: '3. Startup Discovery',
    shortName: 'Discovery',
    role: 'Verifiable startup entity resolution into living company profiles',
    guardrails: 'Strict zero-fabrication gate — never invents startups when coverage is sparse',
    outputContract: 'Living CompanyIntelligenceProfileV4 universe + Safe-Bucket rules',
  },
  {
    stepIndex: 3,
    stepId: 'tr_finance',
    label: '4. Deterministic Financial Compiler',
    shortName: 'Financials',
    role: 'TypeScript TAM/SAM/SOM, zero-double-count unit economics & 6-outcome MOIC',
    guardrails: 'Zero LLM arithmetic; preserves unknown inputs explicitly without guessing',
    outputContract: 'CompiledFinancialModelBundleV4 + 2D sensitivity & denominator audit',
  },
  {
    stepIndex: 4,
    stepId: 'tr_score',
    label: '5. Evidence Scoring & Robustness',
    shortName: 'Scoring',
    role: 'Uncertainty-bounded rubric scoring & Mulberry32 Monte Carlo sensitivity',
    guardrails: 'Separates attractiveness from data confidence so stealth startups stay fair',
    outputContract: 'Ranked universe with [min–max] bands & Tornado verdict-flip drivers',
  },
  {
    stepIndex: 5,
    stepId: 'tr_redteam',
    label: '6. Independent Thesis Critic',
    shortName: 'Adversarial Critic',
    role: '7-point Devil’s Advocate disproof test, DO NOT INVEST gate & VOI ranking',
    guardrails: 'Authorized to emit DO NOT INVEST when unit economics or mandate math fail',
    outputContract: 'ThesisAssassinationReportV4 + VOI-ranked diligence plan',
    highlight: true,
  },
  {
    stepIndex: 6,
    stepId: 'tr_synth',
    label: '7. IC Thesis Synthesis',
    shortName: 'Synthesis',
    role: '25-section IC thesis compilation, Mandate Alignment & export bundle',
    guardrails: 'Enforces inline [EV-xx] provenance & surfaces unresolved contradictions',
    outputContract: 'Durable ThesisDocument + PDF/DOCX/PPTX/XLSX/CSV exports',
  },
];

interface LiveAgentStepState {
  stepIndex: number;
  stepId: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail: string;
  summary?: string;
  startedAtMs?: number;
  durationMs?: number;
  metrics?: Record<string, string | number | boolean | null>;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatCurrencySymbol(currency?: string): string {
  if (currency === 'INR') return '₹';
  if (currency === 'EUR') return '€';
  if (currency === 'GBP') return '£';
  return '$';
}

function formatCheckRange(params: FundDnaParameters23): string {
  const sym = formatCurrencySymbol(params.currency);
  const unit = params.unitLabel === 'cr' ? ' cr' : params.unitLabel;
  return `${sym}${params.targetCheckMin}–${params.targetCheckMax}${unit}`;
}

function formatElapsedMs(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getVerdictStyle(
  verdict?: string,
  convictionLevel?: string
): { label: string; cls: string } {
  const normalized = (verdict || convictionLevel || '').toLowerCase();
  if (
    normalized.includes('not_investable') ||
    normalized.includes('do_not_invest') ||
    normalized.includes('pass') ||
    normalized.includes('reject')
  ) {
    return {
      label: 'Do Not Invest',
      cls: 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25',
    };
  }
  if (
    normalized.includes('conditional') ||
    normalized.includes('selective') ||
    normalized.includes('moderate') ||
    normalized.includes('caution')
  ) {
    return {
      label: 'Conditional',
      cls: 'bg-[#B45309]/[0.08] text-[#B45309] border-[#B45309]/25',
    };
  }
  if (
    normalized.includes('investable') ||
    normalized.includes('high') ||
    normalized.includes('strong')
  ) {
    return {
      label: 'Investable',
      cls: 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25',
    };
  }
  if (
    normalized.includes('monitor_only') ||
    normalized.includes('monitor only') ||
    normalized.includes('watch')
  ) {
    return {
      label: 'Monitor Only',
      cls: 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/25',
    };
  }
  return {
    label: convictionLevel ? (convictionLevel.length > 26 ? `${convictionLevel.slice(0, 24)}…` : convictionLevel) : 'Evaluated',
    cls: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
  };
}

function getMandateFitStyle(score: number): string {
  if (score >= 75) return 'text-[#0F766E] bg-[#0F766E]/[0.08] border-[#0F766E]/25';
  if (score >= 50) return 'text-[#B45309] bg-[#B45309]/[0.08] border-[#B45309]/25';
  return 'text-[#B91C1C] bg-[#B91C1C]/[0.08] border-[#B91C1C]/25';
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
  // Live Fund DNA & Runtime Health telemetry (strictly real backend state — zero fake KPIs)
  const [fundDna, setFundDna] = useState<FundDnaMandateV4 | null>(null);
  const [defaultDnaParams, setDefaultDnaParams] = useState<FundDnaParameters23 | null>(null);
  const [fundDnaLoaded, setFundDnaLoaded] = useState(false);
  const [health, setHealth] = useState<HealthApiResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadTerminalContext() {
      const [dnaResult, healthResult] = await Promise.allSettled([
        fetch('/api/fund-dna', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/health', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (cancelled) return;
      if (dnaResult.status === 'fulfilled' && dnaResult.value) {
        const payload = dnaResult.value as FundDnaApiResponse;
        setFundDna(payload.activeMandate ?? null);
        setDefaultDnaParams(payload.defaultParameters ?? null);
      }
      setFundDnaLoaded(true);
      if (healthResult.status === 'fulfilled' && healthResult.value) {
        setHealth(healthResult.value as HealthApiResponse);
      }
    }
    void loadTerminalContext();
    return () => {
      cancelled = true;
    };
  }, []);

  // Research Command Bar & Live Streaming state
  const omnibarInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stepRailRef = useRef<HTMLDivElement | null>(null);
  const lastRunParamsRef = useRef<{
    query: string;
    geography: string;
    depth: ResearchModeV4;
  } | null>(null);

  const [query, setQuery] = useState('');
  const [geography, setGeography] = useState<string>('India');
  const [depth, setDepth] = useState<ResearchModeV4>('deep_research');
  const [emptyHint, setEmptyHint] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamRunId, setStreamRunId] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [completedThesis, setCompletedThesis] = useState<ThesisDocument | null>(null);
  const [agentSteps, setAgentSteps] = useState<LiveAgentStepState[]>([]);
  const [runStartedAtMs, setRunStartedAtMs] = useState<number | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(Date.now());
  const [showPartialSteps, setShowPartialSteps] = useState(true);

  // Collapsible 7-Agent Architecture Spec (default COLLAPSED for calm desk clarity)
  const [archSpecOpen, setArchSpecOpen] = useState(false);
  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(5);

  // Live per-step elapsed ms ticker while streaming
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [isStreaming]);

  // Subtle GSAP pulse on newly activated step (strictly respecting prefers-reduced-motion)
  const activeStepCount = useMemo(
    () => agentSteps.filter((s) => s.status === 'running' || s.status === 'completed').length,
    [agentSteps]
  );

  useEffect(() => {
    if (!stepRailRef.current || activeStepCount === 0 || prefersReducedMotion()) return;
    const cards = stepRailRef.current.querySelectorAll('[data-agent-step]');
    const target = cards[Math.min(activeStepCount - 1, cards.length - 1)];
    if (target) {
      gsap.fromTo(
        target,
        { opacity: 0.9, y: 3 },
        {
          opacity: 1,
          y: 0,
          duration: 0.2,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }
  }, [activeStepCount]);

  const runResearchStream = useCallback(
    async (params: { query: string; geography: string; depth: ResearchModeV4 }) => {
      const trimmed = params.query.trim();
      if (!trimmed || isStreaming) return;

      lastRunParamsRef.current = {
        query: trimmed,
        geography: params.geography,
        depth: params.depth,
      };
      setEmptyHint(false);

      const geoMeta =
        GEOGRAPHY_OPTIONS.find((g) => g.value === params.geography) ?? GEOGRAPHY_OPTIONS[0];
      const controller = new AbortController();
      abortRef.current = controller;

      const startTime = Date.now();
      setIsStreaming(true);
      setRunStartedAtMs(startTime);
      setNowTickMs(startTime);
      setStreamError(null);
      setCompletedThesis(null);
      setStreamRunId(null);
      setShowPartialSteps(true);
      setAgentSteps(
        SEVEN_AGENTS.map((a) => ({
          stepIndex: a.stepIndex,
          stepId: a.stepId,
          label: a.label,
          status: 'pending',
          detail: a.role,
        }))
      );

      let receivedTerminal = false;

      try {
        const res = await fetch('/api/theses/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            industry: trimmed,
            geography: geoMeta.value,
            currency: geoMeta.currency,
            researchMode: params.depth,
            enableLivePublicDiscovery: true,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          let errText = `Research stream failed (HTTP ${res.status}).`;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson?.error) errText = errJson.error;
          } catch {
            // Non-JSON error body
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
          const eventNow = Date.now();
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
                  ? { ...s, status: 'running', detail: ev.detail, startedAtMs: eventNow }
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
            receivedTerminal = true;
            setCompletedThesis(ev.thesis);
            setIsStreaming(false);
            if (onThesisCreatedFromStream) {
              onThesisCreatedFromStream(ev.thesis);
            } else {
              onOpenThesis(ev.thesis.id);
            }
          } else if (ev.type === 'error') {
            receivedTerminal = true;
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
              // Skip malformed chunk
            }
          }
        }

        if (buffer.trim()) {
          try {
            const parsed = JSON.parse(buffer.trim()) as ThesisProgressEvent;
            processEvent(parsed);
          } catch {
            // Ignore trailing noise
          }
        }

        if (!receivedTerminal && !controller.signal.aborted) {
          setStreamError(
            'Research stream ended unexpectedly before synthesis completed. Inspect completed stages or retry.'
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setStreamError(
            err instanceof Error ? err.message : 'Network error streaming thesis investigation.'
          );
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [isStreaming, onOpenThesis, onThesisCreatedFromStream]
  );

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isStreaming) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setEmptyHint(true);
      omnibarInputRef.current?.focus();
      return;
    }
    void runResearchStream({ query: trimmed, geography, depth });
  }

  function handleCancelInvestigation() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setStreamError(
      'Investigation interrupted before completion. Partial step output is preserved below.'
    );
  }

  function handleRetryInvestigation() {
    const target = lastRunParamsRef.current ?? {
      query: query.trim(),
      geography,
      depth,
    };
    if (!target.query) {
      omnibarInputRef.current?.focus();
      return;
    }
    setQuery(target.query);
    setGeography(target.geography);
    setDepth(target.depth);
    void runResearchStream(target);
  }

  function applyExampleVertical(chip: { query: string; geography: string }) {
    setQuery(chip.query);
    setGeography(chip.geography);
    setEmptyHint(false);
    setStreamError(null);
    window.setTimeout(() => omnibarInputRef.current?.focus(), 10);
  }

  // Derived real Fund DNA & Health display values
  const effectiveParams = fundDna?.parameters ?? defaultDnaParams;
  const mandateStatusMeta = useMemo(() => {
    if (!fundDnaLoaded) {
      return { label: 'Loading', dotCls: 'bg-[#94A3B8]', textCls: 'text-[#64748B]' };
    }
    if (fundDna && fundDna.status === 'active') {
      return {
        label: `Active v${fundDna.version}`,
        dotCls: 'bg-[#0F766E]',
        textCls: 'text-[#0F766E]',
      };
    }
    if (fundDna && fundDna.status === 'draft') {
      return {
        label: 'Draft Mandate',
        dotCls: 'bg-[#B45309]',
        textCls: 'text-[#B45309]',
      };
    }
    return {
      label: 'Baseline (Unsaved)',
      dotCls: 'bg-[#64748B]',
      textCls: 'text-[#475569]',
    };
  }, [fundDna, fundDnaLoaded]);

  const dbReadiness = useMemo(() => {
    const engine = health?.databaseStatus?.engine ?? health?.storageMode;
    if (!engine) return { label: 'DB: Checking', dotCls: 'bg-[#94A3B8]' };
    if (engine === 'postgresql' && health?.databaseStatus?.durableProduction) {
      return { label: 'Neon PostgreSQL', dotCls: 'bg-[#0F766E]' };
    }
    if (engine === 'sqlite-local-dev') {
      return { label: 'Local SQLite', dotCls: 'bg-[#1D4ED8]' };
    }
    return { label: 'Ephemeral Preview', dotCls: 'bg-[#B45309]' };
  }, [health]);

  const adaptersReadiness = useMemo(() => {
    const list = health?.sourceAdapters;
    if (!Array.isArray(list) || list.length === 0) {
      return { label: 'Adapters: —', dotCls: 'bg-[#94A3B8]' };
    }
    const okCount = list.filter((a) => a.status !== 'error').length;
    return {
      label: `${okCount}/${list.length} Public Adapters`,
      dotCls: okCount > 0 ? 'bg-[#0F766E]' : 'bg-[#B45309]',
    };
  }, [health]);

  const gatewayReadiness = useMemo(() => {
    if (!health) return { label: 'Gateway: —', dotCls: 'bg-[#94A3B8]' };
    if (health.openRouterConfigured) {
      return { label: 'OpenRouter Google', dotCls: 'bg-[#0F766E]' };
    }
    return { label: 'Deterministic Local', dotCls: 'bg-[#64748B]' };
  }, [health]);

  const completedStepsCount = useMemo(
    () => agentSteps.filter((s) => s.status === 'completed').length,
    [agentSteps]
  );

  const runningStep = useMemo(
    () => agentSteps.find((s) => s.status === 'running') ?? null,
    [agentSteps]
  );

  const totalElapsedMs = useMemo(() => {
    if (isStreaming && runStartedAtMs !== null) {
      return Math.max(0, nowTickMs - runStartedAtMs);
    }
    return agentSteps.reduce((acc, s) => acc + (s.durationMs ?? 0), 0);
  }, [isStreaming, runStartedAtMs, nowTickMs, agentSteps]);

  const selectedAgent = SEVEN_AGENTS[selectedAgentIdx] ?? SEVEN_AGENTS[5];
  const latestThesisForDiligence = orgTheses[0] ?? referenceCase;
  const refVerdict = getVerdictStyle(
    referenceCase.investabilityVerdict,
    referenceCase.convictionLevel
  );

  return (
    <div className="space-y-6 pb-8">
      {/* 1. TOP ACTIVE MANDATE & SYSTEM READINESS STRIP (100% Real API State) */}
      <section
        aria-label="Active fund mandate and system readiness"
        className="terminal-surface rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-2 shrink-0">
            <span className={`h-2 w-2 rounded-full ${mandateStatusMeta.dotCls}`} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              Fund Mandate
            </span>
            <span className={`font-mono text-[11px] font-medium ${mandateStatusMeta.textCls}`}>
              {mandateStatusMeta.label}
            </span>
          </div>

          <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
            |
          </span>

          {effectiveParams ? (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#334155] min-w-0">
              <span className="font-semibold text-[#0F172A] truncate max-w-[240px]">
                {fundDna?.name || effectiveParams.fundName}
              </span>
              <span className="font-mono text-[11px] text-[#0F172A] bg-[#F1F5F9] border border-[#E2E8F0] px-1.5 py-0.5 rounded tabular-nums">
                {formatCheckRange(effectiveParams)}
              </span>
              <span className="text-[#475569] tabular-nums">
                {effectiveParams.stageFocus.slice(0, 2).join(' · ')}
              </span>
              <span className="text-[#CBD5E1]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#475569]">
                {effectiveParams.geographyFocus.slice(0, 2).join(', ')}
              </span>
              <span className="hidden xl:inline text-[#CBD5E1]" aria-hidden="true">
                ·
              </span>
              <span className="hidden xl:inline font-mono text-[11px] text-[#64748B] tabular-nums">
                Cap {formatCurrencySymbol(effectiveParams.currency)}
                {effectiveParams.entryValuationCap}
                {effectiveParams.unitLabel === 'cr' ? ' cr' : effectiveParams.unitLabel}
              </span>
            </div>
          ) : (
            <span className="font-mono text-[11px] text-[#64748B]">
              {fundDnaLoaded ? 'Mandate parameters unavailable' : 'Syncing Fund DNA...'}
            </span>
          )}

          <button
            type="button"
            onClick={() => onNavigateView('fund-dna')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] hover:underline underline-offset-4 transition shrink-0"
          >
            <span>{fundDna ? 'Edit Fund DNA' : 'Configure Fund DNA'}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Honest Runtime Readiness Telemetry (/api/health) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#E2E8F0] shrink-0">
          <button
            type="button"
            onClick={() => onNavigateView('providers')}
            title="Inspect database, adapters, and OpenRouter gateway readiness"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[10px] text-[#334155] transition"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dbReadiness.dotCls}`} />
            <span>{dbReadiness.label}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('sources')}
            title="Inspect live public source adapters"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[10px] text-[#334155] tabular-nums transition"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${adaptersReadiness.dotCls}`} />
            <span>{adaptersReadiness.label}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('providers')}
            title="Inspect OpenRouter Google-only model gateway status"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[10px] text-[#334155] transition"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${gatewayReadiness.dotCls}`} />
            <span>{gatewayReadiness.label}</span>
          </button>
        </div>
      </section>

      {/* 2. PRIMARY RESEARCH COMMAND DESK (Asymmetric Left-Aligned Terminal Header + Omnibar) */}
      <section aria-label="Research command desk" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#64748B]">
              Institutional Research Terminal
            </div>
            <h1 className="editorial-heading text-[28px] sm:text-[34px] leading-[1.12] text-[#0F172A] font-normal">
              Industry Research &amp; IC Thesis Desk
            </h1>
            <p className="text-[13.5px] sm:text-sm text-[#334155] leading-relaxed">
              Compile a mandate-checked thesis with traceable evidence, deterministic TypeScript financial math, and 7-point Devil&apos;s Advocate review.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartNewThesis}
            className="self-start sm:self-end inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] text-xs font-medium text-[#334155] hover:text-[#0F172A] transition shrink-0"
          >
            <Sliders className="h-3.5 w-3.5 text-[#64748B]" />
            <span>5-Step Custom Wizard</span>
          </button>
        </div>

        {/* Crisp Hairline Research Command Bar */}
        <div className="space-y-2.5">
          <form
            onSubmit={handleFormSubmit}
            className="terminal-command-bar rounded-xl overflow-hidden"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 px-3.5 sm:px-4 py-3">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <Search className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                <input
                  ref={omnibarInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (emptyHint && e.target.value.trim()) setEmptyHint(false);
                  }}
                  disabled={isStreaming}
                  placeholder="Enter any industry, vertical, or IC question (e.g., Indian Preventive Pet Nutrition)..."
                  aria-label="Industry or investment thesis question"
                  className="w-full min-w-0 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:opacity-60"
                />
                {query && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition shrink-0"
                    aria-label="Clear research query"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleCancelInvestigation}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-white hover:bg-[#FEF2F2] border border-[#B91C1C]/35 text-xs font-semibold text-[#B91C1C] transition"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel Run</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs font-semibold text-white transition ${
                      query.trim()
                        ? 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                        : 'bg-[#0F172A] hover:bg-[#1E293B]'
                    }`}
                  >
                    <span>Run Research</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Inline Geography & Research Depth Controls */}
            <div className="px-3.5 sm:px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* Geography Selector */}
                <label className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] transition">
                  <Globe2 className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                  <span className="sr-only">Target geography</span>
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
                </label>

                {/* Depth Selector (Quick Scan · 1 pass / Deep Research · 3 passes / IC-Grade · 5 passes) */}
                <div
                  className="inline-flex flex-wrap items-center p-0.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]"
                  role="group"
                  aria-label="Research depth"
                >
                  {DEPTH_OPTIONS.map((opt) => {
                    const selected = depth === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => setDepth(opt.value)}
                        aria-pressed={selected}
                        className={`min-h-[32px] sm:min-h-[28px] px-2.5 py-1 rounded-md text-xs transition ${
                          selected
                            ? 'bg-white text-[#0F172A] font-semibold shadow-sm border border-[#E2E8F0]'
                            : 'text-[#475569] hover:text-[#0F172A] border border-transparent'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="hidden sm:inline font-mono text-[10px] text-[#64748B] ml-1.5">
                          · {opt.passes}
                        </span>
                        <span className="sm:hidden font-mono text-[10px] text-[#64748B] ml-1">
                          {opt.compact}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="font-mono text-[11px] text-[#64748B]">
                {emptyHint ? (
                  <span className="text-[#B45309]">
                    Enter an industry or pick a vertical below to start.
                  </span>
                ) : (
                  <span>7-stage NDJSON stream · Zero LLM math</span>
                )}
              </div>
            </div>
          </form>

          {/* Subtle Industry Example Chips (3 Distinct Verticals) */}
          <div className="flex flex-wrap items-center gap-2 px-0.5">
            <span className="font-mono text-[11px] text-[#64748B] shrink-0">
              Benchmark verticals:
            </span>
            {EXAMPLE_VERTICALS.map((chip) => (
              <button
                key={chip.query}
                type="button"
                disabled={isStreaming}
                onClick={() => applyExampleVertical(chip)}
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#1D4ED8]/45 text-xs text-[#334155] hover:text-[#0F172A] transition"
              >
                <span className="font-medium">{chip.query}</span>
                <span className="hidden sm:inline font-mono text-[10px] text-[#64748B]">
                  {chip.tag}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Error Recovery Banner (Stream Failure / Interruption Recovery) */}
        {streamError && (
          <div
            role="alert"
            className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-[#991B1B]">{streamError}</div>
                {agentSteps.length > 0 && (
                  <div className="font-mono text-[11px] text-[#7F1D1D] tabular-nums">
                    {completedStepsCount}/7 stages completed
                    {streamRunId ? ` · run:${streamRunId.slice(0, 12)}` : ''}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRetryInvestigation}
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry Research</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPartialSteps(true);
                  if (streamRunId) {
                    onNavigateView('research-workspace');
                  } else {
                    stepRailRef.current?.scrollIntoView({
                      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#B91C1C]/30 text-xs font-medium text-[#991B1B] transition"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Inspect Partial Run</span>
              </button>
              <button
                type="button"
                onClick={() => setStreamError(null)}
                className="px-2 py-1 text-xs font-medium text-[#991B1B] hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Live 7-Stage Research Pipeline Progress Panel */}
        {agentSteps.length > 0 && showPartialSteps && (
          <div
            ref={stepRailRef}
            aria-live="polite"
            className="terminal-surface rounded-xl overflow-hidden archival-rise"
          >
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8] shrink-0" />
                ) : completedThesis ? (
                  <CheckCircle2 className="h-4 w-4 text-[#0F766E] shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A] truncate">
                    {isStreaming
                      ? `Live 7-Stage Pipeline · ${lastRunParamsRef.current?.query || query}`
                      : completedThesis
                        ? `Research Complete · ${completedThesis.title}`
                        : `Partial Run Telemetry · ${lastRunParamsRef.current?.query || query}`}
                  </div>
                  <div className="font-mono text-[10px] text-[#64748B] tabular-nums">
                    {runningStep
                      ? `Active: ${runningStep.label}`
                      : `${completedStepsCount}/7 stages completed`}
                    {' · '}
                    Elapsed {formatElapsedMs(totalElapsedMs)}
                    {streamRunId ? ` · run:${streamRunId.slice(0, 12)}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {completedThesis && (
                  <button
                    type="button"
                    onClick={() => onOpenThesis(completedThesis.id)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-3 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition"
                  >
                    <span>Open Thesis Reader</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {!isStreaming && (
                  <button
                    type="button"
                    onClick={() => setShowPartialSteps(false)}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 transition"
                    aria-label="Hide pipeline log"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Clean Solid Progress Bar (Zero Gradient) */}
            <div className="h-1 w-full bg-[#F1F5F9]">
              <div
                className={`h-full transition-all duration-300 ${
                  streamError && !isStreaming ? 'bg-[#B45309]' : 'bg-[#1D4ED8]'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      ((completedStepsCount + (runningStep ? 0.45 : 0)) /
                        Math.max(1, agentSteps.length)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {agentSteps.map((st) => {
                const metricPairs = st.metrics
                  ? Object.entries(st.metrics)
                      .filter(([, v]) => v !== null && v !== undefined && v !== '')
                      .slice(0, 4)
                  : [];
                const liveStepMs =
                  typeof st.durationMs === 'number'
                    ? st.durationMs
                    : st.status === 'running' && typeof st.startedAtMs === 'number'
                      ? Math.max(0, nowTickMs - st.startedAtMs)
                      : null;

                return (
                  <div
                    key={st.stepId}
                    data-agent-step
                    className={`px-4 py-2.5 flex items-start gap-3 ${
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
                        <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#F8FAFC] font-mono text-[9px] text-[#64748B] tabular-nums">
                          {st.stepIndex + 1}
                        </span>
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
                        <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                          {liveStepMs !== null
                            ? `${Math.round(liveStepMs).toLocaleString()} ms`
                            : '—'}
                        </span>
                      </div>
                      <p className="text-xs text-[#334155] leading-relaxed">
                        {st.summary ?? st.detail}
                      </p>
                      {metricPairs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {metricPairs.map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#475569] tabular-nums"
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
      </section>

      {/* 3. INSTITUTIONAL WORKSPACE GRID (Asymmetric 8/4 Split on Desktop, Stacked on Mobile) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (8 COLS): ACTIVE THESIS PORTFOLIO & REFERENCE BENCHMARK LEDGER */}
        <div className="lg:col-span-8 terminal-surface rounded-xl overflow-hidden">
          {/* Ledger Header */}
          <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2 className="editorial-heading text-lg text-[#0F172A] font-medium">
                Active Thesis Portfolio
              </h2>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {orgTheses.length} workspace · 1 benchmark
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (onOpenCompare) {
                    onOpenCompare();
                  } else {
                    onNavigateView('library');
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#0F172A] transition"
              >
                <Scale className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Compare</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('library')}
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-[30px] px-2 py-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] hover:underline underline-offset-4 transition"
              >
                <span>Full Library</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Desktop Column Header Strip */}
          <div className="hidden md:grid md:grid-cols-12 gap-3 px-5 py-2 bg-white border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
            <div className="col-span-5">Thesis / Geography</div>
            <div className="col-span-3">Verdict &amp; Fit</div>
            <div className="col-span-2 text-right">SOM · MOIC · Cos</div>
            <div className="col-span-2 text-right">Action</div>
          </div>

          {/* Private Workspace Theses Ledger Rows OR Clean Guided Empty State */}
          {orgTheses.length === 0 ? (
            <div className="px-5 py-7 bg-white border-b border-[#E2E8F0]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 max-w-lg">
                  <div className="mt-0.5 h-8 w-8 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] shrink-0">
                    <FileSearch className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[#0F172A]">
                      No private workspace theses compiled yet
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Zero synthetic theses are pre-loaded into your organisation ledger. Run a live industry investigation above, launch the custom wizard, or clone the isolated benchmark below.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => omnibarInputRef.current?.focus()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Focus Research Bar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onStartNewThesis}
                    className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#0F172A] transition"
                  >
                    <span>5-Step Wizard</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {orgTheses.slice(0, 8).map((th) => {
                const verdict = getVerdictStyle(th.investabilityVerdict, th.convictionLevel);
                return (
                  <div
                    key={th.id}
                    className="px-4 sm:px-5 py-3.5 bg-white hover:bg-[#F8FAFC] transition grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                  >
                    {/* Thesis Title & Geography */}
                    <div className="md:col-span-5 min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenThesis(th.id)}
                        className="text-left group block w-full min-w-0"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] truncate transition">
                            {th.title}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[10px] text-[#475569] tabular-nums shrink-0">
                            v{th.version}
                          </span>
                        </div>
                      </button>
                      <div className="font-mono text-[11px] text-[#64748B] truncate">
                        {th.geography} · {th.industry}
                      </div>
                    </div>

                    {/* Verdict & Mandate Fit */}
                    <div className="md:col-span-3 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${verdict.cls}`}
                      >
                        {verdict.label}
                      </span>
                      {typeof th.mandateFitScore === 'number' && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold tabular-nums ${getMandateFitStyle(
                            th.mandateFitScore
                          )}`}
                        >
                          Fit {Math.round(th.mandateFitScore)}/100
                        </span>
                      )}
                    </div>

                    {/* Financial Metrics (Tabular Monospace) */}
                    <div className="md:col-span-2 flex md:flex-col md:items-end gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
                      <span className="font-semibold text-[#0F172A]">
                        {th.somBaseRevenue > 0
                          ? `${th.currencySymbol}${th.somBaseRevenue.toLocaleString()} ${th.unitLabel}`
                          : 'SOM —'}
                      </span>
                      <span className="text-[#475569]">
                        {th.expectedMoic.toFixed(2)}x · {th.companiesCount} cos
                      </span>
                    </div>

                    {/* Instant Actions */}
                    <div className="md:col-span-2 flex items-center md:justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenThesis(th.id)}
                        className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium transition"
                      >
                        <span>Open Reader</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenCompare) onOpenCompare();
                          else onNavigateView('library');
                        }}
                        title="Compare theses side-by-side"
                        aria-label={`Compare ${th.title}`}
                        className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] rounded-md bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] hover:text-[#1D4ED8] transition"
                      >
                        <Scale className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Isolated Reference Benchmark Sub-Header */}
          <div className="px-4 sm:px-5 py-2 bg-[#F8FAFC] border-t border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              Reference Benchmark · Read-Only Isolated Case
            </span>
            <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
              25-section IC baseline · v{referenceCase.version}
            </span>
          </div>

          {/* Reference Benchmark Ledger Row */}
          <div className="px-4 sm:px-5 py-4 bg-white hover:bg-[#F8FAFC] transition grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 min-w-0 space-y-1">
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="text-left group block w-full min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] truncate transition">
                    {referenceCase.title}
                  </span>
                </div>
              </button>
              <div className="font-mono text-[11px] text-[#64748B]">
                {referenceCase.geography} · 32-company funnel · 24 red-team objections
              </div>
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${refVerdict.cls}`}
              >
                {refVerdict.label}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[10px] text-[#475569]">
                Benchmark
              </span>
            </div>

            <div className="md:col-span-2 flex md:flex-col md:items-end gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
              <span className="font-semibold text-[#0F766E]">
                {referenceCase.currencySymbol}
                {referenceCase.somBaseRevenue.toLocaleString()} {referenceCase.unitLabel}
              </span>
              <span className="text-[#475569]">
                {referenceCase.expectedMoic.toFixed(2)}x · {referenceCase.companiesCount} cos
              </span>
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center md:justify-end gap-1.5">
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium transition"
              >
                <BookOpen className="h-3 w-3" />
                <span>Reader</span>
              </button>
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                title="Clone editable copy into your private workspace"
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#334155] hover:text-[#0F172A] transition disabled:opacity-60"
              >
                {isCloningRef ? (
                  <Loader2 className="h-3 w-3 animate-spin text-[#1D4ED8]" />
                ) : (
                  <Copy className="h-3 w-3 text-[#1D4ED8]" />
                )}
                <span>{isCloningRef ? 'Cloning' : 'Clone'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT (4 COLS): CONNECTED VC WORKFLOW RAIL + COLLAPSIBLE 7-AGENT SPEC */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Connected 5-Stage VC Workflow Rail */}
          <div className="terminal-surface rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                  Connected VC Workflow
                </div>
                <div className="text-xs font-semibold text-[#0F172A] mt-0.5">
                  Mandate to IC Committee Continuity
                </div>
              </div>
              <Dna className="h-4 w-4 text-[#1D4ED8] shrink-0" />
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigateView('fund-dna')}
                className="w-full px-4 py-3 bg-white hover:bg-[#F8FAFC] text-left flex items-center justify-between gap-3 group transition min-h-[52px]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                    01
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">
                      Fund DNA Mandate
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      {fundDna
                        ? `${fundDna.name} · v${fundDna.version}`
                        : 'Set check size, valuation cap, gates & exclusions'}
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => omnibarInputRef.current?.focus()}
                className="w-full px-4 py-3 bg-white hover:bg-[#F8FAFC] text-left flex items-center justify-between gap-3 group transition min-h-[52px]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                    02
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">
                      Industry Research
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate tabular-nums">
                      {orgTheses.length} compiled · 7-stage deterministic pipeline
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateView('company-profiles')}
                className="w-full px-4 py-3 bg-white hover:bg-[#F8FAFC] text-left flex items-center justify-between gap-3 group transition min-h-[52px]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                    03
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">
                      Startup Discovery &amp; Scoring
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      Living profiles, rubric weights &amp; stealth bands
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onOpenThesis(latestThesisForDiligence.id)}
                className="w-full px-4 py-3 bg-white hover:bg-[#F8FAFC] text-left flex items-center justify-between gap-3 group transition min-h-[52px]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                    04
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">
                      Devil&apos;s Advocate &amp; VOI
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      7-point disproof test &amp; diligence priority rank
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenCompare) onOpenCompare();
                  else onNavigateView('library');
                }}
                className="w-full px-4 py-3 bg-white hover:bg-[#F8FAFC] text-left flex items-center justify-between gap-3 group transition min-h-[52px]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                    05
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">
                      IC Prep &amp; Compare
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      Side-by-side matrix, exports &amp; MeridianVC handoff
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => onNavigateView('tracker')}
                className="font-medium text-[#475569] hover:text-[#1D4ED8] transition"
              >
                Falsification Tracker →
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('research-workspace')}
                className="font-medium text-[#475569] hover:text-[#1D4ED8] transition"
              >
                Live Runs →
              </button>
            </div>
          </div>

          {/* Collapsible 7-Agent Architecture Spec (DEFAULT COLLAPSED) */}
          <div className="terminal-surface rounded-xl overflow-hidden">
            <button
              type="button"
              aria-expanded={archSpecOpen}
              onClick={() => setArchSpecOpen((open) => !open)}
              className="w-full px-4 py-3.5 bg-white hover:bg-[#F8FAFC] flex items-center justify-between gap-3 text-left transition min-h-[52px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Layers className="h-4 w-4 text-[#475569] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    7-Agent Architecture Spec
                  </div>
                  <div className="font-mono text-[10px] text-[#64748B] truncate">
                    Methodology · Epistemic guardrails · Critic gate
                  </div>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-[#64748B] shrink-0 transition-transform ${
                  archSpecOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {archSpecOpen && (
              <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3 archival-rise">
                <div className="grid grid-cols-2 gap-1.5">
                  {SEVEN_AGENTS.map((agent) => {
                    const active = selectedAgentIdx === agent.stepIndex;
                    return (
                      <button
                        key={agent.stepId}
                        type="button"
                        onClick={() => setSelectedAgentIdx(agent.stepIndex)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition ${
                          active
                            ? 'bg-white border-[#1D4ED8] text-[#0F172A]'
                            : 'bg-white/70 border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-mono text-[10px] font-semibold tabular-nums ${
                              active
                                ? 'text-[#1D4ED8]'
                                : agent.highlight
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            0{agent.stepIndex + 1}
                          </span>
                          {agent.highlight && (
                            <ShieldAlert className="h-3 w-3 text-[#B91C1C]" />
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-[#0F172A] truncate mt-0.5">
                          {agent.shortName}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                    <span className="font-semibold text-[#0F172A]">{selectedAgent.label}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {selectedAgent.stepId}
                    </span>
                  </div>
                  <p className="text-[#334155] leading-relaxed">{selectedAgent.role}</p>
                  <div className="text-[11px] leading-relaxed">
                    <span className="font-mono uppercase text-[10px] text-[#B45309] font-semibold">
                      Guardrail:{' '}
                    </span>
                    <span className="text-[#475569]">{selectedAgent.guardrails}</span>
                  </div>
                  <div className="text-[11px] leading-relaxed">
                    <span className="font-mono uppercase text-[10px] text-[#0F766E] font-semibold">
                      Contract:{' '}
                    </span>
                    <span className="text-[#475569]">{selectedAgent.outputContract}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#64748B]">
                    <Database className="h-3 w-3" />
                    Deterministic TS math
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateView('architecture')}
                    className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] hover:underline underline-offset-4"
                  >
                    Full Schematic →
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
