'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Globe2,
  Layers,
  RotateCcw,
  Scale,
  Search,
  Sliders,
  Terminal,
  X,
} from 'lucide-react';
import {
  isReducedMotionPreferred,
  useAnimeStaggerReveal,
} from '@/lib/motion/animeMotion';
import { InvestmentIntelligenceDashboard } from '@/components/dashboard/InvestmentIntelligenceDashboard';
import { ResearchProgressStage } from '@/components/ResearchProgressStage';
import type { DashboardDrilldownTarget } from '@/lib/modules/dashboardIntelligence';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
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

export type HomeModuleTarget =
  | 'commercial-signals'
  | 'deal-intelligence'
  | 'financial-modelling'
  | 'ic-pack'
  | 'reader'
  | 'tracker'
  | 'security'
  | 'company-profiles'
  | 'library';

interface HomeWorkspaceViewProps {
  orgId?: string;
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  isSauceActive?: boolean;
  onStartNewThesis: () => void;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onNavigateView: (view: string) => void;
  onNavigateModule?: (
    target: HomeModuleTarget,
    ctx: CrossModuleLaunchContext & { tab?: string | null }
  ) => void;
  onThesisCreatedFromStream?: (thesis: ThesisDocument) => void;
  onOpenCompare?: () => void;
  onOpenSauceDesk?: (industry?: string, tab?: string) => void;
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
  shortLabel: string;
}> = [
  { value: 'quick_scan', label: 'Quick Scan', shortLabel: 'Quick' },
  { value: 'deep_research', label: 'Deep Research', shortLabel: 'Deep' },
  { value: 'ic_grade', label: 'IC-Grade', shortLabel: 'IC-Grade' },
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

const MAX_AUTO_RESUME_HOPS = 3;

export function HomeWorkspaceView({
  orgId,
  orgTheses,
  referenceCase,
  isCloningRef,
  isSauceActive = false,
  onStartNewThesis,
  onOpenThesis,
  onCloneReference,
  onNavigateView,
  onNavigateModule,
  onThesisCreatedFromStream,
  onOpenCompare,
  onOpenSauceDesk,
}: HomeWorkspaceViewProps) {
  // Live Fund DNA & Runtime Health telemetry (only 2 lightweight calls — no redundant profiles/runs fetches)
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
  const homeRootRef = useRef<HTMLDivElement | null>(null);
  const methodologyGridRef = useRef<HTMLDivElement | null>(null);
  useAnimeStaggerReveal(homeRootRef, '[data-motion-home]', [], {
    y: 8,
    duration: 320,
    staggerMs: 40,
    fromOpacity: 0.35,
  });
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
  const [streamCompleteTick, setStreamCompleteTick] = useState(0);

  // Collapsible 7-Agent Architecture Spec (default COLLAPSED for calm desk clarity)
  const [archSpecOpen, setArchSpecOpen] = useState(false);
  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(5);

  useAnimeStaggerReveal(methodologyGridRef, '[data-motion-card]', [archSpecOpen], {
    y: 8,
    duration: 320,
    staggerMs: 40,
    fromOpacity: 0.35,
    disabled: !archSpecOpen,
  });

  // Live elapsed ms ticker while streaming
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [isStreaming]);

  const runResearchStream = useCallback(
    async (params: {
      query: string;
      geography: string;
      depth: ResearchModeV4;
      resumeRunId?: string;
    }) => {
      const trimmed = params.query.trim();
      if ((!trimmed && !params.resumeRunId) || isStreaming) return;

      if (trimmed) {
        lastRunParamsRef.current = {
          query: trimmed,
          geography: params.geography,
          depth: params.depth,
        };
      }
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
      setStreamRunId(params.resumeRunId ?? null);
      setShowPartialSteps(true);
      setAgentSteps((prev) => {
        if (params.resumeRunId && prev.length > 0) {
          return prev.map((s) =>
            s.status === 'completed'
              ? s
              : { ...s, status: 'pending' as const }
          );
        }
        return SEVEN_AGENTS.map((a) => ({
          stepIndex: a.stepIndex,
          stepId: a.stepId,
          label: a.label,
          status: 'pending' as const,
          detail: a.role,
        }));
      });

      let latestRunId: string | null = params.resumeRunId ?? null;
      let receivedTerminal = false;
      let fatalHttpError = false;
      let lastErrorMessage: string | null = null;

      const waitAbortable = (ms: number): Promise<void> =>
        new Promise((resolve) => {
          if (controller.signal.aborted) {
            resolve();
            return;
          }
          const onAbortWait = () => {
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(() => {
            controller.signal.removeEventListener('abort', onAbortWait);
            resolve();
          }, ms);
          controller.signal.addEventListener('abort', onAbortWait, { once: true });
        });

      const markCalmStepRecovery = (detailText: string) => {
        setAgentSteps((prev) => {
          const runningIdx = prev.findIndex((s) => s.status === 'running');
          const targetIdx =
            runningIdx >= 0 ? runningIdx : prev.findIndex((s) => s.status !== 'completed');
          if (targetIdx < 0) return prev;
          return prev.map((s, idx) =>
            idx === targetIdx
              ? { ...s, status: 'running', detail: detailText, summary: undefined }
              : s
          );
        });
      };

      const markCalmCheckpointContinuation = (runId: string) => {
        markCalmStepRecovery(`Continuing from saved checkpoint (run ${runId})...`);
      };

      const deliverCompletedThesis = (doc: ThesisDocument) => {
        receivedTerminal = true;
        setAgentSteps((prev) =>
          prev.map((s) =>
            s.status === 'completed'
              ? s
              : {
                  ...s,
                  status: 'completed',
                  durationMs: doc.v5Telemetry?.stepDurationsMs?.[s.stepId] ?? s.durationMs ?? 0,
                }
          )
        );
        setCompletedThesis(doc);
        setStreamCompleteTick((n) => n + 1);
        setIsStreaming(false);
        if (onThesisCreatedFromStream) {
          onThesisCreatedFromStream(doc);
        } else {
          onOpenThesis(doc.id);
        }
      };

      try {
        const sauceMandate = isSauceActive ? buildSauceFundDnaMandate() : undefined;
        const freshPayload = {
          industry: trimmed,
          geography: geoMeta.value,
          currency: geoMeta.currency,
          researchMode: params.depth,
          enableLivePublicDiscovery: true,
          ...(sauceMandate
            ? {
                businessModelArchetype: 'consumer_repeat_cpg' as const,
                fundDna: sauceMandate,
                fundDnaMandate: sauceMandate,
              }
            : {}),
        };

        let forceNewRunNextHop = false;
        let usedForceNewRunRetry = false;
        let usedPreStartStreamRetry = false;

        for (let hop = 0; hop <= MAX_AUTO_RESUME_HOPS; hop += 1) {
          if (receivedTerminal || fatalHttpError || controller.signal.aborted) break;

          const isResumeHop =
            Boolean(latestRunId) &&
            (hop > 0 || Boolean(params.resumeRunId)) &&
            !forceNewRunNextHop;
          const requestBody = isResumeHop
            ? { resumeRunId: latestRunId! }
            : forceNewRunNextHop
              ? { ...freshPayload, forceNewRun: true }
              : freshPayload;
          forceNewRunNextHop = false;

          try {
            const res = await fetch('/api/theses/stream', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(requestBody),
              signal: controller.signal,
            });

            if (!res.ok) {
              let errText = `Research stream failed (HTTP ${res.status}).`;
              let errCode: string | undefined;
              let errRunId: string | undefined;
              try {
                const errJson = (await res.json()) as {
                  error?: string;
                  code?: string;
                  runId?: string;
                };
                if (errJson?.error) errText = errJson.error;
                if (typeof errJson?.code === 'string') errCode = errJson.code;
                if (typeof errJson?.runId === 'string' && errJson.runId.trim()) {
                  errRunId = errJson.runId.trim();
                }
              } catch {
                // Non-JSON error body
              }
              lastErrorMessage = errText;

              if (res.status === 409 && errCode === 'JOB_ALREADY_RUNNING') {
                if (errRunId) {
                  latestRunId = errRunId;
                  setStreamRunId(errRunId);
                  if (hop < MAX_AUTO_RESUME_HOPS && !controller.signal.aborted) {
                    markCalmCheckpointContinuation(errRunId);
                    continue;
                  }
                  break;
                }
                if (
                  !usedForceNewRunRetry &&
                  hop < MAX_AUTO_RESUME_HOPS &&
                  !controller.signal.aborted
                ) {
                  usedForceNewRunRetry = true;
                  forceNewRunNextHop = true;
                  continue;
                }
                fatalHttpError = true;
                break;
              }

              if (res.status === 404 && isResumeHop) {
                latestRunId = null;
                setStreamRunId(null);
                fatalHttpError = true;
                break;
              }
              if (res.status >= 400 && res.status < 500) {
                fatalHttpError = true;
                break;
              }

              const isTransientGateway =
                res.status === 502 || res.status === 503 || res.status === 504;
              if (latestRunId && hop < MAX_AUTO_RESUME_HOPS && !controller.signal.aborted) {
                if (isTransientGateway) {
                  await waitAbortable(600);
                  if (controller.signal.aborted) break;
                }
                markCalmCheckpointContinuation(latestRunId);
                continue;
              }
              if (
                !latestRunId &&
                isTransientGateway &&
                !usedPreStartStreamRetry &&
                hop < MAX_AUTO_RESUME_HOPS &&
                !controller.signal.aborted
              ) {
                usedPreStartStreamRetry = true;
                forceNewRunNextHop = true;
                markCalmStepRecovery('Re-establishing research stream...');
                await waitAbortable(600);
                if (controller.signal.aborted) break;
                continue;
              }
              break;
            }

            if (!res.body) {
              lastErrorMessage = 'Streaming response body unavailable in this browser.';
              break;
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            const processEvent = (ev: ThesisProgressEvent) => {
              const eventNow = Date.now();
              if ('runId' in ev && typeof ev.runId === 'string' && ev.runId) {
                latestRunId = ev.runId;
                setStreamRunId(ev.runId);
              }

              if (ev.type === 'start') {
                if (Array.isArray(ev.steps) && ev.steps.length > 0) {
                  setAgentSteps((prev) => {
                    const prevById = new Map(prev.map((s) => [s.stepId, s]));
                    const prevByIdx = new Map(prev.map((s) => [s.stepIndex, s]));
                    return ev.steps.map((st) => {
                      const existing = prevById.get(st.stepId) ?? prevByIdx.get(st.stepIndex);
                      if (existing && existing.status === 'completed') {
                        return existing;
                      }
                      return {
                        stepIndex: st.stepIndex,
                        stepId: st.stepId,
                        label: st.label,
                        status: 'pending',
                        detail: st.detail,
                      };
                    });
                  });
                }
              } else if (ev.type === 'step_started') {
                setAgentSteps((prev) =>
                  prev.map((s) =>
                    s.stepIndex === ev.stepIndex || s.stepId === ev.stepId
                      ? s.status === 'completed'
                        ? s
                        : { ...s, status: 'running', detail: ev.detail, startedAtMs: eventNow }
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
                deliverCompletedThesis(ev.thesis);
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

            if (receivedTerminal || controller.signal.aborted) break;

            if (latestRunId && hop < MAX_AUTO_RESUME_HOPS) {
              markCalmCheckpointContinuation(latestRunId);
              continue;
            }
            if (!latestRunId && !usedPreStartStreamRetry && hop < MAX_AUTO_RESUME_HOPS) {
              usedPreStartStreamRetry = true;
              forceNewRunNextHop = true;
              markCalmStepRecovery('Re-establishing research stream...');
              await waitAbortable(600);
              if (controller.signal.aborted) break;
              continue;
            }
          } catch (hopErr) {
            if (
              controller.signal.aborted ||
              (hopErr as { name?: string })?.name === 'AbortError'
            ) {
              break;
            }
            lastErrorMessage =
              hopErr instanceof Error
                ? hopErr.message
                : 'Network error streaming thesis investigation.';
            if (latestRunId && hop < MAX_AUTO_RESUME_HOPS && !controller.signal.aborted) {
              await waitAbortable(600);
              if (controller.signal.aborted) break;
              markCalmCheckpointContinuation(latestRunId);
              continue;
            }
            if (
              !latestRunId &&
              !usedPreStartStreamRetry &&
              hop < MAX_AUTO_RESUME_HOPS &&
              !controller.signal.aborted
            ) {
              usedPreStartStreamRetry = true;
              forceNewRunNextHop = true;
              markCalmStepRecovery('Re-establishing research stream...');
              await waitAbortable(600);
              if (controller.signal.aborted) break;
              continue;
            }
            break;
          }
        }

        // One final silent sync rescue if stream hops exhausted without terminal completion
        if (
          !receivedTerminal &&
          !fatalHttpError &&
          !controller.signal.aborted &&
          (latestRunId || Boolean(trimmed))
        ) {
          if (latestRunId) {
            markCalmCheckpointContinuation(latestRunId);
          } else {
            markCalmStepRecovery('Completing research pipeline...');
          }
          try {
            const rescuePayload = latestRunId ? { resumeRunId: latestRunId } : freshPayload;
            const rescueRes = await fetch('/api/theses', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(rescuePayload),
              signal: controller.signal,
            });
            if (rescueRes.ok) {
              const rescueData = (await rescueRes.json()) as {
                thesis?: ThesisDocument;
                runId?: string;
              };
              if (rescueData?.runId) {
                latestRunId = rescueData.runId;
                setStreamRunId(rescueData.runId);
              }
              if (rescueData?.thesis) {
                deliverCompletedThesis(rescueData.thesis);
              }
            } else {
              if (rescueRes.status === 404 && latestRunId) {
                latestRunId = null;
                setStreamRunId(null);
              }
              try {
                const errJson = (await rescueRes.json()) as { error?: string };
                if (errJson?.error) lastErrorMessage = errJson.error;
              } catch {
                // Non-JSON error body
              }
            }
          } catch (rescueErr) {
            if (
              !controller.signal.aborted &&
              (rescueErr as { name?: string })?.name !== 'AbortError'
            ) {
              lastErrorMessage =
                rescueErr instanceof Error
                  ? rescueErr.message
                  : 'Network error resuming thesis checkpoint.';
            }
          }
        }

        if (!receivedTerminal && !controller.signal.aborted) {
          setStreamError(
            lastErrorMessage ||
              'Research stream ended before synthesis completed. Completed stages are saved — click Retry to resume from checkpoint.'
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
    if (!target.query && !streamRunId) {
      omnibarInputRef.current?.focus();
      return;
    }
    if (target.query) {
      setQuery(target.query);
    }
    setGeography(target.geography);
    setDepth(target.depth);
    void runResearchStream({
      ...target,
      resumeRunId: streamRunId ?? undefined,
    });
  }

  function applyExampleVertical(chip: { query: string; geography: string }) {
    setQuery(chip.query);
    setGeography(chip.geography);
    setEmptyHint(false);
    setStreamError(null);
    window.setTimeout(() => omnibarInputRef.current?.focus(), 10);
  }

  const handleDashboardDrilldown = useCallback(
    (target: DashboardDrilldownTarget) => {
      if (onNavigateModule) {
        onNavigateModule(target.view, {
          thesisId: target.thesisId ?? null,
          companyId: target.companyId ?? null,
          companyName: target.companyName ?? null,
          dealId: target.dealId ?? null,
          tab: target.tab ?? null,
        });
        return;
      }
      if (target.view === 'reader') {
        onOpenThesis(target.thesisId || referenceCase.id);
        return;
      }
      onNavigateView(target.view);
    },
    [onNavigateModule, onNavigateView, onOpenThesis, referenceCase.id]
  );

  // Derived real Fund DNA & Health display values
  const effectiveParams = fundDna?.parameters ?? defaultDnaParams;
  const mandateStatusMeta = useMemo(() => {
    if (!fundDnaLoaded) {
      return { label: 'Loading', dotCls: 'bg-[#A6A096]', textCls: 'text-[#7D786F]' };
    }
    if (fundDna && fundDna.status === 'active') {
      return {
        label: `Active v${fundDna.version}`,
        dotCls: 'bg-[#157363]',
        textCls: 'text-[#157363]',
      };
    }
    if (fundDna && fundDna.status === 'draft') {
      return {
        label: 'Draft Mandate',
        dotCls: 'bg-[#A15C07]',
        textCls: 'text-[#A15C07]',
      };
    }
    return {
      label: 'Baseline (Unsaved)',
      dotCls: 'bg-[#8A847A]',
      textCls: 'text-[#66625A]',
    };
  }, [fundDna, fundDnaLoaded]);

  const gatewayReadiness = useMemo(() => {
    if (!health) return { label: 'Syncing Engine', dotCls: 'bg-[#A6A096]' };
    if (health.geminiDirectConfigured) {
      return { label: 'Gemini Direct', dotCls: 'bg-[#157363]' };
    }
    if (health.openRouterConfigured) {
      return { label: 'OpenRouter', dotCls: 'bg-[#157363]' };
    }
    return { label: 'Deterministic Engine', dotCls: 'bg-[#8A847A]' };
  }, [health]);

  const completedStepsCount = useMemo(
    () => agentSteps.filter((s) => s.status === 'completed').length,
    [agentSteps]
  );

  const isProgressStageVisible = agentSteps.length > 0 && showPartialSteps;

  const totalElapsedMs = useMemo(() => {
    if (isStreaming && runStartedAtMs !== null) {
      return Math.max(0, nowTickMs - runStartedAtMs);
    }
    return agentSteps.reduce((acc, s) => acc + (s.durationMs ?? 0), 0);
  }, [isStreaming, runStartedAtMs, nowTickMs, agentSteps]);

  const selectedAgent = SEVEN_AGENTS[selectedAgentIdx] ?? SEVEN_AGENTS[5];

  return (
    <div ref={homeRootRef} className="max-w-[1260px] mx-auto pb-16 space-y-7">
      {/* 1. EDITORIAL RESEARCH COMPOSER BAR (preserves 100% 7-agent streaming & auto-resume) */}
      <div
        data-motion-home
        className="warm-hero-halo rounded-3xl px-2 pt-3 pb-4 sm:pt-4 sm:pb-5"
      >
        <section aria-label="Research composer" className="space-y-4">
          <div className="space-y-1 px-1 sm:px-1.5">
            <h2 className="font-serif text-[26px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-[#1C1B18]">
              Investigate a market or sector thesis
            </h2>
            <p className="text-[13.5px] text-[#66625A] leading-relaxed">
              7-agent autonomous pipeline · grounded evidence · zero fabricated math
            </p>
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="atelier-composer rounded-2xl overflow-hidden"
          >
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-2.5 px-4 sm:px-5 py-3 sm:py-3.5">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <Search className="h-4 w-4 text-[#7D786F] shrink-0" />
                <input
                  ref={omnibarInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (emptyHint && e.target.value.trim()) setEmptyHint(false);
                  }}
                  disabled={isStreaming}
                  placeholder="Research a market or sector thesis — e.g. Indian Preventive Pet Nutrition..."
                  aria-label="Industry or investment thesis question"
                  className="w-full min-w-0 h-10 bg-transparent text-[14.5px] text-[#1C1B18] placeholder:text-[#969086] focus:outline-none disabled:opacity-60"
                />
                {query && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="p-1.5 rounded-lg text-[#7D786F] hover:text-[#1C1B18] hover:bg-[#F2EFE8] transition interactive-press shrink-0"
                    aria-label="Clear research query"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] hover:border-[#D5CEC0] transition">
                  <Globe2 className="h-3.5 w-3.5 text-[#7D786F] shrink-0" />
                  <span className="sr-only">Target geography</span>
                  <select
                    value={geography}
                    disabled={isStreaming}
                    onChange={(e) => setGeography(e.target.value)}
                    aria-label="Target geography"
                    className="bg-transparent text-xs font-medium text-[#1C1B18] focus:outline-none"
                  >
                    {GEOGRAPHY_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  className="inline-flex items-center p-1 gap-0.5 rounded-xl bg-[#F2EFE8] border border-[#E6E1D6]"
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
                        title={opt.label}
                        className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11.5px] whitespace-nowrap transition interactive-press ${
                          selected
                            ? 'bg-white text-[#1C1B18] font-medium shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                            : 'text-[#66625A] hover:text-[#1C1B18]'
                        }`}
                      >
                        <span className="hidden sm:inline">{opt.label}</span>
                        <span className="sm:hidden">{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleCancelInvestigation}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#FCE4E8] border border-[#F8CFD7] text-xs font-semibold text-[#BE123C] transition interactive-press"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-xs font-medium text-white transition interactive-press ${
                      isSauceActive
                        ? 'bg-[#2B0D2C] hover:bg-[#3F1441] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_rgba(43,13,44,0.2)]'
                        : 'bg-[#1F1E1B] hover:bg-[#2F2D28] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_rgba(28,27,24,0.16)]'
                    }`}
                  >
                    <span>Research</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onStartNewThesis}
                  title="Open 5-step Thesis Configurator Wizard"
                  className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl text-[11.5px] font-medium text-[#66625A] hover:text-[#1C1B18] hover:bg-[#F2EFE8] transition interactive-press"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Wizard</span>
                </button>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-2.5 bg-[#FAF8F3] border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#8A847A] mr-0.5">
                  Quick:
                </span>
                {(isSauceActive ? SAUCE_EXAMPLE_VERTICALS : EXAMPLE_VERTICALS).map((chip) => (
                  <button
                    key={chip.query}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => applyExampleVertical(chip)}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white hover:bg-[#F2EFE8] border border-[#E6E1D6] hover:border-[#D5CEC0] text-[11px] text-[#4F4C45] hover:text-[#1C1B18] transition interactive-press disabled:opacity-50"
                  >
                    {chip.query}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {isSauceActive ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2B0D2C]/[0.05] border border-[#2B0D2C]/15 text-[10.5px] text-[#4F4C45]">
                    <SauceBrandMark tone="dark" height={10} />
                    <span className="font-mono text-[10px] text-[#66625A] tabular-nums hidden sm:inline">
                      ₹{SAUCE_MANDATE.firstChequeCr[0]}–{SAUCE_MANDATE.firstChequeCr[1]} cr · &lt;₹
                      {SAUCE_MANDATE.valuationCapCr} cr cap
                    </span>
                    {onOpenSauceDesk && (
                      <button
                        type="button"
                        onClick={() => onOpenSauceDesk()}
                        className="inline-flex items-center gap-0.5 font-medium text-[#2B0D2C] hover:underline ml-0.5"
                      >
                        <span>Desk</span>
                        <ArrowRight className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateView('fund-dna')}
                    className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition max-w-[200px]"
                    title="Configure governing Fund DNA mandate"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${mandateStatusMeta.dotCls}`} />
                    <span className="truncate font-medium">
                      {effectiveParams
                        ? fundDna?.name || effectiveParams.fundName
                        : 'Configure Fund DNA'}
                    </span>
                  </button>
                )}

                <span className="text-[#D5CEC0] hidden md:inline" aria-hidden="true">
                  ·
                </span>

                <button
                  type="button"
                  onClick={() => onNavigateView('providers')}
                  className="hidden md:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#7D786F] hover:text-[#1C1B18] transition"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${gatewayReadiness.dotCls}`} />
                  <span>{gatewayReadiness.label}</span>
                </button>
              </div>
            </div>
          </form>

          {emptyHint && (
            <p className="text-xs text-[#A15C07] font-medium px-1.5">
              Enter an industry or click one of the quick examples above to begin research.
            </p>
          )}

          {/* Error Recovery Banner (Shown when ResearchProgressStage is dismissed/hidden) */}
          {streamError && !isProgressStageVisible && (
            <div
              role="alert"
              className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="h-4 w-4 text-[#BE123C] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-[#9F1239]">{streamError}</div>
                  {agentSteps.length > 0 && (
                    <div className="font-mono text-[11px] text-[#881337] tabular-nums">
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
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 py-1.5 rounded-lg bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold transition interactive-press"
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
                        behavior: isReducedMotionPreferred() ? 'auto' : 'smooth',
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAF8F3] border border-[#F8CFD7] text-xs font-medium text-[#9F1239] transition interactive-press"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Inspect Partial Run</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStreamError(null)}
                  className="px-2 py-1 text-xs font-medium text-[#9F1239] hover:underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Live 7-Stage Research Pipeline Progress Panel (Shared Authoritative ResearchProgressStage) */}
          {isProgressStageVisible && (
            <div ref={stepRailRef}>
              <ResearchProgressStage
                queryLabel={lastRunParamsRef.current?.query || query || 'Sector Research'}
                steps={agentSteps}
                isStreaming={isStreaming}
                elapsedMs={totalElapsedMs}
                runId={streamRunId}
                errorMessage={streamError}
                completedTitle={completedThesis?.title ?? null}
                onOpenCompleted={
                  completedThesis ? () => onOpenThesis(completedThesis.id) : undefined
                }
                onCancel={handleCancelInvestigation}
                onRetry={handleRetryInvestigation}
                onDismiss={() => setShowPartialSteps(false)}
              />
            </div>
          )}
        </section>
      </div>

      {onOpenSauceDesk && (
        <section data-motion-home aria-label="Sauce reference theses" className="grid gap-3 sm:grid-cols-2">
          {[
            { industry: "Kids' play and toys", tab: 'overview', name: "Kids' play and toys", line: 'Conditional yes. 64 brands screened to 3+2 picks, 10–20× returns.', meta: '22-page thesis · 13-slide deck · 45 searchable answers' },
            { industry: 'Sports and fitness', tab: 'sp-overview', name: 'Sports and fitness', line: 'Back recovery and sleep first, then participation-economy gear, then racket-sport brands.', meta: '6 hypotheses · 362 verified facts · Mesa case' },
          ].map((t) => (
            <div key={t.industry} className="relative">
            <button
              type="button"
              onClick={() => onOpenSauceDesk(t.industry, t.tab)}
              className="espresso-card w-full rounded-2xl border border-[#E6E1D6]/90 p-4 text-left hover:border-[#157363] transition interactive-press"
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#157363]">Sauce reference thesis</div>
              <div className="mt-1 text-base font-semibold text-[#1C1B18]">{t.name}</div>
              <p className="mt-1 text-xs text-[#4F4C45] leading-snug">{t.line}</p>
              <div className="mt-2 font-mono text-[10.5px] text-[#7D786F]">{t.meta} · Open →</div>
            </button>
            <button
              type="button"
              onClick={() => onOpenSauceDesk(t.industry, 'copilot')}
              className="absolute right-3 top-3 rounded-lg bg-[#2B0D2C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3d1a3e] transition"
            >
              Ask a question
            </button>
            </div>
          ))}
        </section>
      )}

      {/* 2. INVESTMENT INTELLIGENCE DASHBOARD (5 KPIs + Thesis Trends + Attention + Signals + Portfolio) */}
      <div data-motion-home>
        <InvestmentIntelligenceDashboard
          orgId={orgId}
          isSauceActive={isSauceActive}
          refreshSignal={orgTheses.length + streamCompleteTick}
          onDrilldown={handleDashboardDrilldown}
          onStartNewThesis={onStartNewThesis}
          onOpenThesis={onOpenThesis}
          onCloneReference={onCloneReference}
          isCloningRef={isCloningRef}
        />
      </div>

      {/* 3. WHISPER-QUIET WORKFLOW RIBBON (ALL 6 PRODUCT MODULES) & OPTIONAL METHODOLOGY DRAWER */}
      <footer data-motion-home className="border-t border-[#E6E1D6]/90 pt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigateView('tracker')}
              className="inline-flex items-center gap-1.5 text-[#1C1B18] font-medium hover:text-[#157363] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#157363] tabular-nums">01</span>
              <span>Thesis Tracker</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('commercial-signals')}
              className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">02</span>
              <span>Commercial Signals</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('deal-intelligence')}
              className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">03</span>
              <span>Deal Intelligence</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('financial-modelling')}
              className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">04</span>
              <span>Financial Modelling</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('ic-pack')}
              className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">05</span>
              <span>IC Pack &amp; Exports</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('security')}
              className="inline-flex items-center gap-1.5 text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">06</span>
              <span>Security &amp; Trust</span>
            </button>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                if (onOpenCompare) onOpenCompare();
                else onNavigateView('library');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
            >
              <Scale className="h-3.5 w-3.5 text-[#254EDB]" />
              <span>Compare Theses</span>
            </button>

            <button
              type="button"
              aria-expanded={archSpecOpen}
              onClick={() => setArchSpecOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 text-xs text-[#7D786F] hover:text-[#1C1B18] transition interactive-press"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Methodology</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${archSpecOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {archSpecOpen && (
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4 archival-rise">
            <div className="flex flex-wrap items-center gap-1.5">
              {SEVEN_AGENTS.map((agent) => {
                const active = selectedAgentIdx === agent.stepIndex;
                return (
                  <button
                    key={agent.stepId}
                    type="button"
                    onClick={() => setSelectedAgentIdx(agent.stepIndex)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition border interactive-press tabular-nums ${
                      active
                        ? 'bg-[#1F1E1B] text-white border-[#1F1E1B]'
                        : 'bg-[#FAF8F3] text-[#66625A] border-[#E6E1D6] hover:border-[#D5CEC0] hover:text-[#1C1B18]'
                    }`}
                  >
                    0{agent.stepIndex + 1} · {agent.shortName}
                  </button>
                );
              })}
            </div>

            <div
              ref={methodologyGridRef}
              key={selectedAgent.stepId}
              className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 text-xs pt-1 tab-content-enter"
            >
              <div data-motion-card className="gallery-card rounded-xl p-4 space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#7D786F]">Role</div>
                <p className="text-[#1C1B18] leading-relaxed">{selectedAgent.role}</p>
              </div>
              <div data-motion-card className="gallery-card rounded-xl p-4 space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#A15C07]">Guardrail</div>
                <p className="text-[#4F4C45] leading-relaxed">{selectedAgent.guardrails}</p>
              </div>
              <div data-motion-card className="gallery-card rounded-xl p-4 space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#157363]">Output Contract</div>
                <p className="text-[#4F4C45] leading-relaxed">{selectedAgent.outputContract}</p>
              </div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
