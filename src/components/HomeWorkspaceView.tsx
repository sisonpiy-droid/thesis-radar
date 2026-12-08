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
  qualityScore?: number;
  qualityReadiness?: 'ic_ready' | 'needs_verification' | 'weak_research_flagged';
  createdBy?: string;
  createdByName?: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  decisionStage?: number;
  updatedAt?: string;
}

import { buildSauceFundDnaMandate, SAUCE_MANDATE } from '@/lib/radar/sauce/lens';
import { SauceBrandMark } from './sauce/SauceBrandMark';

interface HomeWorkspaceViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  isSauceActive?: boolean;
  onStartNewThesis: () => void;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onNavigateView: (view: string) => void;
  onThesisCreatedFromStream?: (thesis: ThesisDocument) => void;
  onOpenCompare?: () => void;
  onOpenSauceDesk?: () => void;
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
  geminiDirectConfigured?: boolean;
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

const SAUCE_EXAMPLE_VERTICALS: Array<{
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
    query: 'Clean-Label Functional Beverages',
    geography: 'India',
    tag: 'F&B · India',
  },
  {
    query: 'Kids Learning & Developmental Play',
    geography: 'India',
    tag: 'Consumer IP · India',
  },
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
  isSauceActive = false,
  onStartNewThesis,
  onOpenThesis,
  onCloneReference,
  onNavigateView,
  onThesisCreatedFromStream,
  onOpenCompare,
  onOpenSauceDesk,
}: HomeWorkspaceViewProps) {
  // Live Fund DNA & Runtime Health telemetry (strictly real backend state — zero fake KPIs)
  const [fundDna, setFundDna] = useState<FundDnaMandateV4 | null>(null);
  const [defaultDnaParams, setDefaultDnaParams] = useState<FundDnaParameters23 | null>(null);
  const [fundDnaLoaded, setFundDnaLoaded] = useState(false);
  const [health, setHealth] = useState<HealthApiResponse | null>(null);
  const [activeRunsCount, setActiveRunsCount] = useState(0);
  const [savedProfilesCount, setSavedProfilesCount] = useState(0);
  const [diligenceQueueCount, setDiligenceQueueCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadTerminalContext() {
      const [dnaResult, healthResult, runsResult, profResult] = await Promise.allSettled([
        fetch('/api/fund-dna', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/health', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/control-plane/runs', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/companies/profiles', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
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
      if (runsResult.status === 'fulfilled' && Array.isArray(runsResult.value?.runs)) {
        const running = (runsResult.value.runs as Array<{ state: string }>).filter(
          (r) => r.state === 'running' || r.state === 'queued' || r.state === 'awaiting_approval'
        );
        setActiveRunsCount(running.length);
      }
      if (profResult.status === 'fulfilled' && Array.isArray(profResult.value?.profiles)) {
        const profs = profResult.value.profiles as Array<{ watchlistStatus?: string }>;
        setSavedProfilesCount(profs.length);
        setDiligenceQueueCount(
          profs.filter(
            (p) => p.watchlistStatus === 'diligence_priority' || p.watchlistStatus === 'reconsideration_watchlist'
          ).length
        );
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
        const sauceMandate = isSauceActive ? buildSauceFundDnaMandate() : undefined;
        const res = await fetch('/api/theses/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            industry: trimmed,
            geography: geoMeta.value,
            currency: geoMeta.currency,
            researchMode: params.depth,
            enableLivePublicDiscovery: true,
            ...(sauceMandate
              ? {
                  businessModelArchetype: 'consumer_repeat_cpg',
                  fundDna: sauceMandate,
                  fundDnaMandate: sauceMandate,
                }
              : {}),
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
    [isSauceActive, isStreaming, onOpenThesis, onThesisCreatedFromStream]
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
    if (!engine) return { label: 'Workspace Syncing', dotCls: 'bg-[#94A3B8]' };
    if (engine === 'postgresql' && health?.databaseStatus?.durableProduction) {
      return { label: 'Durable Workspace', dotCls: 'bg-[#0F766E]' };
    }
    if (engine === 'sqlite-local-dev') {
      return { label: 'Local Workspace', dotCls: 'bg-[#0F766E]' };
    }
    return { label: 'Session Storage', dotCls: 'bg-[#B45309]' };
  }, [health]);

  const adaptersReadiness = useMemo(() => {
    const list = health?.sourceAdapters;
    if (!Array.isArray(list) || list.length === 0) {
      return { label: 'Live Research Feeds', dotCls: 'bg-[#0F766E]' };
    }
    const okCount = list.filter((a) => a.status !== 'error').length;
    return {
      label: `${okCount} Live Research Feeds`,
      dotCls: okCount > 0 ? 'bg-[#0F766E]' : 'bg-[#B45309]',
    };
  }, [health]);

  const gatewayReadiness = useMemo(() => {
    if (!health) return { label: 'Connecting AI', dotCls: 'bg-[#A8A29E]' };
    if (health.geminiDirectConfigured) {
      return { label: 'Gemini Direct', dotCls: 'bg-[#0F766E]' };
    }
    if (health.openRouterConfigured) {
      return { label: 'OpenRouter Google', dotCls: 'bg-[#0F766E]' };
    }
    return { label: 'Deterministic Engine', dotCls: 'bg-[#78716C]' };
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
  const refVerdict = getVerdictStyle(
    referenceCase.investabilityVerdict,
    referenceCase.convictionLevel
  );

  return (
    <div className="max-w-[1060px] mx-auto pb-16 space-y-12">
      {/* 1. SERENE EDITORIAL HERO & SCULPTURAL FLOATING COMPOSER */}
      <section aria-label="Research command desk" className="pt-4 sm:pt-8 space-y-8">
        <div className="max-w-[780px] mx-auto text-center space-y-5">
          {/* Calm single-line Sauce.vc context strip (deduplicated from sidebar dark switcher) */}
          {isSauceActive && (
            <div className="inline-flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#2B0D2C]/[0.045] border border-[#2B0D2C]/15 text-[11px] text-[#3F3F46]">
              <SauceBrandMark tone="dark" height={12} />
              <span className="text-[#D6D3CC]" aria-hidden="true">·</span>
              <span className="font-mono text-[10.5px] text-[#52525B]">
                India Consumer · ₹{SAUCE_MANDATE.firstChequeCr[0]}–{SAUCE_MANDATE.firstChequeCr[1]} cr · &lt;₹{SAUCE_MANDATE.valuationCapCr} cr cap
              </span>
              {onOpenSauceDesk && (
                <>
                  <span className="text-[#D6D3CC]" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onOpenSauceDesk}
                    className="inline-flex items-center gap-1 font-medium text-[#2B0D2C] hover:underline"
                  >
                    <span>Open Desk</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          )}
          {/* Whisper-Quiet Live System Status Eyebrow (zero grey box) */}
          <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#71717A]">
            <button
              type="button"
              onClick={() => onNavigateView('providers')}
              className="inline-flex items-center gap-1.5 hover:text-[#111318] transition"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dbReadiness.dotCls}`} />
              <span>{dbReadiness.label}</span>
            </button>
            <span className="text-[#D6D3CC]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigateView('providers')}
              className="inline-flex items-center gap-1.5 hover:text-[#111318] transition"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${gatewayReadiness.dotCls}`} />
              <span>{gatewayReadiness.label}</span>
            </button>
            <span className="text-[#D6D3CC]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigateView('sources')}
              className="inline-flex items-center gap-1.5 hover:text-[#111318] transition tabular-nums"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${adaptersReadiness.dotCls}`} />
              <span>{adaptersReadiness.label}</span>
            </button>
          </div>

          {/* Sculptural Newsreader Editorial Headline */}
          <h1 className="editorial-heading text-[40px] sm:text-[56px] leading-[1.05] tracking-[-0.03em] text-[#111318] font-normal">
            Research any market.
            <br />
            Invest with <span className="italic text-[#1E3A8A]">conviction.</span>
          </h1>

          <p className="text-[15px] sm:text-[16px] text-[#52525B] max-w-[580px] mx-auto leading-relaxed">
            Multi-source VC research, deterministic financial models, and 7-point Devil&apos;s Advocate review — calibrated to your fund&apos;s mandate.
          </p>
        </div>

        {/* Sculptural Floating Command Bar */}
        <div className="max-w-[780px] mx-auto space-y-4">
          <form
            onSubmit={handleFormSubmit}
            className="atelier-composer rounded-2xl overflow-hidden"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-3.5 sm:py-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Search className="h-4.5 w-4.5 text-[#71717A] shrink-0" />
                <input
                  ref={omnibarInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (emptyHint && e.target.value.trim()) setEmptyHint(false);
                  }}
                  disabled={isStreaming}
                  placeholder="Ask a market question — e.g. Indian Preventive Pet Nutrition..."
                  aria-label="Industry or investment thesis question"
                  className="w-full min-w-0 bg-transparent text-[15px] text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none disabled:opacity-60"
                />
                {query && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="p-1.5 rounded-lg text-[#71717A] hover:text-[#111318] hover:bg-[#F4F2EC] transition shrink-0"
                    aria-label="Clear research query"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleCancelInvestigation}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#B91C1C]/35 text-xs font-semibold text-[#B91C1C] transition"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[40px] px-5 py-2.5 rounded-xl text-[13px] font-medium text-white transition ${
                      isSauceActive
                        ? 'bg-[#240B26] hover:bg-[#311034]'
                        : 'bg-[#111318] hover:bg-[#27272A]'
                    }`}
                  >
                    <span>Investigate</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Quiet Integrated Controls Tray (Geography · Depth · Active Mandate · Custom Wizard) */}
            <div className="px-4 sm:px-5 py-2.5 bg-[#FAF9F6]/80 border-t border-[#EEECE7] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] transition">
                  <Globe2 className="h-3.5 w-3.5 text-[#71717A] shrink-0" />
                  <span className="sr-only">Target geography</span>
                  <select
                    value={geography}
                    disabled={isStreaming}
                    onChange={(e) => setGeography(e.target.value)}
                    aria-label="Target geography"
                    className="bg-transparent text-xs font-medium text-[#111318] focus:outline-none pr-1"
                  >
                    {GEOGRAPHY_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  className="inline-flex items-center p-0.5 rounded-lg bg-[#F1EFE9] border border-[#E7E5E0]"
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
                        className={`min-h-[30px] sm:min-h-[26px] px-2.5 py-1 rounded-md text-xs transition ${
                          selected
                            ? 'bg-white text-[#111318] font-medium shadow-sm'
                            : 'text-[#52525B] hover:text-[#111318]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateView(isSauceActive ? 'sauce' : 'fund-dna')}
                  className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition max-w-[230px]"
                  title="Configure governing Fund DNA mandate"
                >
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isSauceActive ? 'bg-[#240B26]' : mandateStatusMeta.dotCls}`} />
                  <span className="truncate font-medium">
                    {isSauceActive
                      ? 'Sauce.vc Mandate'
                      : effectiveParams
                        ? (fundDna?.name || effectiveParams.fundName)
                        : 'Configure Fund DNA'}
                  </span>
                </button>
                <span className="text-[#D6D3CC]" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={onStartNewThesis}
                  className="inline-flex items-center gap-1 text-[#71717A] hover:text-[#111318] transition shrink-0"
                >
                  <Sliders className="h-3 w-3" />
                  <span>Wizard</span>
                </button>
              </div>
            </div>
          </form>

          {/* 3 Clean Editorial Prompt Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(isSauceActive ? SAUCE_EXAMPLE_VERTICALS : EXAMPLE_VERTICALS).map((chip) => (
              <button
                key={chip.query}
                type="button"
                disabled={isStreaming}
                onClick={() => applyExampleVertical(chip)}
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3.5 py-1.5 rounded-full bg-white hover:bg-[#F4F2EC] border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs text-[#3F3F46] hover:text-[#111318] transition"
              >
                <span>{chip.query}</span>
              </button>
            ))}
          </div>

          {emptyHint && (
            <p className="text-center text-xs text-[#B45309] font-medium">
              Enter an industry or click one of the examples above to begin research.
            </p>
          )}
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

      {/* 2. PARTNER DECISION TRIAGE: WHAT IS HAPPENING / WHAT NEEDS ATTENTION / WHAT TO DO NEXT */}
      <section aria-label="Partner triage" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] font-semibold">
            1. What Is Happening
          </div>
          <div className="text-sm font-semibold text-[#111318]">
            {activeRunsCount > 0
              ? `${activeRunsCount} active research job${activeRunsCount === 1 ? '' : 's'} running`
              : `${orgTheses.length} active workspace ${orgTheses.length === 1 ? 'thesis' : 'theses'}`}
          </div>
          <p className="text-xs text-[#52525B] leading-relaxed">
            {savedProfilesCount} tracked startups indexed ·{' '}
            {isSauceActive ? 'Sauce.vc mandate active' : fundDna?.name || 'Default VC rubric active'}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-2 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309] font-semibold">
              2. What Needs Attention
            </div>
            <div className="text-sm font-semibold text-[#111318]">
              {(() => {
                if (orgTheses.length === 0) {
                  return 'No private theses yet — start research or inspect the benchmark';
                }
                const needsVerify = orgTheses.filter(
                  (t) => t.qualityReadiness && t.qualityReadiness !== 'ic_ready'
                ).length;
                if (needsVerify > 0) {
                  return `${needsVerify} ${needsVerify === 1 ? 'thesis needs' : 'theses need'} primary verification`;
                }
                if (diligenceQueueCount > 0) {
                  return `${diligenceQueueCount} startup${diligenceQueueCount === 1 ? '' : 's'} in diligence / watchlist`;
                }
                return 'All active theses ready for review';
              })()}
            </div>
            <p className="text-xs text-[#52525B] leading-relaxed">
              {orgTheses.length === 0
                ? 'Launch an autonomous market investigation above, or inspect the institutional Toys reference benchmark.'
                : 'Inspect Research Quality audits, resolve open verification claims, or check falsification triggers.'}
            </p>
          </div>
          {orgTheses.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => omnibarInputRef.current?.focus()}
                className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium transition"
              >
                Start Research
              </button>
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="px-2.5 py-1 rounded-lg text-[#1E3A8A] hover:bg-[#1E3A8A]/[0.06] text-[11px] font-medium transition"
              >
                Inspect Benchmark →
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-2.5 flex flex-col justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#0F766E] font-semibold">
              3. What To Do Next
            </div>
            <div className="text-sm font-semibold text-[#111318] mt-1">
              {orgTheses.length > 0 ? 'Continue active investment review' : 'Start your first sector thesis'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {orgTheses.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenThesis(orgTheses[0].id)}
                className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium transition"
              >
                Resume Latest Thesis
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartNewThesis}
                className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium transition"
              >
                New Sector Thesis
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateView('tracker')}
              className="px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium transition"
            >
              Thesis Tracker
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('company-profiles')}
              className="px-2.5 py-1.5 rounded-lg text-[#52525B] hover:text-[#111318] text-[11px] font-medium transition"
            >
              Watchlist →
            </button>
          </div>
        </div>
      </section>

      {/* 3. SERENE GALLERY RESEARCH DESK (Private Workspace Theses Promoted Above Benchmark When Present) */}
      <section aria-label="Research desk" className="space-y-6 flex flex-col">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E5E0] pb-4">
          <div className="space-y-1">
            <h2 className="editorial-heading text-[26px] text-[#111318] font-normal leading-tight">
              Research Desk
            </h2>
            <p className="text-xs text-[#71717A]">
              {orgTheses.length} private workspace {orgTheses.length === 1 ? 'thesis' : 'theses'} · 1 institutional benchmark
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (onOpenCompare) onOpenCompare();
                else onNavigateView('library');
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white hover:bg-[#F4F2EC] border border-[#E7E5E0] text-xs font-medium text-[#111318] transition"
            >
              <Scale className="h-3.5 w-3.5 text-[#1E3A8A]" />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('library')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:text-[#1D4ED8] transition"
            >
              <span>Full Library</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Featured Editorial Benchmark Card (moves below private theses once workspace has active theses) */}
        <article className={`gallery-card rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${orgTheses.length > 0 ? 'order-2' : 'order-1'}`}>
          <div className="space-y-3 max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                Reference Benchmark · {referenceCase.geography}
              </span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-medium ${refVerdict.cls}`}>
                {refVerdict.label}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenThesis(referenceCase.id)}
              className="text-left group block"
            >
              <h3 className="editorial-heading text-[24px] sm:text-[28px] leading-[1.18] text-[#111318] group-hover:text-[#1E3A8A] transition font-normal">
                {referenceCase.title}
              </h3>
            </button>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#52525B] font-mono tabular-nums">
              <span>
                <strong className="text-[#111318] font-semibold">{referenceCase.companiesCount}</strong> startups screened
              </span>
              <span className="text-[#D6D3CC]">·</span>
              <span>
                <strong className="text-[#0F766E] font-semibold">
                  {referenceCase.currencySymbol}
                  {referenceCase.somBaseRevenue.toLocaleString()} {referenceCase.unitLabel}
                </strong>{' '}
                Base SOM
              </span>
              <span className="text-[#D6D3CC]">·</span>
              <span>
                <strong className="text-[#111318] font-semibold">{referenceCase.expectedMoic.toFixed(2)}x</strong> MOIC
              </span>
              <span className="text-[#D6D3CC]">·</span>
              <span>7-Point Devil&apos;s Advocate</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenThesis(referenceCase.id)}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#111318] hover:bg-[#1E3A8A] text-white text-xs font-medium transition"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Open Thesis</span>
            </button>
            <button
              type="button"
              disabled={isCloningRef}
              onClick={onCloneReference}
              title="Clone editable copy into your private workspace"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#FAF9F6] hover:bg-[#F1EFE9] border border-[#E7E5E0] text-xs font-medium text-[#3F3F46] hover:text-[#111318] transition disabled:opacity-60"
            >
              {isCloningRef ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E3A8A]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#71717A]" />
              )}
              <span>{isCloningRef ? 'Cloning' : 'Clone'}</span>
            </button>
          </div>
        </article>

        {/* Airy 2-Column Workspace Thesis Cards (promoted above Reference Benchmark when private theses exist) */}
        {orgTheses.length === 0 ? (
          <div className="order-2 rounded-2xl border border-dashed border-[#D6D3CC] bg-white/60 px-6 py-10 text-center space-y-3">
            <div className="mx-auto h-10 w-10 rounded-full bg-[#F4F2EC] flex items-center justify-center text-[#71717A]">
              <FileSearch className="h-4.5 w-4.5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <div className="text-sm font-medium text-[#111318]">
                Your private research workspace is clean
              </div>
              <p className="text-xs text-[#71717A] leading-relaxed">
                Ask any market question above to compile your first thesis, or open the Toys reference benchmark.
              </p>
            </div>
          </div>
        ) : (
          <div className="order-1 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orgTheses.slice(0, 4).map((th) => {
                const verdict = getVerdictStyle(th.investabilityVerdict, th.convictionLevel);
                return (
                  <article
                    key={th.id}
                    onClick={() => onOpenThesis(th.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenThesis(th.id);
                      }
                    }}
                    className="gallery-card rounded-2xl p-5 cursor-pointer flex flex-col justify-between gap-4 group text-left"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] truncate">
                          {th.geography} · v{th.version}
                          {th.decisionStage ? ` · Stage ${th.decisionStage}/8` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[10px] font-medium ${verdict.cls}`}>
                            {verdict.label}
                          </span>
                          {typeof th.qualityScore === 'number' && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[#E6E4DE] bg-[#FAF9F6] font-mono text-[10px] font-medium text-[#111318] tabular-nums">
                              QA {Math.round(th.qualityScore)}
                            </span>
                          )}
                          {typeof th.mandateFitScore === 'number' && (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[10px] font-medium tabular-nums ${getMandateFitStyle(th.mandateFitScore)}`}>
                              Fit {Math.round(th.mandateFitScore)}
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="editorial-heading text-[20px] leading-[1.25] text-[#111318] group-hover:text-[#1E3A8A] transition line-clamp-2 font-normal">
                        {th.title}
                      </h3>
                      {(th.lastEditedByName || th.createdByName) && (
                        <div className="text-[11px] text-[#71717A]">
                          Updated by {th.lastEditedByName || th.createdByName}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F1EFE9] text-xs">
                      <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                        {th.somBaseRevenue > 0
                          ? `${th.currencySymbol}${th.somBaseRevenue.toLocaleString()} ${th.unitLabel} SOM · `
                          : ''}
                        {th.expectedMoic.toFixed(2)}x MOIC · {th.companiesCount} startups
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#111318] group-hover:text-[#1E3A8A] shrink-0 transition">
                        <span>Open</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {orgTheses.length > 4 && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => onNavigateView('library')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#1E3A8A] transition"
                >
                  <span>View all {orgTheses.length} theses in Library</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. WHISPER-QUIET WORKFLOW RIBBON (ALL 6 PRODUCT MODULES) & OPTIONAL METHODOLOGY DRAWER */}
      <footer className="border-t border-[#E7E5E0] pt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigateView('tracker')}
              className="inline-flex items-center gap-1.5 text-[#111318] font-medium hover:text-[#0F766E] transition"
            >
              <span className="font-mono text-[10px] text-[#0F766E]">01</span>
              <span>Thesis Tracker</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('commercial-signals')}
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition"
            >
              <span className="font-mono text-[10px] text-[#A1A1AA]">02</span>
              <span>Commercial Signals</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('deal-intelligence')}
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition"
            >
              <span className="font-mono text-[10px] text-[#A1A1AA]">03</span>
              <span>Deal Intelligence</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('financial-modelling')}
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition"
            >
              <span className="font-mono text-[10px] text-[#A1A1AA]">04</span>
              <span>Financial Modelling</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('ic-pack')}
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition"
            >
              <span className="font-mono text-[10px] text-[#A1A1AA]">05</span>
              <span>IC Pack &amp; Exports</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('security')}
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#111318] transition"
            >
              <span className="font-mono text-[10px] text-[#A1A1AA]">06</span>
              <span>Security &amp; Trust</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={archSpecOpen}
            onClick={() => setArchSpecOpen((open) => !open)}
            className="inline-flex items-center gap-1.5 text-xs text-[#71717A] hover:text-[#111318] transition"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Methodology</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${archSpecOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {archSpecOpen && (
          <div className="rounded-2xl bg-white border border-[#E7E5E0] p-5 space-y-4 archival-rise">
            <div className="flex flex-wrap items-center gap-1.5">
              {SEVEN_AGENTS.map((agent) => {
                const active = selectedAgentIdx === agent.stepIndex;
                return (
                  <button
                    key={agent.stepId}
                    type="button"
                    onClick={() => setSelectedAgentIdx(agent.stepIndex)}
                    className={`px-3 py-1.5 rounded-full text-xs transition border ${
                      active
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-[#FAF9F6] text-[#52525B] border-[#E7E5E0] hover:border-[#D6D3CC] hover:text-[#111318]'
                    }`}
                  >
                    0{agent.stepIndex + 1} · {agent.shortName}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-1">
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">Role</div>
                <p className="text-[#111318] leading-relaxed">{selectedAgent.role}</p>
              </div>
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309]">Guardrail</div>
                <p className="text-[#3F3F46] leading-relaxed">{selectedAgent.guardrails}</p>
              </div>
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#0F766E]">Output Contract</div>
                <p className="text-[#3F3F46] leading-relaxed">{selectedAgent.outputContract}</p>
              </div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
