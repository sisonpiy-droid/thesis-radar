'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Globe,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_SEVEN_CRITERIA,
  type BusinessModelArchetype,
  type CurrencyCode,
  type RubricCriterion,
  type ThesisDocument,
} from '@/lib/radar/v3Types';
import type {
  DynamicResearchPlanV4,
  FundDnaMandateV4,
  PipelineTelemetryV5,
  ResearchModeV4,
  UserModelInputOverrideV4,
} from '@/lib/radar/v4Types';

const ACTIVE_MANDATE_LAUNCH_STORAGE_KEY = 'thesisradar:activeFundDnaLaunchContext';
const DEFAULT_SHORTLIST_THRESHOLD = 68;
const DEFAULT_SAFE_BUCKET_FLOOR = 45;
const MAX_AUTO_RESUME_HOPS = 3;

interface FundDnaLaunchContext {
  mandate?: FundDnaMandateV4;
  shortlistThreshold?: number;
  safeBucketFloor?: number;
}

import { buildSauceFundDnaMandate, SAUCE_MANDATE } from '@/lib/radar/sauce/lens';
import { ResearchProgressStage } from '@/components/ResearchProgressStage';
import {
  useAnimeStaggerReveal,
  useAnimeStateConfirm,
} from '@/lib/motion/animeMotion';
import { SauceBrandMark } from './sauce/SauceBrandMark';

interface NewThesisWizardViewProps {
  onThesisGenerated: (thesis: ThesisDocument) => void;
  onCancel: () => void;
  isSauceActive?: boolean;
}

interface LivePipelineStepState {
  stepIndex: number;
  stepId: string;
  handlerKey: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail?: string;
  summary?: string;
  startedAtMs?: number;
  durationMs?: number;
  metrics?: Record<string, string | number | boolean | null>;
}

interface InterruptedRunState {
  errorMessage: string;
  code?: string;
  runId?: string;
  stepIndexReached: number;
  stepIdReached?: string;
  stepLabelReached: string;
  completedStepsCount: number;
  elapsedMs: number;
  recoverable: boolean;
}

const RESEARCH_MODES: Array<{
  mode: ResearchModeV4;
  label: string;
  badge: string;
  details: string;
}> = [
  {
    mode: 'quick_scan',
    label: 'Quick Scan',
    badge: '1 Iteration · 4 Queries · 500 MC',
    details: 'Single-pass rapid orientation across primary public adapters; fast initial hypotheses & gap map.',
  },
  {
    mode: 'deep_research',
    label: 'Deep Research',
    badge: '3 Iterations · 10 Queries · 2k MC',
    details: 'Multi-iteration gap-driven search, syndication dedup, counter-evidence checks & full Thesis Assassination.',
  },
  {
    mode: 'ic_grade',
    label: 'Investment Committee Grade',
    badge: '5 Iterations · 18 Queries · 5k MC',
    details: 'Exhaustive bounded 5-iteration loop with cross-source triangulation, regulatory counter-checks & 5,000-run MC.',
  },
];

interface OptionalAssumptionDraft {
  base_market_retail_value: string;
  market_cagr_pct: string;
  net_order_value: string;
  gross_margin_pct: string;
  paid_cac: string;
  orders_per_customer_12m: string;
}

const SECTOR_QUICK_PICKS: Array<{
  label: string;
  industry: string;
  subSector: string;
  geography: string;
  archetype: BusinessModelArchetype;
  currency: CurrencyCode;
}> = [
  {
    label: 'Pet Nutrition (India)',
    industry: 'Pet Nutrition',
    subSector: 'Clean-label dog & cat nutrition, treats and functional supplements',
    geography: 'India (Metro & Tier-1)',
    archetype: 'consumer_repeat_cpg',
    currency: 'INR_CR',
  },
  {
    label: 'Healthy Snacks (India)',
    industry: 'Healthy Snacks',
    subSector: 'High-protein, clean-label everyday snacking',
    geography: 'India',
    archetype: 'consumer_repeat_cpg',
    currency: 'INR_CR',
  },
  {
    label: 'Functional Beverages (India)',
    industry: 'Functional Beverages',
    subSector: 'Electrolytes, specialty coffee & functional hydration',
    geography: 'India',
    archetype: 'consumer_repeat_cpg',
    currency: 'INR_CR',
  },
  {
    label: 'B2B Vertical Software (US & India)',
    industry: 'B2B Vertical Software',
    subSector: 'Workflow automation & compliance systems for mid-market teams',
    geography: 'US & India',
    archetype: 'b2b_saas',
    currency: 'USD_M',
  },
];

const INITIAL_PIPELINE_STEPS: ReadonlyArray<{
  stepIndex: number;
  stepId: string;
  handlerKey: string;
  label: string;
}> = [
  { stepIndex: 0, stepId: 'tr_plan', handlerKey: 'tr.plan_research', label: '1. Research Planner' },
  { stepIndex: 1, stepId: 'tr_harvest', handlerKey: 'tr.harvest_industry_sources', label: '2. Multi-Source Harvester' },
  { stepIndex: 2, stepId: 'tr_discover', handlerKey: 'tr.discover_startups', label: '3. Startup Discovery' },
  { stepIndex: 3, stepId: 'tr_finance', handlerKey: 'tr.build_financial_models', label: '4. Deterministic Financial Compiler' },
  { stepIndex: 4, stepId: 'tr_score', handlerKey: 'tr.score_and_rank', label: '5. Evidence Scoring & Robustness' },
  { stepIndex: 5, stepId: 'tr_redteam', handlerKey: 'tr.red_team_adversarial', label: '6. Independent Thesis Critic & Devil’s Advocate' },
  { stepIndex: 6, stepId: 'tr_synth', handlerKey: 'tr.synthesize_thesis', label: '7. IC Thesis Synthesis' },
];

function createPendingPipelineSteps(): LivePipelineStepState[] {
  return INITIAL_PIPELINE_STEPS.map((s) => ({
    ...s,
    status: 'pending',
  }));
}

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0ms';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function NewThesisWizardView({
  onThesisGenerated,
  onCancel,
  isSauceActive = false,
}: NewThesisWizardViewProps) {
  const [step, setStep] = useState(1);
  const [industry, setIndustry] = useState('');
  const [subSector, setSubSector] = useState('');
  const [geography, setGeography] = useState('India');
  const [archetype, setArchetype] = useState<BusinessModelArchetype>('consumer_repeat_cpg');
  const [currency, setCurrency] = useState<CurrencyCode>('INR_CR');
  const [researchMode, setResearchMode] = useState<ResearchModeV4>('deep_research');

  // Active Fund DNA Mandate Context
  const [availableMandates, setAvailableMandates] = useState<FundDnaMandateV4[]>([]);
  const [selectedMandateId, setSelectedMandateId] = useState<string>('none');
  const [loadingMandates, setLoadingMandates] = useState(true);
  const [mandateHandoffBanner, setMandateHandoffBanner] = useState<string | null>(null);
  const [shortlistThreshold, setShortlistThreshold] = useState<number>(DEFAULT_SHORTLIST_THRESHOLD);
  const [safeBucketFloor, setSafeBucketFloor] = useState<number>(DEFAULT_SAFE_BUCKET_FLOOR);

  const [checkSize, setCheckSize] = useState(5);
  const [entryPostMoney, setEntryPostMoney] = useState(60);
  const [fundSize, setFundSize] = useState(300);
  const [targetRevenueScale, setTargetRevenueScale] = useState(isSauceActive ? SAUCE_MANDATE.revenueBarCr : 1000);
  const [horizonYears, setHorizonYears] = useState(isSauceActive ? SAUCE_MANDATE.horizonYears[1] : 8);

  // Synchronize Sauce.vc fund economics into wizard defaults whenever Sauce context is activated
  useEffect(() => {
    if (!isSauceActive || selectedMandateId !== 'none') return;
    setGeography('India');
    setArchetype('consumer_repeat_cpg');
    setCurrency('INR_CR');
    setCheckSize(SAUCE_MANDATE.firstChequeCr[1]);
    setEntryPostMoney(60);
    setTargetRevenueScale(SAUCE_MANDATE.revenueBarCr);
    setHorizonYears(SAUCE_MANDATE.horizonYears[1]);
  }, [isSauceActive, selectedMandateId]);

  const [assumptionTag, setAssumptionTag] = useState<'user_provided' | 'explicit_scenario_assumption'>('user_provided');
  const [assumptionDraft, setAssumptionDraft] = useState<OptionalAssumptionDraft>({
    base_market_retail_value: '',
    market_cagr_pct: '',
    net_order_value: '',
    gross_margin_pct: '',
    paid_cac: '',
    orders_per_customer_12m: '',
  });

  const [criteria, setCriteria] = useState<RubricCriterion[]>(() =>
    DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }))
  );

  const [enableLivePublicDiscovery, setEnableLivePublicDiscovery] = useState(true);
  const [targetUrlsText, setTargetUrlsText] = useState('');
  const [seedCsvText, setSeedCsvText] = useState('');
  const [primaryNotes, setPrimaryNotes] = useState('');

  const [planPreview, setPlanPreview] = useState<DynamicResearchPlanV4 | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  // Streaming execution, live timing & interrupted-run recovery state
  const [isRunning, setIsRunning] = useState(false);
  const [executionMode, setExecutionMode] = useState<'stream' | 'sync' | null>(null);
  const [liveSteps, setLiveSteps] = useState<LivePipelineStepState[]>(() => createPendingPipelineSteps());
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [runElapsedMs, setRunElapsedMs] = useState(0);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);
  const [finalTelemetry, setFinalTelemetry] = useState<PipelineTelemetryV5 | null>(null);
  const [completedThesis, setCompletedThesis] = useState<ThesisDocument | null>(null);
  const [interruptedRun, setInterruptedRun] = useState<InterruptedRunState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const runStartedAtRef = useRef<number>(0);
  const wizardRootRef = useRef<HTMLDivElement | null>(null);
  const depthCardsRef = useRef<HTMLDivElement | null>(null);

  useAnimeStaggerReveal(wizardRootRef, '[data-motion-wizard]', [], {
    y: 8,
    duration: 320,
    staggerMs: 40,
    fromOpacity: 0.35,
  });

  useAnimeStateConfirm(depthCardsRef, researchMode);

  const selectedMandate = useMemo(
    () =>
      selectedMandateId === 'none'
        ? null
        : availableMandates.find((m) => m.id === selectedMandateId) ?? null,
    [availableMandates, selectedMandateId]
  );

  const applyMandateToWizard = useCallback((mandate: FundDnaMandateV4) => {
    const p = mandate.parameters;
    const isInr = p.currency === 'INR';
    const isSauceMandate = isSauceActive || p.fundName.toLowerCase().includes('sauce');
    setCurrency(isInr ? 'INR_CR' : 'USD_M');
    const avgCheck = Math.round(((p.targetCheckMin + p.targetCheckMax) / 2) * 10) / 10;
    setCheckSize(Math.max(0.5, avgCheck));
    setEntryPostMoney(Math.max(1, p.entryValuationCap));
    setFundSize(Math.max(10, p.fundSize));
    setTargetRevenueScale(isInr ? (isSauceMandate ? SAUCE_MANDATE.revenueBarCr : 1000) : 100);
    setHorizonYears(Math.max(6, Math.min(10, p.fundHorizonYears || 8)));
    if (p.geographyFocus.length > 0) {
      setGeography(p.geographyFocus.join(', '));
    }
    if (Array.isArray(mandate.weightedCriteria) && mandate.weightedCriteria.length > 0) {
      setCriteria(mandate.weightedCriteria.map((c) => ({ ...c })));
    }
  }, [isSauceActive]);

  const loadActiveMandates = useCallback(async () => {
    setLoadingMandates(true);
    try {
      let launchContext: FundDnaLaunchContext | null = null;
      if (typeof window !== 'undefined') {
        try {
          const raw = window.sessionStorage.getItem(ACTIVE_MANDATE_LAUNCH_STORAGE_KEY);
          if (raw) {
            launchContext = JSON.parse(raw) as FundDnaLaunchContext;
          }
        } catch {
          launchContext = null;
        }
      }

      const [dnaRes, rubRes] = await Promise.all([
        fetch('/api/fund-dna', { cache: 'no-store' }).catch(() => null),
        fetch('/api/rubrics', { cache: 'no-store' }).catch(() => null),
      ]);

      let fetchedMandates: FundDnaMandateV4[] = [];
      let activeFromApi: FundDnaMandateV4 | null = null;
      if (dnaRes && dnaRes.ok) {
        const data = await dnaRes.json();
        fetchedMandates = Array.isArray(data.mandates) ? (data.mandates as FundDnaMandateV4[]) : [];
        activeFromApi = (data.activeMandate as FundDnaMandateV4 | null) ?? null;
      }

      if (launchContext?.mandate && !fetchedMandates.some((m) => m.id === launchContext!.mandate!.id)) {
        fetchedMandates = [launchContext.mandate, ...fetchedMandates];
      }
      setAvailableMandates(fetchedMandates);

      const chosenMandate =
        (launchContext?.mandate
          ? fetchedMandates.find((m) => m.id === launchContext!.mandate!.id) ?? launchContext.mandate
          : null) ??
        activeFromApi ??
        fetchedMandates[0] ??
        null;

      let sl = launchContext?.shortlistThreshold ?? DEFAULT_SHORTLIST_THRESHOLD;
      let sf = launchContext?.safeBucketFloor ?? DEFAULT_SAFE_BUCKET_FLOOR;
      if (rubRes && rubRes.ok) {
        const rubData = await rubRes.json();
        const rubList = Array.isArray(rubData.rubrics)
          ? (rubData.rubrics as Array<{ id: string; shortlistThreshold?: number; safeBucketFloor?: number }>)
          : [];
        const matched =
          (chosenMandate ? rubList.find((r) => r.id === chosenMandate.rubricId) : undefined) ??
          rubList[0];
        if (matched && !launchContext?.shortlistThreshold) {
          sl = matched.shortlistThreshold ?? DEFAULT_SHORTLIST_THRESHOLD;
          sf = matched.safeBucketFloor ?? DEFAULT_SAFE_BUCKET_FLOOR;
        }
      }
      setShortlistThreshold(sl);
      setSafeBucketFloor(sf);

      // When Sauce.vc workspace is active (unless explicitly launched from Fund DNA Studio with a custom mandate),
      // keep Sauce.vc mandate defaults governing so the active Sauce Lens banner never contradicts the executed mandate.
      if (isSauceActive && !launchContext?.mandate) {
        setSelectedMandateId('none');
        setCurrency('INR_CR');
        setGeography('India');
        setArchetype('consumer_repeat_cpg');
        setCheckSize(SAUCE_MANDATE.firstChequeCr[1]);
        setEntryPostMoney(60);
        setTargetRevenueScale(SAUCE_MANDATE.revenueBarCr);
        setHorizonYears(SAUCE_MANDATE.horizonYears[1]);
      } else if (chosenMandate) {
        setSelectedMandateId(chosenMandate.id);
        applyMandateToWizard(chosenMandate);
        if (launchContext?.mandate) {
          setMandateHandoffBanner(
            `Loaded from Fund DNA Studio: "${chosenMandate.name}" (v${chosenMandate.version}) · Shortlist >= ${sl}, Safe Bucket >= ${sf}`
          );
        }
      }
    } finally {
      setLoadingMandates(false);
    }
  }, [applyMandateToWizard, isSauceActive]);

  useEffect(() => {
    void loadActiveMandates();
    const onFundDnaUpdated = () => {
      void loadActiveMandates();
    };
    window.addEventListener('thesisradar-fund-dna-updated', onFundDnaUpdated);
    return () => {
      window.removeEventListener('thesisradar-fund-dna-updated', onFundDnaUpdated);
      abortRef.current?.abort();
    };
  }, [loadActiveMandates]);

  // Live elapsed duration ticker during active runs
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      if (runStartedAtRef.current > 0) {
        setRunElapsedMs(Math.max(0, now - runStartedAtRef.current));
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const weightTotal = criteria.reduce((acc, c) => acc + c.weightPct, 0);
  const enteredAssumptionsCount = Object.values(assumptionDraft).filter((v) => v.trim().length > 0).length;

  function buildExplicitAssumptionOverrides(): {
    userAssumptions?: UserModelInputOverrideV4[];
    explicitScenarioAssumptions?: UserModelInputOverrideV4[];
  } {
    const entries: UserModelInputOverrideV4[] = [];
    const fields: Array<{ key: keyof OptionalAssumptionDraft; unitLabel: string }> = [
      { key: 'base_market_retail_value', unitLabel: currency === 'INR_CR' ? 'INR crore' : 'USD million' },
      { key: 'market_cagr_pct', unitLabel: '%' },
      { key: 'net_order_value', unitLabel: currency === 'INR_CR' ? 'INR' : 'USD' },
      { key: 'gross_margin_pct', unitLabel: '%' },
      { key: 'paid_cac', unitLabel: currency === 'INR_CR' ? 'INR' : 'USD' },
      { key: 'orders_per_customer_12m', unitLabel: 'orders/yr' },
    ];
    for (const f of fields) {
      const raw = assumptionDraft[f.key].trim();
      if (!raw) continue;
      const num = Number(raw);
      if (!Number.isFinite(num)) continue;
      entries.push({
        variableName: f.key,
        numericValue: num,
        unit: f.unitLabel,
        currency: currency === 'INR_CR' ? 'INR' : 'USD',
        geography: geography.trim() || 'India',
        source:
          assumptionTag === 'user_provided'
            ? 'Explicit user-provided wizard input'
            : 'Explicit scenario assumption entered in wizard',
        assumptionStatus: assumptionTag,
      });
    }
    if (entries.length === 0) return {};
    return assumptionTag === 'user_provided'
      ? { userAssumptions: entries }
      : { explicitScenarioAssumptions: entries };
  }

  function buildGenerationPayload() {
    const targetUrls = targetUrlsText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);

    const assumptionPayload = buildExplicitAssumptionOverrides();

    const baseMandate =
      selectedMandate ?? (isSauceActive ? buildSauceFundDnaMandate() : undefined);

    // Propagate Step 2 user overrides into effectiveMandate while preserving Sauce/mandate gates & exclusions
    const parsedGeos = geography
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean);
    const effectiveMandate: FundDnaMandateV4 | undefined = baseMandate
      ? {
          ...baseMandate,
          parameters: {
            ...baseMandate.parameters,
            currency: currency === 'INR_CR' ? 'INR' : 'USD',
            unitLabel: currency === 'INR_CR' ? 'cr' : 'M',
            fundSize,
            targetCheckMin: Math.min(baseMandate.parameters.targetCheckMin, checkSize),
            targetCheckMax: Math.max(baseMandate.parameters.targetCheckMax, checkSize),
            fundHorizonYears: horizonYears,
            geographyFocus: parsedGeos.length > 0 ? parsedGeos : baseMandate.parameters.geographyFocus,
          },
          weightedCriteria: criteria.map((c) => ({ ...c })),
        }
      : undefined;

    const effectiveFundName =
      effectiveMandate?.parameters.fundName ||
      (isSauceActive ? SAUCE_MANDATE.firm : 'Active Investment Workspace');
    const effectiveStageFocus =
      effectiveMandate?.parameters.stageFocus.join(' / ') || 'Pre-Seed to Seed';

    return {
      industry: industry.trim(),
      subSector: subSector.trim(),
      geography: geography.trim() || 'India',
      businessModelArchetype: archetype,
      currency,
      researchMode,
      ...assumptionPayload,
      fundDna: effectiveMandate,
      fundDnaMandate: effectiveMandate,
      fundParameters: {
        fundName: effectiveFundName,
        currency,
        checkSize,
        entryPostMoney,
        fundSize,
        targetRevenueScale,
        horizonYears,
        stageFocus: effectiveStageFocus,
        geographyFocus: geography.trim() || 'India',
      },
      rubric: {
        id: effectiveMandate?.rubricId || `rub_wiz_${Date.now().toString(36)}`,
        orgId: 'active',
        name: effectiveMandate ? `${effectiveMandate.name} Rubric` : `${industry.trim()} Custom Rubric`,
        version: effectiveMandate?.version ?? 1,
        description: effectiveMandate?.philosophy || `Custom rubric created for ${industry.trim()}`,
        shortlistThreshold,
        safeBucketFloor,
        fundParameters: {
          fundName: effectiveFundName,
          currency,
          currencySymbol: currency === 'INR_CR' ? '₹' : '$',
          unitLabel: currency === 'INR_CR' ? 'cr' : 'M',
          fxInrPerUsd: 94,
          checkSize,
          entryPostMoney,
          fundSize,
          targetRevenueScale,
          horizonYears,
          stageFocus: effectiveStageFocus,
          geographyFocus: geography.trim() || 'India',
        },
        criteria,
        mandatoryGates: effectiveMandate?.mandatoryGates ?? [],
        softPreferences: effectiveMandate?.softPreferences ?? [],
        exclusions: effectiveMandate?.exclusions ?? [],
        unknownCriteria: [],
        exploratoryHypotheses: effectiveMandate?.exploratoryHypotheses ?? [],
        createdBy: 'workspace-user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      targetUrls,
      seedCompaniesCsv: seedCsvText.trim() || undefined,
      enableLivePublicDiscovery,
      primaryContextNotes: primaryNotes.trim() || undefined,
    };
  }

  async function handlePreviewResearchPlan() {
    if (!industry.trim()) {
      setErrorMsg('Enter an industry name first to preview the Dynamic Research Plan.');
      return;
    }
    setLoadingPlan(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/research/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          industry: industry.trim(),
          subSector: subSector.trim() || undefined,
          geography: geography.trim() || 'India',
          researchMode,
          execute: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.plan) {
        setPlanPreview(data.plan as DynamicResearchPlanV4);
        return;
      }
      const qs = new URLSearchParams({
        industry: industry.trim(),
        geography: geography.trim() || 'India',
        mode: researchMode,
      });
      const getRes = await fetch(`/api/research/plan?${qs.toString()}`, { cache: 'no-store' });
      const getData = await getRes.json();
      if (getRes.ok && getData.previewPlan) {
        setPlanPreview(getData.previewPlan as DynamicResearchPlanV4);
        return;
      }
      throw new Error(data.error || 'Could not preview dynamic research plan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Research plan preview failed.');
    } finally {
      setLoadingPlan(false);
    }
  }

  function applyQuickPick(pick: (typeof SECTOR_QUICK_PICKS)[number]) {
    setIndustry(pick.industry);
    setSubSector(pick.subSector);
    setGeography(pick.geography);
    setArchetype(pick.archetype);
    setCurrency(pick.currency);
    if (!selectedMandate) {
      if (pick.currency === 'USD_M') {
        setCheckSize(2);
        setEntryPostMoney(18);
        setFundSize(100);
        setTargetRevenueScale(100);
      } else {
        setCheckSize(isSauceActive ? SAUCE_MANDATE.firstChequeCr[1] : 5);
        setEntryPostMoney(60);
        setFundSize(300);
        setTargetRevenueScale(isSauceActive ? SAUCE_MANDATE.revenueBarCr : 1000);
      }
    }
  }

  async function handleRunStreamingGeneration(resumeRunIdOverride?: string) {
    if (!resumeRunIdOverride && !industry.trim()) {
      setErrorMsg('Please specify an industry or sector name in Step 1.');
      setStep(1);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const startMs = Date.now();
    runStartedAtRef.current = startMs;
    setRunElapsedMs(0);
    setIsRunning(true);
    setExecutionMode('stream');
    setErrorMsg(null);
    setInterruptedRun(null);
    setFinalTelemetry(null);
    setCompletedThesis(null);
    setLastHeartbeatAt(null);
    setActiveRunId(resumeRunIdOverride ?? null);

    const completedStepIds = new Set<string>(
      resumeRunIdOverride
        ? liveSteps.filter((st) => st.status === 'completed').map((st) => st.stepId)
        : []
    );

    if (resumeRunIdOverride) {
      setLiveSteps((prev) =>
        prev.map((st) =>
          st.status === 'completed'
            ? st
            : { ...st, status: 'pending' as const }
        )
      );
    } else {
      setLiveSteps(createPendingPipelineSteps());
    }

    let latestRunId: string | undefined = resumeRunIdOverride ?? undefined;
    let lastStepIndexReached = 0;
    let lastStepIdReached: string | undefined = INITIAL_PIPELINE_STEPS[0].stepId;
    let lastStepLabelReached = INITIAL_PIPELINE_STEPS[0].label;
    let receivedComplete = false;
    let wasAborted = false;
    let fatalHttpError = false;
    let lastFailureMessage: string | null = null;
    let lastFailureCode: string | undefined;
    const terminalStreamErrorRef: {
      current: {
        message: string;
        code?: string;
        runId?: string;
        stepIdx?: number;
        stepId?: string;
        stepLabel?: string;
      } | null;
    } = { current: null };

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

    const markCalmRecoveryDetail = (detailText: string) => {
      setLiveSteps((prev) => {
        const runningIdx = prev.findIndex((st) => st.status === 'running');
        const targetIdx =
          runningIdx >= 0 ? runningIdx : prev.findIndex((st) => st.status !== 'completed');
        if (targetIdx < 0) return prev;
        return prev.map((st, idx) =>
          idx === targetIdx
            ? {
                ...st,
                status: 'running',
                detail: detailText,
                summary: undefined,
              }
            : st
        );
      });
    };

    const markCalmCheckpointContinuation = () => {
      markCalmRecoveryDetail('Continuing from saved checkpoint...');
    };

    const deliverCompletedThesis = (doc: ThesisDocument, telemetryOverride?: PipelineTelemetryV5 | null) => {
      receivedComplete = true;
      const tel = telemetryOverride ?? doc.v5Telemetry ?? null;
      if (tel) setFinalTelemetry(tel);
      setCompletedThesis(doc);
      setRunElapsedMs(tel?.totalElapsedMs ?? Math.max(0, Date.now() - startMs));
      setLiveSteps((prev) =>
        prev.map((st) =>
          st.status === 'completed'
            ? st
            : {
                ...st,
                status: 'completed',
                durationMs: tel?.stepDurationsMs?.[st.stepId] ?? st.durationMs ?? 0,
              }
        )
      );
      onThesisGenerated(doc);
    };

    const markInterrupted = (
      message: string,
      opts?: { code?: string; runId?: string; stepIdx?: number; stepId?: string; stepLabel?: string }
    ) => {
      const idx = opts?.stepIdx !== undefined && opts.stepIdx >= 0 ? opts.stepIdx : lastStepIndexReached;
      const lbl =
        opts?.stepLabel ||
        INITIAL_PIPELINE_STEPS[idx]?.label ||
        lastStepLabelReached;
      setLiveSteps((prev) =>
        prev.map((s) => (s.status === 'running' ? { ...s, status: 'failed' } : s))
      );
      setInterruptedRun({
        errorMessage: message,
        code: opts?.code,
        runId: opts?.runId ?? latestRunId,
        stepIndexReached: idx,
        stepIdReached: opts?.stepId ?? lastStepIdReached,
        stepLabelReached: lbl,
        completedStepsCount: completedStepIds.size,
        elapsedMs: Math.max(0, Date.now() - startMs),
        recoverable: true,
      });
      setErrorMsg(message);
    };

    try {
      const freshWizardPayload = industry.trim() ? buildGenerationPayload() : null;
      let forceNewRunNextHop = false;
      let usedForceNewRunRetry = false;
      let usedPreStartStreamRetry = false;

      for (let hop = 0; hop <= MAX_AUTO_RESUME_HOPS; hop += 1) {
        if (
          receivedComplete ||
          terminalStreamErrorRef.current ||
          fatalHttpError ||
          wasAborted ||
          controller.signal.aborted
        ) {
          break;
        }

        const isResumeHop =
          Boolean(latestRunId) &&
          (hop > 0 || Boolean(resumeRunIdOverride)) &&
          !forceNewRunNextHop;
        const requestBody = isResumeHop
          ? { resumeRunId: latestRunId! }
          : forceNewRunNextHop && freshWizardPayload
            ? { ...freshWizardPayload, forceNewRun: true }
            : (freshWizardPayload ?? buildGenerationPayload());
        forceNewRunNextHop = false;

        try {
          const res = await fetch('/api/theses/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody),
            signal: controller.signal,
          });

          if (!res.ok) {
            let serverErr = `Stream request failed (HTTP ${res.status}).`;
            let serverCode: string | undefined;
            let serverRunId: string | undefined;
            try {
              const errJson = (await res.json()) as {
                error?: string;
                code?: string;
                runId?: string;
              };
              if (errJson?.error) serverErr = String(errJson.error);
              if (typeof errJson?.code === 'string') serverCode = errJson.code;
              if (typeof errJson?.runId === 'string' && errJson.runId.trim()) {
                serverRunId = errJson.runId.trim();
              }
            } catch {
              // Non-JSON error body
            }
            lastFailureMessage = serverErr;
            lastFailureCode = serverCode || `HTTP_${res.status}`;

            if (res.status === 409 && serverCode === 'JOB_ALREADY_RUNNING') {
              if (serverRunId) {
                latestRunId = serverRunId;
                setActiveRunId(serverRunId);
                if (hop < MAX_AUTO_RESUME_HOPS && !controller.signal.aborted) {
                  markCalmCheckpointContinuation();
                  continue;
                }
                break;
              }
              if (
                !usedForceNewRunRetry &&
                freshWizardPayload &&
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
              latestRunId = undefined;
              setActiveRunId(null);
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
                if (controller.signal.aborted) {
                  wasAborted = true;
                  break;
                }
              }
              markCalmCheckpointContinuation();
              continue;
            }
            if (
              !latestRunId &&
              isTransientGateway &&
              !usedPreStartStreamRetry &&
              freshWizardPayload &&
              hop < MAX_AUTO_RESUME_HOPS &&
              !controller.signal.aborted
            ) {
              usedPreStartStreamRetry = true;
              forceNewRunNextHop = true;
              markCalmRecoveryDetail('Re-establishing research stream...');
              await waitAbortable(600);
              if (controller.signal.aborted) {
                wasAborted = true;
                break;
              }
              continue;
            }
            break;
          }

          if (!res.body) {
            lastFailureMessage =
              'Streaming response body unavailable in this browser; use Fallback Sync Generate.';
            lastFailureCode = 'NO_STREAM_BODY';
            break;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          const processLine = (rawLine: string) => {
            const trimmed = rawLine.trim();
            if (!trimmed) return;
            let ev: Record<string, unknown>;
            try {
              ev = JSON.parse(trimmed) as Record<string, unknown>;
            } catch {
              return;
            }

            if (typeof ev.runId === 'string' && ev.runId) {
              latestRunId = ev.runId;
              setActiveRunId(ev.runId);
            }

            if (ev.type === 'start' && Array.isArray(ev.steps)) {
              const startSteps = ev.steps as Array<{
                stepIndex: number;
                stepId: string;
                label: string;
                detail?: string;
              }>;
              setLiveSteps((prev) =>
                prev.map((st, idx) => {
                  const match = startSteps.find((x) => x.stepId === st.stepId || x.stepIndex === idx);
                  if (!match) return st;
                  if (st.status === 'completed') {
                    return st;
                  }
                  return {
                    ...st,
                    label: match.label,
                    detail: match.detail ?? st.detail,
                  };
                })
              );
              return;
            }

            if (ev.type === 'step_started') {
              const stepIndex = typeof ev.stepIndex === 'number' ? ev.stepIndex : 0;
              const stepId = typeof ev.stepId === 'string' ? ev.stepId : undefined;
              const label =
                typeof ev.label === 'string'
                  ? ev.label
                  : INITIAL_PIPELINE_STEPS[stepIndex]?.label ?? 'Pipeline Step';
              lastStepIndexReached = stepIndex;
              lastStepIdReached = stepId;
              lastStepLabelReached = label;
              const now = Date.now();
              setLiveSteps((prev) =>
                prev.map((st) =>
                  st.stepId === stepId || st.stepIndex === stepIndex
                    ? st.status === 'completed'
                      ? st
                      : {
                          ...st,
                          label,
                          detail: typeof ev.detail === 'string' ? ev.detail : st.detail,
                          status: 'running',
                          startedAtMs: now,
                        }
                    : st
                )
              );
              return;
            }

            if (ev.type === 'step_completed') {
              const stepIndex = typeof ev.stepIndex === 'number' ? ev.stepIndex : 0;
              const stepId = typeof ev.stepId === 'string' ? ev.stepId : undefined;
              const label =
                typeof ev.label === 'string'
                  ? ev.label
                  : INITIAL_PIPELINE_STEPS[stepIndex]?.label ?? 'Pipeline Step';
              const status = ev.status === 'failed' ? 'failed' : 'completed';
              const durationMs = typeof ev.durationMs === 'number' ? ev.durationMs : undefined;
              if (status === 'completed') {
                completedStepIds.add(stepId ?? `idx_${stepIndex}`);
              }
              lastStepIndexReached = stepIndex;
              lastStepIdReached = stepId;
              lastStepLabelReached = label;
              setLiveSteps((prev) =>
                prev.map((st) =>
                  st.stepId === stepId || st.stepIndex === stepIndex
                    ? {
                        ...st,
                        label,
                        status,
                        summary: typeof ev.summary === 'string' ? ev.summary : st.summary,
                        durationMs:
                          durationMs !== undefined
                            ? durationMs
                            : st.startedAtMs
                              ? Math.max(0, Date.now() - st.startedAtMs)
                              : 0,
                        metrics:
                          ev.metrics && typeof ev.metrics === 'object'
                            ? (ev.metrics as Record<string, string | number | boolean | null>)
                            : undefined,
                      }
                    : st
                )
              );
              return;
            }

            if (ev.type === 'heartbeat') {
              setLastHeartbeatAt(
                typeof ev.timestamp === 'string' ? ev.timestamp : new Date().toISOString()
              );
              if (typeof ev.elapsedMs === 'number') {
                setRunElapsedMs(ev.elapsedMs);
              }
              return;
            }

            if (ev.type === 'complete' && ev.thesis) {
              const doc = ev.thesis as ThesisDocument;
              const tel = (ev.v5Telemetry as PipelineTelemetryV5 | undefined) ?? doc.v5Telemetry ?? null;
              deliverCompletedThesis(doc, tel);
              return;
            }

            if (ev.type === 'error') {
              terminalStreamErrorRef.current = {
                message:
                  typeof ev.error === 'string'
                    ? ev.error
                    : 'Streaming research pipeline interrupted.',
                code: typeof ev.code === 'string' ? ev.code : 'STREAM_ERROR',
                runId: typeof ev.runId === 'string' ? ev.runId : latestRunId,
                stepIdx: typeof ev.lastStepIndex === 'number' ? ev.lastStepIndex : undefined,
                stepId: typeof ev.lastStepId === 'string' ? ev.lastStepId : undefined,
                stepLabel: typeof ev.lastStepLabel === 'string' ? ev.lastStepLabel : undefined,
              };
            }
          };

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              processLine(line);
            }
          }
          if (buffer.trim()) {
            processLine(buffer);
          }

          if (receivedComplete || terminalStreamErrorRef.current || controller.signal.aborted) {
            break;
          }

          if (latestRunId && hop < MAX_AUTO_RESUME_HOPS) {
            markCalmCheckpointContinuation();
            continue;
          }
          if (
            !latestRunId &&
            !usedPreStartStreamRetry &&
            freshWizardPayload &&
            hop < MAX_AUTO_RESUME_HOPS
          ) {
            usedPreStartStreamRetry = true;
            forceNewRunNextHop = true;
            markCalmRecoveryDetail('Re-establishing research stream...');
            await waitAbortable(600);
            if (controller.signal.aborted) {
              wasAborted = true;
              break;
            }
            continue;
          }
        } catch (hopErr) {
          if (
            controller.signal.aborted ||
            (hopErr instanceof DOMException && hopErr.name === 'AbortError') ||
            (hopErr as { name?: string })?.name === 'AbortError'
          ) {
            wasAborted = true;
            break;
          }
          lastFailureMessage =
            hopErr instanceof Error
              ? `Stream interrupted: ${hopErr.message}`
              : 'Network interruption during streaming thesis run.';
          lastFailureCode = 'NETWORK_INTERRUPTED';
          if (latestRunId && hop < MAX_AUTO_RESUME_HOPS && !controller.signal.aborted) {
            await waitAbortable(600);
            if (controller.signal.aborted) {
              wasAborted = true;
              break;
            }
            markCalmCheckpointContinuation();
            continue;
          }
          if (
            !latestRunId &&
            !usedPreStartStreamRetry &&
            freshWizardPayload &&
            hop < MAX_AUTO_RESUME_HOPS &&
            !controller.signal.aborted
          ) {
            usedPreStartStreamRetry = true;
            forceNewRunNextHop = true;
            markCalmRecoveryDetail('Re-establishing research stream...');
            await waitAbortable(600);
            if (controller.signal.aborted) {
              wasAborted = true;
              break;
            }
            continue;
          }
          break;
        }
      }

      // One automatic silent sync rescue if stream hops exhausted without completion
      if (
        !receivedComplete &&
        !terminalStreamErrorRef.current &&
        !fatalHttpError &&
        !wasAborted &&
        !controller.signal.aborted &&
        (latestRunId || Boolean(freshWizardPayload))
      ) {
        if (latestRunId) {
          markCalmCheckpointContinuation();
        } else {
          markCalmRecoveryDetail('Completing research pipeline...');
        }
        try {
          const rescueBody = latestRunId
            ? { resumeRunId: latestRunId }
            : { action: 'generate' as const, ...freshWizardPayload! };
          const rescueRes = await fetch('/api/theses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rescueBody),
            signal: controller.signal,
          });
          if (rescueRes.ok) {
            const rescueData = (await rescueRes.json()) as {
              thesis?: ThesisDocument;
              runId?: string;
            };
            if (rescueData?.runId) {
              latestRunId = rescueData.runId;
              setActiveRunId(rescueData.runId);
            }
            if (rescueData?.thesis) {
              deliverCompletedThesis(rescueData.thesis);
            }
          } else {
            if (rescueRes.status === 404 && latestRunId) {
              latestRunId = undefined;
              setActiveRunId(null);
            }
            try {
              const errJson = (await rescueRes.json()) as { error?: string };
              if (errJson?.error) lastFailureMessage = String(errJson.error);
            } catch {
              // Non-JSON error body
            }
          }
        } catch (rescueErr) {
          if (
            controller.signal.aborted ||
            (rescueErr instanceof DOMException && rescueErr.name === 'AbortError') ||
            (rescueErr as { name?: string })?.name === 'AbortError'
          ) {
            wasAborted = true;
          } else if (rescueErr instanceof Error) {
            lastFailureMessage = `Stream interrupted: ${rescueErr.message}`;
          }
        }
      }

      if (!receivedComplete) {
        const finalStreamErr = terminalStreamErrorRef.current;
        if (wasAborted || controller.signal.aborted) {
          markInterrupted('Research stream was cancelled mid-run. All inputs are preserved.', {
            code: 'STREAM_ABORTED',
          });
        } else if (finalStreamErr) {
          markInterrupted(finalStreamErr.message, {
            code: finalStreamErr.code,
            runId: finalStreamErr.runId,
            stepIdx: finalStreamErr.stepIdx,
            stepId: finalStreamErr.stepId,
            stepLabel: finalStreamErr.stepLabel,
          });
        } else {
          markInterrupted(
            lastFailureMessage ||
              'Research stream disconnected before final synthesis completed. Completed stages are preserved — retry the stream to resume from checkpoint or run Fallback Sync Generate.',
            { code: lastFailureCode ?? 'STREAM_DISCONNECTED_EARLY' }
          );
        }
      }
    } finally {
      setIsRunning(false);
      setExecutionMode(null);
      abortRef.current = null;
    }
  }

  async function handleRunSyncGeneration(resumeRunIdOverride?: string) {
    const effectiveResumeRunId =
      resumeRunIdOverride ?? interruptedRun?.runId ?? activeRunId ?? undefined;
    if (!effectiveResumeRunId && !industry.trim()) {
      setErrorMsg('Please specify an industry or sector name in Step 1.');
      setStep(1);
      return;
    }
    const startMs = Date.now();
    runStartedAtRef.current = startMs;
    setRunElapsedMs(0);
    setIsRunning(true);
    setExecutionMode('sync');
    setErrorMsg(null);
    setInterruptedRun(null);
    setCompletedThesis(null);
    if (effectiveResumeRunId) {
      setActiveRunId(effectiveResumeRunId);
      setLiveSteps((prev) =>
        prev.map((st) =>
          st.status === 'completed'
            ? st
            : { ...st, status: 'pending' as const }
        )
      );
    } else {
      setLiveSteps(createPendingPipelineSteps());
    }
    try {
      const requestBody = effectiveResumeRunId
        ? { resumeRunId: effectiveResumeRunId }
        : {
            action: 'generate',
            ...buildGenerationPayload(),
          };
      const res = await fetch('/api/theses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await res.json();
      if (!res.ok || !data.thesis) {
        if (res.status === 404 && effectiveResumeRunId) {
          setActiveRunId(null);
        }
        throw new Error(data.error || 'Fallback synchronous thesis generation failed.');
      }
      const doc = data.thesis as ThesisDocument;
      if (doc.v5Telemetry) setFinalTelemetry(doc.v5Telemetry);
      setCompletedThesis(doc);
      setRunElapsedMs(doc.v5Telemetry?.totalElapsedMs ?? Math.max(0, Date.now() - startMs));
      setLiveSteps((prev) =>
        prev.map((st) => ({
          ...st,
          status: 'completed',
          durationMs: doc.v5Telemetry?.stepDurationsMs?.[st.stepId] ?? st.durationMs,
        }))
      );
      onThesisGenerated(doc);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fallback sync generation error.';
      setErrorMsg(msg);
      setInterruptedRun({
        errorMessage: msg,
        code: 'SYNC_FALLBACK_ERROR',
        runId: effectiveResumeRunId ?? activeRunId ?? undefined,
        stepIndexReached: 0,
        stepLabelReached: 'Synchronous Generation Fallback',
        completedStepsCount: liveSteps.filter((st) => st.status === 'completed').length,
        elapsedMs: Math.max(0, Date.now() - startMs),
        recoverable: true,
      });
    } finally {
      setIsRunning(false);
      setExecutionMode(null);
    }
  }

  const sym = currency === 'INR_CR' ? '₹' : '$';
  const unit = currency === 'INR_CR' ? 'cr' : 'M';
  const hasRunActivity =
    isRunning ||
    Boolean(interruptedRun) ||
    Boolean(completedThesis) ||
    liveSteps.some((s) => s.status !== 'pending');

  return (
    <div ref={wizardRootRef} className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      <div
        data-motion-wizard
        className="flex flex-wrap items-end justify-between gap-3"
      >
        <div>
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#71717A] font-medium">
            Structured Investment Thesis Workflow · 5 Steps
          </span>
          <h1 className="font-serif text-[26px] sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.18] text-[#111318] mt-1">
            Create New Investment Thesis
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-xs font-medium text-[#3F3F46] hover:text-[#111318] transition interactive-press"
        >
          Back to Overview
        </button>
      </div>

      {isSauceActive && (
        <div
          data-motion-wizard
          className="rounded-xl bg-[#240B26] text-white px-4 py-3 border border-[#3B153E] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <SauceBrandMark tone="light" height={16} />
            <span className="hidden sm:inline-block h-3.5 w-px bg-white/20" aria-hidden="true" />
            <span className="text-xs text-white/90 tabular-nums">
              Mandate pre-calibrated: India Consumer Brands · ₹{SAUCE_MANDATE.firstChequeCr[0]}–{SAUCE_MANDATE.firstChequeCr[1]} cr cheque · &lt;₹{SAUCE_MANDATE.valuationCapCr} cr cap · ₹{SAUCE_MANDATE.revenueBarCr} cr revenue bar · &gt;{SAUCE_MANDATE.brandGrossMarginMin}% GM
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-[#F97316]">
            Sauce Lens Active
          </span>
        </div>
      )}

      {/* Active Fund DNA Mandate Governance Badge & Inline Mandate Switcher */}
      <section
        data-motion-wizard
        className="espresso-card rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider font-semibold text-[#111318]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                Governing Fund Mandate
              </span>
              {selectedMandate ? (
                <>
                  <span className="px-2 py-0.5 rounded-full bg-[#0F766E]/10 border border-[#0F766E]/30 font-mono text-[10px] font-semibold text-[#0F766E] tabular-nums">
                    {selectedMandate.name} · v{selectedMandate.version}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[10px] tabular-nums text-[#52525B]">
                    Shortlist &ge; {shortlistThreshold} · Safe Bucket &ge; {safeBucketFloor}
                  </span>
                </>
              ) : isSauceActive ? (
                <span className="px-2 py-0.5 rounded-full bg-[#240B26]/10 border border-[#240B26]/25 font-mono text-[10px] font-semibold text-[#240B26]">
                  Sauce.vc Mandate Defaults Applied
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E7E5E0] font-mono text-[10px] text-[#52525B]">
                  {loadingMandates ? 'Loading Fund DNA...' : 'Wizard Parameters (Editable Below)'}
                </span>
              )}
            </div>
            {selectedMandate ? (
              <div className="font-mono text-[11px] text-[#52525B] tabular-nums">
                {selectedMandate.parameters.fundName} · {selectedMandate.parameters.currency}{' '}
                {selectedMandate.parameters.fundSize}
                {selectedMandate.parameters.unitLabel} · Cheque {selectedMandate.parameters.targetCheckMin}–
                {selectedMandate.parameters.targetCheckMax}
                {selectedMandate.parameters.unitLabel} · Entry Cap &le;{' '}
                {selectedMandate.parameters.entryValuationCap}
                {selectedMandate.parameters.unitLabel} · GM Floor &ge;{' '}
                {selectedMandate.parameters.grossMarginFloorPct}% ·{' '}
                {selectedMandate.exclusions.length} exclusion(s)
              </div>
            ) : (
              <div className="text-[11.5px] text-[#71717A]">
                Thesis mandate alignment and scoring thresholds will use the fund math and rubric weights configured below.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <label htmlFor="wizard-mandate-switcher" className="sr-only">
              Switch governing Fund DNA mandate
            </label>
            <select
              id="wizard-mandate-switcher"
              disabled={isRunning || loadingMandates}
              value={selectedMandateId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedMandateId(nextId);
                setMandateHandoffBanner(null);
                if (nextId !== 'none') {
                  const found = availableMandates.find((m) => m.id === nextId);
                  if (found) applyMandateToWizard(found);
                }
              }}
              className="w-full sm:w-auto sm:max-w-[260px] px-3 py-2 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs font-medium text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
            >
              <option value="none">Custom Wizard Parameters Only</option>
              {availableMandates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (v{m.version} · {m.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {mandateHandoffBanner && (
          <div className="rounded-lg bg-[#1D4ED8]/[0.06] border border-[#1D4ED8]/25 px-3 py-1.5 text-[11px] text-[#1D4ED8] font-medium">
            {mandateHandoffBanner}
          </div>
        )}
      </section>

      {/* 5-Step Wizard Header Pills (Horizontal touch scroll at 390px, 5-col grid sm+) */}
      <nav
        data-motion-wizard
        aria-label="Thesis wizard steps"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0"
      >
        {[
          { n: 1, num: '01', name: 'Industry' },
          { n: 2, num: '02', name: 'Fund Math' },
          { n: 3, num: '03', name: 'Rubric' },
          { n: 4, num: '04', name: 'Sources' },
          { n: 5, num: '05', name: 'Execute' },
        ].map((item) => {
          const isCurrent = step === item.n;
          const isComplete = step > item.n;
          return (
            <button
              key={item.n}
              type="button"
              disabled={isRunning}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => setStep(item.n)}
              className={`shrink-0 min-w-[116px] sm:min-w-0 px-3 py-2.5 rounded-xl border text-xs text-left transition interactive-press flex items-center justify-between gap-2 ${
                isCurrent
                  ? isSauceActive
                    ? 'bg-[#240B26] text-white border-[#240B26] font-semibold shadow-sm'
                    : 'bg-[#111318] text-white border-[#111318] font-semibold shadow-sm'
                  : isComplete
                    ? 'bg-[#0F766E]/[0.07] text-[#0F766E] border-[#0F766E]/30 hover:bg-[#0F766E]/[0.11] font-medium'
                    : 'bg-white text-[#52525B] border-[#E7E5E0] hover:border-[#D6D3CC] hover:text-[#111318] font-medium'
              }`}
            >
              <span className="truncate">
                <span
                  className={`font-mono text-[10px] mr-1.5 tabular-nums ${
                    isCurrent
                      ? 'text-white/75'
                      : isComplete
                        ? 'text-[#0F766E]'
                        : 'text-[#A1A1AA]'
                  }`}
                >
                  {item.n}.
                </span>
                {item.name}
              </span>
              {isComplete && <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E] shrink-0" />}
            </button>
          );
        })}
      </nav>

      <div
        data-motion-wizard
        className="espresso-card rounded-2xl p-5 sm:p-6 space-y-5"
      >
        {step === 1 && (
          <div key="wizard-step-1" className="space-y-4 sm:space-y-5 tab-content-enter">
            <div className="space-y-1">
              <h2 className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] text-[#111318]">
                Step 1: Define Target Industry &amp; Business Model Archetype
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed max-w-[68ch]">
                Every industry generates its own tailored taxonomy, regulatory audit, unit economics waterfall, sector gate framework, Mandate Alignment score, and 7-Point Devil&apos;s Advocate review.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {SECTOR_QUICK_PICKS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyQuickPick(p)}
                  className="px-3 py-1.5 rounded-full bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs text-[#27272A] font-medium transition interactive-press"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                  Industry / Sector *
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g., Pet Nutrition, Healthy Snacks, Vertical Fintech..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                  Geography Focus
                </label>
                <input
                  type="text"
                  value={geography}
                  onChange={(e) => setGeography(e.target.value)}
                  placeholder="e.g., India, US & India, Europe..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                  Sub-Sector / Wedge Description
                </label>
                <input
                  type="text"
                  value={subSector}
                  onChange={(e) => setSubSector(e.target.value)}
                  placeholder="e.g., Clean-label consumable refills, regulated EHR workflows..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                  Business Model Archetype
                </label>
                <select
                  value={archetype}
                  onChange={(e) => setArchetype(e.target.value as BusinessModelArchetype)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                >
                  <option value="consumer_repeat_cpg">Consumer Brand / Repeat CPG</option>
                  <option value="b2b_saas">B2B SaaS / Vertical Software</option>
                  <option value="marketplace">Marketplace / Logistics Network</option>
                  <option value="fintech_infra">Fintech / Financial Infrastructure</option>
                  <option value="healthcare_bio">Healthcare / Clinical / Bio</option>
                  <option value="deep_tech_hardware">Deep Tech / Hardware + Recurring</option>
                  <option value="general_venture">General Venture</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#EEECE6]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#0F766E] font-semibold">
                Research Execution Mode (Controls Real Loop Depth, Counter-Evidence &amp; Monte Carlo Budget)
              </div>
              <div
                ref={depthCardsRef}
                role="group"
                aria-label="Research depth mode"
                className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4"
              >
                {RESEARCH_MODES.map((m) => {
                  const active = researchMode === m.mode;
                  return (
                    <button
                      key={m.mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setResearchMode(m.mode);
                        setPlanPreview(null);
                      }}
                      className={`p-4 rounded-xl border text-left transition-all duration-200 interactive-press space-y-2 ${
                        active
                          ? 'bg-white border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20 shadow-[0_10px_24px_-14px_rgba(29,78,216,0.28)] -translate-y-[1px]'
                          : 'bg-[#FAF9F6] border-[#E7E5E0] hover:bg-white hover:border-[#D6D3CC] hover:shadow-[0_6px_18px_-12px_rgba(17,19,24,0.12)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-[#111318]">
                          {m.label}
                        </span>
                        {active ? (
                          <CheckCircle2 className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                        ) : (
                          <span className="h-3.5 w-3.5 rounded-full border border-[#D6D3CC] shrink-0" />
                        )}
                      </div>
                      <div className="inline-block px-2 py-0.5 rounded-md bg-[#B45309]/[0.07] border border-[#B45309]/20 font-mono text-[10px] text-[#B45309] tabular-nums">
                        {m.badge}
                      </div>
                      <p className="text-[11.5px] text-[#52525B] leading-relaxed">{m.details}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div key="wizard-step-2" className="space-y-4 sm:space-y-5 tab-content-enter">
            <h2 className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] text-[#111318]">
              Step 2: Fund Economics &amp; Optional Explicit Model Assumptions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Reporting Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                >
                  <option value="INR_CR">INR Crore (₹ cr)</option>
                  <option value="USD_M">USD Millions ($M)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Initial Cheque ({sym} {unit})</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={checkSize}
                  onChange={(e) => setCheckSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm font-mono tabular-nums text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Entry Post-Money ({sym} {unit})</label>
                <input
                  type="number"
                  min={1}
                  value={entryPostMoney}
                  onChange={(e) => setEntryPostMoney(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm font-mono tabular-nums text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Fund Size ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={fundSize}
                  onChange={(e) => setFundSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm font-mono tabular-nums text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Breakout Scale Target ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={targetRevenueScale}
                  onChange={(e) => setTargetRevenueScale(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm font-mono tabular-nums text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">Model Horizon (Years)</label>
                <input
                  type="number"
                  min={6}
                  max={10}
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-sm font-mono tabular-nums text-[#111318] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
                />
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-semibold text-[#111318] flex items-center gap-1.5 tabular-nums">
                    <Sliders className="h-3.5 w-3.5 text-[#B45309]" />
                    Optional Explicit Model Assumptions ({enteredAssumptionsCount} entered)
                  </div>
                  <p className="text-[11px] text-[#71717A] mt-0.5 leading-relaxed">
                    Leave blank unless entering verified figures or explicit scenarios. Blank fields stay honestly marked <code className="font-mono text-[#B91C1C]">unknown</code> until researched — never fabricated.
                  </p>
                </div>
                <select
                  value={assumptionTag}
                  onChange={(e) => setAssumptionTag(e.target.value as 'user_provided' | 'explicit_scenario_assumption')}
                  className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg bg-white border border-[#E7E5E0] font-mono text-[10px] text-[#B45309] focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="user_provided">Tag: User-Provided Assumption (UPA)</option>
                  <option value="explicit_scenario_assumption">Tag: Explicit Scenario Assumption (HYP)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs font-mono">
                {(
                  [
                    { key: 'base_market_retail_value', label: `Base TAM (${sym}${unit})` },
                    { key: 'market_cagr_pct', label: 'Base CAGR (%)' },
                    { key: 'net_order_value', label: `Net AOV / ACV (${sym})` },
                    { key: 'gross_margin_pct', label: 'Gross Margin (%)' },
                    { key: 'paid_cac', label: `Paid CAC (${sym})` },
                    { key: 'orders_per_customer_12m', label: '12m Repeat Orders' },
                  ] as Array<{ key: keyof OptionalAssumptionDraft; label: string }>
                ).map((f) => (
                  <label key={f.key} className="space-y-1">
                    <span className="block text-[10px] text-[#71717A]">{f.label}</span>
                    <input
                      type="number"
                      step="any"
                      value={assumptionDraft[f.key]}
                      onChange={(e) => setAssumptionDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder="Blank (unknown)"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#E7E5E0] tabular-nums text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div key="wizard-step-3" className="space-y-4 sm:space-y-5 tab-content-enter">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] text-[#111318] flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                Step 3: 7-Criterion Scoring Rubric Weights
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold tabular-nums ${
                  Math.abs(weightTotal - 100) < 0.5
                    ? 'bg-[#0F766E]/10 text-[#0F766E]'
                    : 'bg-[#B45309]/10 text-[#B45309]'
                }`}
              >
                Sum: {weightTotal}% (auto-normalizes to 100%)
              </span>
            </div>
            <div className="space-y-2.5">
              {criteria.map((c, idx) => (
                <div
                  key={c.key}
                  className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111318]">
                      <span className="font-mono text-[#1D4ED8] mr-1.5">{c.key}</span>
                      {c.label}
                    </div>
                    <div className="text-[11px] text-[#71717A] mt-0.5 leading-relaxed">{c.description}</div>
                  </div>
                  <div className="flex items-center gap-3 w-full sm:w-auto shrink-0">
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={5}
                      value={c.weightPct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCriteria((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, weightPct: val } : item))
                        );
                      }}
                      className="flex-1 sm:flex-none sm:w-32 cobalt-slider"
                    />
                    <span className="w-10 text-right font-mono text-xs font-bold tabular-nums text-[#111318]">
                      {c.weightPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div key="wizard-step-4" className="space-y-4 sm:space-y-5 tab-content-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] text-[#111318] flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#0F766E] shrink-0" />
                Step 4: Live Dynamic Research Plan Preview &amp; Sources
              </h2>
              <button
                type="button"
                disabled={loadingPlan || !industry.trim()}
                onClick={() => void handlePreviewResearchPlan()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-semibold text-xs disabled:opacity-50 transition interactive-press"
              >
                {loadingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5" />}
                Preview Dynamic Plan (/api/research/plan)
              </button>
            </div>

            {planPreview && (
              <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#0F766E]/35 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#111318]">
                    Vertical: <span className="text-[#0F766E]">{planPreview.vertical.replace(/_/g, ' ')}</span> · Mode:{' '}
                    <span className="text-[#B45309]">{planPreview.modeBudget.label}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#0F766E] tabular-nums">
                    {planPreview.modeBudget.maxIterations} iters · {planPreview.modeBudget.maxQueries} queries · 0 hardcoded facts
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#71717A] mb-1">
                      Primary Source Categories ({planPreview.sourcePlan.primaryCategories.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {planPreview.sourcePlan.primaryCategories.map((c) => (
                        <span key={c} className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 border border-[#0F766E]/25 font-mono text-[9.5px] text-[#0F766E]">
                          {c.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#B91C1C] mb-1">
                      Excluded Sources ({planPreview.sourcePlan.excludedCategories.length})
                    </div>
                    {planPreview.sourcePlan.excludedCategories.slice(0, 3).map((ex) => (
                      <div key={ex.category} className="text-[11px] text-[#52525B]">
                        <span className="font-mono text-[#B91C1C]">{ex.category}:</span> {ex.reason}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] text-[#52525B]">
                  <strong className="text-[#B45309]">Regulatory Frame:</strong> {planPreview.regulatoryMap.title} ({planPreview.regulatoryMap.governingBodies.join(', ')})
                </div>
              </div>
            )}

            <label className="flex items-start sm:items-center gap-3 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={enableLivePublicDiscovery}
                onChange={(e) => setEnableLivePublicDiscovery(e.target.checked)}
                className="accent-[#1D4ED8] h-4 w-4 mt-0.5 sm:mt-0 shrink-0"
              />
              <div>
                <div className="text-xs font-semibold text-[#111318]">
                  Enable Live Vertical-Aware Source Harvesting
                </div>
                <div className="text-[11px] text-[#71717A] mt-0.5 leading-relaxed">
                  Executes SSRF-guarded live fetches across industry-appropriate registries (OpenAlex, CrossRef, SEC EDGAR, RSS, Tavily/Exa when configured; GitHub/HN strictly restricted to tech verticals).
                </div>
              </div>
            </label>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                Optional Target Public URLs (one per line)
              </label>
              <textarea
                rows={2}
                value={targetUrlsText}
                onChange={(e) => setTargetUrlsText(e.target.value)}
                placeholder="https://example-company.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs font-mono text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                Optional Seed Startup CSV (companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote)
              </label>
              <textarea
                rows={3}
                value={seedCsvText}
                onChange={(e) => setSeedCsvText(e.target.value)}
                placeholder={'companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs font-mono text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-[#71717A] mb-1.5">
                Optional Analyst Hypothesis / Primary Context Notes
              </label>
              <textarea
                rows={2}
                value={primaryNotes}
                onChange={(e) => setPrimaryNotes(e.target.value)}
                placeholder="Paste any partner hypotheses, survey targets, or diligence context..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#D6D3CC] text-xs text-[#111318] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 transition"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div key="wizard-step-5" className="space-y-4 sm:space-y-5 tab-content-enter">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-[20px] sm:text-[22px] font-medium tracking-[-0.015em] text-[#111318] flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                Step 5: Execute Live Streaming 7-Agent Thesis Pipeline
              </h2>
              {(isRunning || runElapsedMs > 0) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[11px] tabular-nums text-[#111318]">
                  <Clock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Elapsed: {formatDurationMs(runElapsedMs)}
                  {lastHeartbeatAt && isRunning && (
                    <span className="text-[#0F766E] ml-1">· keepalive ok</span>
                  )}
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 font-mono text-xs tabular-nums">
              <div className="min-w-0">
                <div className="text-[10px] text-[#71717A] uppercase">Industry</div>
                <div className="text-[#111318] font-semibold mt-0.5 truncate">{industry || 'Not set'}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-[#71717A] uppercase">Research Mode</div>
                <div className="text-[#1D4ED8] font-semibold mt-0.5 truncate">
                  {RESEARCH_MODES.find((m) => m.mode === researchMode)?.label}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-[#71717A] uppercase">Fund Mandate</div>
                <div className="text-[#0F766E] font-semibold mt-0.5 truncate">
                  {selectedMandate ? selectedMandate.name : 'Custom Wizard'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-[#71717A] uppercase">Cheque / Entry</div>
                <div className="text-[#111318] font-semibold mt-0.5">
                  {sym}{checkSize}{unit} @ {sym}{entryPostMoney}{unit}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-[#71717A] uppercase">Explicit Inputs</div>
                <div className="text-[#B45309] font-semibold mt-0.5">
                  {enteredAssumptionsCount === 0 ? 'None (0 fabricated)' : `${enteredAssumptionsCount} tagged`}
                </div>
              </div>
            </div>

            {/* Live Authoritative 7-Stage Research Progress (Shared ResearchProgressStage once active; calm static queue before launch) */}
            {hasRunActivity ? (
              <ResearchProgressStage
                queryLabel={industry.trim() || 'Sector Thesis'}
                steps={liveSteps}
                isStreaming={isRunning}
                elapsedMs={runElapsedMs}
                runId={activeRunId}
                errorMessage={interruptedRun?.errorMessage ?? errorMsg}
                completedTitle={completedThesis?.title ?? null}
                onOpenCompleted={
                  completedThesis ? () => onThesisGenerated(completedThesis) : undefined
                }
                onCancel={
                  isRunning && executionMode === 'stream'
                    ? () => abortRef.current?.abort()
                    : undefined
                }
                onRetry={() =>
                  void handleRunStreamingGeneration(interruptedRun?.runId || activeRunId || undefined)
                }
                onDismiss={
                  !isRunning && !completedThesis && Boolean(interruptedRun)
                    ? () => {
                        setInterruptedRun(null);
                        setErrorMsg(null);
                        setActiveRunId(null);
                        setLiveSteps(createPendingPipelineSteps());
                        setRunElapsedMs(0);
                      }
                    : undefined
                }
              />
            ) : (
              <div className="rounded-2xl bg-white border border-[#E7E5E0] divide-y divide-[#EEECE6] overflow-hidden">
                {liveSteps.map((st) => (
                  <div
                    key={st.stepId}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#FAF9F6] transition-colors"
                  >
                    <span className="text-[#111318] font-medium flex items-center gap-2.5">
                      <span className="h-3.5 w-3.5 rounded-full border border-[#D6D3CC] bg-[#FAF9F6] inline-block shrink-0" />
                      <span>{st.label}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A] hidden sm:inline">
                      {st.handlerKey}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Final V5 Pipeline Telemetry Summary */}
            {finalTelemetry && (
              <div className="rounded-xl bg-[#0F766E]/[0.05] border border-[#0F766E]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#111318]">
                <span className="text-[#0F766E] font-semibold">
                  Pipeline Complete · {formatDurationMs(finalTelemetry.totalElapsedMs)}
                </span>
                <span>
                  Mode: {finalTelemetry.gatewayMode} · Cache Hits: {finalTelemetry.cacheHits} · Est. Cost: $
                  {finalTelemetry.estimatedCostUsd.toFixed(4)}
                </span>
              </div>
            )}

            {/* Interrupted-Run Recovery Actions (preserves synchronous fallback & inputs without duplicating stage error alert) */}
            {interruptedRun && !isRunning && (
              <div className="rounded-xl border border-[#B91C1C]/35 bg-[#B91C1C]/[0.04] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#B91C1C] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Interrupted-Run Recovery · All Wizard Inputs Preserved
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">
                      Stopped at Step {interruptedRun.stepIndexReached + 1} of 7 — {interruptedRun.stepLabelReached}
                    </div>
                  </div>
                  <div className="font-mono text-[10px] tabular-nums text-[#71717A]">
                    {interruptedRun.completedStepsCount}/7 completed · {formatDurationMs(interruptedRun.elapsedMs)}
                    {interruptedRun.runId ? ` · ${interruptedRun.runId}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void handleRunStreamingGeneration(
                        interruptedRun?.runId || activeRunId || undefined
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs disabled:opacity-50 transition interactive-press"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Stream
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void handleRunSyncGeneration(
                        interruptedRun?.runId || activeRunId || undefined
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-[#111318] font-semibold text-xs disabled:opacity-50 transition interactive-press"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#0F766E]" />
                    Fallback Sync Generate
                  </button>
                  {(interruptedRun?.runId || activeRunId) && (
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void handleRunStreamingGeneration(undefined)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[#52525B] hover:text-[#111318] hover:bg-white/70 font-medium text-xs disabled:opacity-50 transition"
                    >
                      Restart Fresh
                    </button>
                  )}
                </div>
              </div>
            )}

            {errorMsg && !interruptedRun && !hasRunActivity && (
              <div className="p-3 rounded-xl bg-[#B91C1C]/10 border border-[#B91C1C]/35 text-xs text-[#111318]">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void handleRunStreamingGeneration()}
                className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl disabled:opacity-60 text-white font-semibold text-sm transition interactive-press shadow-sm ${
                  isSauceActive ? 'bg-[#240B26] hover:bg-[#311034]' : 'bg-[#111318] hover:bg-[#27272A]'
                }`}
              >
                {isRunning && executionMode === 'stream' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Streaming 7-Agent Research Pipeline ({formatDurationMs(runElapsedMs)})...
                  </>
                ) : isRunning && executionMode === 'sync' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Fallback Synchronous Thesis Generation...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Launch Live Streaming 25-Section Thesis Run
                  </>
                )}
              </button>
              {isRunning && executionMode === 'stream' && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="px-4 py-3.5 rounded-xl bg-[#FAF9F6] hover:bg-[#FEF2F2] border border-[#E7E5E0] text-xs font-semibold text-[#B91C1C] transition interactive-press"
                >
                  Cancel Run
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer Stepper Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-[#EEECE6]">
          <button
            type="button"
            disabled={step === 1 || isRunning}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E7E5E0] disabled:opacity-40 text-xs font-medium text-[#111318] transition interactive-press"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          {step < 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white font-semibold text-xs transition interactive-press ${
                isSauceActive ? 'bg-[#240B26] hover:bg-[#311034]' : 'bg-[#111318] hover:bg-[#27272A]'
              }`}
            >
              Next Step
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
