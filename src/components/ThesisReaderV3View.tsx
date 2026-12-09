'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isReducedMotionPreferred,
  useAnimeStaggerReveal,
  useAnimeTabIndicator,
} from '@/lib/motion/animeMotion';
import {
  ActionableResearchQualityPanel,
  InvestmentDecisionWorkflowBar,
  ThesisSearchAndStickyNavBar,
} from './ThesisWorkspaceEnhancements';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FileUp,
  Flame,
  FlaskConical,
  GitCompare,
  HelpCircle,
  Layers,
  LayoutGrid,
  Loader2,
  MessageSquare,
  PanelRight,
  Presentation,
  Radar,
  Radio,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
  Target,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EpistemicClassV4,
  EvidenceGraphEdge,
  EvidenceGraphNode,
  RevisionProposal,
} from '@/lib/platform/evidenceGraph';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import {
  classifySourceFreshness,
  evaluateResearchQualityGateV5,
} from '@/lib/radar/researchQualityGateV5';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
  scoreCompanyWithRubric,
} from '@/lib/radar/financialLab';
import { buildAnalystIcPrepPack } from '@/lib/radar/icPrepGenerator';
import {
  EVIDENCE_TAG_LABELS,
  type EvidenceTag,
  type PrimaryResearchEntry,
  type RubricCriterion,
  type ThesisDocument,
  type VentureOutcomeInput,
} from '@/lib/radar/v3Types';
import type {
  InformationValuePlanV4,
  InvestabilityVerdictV4,
  ThesisAssassinationReportV4,
  ThesisEvolutionEventV4,
} from '@/lib/radar/v4Types';
import { MarketMapV5 } from './MarketMapV5';
import { ThesisRefineDrawer } from './ThesisRefineDrawer';
import {
  DevilsAdvocateScorecard,
  DISPOSITION_META,
  EPISTEMIC_V5_META,
  EpistemicDistributionStrip,
  MandateAlignmentRadarBar,
  MarketSizingBridgeChart,
  matchCompanyV4Score,
  MoicSensitivityHeatmap,
  OpportunityConfidenceQuadrantChart,
  resolveCompanyDisposition,
  ScreeningFunnelVisualizer,
  ValueChainMarginMap,
} from './ThesisVisualizationsV5';

import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';

interface ThesisReaderV3ViewProps {
  thesis: ThesisDocument;
  onBack: () => void;
  backLabel?: string;
  onOpenTracker?: (thesisId: string) => void;
  onThesisUpdated: (updated: ThesisDocument) => void;
  onCloneReference: () => void;
  isCloningRef: boolean;
  initialTab?: string | null;
  onTabChange?: (tab: string) => void;
  onOpenCrossModule?: (
    target: 'commercial-signals' | 'deal-intelligence' | 'financial-modelling' | 'ic-pack',
    ctx: CrossModuleLaunchContext
  ) => void;
}

type ReadingMode = 'partner_brief' | 'full_thesis' | 'analyst_workspace';

type ReaderTab =
  | 'executive'
  | 'financials'
  | 'companies'
  | 'assassination'
  | 'voi'
  | 'redteam'
  | 'evidence'
  | 'versions'
  | 'icprep'
  | 'handoff';

const EPISTEMIC_V4_BADGES: Record<
  EpistemicClassV4,
  { tier: number; code: string; label: string; style: string }
> = {
  independently_verified_fact: { tier: 1, code: 'IVF', label: 'Independently Verified Fact', style: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]' },
  primary_source_statement: { tier: 2, code: 'PSS', label: 'Primary-Source Statement', style: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]' },
  company_reported_information: { tier: 3, code: 'CRI', label: 'Company-Reported', style: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]' },
  founder_reported_information: { tier: 4, code: 'FRI', label: 'Founder-Reported', style: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]' },
  secondary_estimate: { tier: 5, code: 'SEC', label: 'Secondary Estimate', style: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]' },
  analytical_inference: { tier: 6, code: 'INF', label: 'Analytical Inference', style: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]' },
  user_provided_assumption: { tier: 7, code: 'UPA', label: 'User-Provided Assumption', style: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]' },
  hypothetical_scenario: { tier: 8, code: 'HYP', label: 'Hypothetical Scenario', style: 'bg-[#F4F1EA] text-[#66625A] border-[#E6E1D6]' },
  unknown_information: { tier: 9, code: 'UNK', label: 'Unknown Information', style: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]' },
};

const VERDICT_BADGE_STYLE: Record<InvestabilityVerdictV4, { label: string; cls: string }> = {
  investable_high_conviction: { label: 'INVESTABLE · HIGH CONVICTION', cls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]' },
  investable_conditional: { label: 'INVESTABLE · CONDITIONAL', cls: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]' },
  monitor_only: { label: 'MONITOR ONLY', cls: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]' },
  not_investable: { label: 'NOT INVESTABLE (DO NOT INVEST)', cls: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]' },
};

interface IcAssistantMessage {
  id: string;
  question: string;
  answer: string;
  citedEvidenceIds: string[];
  knowledgeGaps: string[];
  gatewayMode?: string;
}

// Feature #9 API Contract: POST /api/theses/${thesis.id}/exit-comps
interface ExitComparableLiveItem {
  company: string;
  transactionOrPeerType: string;
  multipleRange: string;
  multipleMidpoint?: number;
  revenueOrEvNote: string;
  relevanceToThesis: string;
  sourceUrl: string;
  sourceTitle: string;
  epistemicTag: string;
}

interface ExitCompsTriangulationResponse {
  ok: true;
  thesisId: string;
  sourcesQueried: string[];
  comparables: ExitComparableLiveItem[];
  suggestedBaseMultiple: number | null;
  suggestedBullMultiple: number | null;
  methodologyNote: string;
  thesis?: ThesisDocument;
}

// Feature #7 API Contract: POST /api/theses/${thesis.id}/ingest-doc
type PrimaryDocType =
  | 'founder_deck'
  | 'interview_transcript'
  | 'survey_csv'
  | 'financial_filing';

interface IngestDocFactItem {
  claim: string;
  metricKey?: string;
  numericValue?: number;
  unit?: string;
  tag: string;
  excerpt: string;
}

interface IngestDocBeforeAfterDiff {
  beforeMoic: number;
  afterMoic: number;
  beforeContributionMarginPct: number;
  afterContributionMarginPct: number;
  beforeUnknownCount: number;
  afterUnknownCount: number;
  beforeSkepticism: number;
  afterSkepticism: number;
  appliedVariables: string[];
  summary: string;
}

interface IngestDocResponse {
  ok: true;
  thesisId: string;
  readOnlyPreview: boolean;
  extractedFacts: IngestDocFactItem[];
  beforeAfterDiff: IngestDocBeforeAfterDiff;
  updatedThesis: ThesisDocument;
}

// Feature #8 API Contract: POST /api/monitoring/evolution ({ action: 'scan_live_catalysts', thesisId })
interface LiveCatalystScanResponse {
  ok: true;
  thesisId: string;
  scannedAt: string;
  sourcesQueried: string[];
  eventsCreated: ThesisEvolutionEventV4[];
  proposalsCreated: RevisionProposal[];
  triggeredFalsifications: Array<{
    condition: string;
    signalTitle: string;
    sourceUrl: string;
    materiality: string;
  }>;
  triggeredSafeBucket: Array<{
    companyName: string;
    bringBackTrigger?: string;
    trigger?: string;
    signalTitle: string;
    sourceUrl: string;
  }>;
  summary: string;
}

type CompaniesVisualMode = 'all' | 'market_map' | 'funnel_quadrant';

const PRIMARY_DOC_TYPE_LABELS: Record<PrimaryDocType, string> = {
  founder_deck: 'PDF Founder Deck',
  interview_transcript: 'Interview Transcript',
  survey_csv: 'Survey CSV',
  financial_filing: 'Audited Financial Filing',
};

function normalizeEvidenceTag(raw?: string): EvidenceTag {
  const clean = (raw ?? '').replace(/[\[\]\s]/g, '').toUpperCase();
  if (
    clean === 'V' ||
    clean === 'F' ||
    clean === 'S' ||
    clean === 'I' ||
    clean === 'A' ||
    clean === 'H' ||
    clean === 'U'
  ) {
    return clean;
  }
  if (clean.includes('VERIF') || clean === 'IVF' || clean === 'PSS') return 'V';
  if (clean.includes('FOUNDER') || clean.includes('COMPANY') || clean === 'CRI' || clean === 'FRI') return 'F';
  if (clean.includes('SECOND') || clean === 'SEC') return 'S';
  if (clean.includes('INFER') || clean === 'INF') return 'I';
  if (clean.includes('ASSUM') || clean === 'UPA') return 'A';
  if (clean.includes('HYP')) return 'H';
  return 'U';
}

function formatResearchModeLabel(mode?: string): string {
  if (!mode) return '';
  if (mode === 'quick_scan') return 'Quick Scan';
  if (mode === 'deep_research') return 'Deep Research';
  if (mode === 'ic_grade') return 'IC-Grade';
  return mode.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatSignedDelta(delta: number, suffix = '', decimals = 1): string {
  const rounded = Number(delta.toFixed(decimals));
  if (rounded === 0) return `0${decimals > 0 ? `.${'0'.repeat(decimals)}` : ''}${suffix}`;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(decimals)}${suffix}`;
}

function buildCompsAdjustedOutcomes(
  outcomes: VentureOutcomeInput[],
  suggestedBase: number | null,
  suggestedBull: number | null
): VentureOutcomeInput[] {
  const baseMult = suggestedBase !== null && Number.isFinite(suggestedBase) && suggestedBase > 0
    ? Number(suggestedBase.toFixed(2))
    : null;
  const bullMult = suggestedBull !== null && Number.isFinite(suggestedBull) && suggestedBull > 0
    ? Number(suggestedBull.toFixed(2))
    : null;

  if (baseMult === null && bullMult === null) return outcomes;

  return outcomes.map((o) => {
    if (o.id === 'write_off' || o.id === 'distressed' || o.exitRevenue <= 0) {
      return o;
    }
    if (o.id === 'sustainable_small' && baseMult !== null) {
      return {
        ...o,
        evMultiple: Math.max(0.4, Number((baseMult * 0.65).toFixed(2))),
      };
    }
    if (o.id === 'moderate_success' && baseMult !== null) {
      return {
        ...o,
        evMultiple: baseMult,
      };
    }
    if (o.id === 'strong_exit') {
      const target =
        baseMult !== null && bullMult !== null
          ? Number(((baseMult + bullMult) / 2).toFixed(2))
          : (baseMult ?? bullMult ?? o.evMultiple);
      return { ...o, evMultiple: target };
    }
    if (o.id === 'breakout') {
      return { ...o, evMultiple: bullMult ?? baseMult ?? o.evMultiple };
    }
    return o;
  });
}

const EVIDENCE_TAG_COLORS: Record<EvidenceTag, string> = {
  V: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]',
  F: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]',
  S: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
  I: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
  A: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]',
  H: 'bg-[#F4F1EA] text-[#66625A] border-[#E6E1D6]',
  U: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]',
};

const VALID_READER_TABS = new Set<ReaderTab>([
  'executive',
  'financials',
  'companies',
  'assassination',
  'voi',
  'redteam',
  'evidence',
  'versions',
  'icprep',
  'handoff',
]);

interface ReaderTabItem {
  id: ReaderTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

function ThesisReaderTabBar({
  tabs,
  activeTab,
  onSelectTab,
}: {
  tabs: ReaderTabItem[];
  activeTab: ReaderTab;
  onSelectTab: (id: ReaderTab) => void;
}) {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);

  useAnimeTabIndicator(stripRef, indicatorRef, activeTab);

  // Keep active tab comfortably visible when switched programmatically without scrolling the page
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const activeEl = strip.querySelector<HTMLElement>(`[data-tab-key="${activeTab}"]`);
    if (!activeEl) return;
    const elLeft = activeEl.offsetLeft;
    const elRight = elLeft + activeEl.offsetWidth;
    const behavior: ScrollBehavior = isReducedMotionPreferred() ? 'auto' : 'smooth';
    if (elLeft < strip.scrollLeft) {
      strip.scrollTo({ left: Math.max(0, elLeft - 12), behavior });
    } else if (elRight > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: elRight - strip.clientWidth + 12, behavior });
    }
  }, [activeTab]);

  return (
    <div
      ref={stripRef}
      role="tablist"
      aria-label="Thesis Reader Sections"
      className="relative flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth rounded-xl bg-white border border-[#E6E1D6] shadow-[0_1px_2px_rgba(28,27,24,0.03)] px-2 pt-1.5 pb-2 min-w-0 max-w-full"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const isActive = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-tab-key={t.id}
            onClick={() => onSelectTab(t.id)}
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]/40 ${
              isActive
                ? 'bg-[#FAF8F3] text-[#1C1B18] font-semibold'
                : 'text-[#66625A] hover:text-[#1C1B18] hover:bg-[#FAF8F3]/70'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#254EDB]' : 'text-[#8A847A]'}`} />
            {t.label}
          </button>
        );
      })}
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-[#254EDB] rounded-full opacity-0"
      />
    </div>
  );
}

export function ThesisReaderV3View({
  thesis,
  onBack,
  backLabel,
  onOpenTracker,
  onThesisUpdated,
  onCloneReference,
  isCloningRef,
  initialTab,
  onTabChange,
  onOpenCrossModule,
}: ThesisReaderV3ViewProps) {
  const [readingMode, setReadingMode] = useState<ReadingMode>('full_thesis');
  const [activeTab, setActiveTabState] = useState<ReaderTab>(() =>
    initialTab && VALID_READER_TABS.has(initialTab as ReaderTab)
      ? (initialTab as ReaderTab)
      : 'executive'
  );
  const headerSummaryRef = useRef<HTMLDivElement | null>(null);
  const execKpiStripRef = useRef<HTMLDivElement | null>(null);
  const partnerKpiStripRef = useRef<HTMLDivElement | null>(null);
  const finKpiStripRef = useRef<HTMLDivElement | null>(null);

  useAnimeStaggerReveal(
    headerSummaryRef,
    '[data-motion-header]',
    [thesis.id],
    {
      y: 6,
      duration: 300,
      staggerMs: 40,
      fromOpacity: 0.4,
    }
  );

  useAnimeStaggerReveal(
    execKpiStripRef,
    '[data-motion-kpi]',
    [thesis.id],
    {
      y: 6,
      duration: 300,
      staggerMs: 40,
      fromOpacity: 0.35,
      disabled: readingMode === 'partner_brief' || activeTab !== 'executive',
    }
  );

  useAnimeStaggerReveal(
    partnerKpiStripRef,
    '[data-motion-kpi]',
    [thesis.id, readingMode],
    {
      y: 6,
      duration: 300,
      staggerMs: 40,
      fromOpacity: 0.35,
      disabled: readingMode !== 'partner_brief',
    }
  );

  useAnimeStaggerReveal(
    finKpiStripRef,
    '[data-motion-kpi]',
    [thesis.id, activeTab],
    {
      y: 6,
      duration: 300,
      staggerMs: 40,
      fromOpacity: 0.35,
      disabled: activeTab !== 'financials',
    }
  );
  const qualityAudit = useMemo(
    () => thesis.v5QualityAudit ?? evaluateResearchQualityGateV5(thesis),
    [thesis]
  );

  useEffect(() => {
    if (initialTab && VALID_READER_TABS.has(initialTab as ReaderTab)) {
      setActiveTabState(initialTab as ReaderTab);
    } else if (!initialTab) {
      setActiveTabState('executive');
    }
  }, [initialTab, thesis.id]);

  const setActiveTab = useCallback(
    (next: ReaderTab) => {
      setActiveTabState(next);
      onTabChange?.(next);
    },
    [onTabChange]
  );
  const [showGraphDrawer, setShowGraphDrawer] = useState(false);
  const [refineDrawerOpen, setRefineDrawerOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [compareCompanyIds, setCompareCompanyIds] = useState<string[]>([]);
  const [savingWatchlistId, setSavingWatchlistId] = useState<string | null>(null);

  async function handlePersistDecisionStage(stage: number) {
    if (thesis.readOnlyReference || thesis.decisionStage === stage) return;
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: thesis.version,
          decisionStage: stage,
          changeReason: `Advanced investment decision workflow to Stage ${stage}/8`,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.thesis) onThesisUpdated(data.thesis as ThesisDocument);
      }
    } catch {
      /* non-blocking */
    }
  }

  async function handleSaveCompanyToOrgWatchlist(company: {
    id: string;
    companyName: string;
    subCategory: string;
    geography: string;
    stage: string;
    revenueSummary: string;
  }) {
    setSavingWatchlistId(company.id);
    try {
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          companyName: company.companyName,
          sector: thesis.industry,
          subCategory: company.subCategory,
          geography: company.geography || thesis.geography,
          stage: company.stage || 'Unknown',
          businessSummary: `${company.subCategory} · ${company.revenueSummary}`,
          watchlistStatus: 'diligence_priority',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMutationNotice(json.error || `Could not save ${company.companyName} to watchlist.`);
        return;
      }
      const durNote =
        json.storageDurability?.durable === false
          ? ' (active session — durable DB pending recovery)'
          : ' (saved to workspace)';
      setMutationNotice(`Saved ${company.companyName} to Diligence Watchlist${durNote}.`);
    } catch {
      setMutationNotice(`Network error saving ${company.companyName}.`);
    } finally {
      setSavingWatchlistId(null);
    }
  }

  function toggleCompareCompany(id: string) {
    setCompareCompanyIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  // V4 Live Intelligence States
  const [assassination, setAssassination] = useState<ThesisAssassinationReportV4 | null>(
    thesis.v4Assassination ?? null
  );
  const [runningAssassination, setRunningAssassination] = useState(false);
  const [voiPlan, setVoiPlan] = useState<InformationValuePlanV4 | null>(
    thesis.v4InformationValue ?? null
  );
  const [runningVoi, setRunningVoi] = useState(false);

  // Evidence Graph & Thesis Evolution state
  const [graphNodes, setGraphNodes] = useState<EvidenceGraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<EvidenceGraphEdge[]>([]);
  const [revisionProposals, setRevisionProposals] = useState<RevisionProposal[]>([]);
  const [evolutionEvents, setEvolutionEvents] = useState<ThesisEvolutionEventV4[]>([]);
  const [loadingEvolution, setLoadingEvolution] = useState(false);
  const [seedingGraph, setSeedingGraph] = useState(false);
  const [graphNodeTypeFilter, setGraphNodeTypeFilter] = useState<string>('ALL');

  // Evolution Signal form state
  const [sigTitle, setSigTitle] = useState('');
  const [sigBelieved, setSigBelieved] = useState('');
  const [sigLearned, setSigLearned] = useState('');
  const [sigWhy, setSigWhy] = useState('');
  const [sigEpistemic, setSigEpistemic] = useState<EpistemicClassV4>('primary_source_statement');
  const [sigImpact, setSigImpact] = useState<'supports' | 'contradicts' | 'challenges' | 'supersedes'>('challenges');
  const [sigMateriality, setSigMateriality] = useState<'low' | 'medium' | 'high' | 'critical'>('high');
  const [loggingSignal, setLoggingSignal] = useState(false);

  // Interactive IC Prep Assistant state
  const [icPrompt, setIcPrompt] = useState('');
  const [askingAssistant, setAskingAssistant] = useState(false);
  const [icThread, setIcThread] = useState<IcAssistantMessage[]>([]);

  // Interactive Financial Lab state (deterministic TS recalculation)
  const [mktInput, setMktInput] = useState(thesis.marketSizing.input);
  const [ueInput, setUeInput] = useState(thesis.unitEconomics.input);
  const [vrEntryPost, setVrEntryPost] = useState(thesis.ventureReturns.input.entryPostMoney);
  const [vrCheckSize, setVrCheckSize] = useState(thesis.ventureReturns.input.checkSize);
  const [vrFollowOn, setVrFollowOn] = useState(thesis.ventureReturns.input.followOnCapital);
  const [vrOutcomesOverride, setVrOutcomesOverride] = useState<VentureOutcomeInput[] | null>(null);

  // Feature #2: Companies & Funnel visual mode toggle (Market Map | Funnel & Quadrant | All)
  const [companiesVisualMode, setCompaniesVisualMode] = useState<CompaniesVisualMode>('all');

  // Feature #9: Live Exit Comps Triangulation state (POST /api/theses/${thesis.id}/exit-comps)
  const [exitCompsLoading, setExitCompsLoading] = useState(false);
  const [exitCompsApplying, setExitCompsApplying] = useState(false);
  const [exitCompsError, setExitCompsError] = useState<string | null>(null);
  const [exitCompsData, setExitCompsData] = useState<ExitCompsTriangulationResponse | null>(null);
  const [exitCompsAppliedNote, setExitCompsAppliedNote] = useState<string | null>(null);

  // Feature #7: Primary Diligence Doc Upload + Before/After Diff (POST /api/theses/${thesis.id}/ingest-doc)
  const [ingestMode, setIngestMode] = useState<'file' | 'paste'>('file');
  const [ingestDocType, setIngestDocType] = useState<PrimaryDocType>('founder_deck');
  const [ingestSourceLabel, setIngestSourceLabel] = useState('');
  const [ingestFile, setIngestFile] = useState<File | null>(null);
  const [ingestDragOver, setIngestDragOver] = useState(false);
  const [ingestPasteFilename, setIngestPasteFilename] = useState('');
  const [ingestPasteText, setIngestPasteText] = useState('');
  const [ingestingDoc, setIngestingDoc] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [ingestResult, setIngestResult] = useState<IngestDocResponse | null>(null);

  // Feature #8: Live Catalyst Scanner state (POST /api/monitoring/evolution)
  const [scanningCatalysts, setScanningCatalysts] = useState(false);
  const [catalystScanError, setCatalystScanError] = useState<string | null>(null);
  const [catalystScanResult, setCatalystScanResult] = useState<LiveCatalystScanResponse | null>(null);

  // Interactive Live Rubric Re-Ranker + Seeded Monte Carlo
  const [liveCriteria, setLiveCriteria] = useState<RubricCriterion[]>(() =>
    thesis.rubric.criteria.map((c) => ({ ...c }))
  );
  const [mcSeed, setMcSeed] = useState(thesis.robustnessLab.seed);

  // Evidence & Red-Team filters
  const [tagFilter, setTagFilter] = useState<'ALL' | EvidenceTag>('ALL');
  const [qAreaFilter, setQAreaFilter] = useState<string>('ALL');

  // Primary Research Ingestion form -> PATCH /api/theses/[id]
  const [prTitle, setPrTitle] = useState('');
  const [prSummary, setPrSummary] = useState('');
  const [prSourceType, setPrSourceType] = useState<PrimaryResearchEntry['sourceType']>('parent_or_customer_survey');
  const [prTag, setPrTag] = useState<EvidenceTag>('V');

  const [savingMutation, setSavingMutation] = useState(false);
  const [mutationNotice, setMutationNotice] = useState<string | null>(null);
  const [selectedHandoffCompanyId, setSelectedHandoffCompanyId] = useState<string>(
    thesis.companies[0]?.id || ''
  );
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [expandedInsightIds, setExpandedInsightIds] = useState<Set<string>>(() => new Set());
  const [handoffResult, setHandoffResult] = useState<string | null>(null);
  const [sendingHandoff, setSendingHandoff] = useState(false);

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const isGraphSideOpen = readingMode === 'analyst_workspace' || showGraphDrawer;

  // Keep interactive financial & rubric drafts synchronized when thesis updates (e.g. section regeneration)
  useEffect(() => {
    setMktInput(thesis.marketSizing.input);
    setUeInput(thesis.unitEconomics.input);
    setVrEntryPost(thesis.ventureReturns.input.entryPostMoney);
    setVrCheckSize(thesis.ventureReturns.input.checkSize);
    setVrFollowOn(thesis.ventureReturns.input.followOnCapital);
    setVrOutcomesOverride(null);
    setLiveCriteria(thesis.rubric.criteria.map((c) => ({ ...c })));
    setAssassination(thesis.v4Assassination ?? null);
    setVoiPlan(thesis.v4InformationValue ?? null);
    setSelectedHandoffCompanyId(thesis.companies[0]?.id || '');
    setSelectedCompanyId(null);
    setExpandedInsightIds(new Set());
  }, [thesis]);

  // Reset live panel responses only when navigating to a different thesis ID so in-place thesis updates preserve diffs
  useEffect(() => {
    setExitCompsData(null);
    setExitCompsError(null);
    setExitCompsAppliedNote(null);
    setIngestResult(null);
    setIngestError(null);
    setIngestFile(null);
    setIngestPasteText('');
    setIngestPasteFilename('');
    setIngestSourceLabel('');
    setCatalystScanResult(null);
    setCatalystScanError(null);
  }, [thesis.id]);

  const loadGraphAndEvolution = useCallback(async () => {
    setLoadingEvolution(true);
    try {
      const [evoRes, graphRes] = await Promise.all([
        fetch(`/api/monitoring/evolution?thesisId=${encodeURIComponent(thesis.id)}`, { cache: 'no-store' }),
        fetch(`/api/evidence-graph?entityScopeId=${encodeURIComponent(thesis.id)}`, { cache: 'no-store' }),
      ]);
      if (evoRes.ok) {
        const ed = await evoRes.json();
        setEvolutionEvents(Array.isArray(ed.events) ? (ed.events as ThesisEvolutionEventV4[]) : []);
        if (Array.isArray(ed.pendingProposals)) {
          setRevisionProposals(ed.pendingProposals as RevisionProposal[]);
        }
      }
      if (graphRes.ok) {
        const gd = await graphRes.json();
        setGraphNodes(Array.isArray(gd.nodes) ? (gd.nodes as EvidenceGraphNode[]) : []);
        setGraphEdges(Array.isArray(gd.edges) ? (gd.edges as EvidenceGraphEdge[]) : []);
        if (Array.isArray(gd.proposals)) {
          setRevisionProposals(gd.proposals as RevisionProposal[]);
        }
      }
    } catch {
      setMutationNotice('Network error loading evidence graph & evolution timeline.');
    } finally {
      setLoadingEvolution(false);
    }
  }, [thesis.id]);

  useEffect(() => {
    if (isGraphSideOpen || activeTab === 'versions' || activeTab === 'evidence') {
      void loadGraphAndEvolution();
    }
  }, [isGraphSideOpen, activeTab, loadGraphAndEvolution]);

  const filteredGraphNodes = useMemo(() => {
    if (graphNodeTypeFilter === 'ALL') return graphNodes;
    return graphNodes.filter((n) => n.nodeType === graphNodeTypeFilter);
  }, [graphNodes, graphNodeTypeFilter]);

  // Live deterministic recomputations (zero LLM math)
  const liveMarket = useMemo(() => computeMarketSizingModel(mktInput), [mktInput]);
  const liveUnitEcon = useMemo(() => computeUnitEconomicsModel(ueInput), [ueInput]);
  const liveVenture = useMemo(
    () =>
      computeVentureReturnModel({
        ...thesis.ventureReturns.input,
        checkSize: vrCheckSize,
        entryPostMoney: vrEntryPost,
        followOnCapital: vrFollowOn,
        outcomes: vrOutcomesOverride ?? thesis.ventureReturns.input.outcomes,
      }),
    [thesis.ventureReturns.input, vrCheckSize, vrEntryPost, vrFollowOn, vrOutcomesOverride]
  );

  const totalLiveWeight = useMemo(
    () => liveCriteria.reduce((acc, c) => acc + c.weightPct, 0),
    [liveCriteria]
  );

  const liveCompanies = useMemo(() => {
    return thesis.companies
      .map((c) => {
        const scored = scoreCompanyWithRubric(c.scores, liveCriteria);
        return { ...c, ...scored };
      })
      .sort((a, b) => b.centreScore - a.centreScore);
  }, [thesis.companies, liveCriteria]);

  const selectedCompanyDetail = useMemo(() => {
    if (!selectedCompanyId) return null;
    const company = liveCompanies.find((c) => c.id === selectedCompanyId);
    if (!company) return null;
    const v4Score = matchCompanyV4Score(company, thesis.v4Scoring);
    const disposition = resolveCompanyDisposition(company, v4Score);
    return { company, v4Score, disposition };
  }, [selectedCompanyId, liveCompanies, thesis.v4Scoring]);

  const liveRobustness = useMemo(
    () =>
      runRobustnessLaboratory({
        companies: liveCompanies,
        baseCriteria: liveCriteria,
        marketSizing: liveMarket,
        unitEconomics: liveUnitEcon,
        ventureReturns: liveVenture,
        seed: mcSeed,
        iterations: 300,
      }),
    [liveCompanies, liveCriteria, liveMarket, liveUnitEcon, liveVenture, mcSeed]
  );

  const liveIcPrep = useMemo(
    () =>
      buildAnalystIcPrepPack({
        ...thesis,
        marketSizing: liveMarket,
        unitEconomics: liveUnitEcon,
        ventureReturns: liveVenture,
        robustnessLab: liveRobustness,
        companies: liveCompanies,
        rubric: { ...thesis.rubric, criteria: liveCriteria },
      }),
    [thesis, liveMarket, liveUnitEcon, liveVenture, liveRobustness, liveCompanies, liveCriteria]
  );

  const redTeamAreas = useMemo(() => {
    const set = new Set<string>();
    thesis.redTeamReview.questions.forEach((q) => set.add(q.area));
    return ['ALL', ...Array.from(set)];
  }, [thesis.redTeamReview.questions]);

  const filteredQuestions = useMemo(() => {
    if (qAreaFilter === 'ALL') return thesis.redTeamReview.questions;
    return thesis.redTeamReview.questions.filter((q) => q.area === qAreaFilter);
  }, [thesis.redTeamReview.questions, qAreaFilter]);

  const filteredEvidence = useMemo(() => {
    if (tagFilter === 'ALL') return thesis.evidenceRegister;
    return thesis.evidenceRegister.filter((e) => e.tag === tagFilter);
  }, [thesis.evidenceRegister, tagFilter]);

  async function persistMutation(patch: Record<string, unknown>, label: string) {
    if (thesis.readOnlyReference) {
      setMutationNotice(
        'This is the read-only Reference Benchmark Case. Click "Clone to Editable Workspace" first to save mutations.'
      );
      return;
    }
    setSavingMutation(true);
    setMutationNotice(null);
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: thesis.version,
          ...patch,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setMutationNotice(
          data.error ||
            'Version conflict (409): This thesis was edited concurrently in another session. Reload the latest version before applying your changes.'
        );
        return;
      }
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not save mutation.');
        return;
      }
      if (data.thesis) {
        onThesisUpdated(data.thesis as ThesisDocument);
        setMutationNotice(`${label} saved (v${data.thesis.version}). Version snapshot preserved.`);
      }
    } catch {
      setMutationNotice(`Network error saving ${label.toLowerCase()}.`);
    } finally {
      setSavingMutation(false);
    }
  }

  async function handleSaveFinancialsAndWeights() {
    await persistMutation(
      {
        rubricCriteria: liveCriteria,
        marketSizingInput: {
          baseMarketRetailValue: mktInput.baseMarketRetailValue,
          targetBrandNetRevenue: mktInput.targetBrandNetRevenue,
        },
        unitEconomicsInput: {
          netOrderValue: ueInput.netOrderValue,
          grossMarginPct: ueInput.grossMarginPct,
          paidCac: ueInput.paidCac,
          organicSharePct: ueInput.organicSharePct,
          ordersPerCustomer12m: ueInput.ordersPerCustomer12m,
        },
        ventureReturnsInput: {
          checkSize: vrCheckSize,
          entryPostMoney: vrEntryPost,
          followOnCapital: vrFollowOn,
          ...(vrOutcomesOverride ? { outcomes: vrOutcomesOverride } : {}),
        },
        changeReason: 'Interactive Financial Lab & Rubric Weight Sensitivity Update',
      },
      'Financial & Rubric changes'
    );
  }

  function normalizeSourceBadges(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const label = String(obj.label || obj.provider || obj.source || 'source');
          const count = obj.itemsCount ?? obj.itemsRetrieved;
          const status = obj.status ? String(obj.status) : '';
          if (typeof count === 'number') return `${label} (${count}${status === 'degraded' ? ' · degraded' : ''})`;
          return status ? `${label} (${status})` : label;
        }
        return '';
      })
      .filter(Boolean);
  }

  function normalizeExitComparables(raw: unknown): ExitCompsTriangulationResponse['comparables'] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((c) => {
        const multVal =
          typeof c.multipleValue === 'number'
            ? c.multipleValue
            : typeof c.multipleMidpoint === 'number'
              ? c.multipleMidpoint
              : undefined;
        return {
          company: String(c.company || c.companyOrDeal || 'Cited Comparable'),
          transactionOrPeerType: String(c.transactionOrPeerType || c.dealType || 'public_peer'),
          multipleRange: String(c.multipleRange || c.figureDisplay || (multVal !== undefined ? `${multVal}x` : 'Cited multiple')),
          multipleMidpoint: multVal,
          revenueOrEvNote: String(c.revenueOrEvNote || [c.multipleType, c.period, c.sourcePublisher].filter(Boolean).join(' · ') || ''),
          relevanceToThesis: String(c.relevanceToThesis || c.adjustment || ''),
          sourceUrl: String(c.sourceUrl || ''),
          sourceTitle: String(c.sourceTitle || c.sourcePublisher || 'Source'),
          epistemicTag: String(c.epistemicTag || c.tag || 'S'),
        };
      });
  }

  function normalizeAppliedVariableLabels(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const label = String(obj.label || obj.variable || 'variable');
          const before = obj.before !== undefined && obj.before !== null ? String(obj.before) : '—';
          const after = obj.after !== undefined && obj.after !== null ? String(obj.after) : '—';
          const unit = obj.unit ? ` ${String(obj.unit)}` : '';
          return `${label}: ${before} → ${after}${unit}`;
        }
        return '';
      })
      .filter(Boolean);
  }

  // Feature #9: Live Exit Comps Triangulation (POST /api/theses/${thesis.id}/exit-comps)
  async function handleTriangulateExitComps() {
    setExitCompsLoading(true);
    setExitCompsError(null);
    setExitCompsAppliedNote(null);
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/exit-comps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyToThesis: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setExitCompsError(data.error || 'Could not triangulate live exit comparables.');
        return;
      }
      const normalized: ExitCompsTriangulationResponse = {
        ok: true,
        thesisId: String(data.thesisId || thesis.id),
        sourcesQueried: normalizeSourceBadges(data.sourcesQueried),
        comparables: normalizeExitComparables(data.comparables),
        suggestedBaseMultiple:
          typeof data.suggestedBaseMultiple === 'number' && Number.isFinite(data.suggestedBaseMultiple)
            ? data.suggestedBaseMultiple
            : null,
        suggestedBullMultiple:
          typeof data.suggestedBullMultiple === 'number' && Number.isFinite(data.suggestedBullMultiple)
            ? data.suggestedBullMultiple
            : null,
        methodologyNote: String(data.methodologyNote || ''),
        thesis: data.thesis as ThesisDocument | undefined,
      };
      setExitCompsData(normalized);
    } catch {
      setExitCompsError('Network error triangulating live exit comparables.');
    } finally {
      setExitCompsLoading(false);
    }
  }

  async function handleApplyExitCompsToMoic() {
    if (!exitCompsData) return;
    const { suggestedBaseMultiple, suggestedBullMultiple } = exitCompsData;
    if (suggestedBaseMultiple === null && suggestedBullMultiple === null) return;

    setExitCompsApplying(true);
    setExitCompsError(null);
    setExitCompsAppliedNote(null);

    try {
      if (!thesis.readOnlyReference) {
        const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/exit-comps`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ applyToThesis: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          setExitCompsError(data.error || 'Could not apply exit comparables to thesis MOIC model.');
          return;
        }
        const typed: ExitCompsTriangulationResponse = {
          ok: true,
          thesisId: String(data.thesisId || thesis.id),
          sourcesQueried: data.sourcesQueried ? normalizeSourceBadges(data.sourcesQueried) : exitCompsData.sourcesQueried,
          comparables: data.comparables ? normalizeExitComparables(data.comparables) : exitCompsData.comparables,
          suggestedBaseMultiple:
            typeof data.suggestedBaseMultiple === 'number' && Number.isFinite(data.suggestedBaseMultiple)
              ? data.suggestedBaseMultiple
              : exitCompsData.suggestedBaseMultiple,
          suggestedBullMultiple:
            typeof data.suggestedBullMultiple === 'number' && Number.isFinite(data.suggestedBullMultiple)
              ? data.suggestedBullMultiple
              : exitCompsData.suggestedBullMultiple,
          methodologyNote: String(data.methodologyNote || exitCompsData.methodologyNote),
          thesis: data.thesis as ThesisDocument | undefined,
        };
        setExitCompsData(typed);
        if (typed.thesis) {
          onThesisUpdated(typed.thesis);
          setVrOutcomesOverride(null);
          setExitCompsAppliedNote(
            `Applied live comps (${typed.suggestedBaseMultiple !== null ? `${typed.suggestedBaseMultiple}x base` : ''}${typed.suggestedBaseMultiple !== null && typed.suggestedBullMultiple !== null ? ' / ' : ''}${typed.suggestedBullMultiple !== null ? `${typed.suggestedBullMultiple}x bull` : ''}) and persisted to thesis v${typed.thesis.version}.`
          );
          setMutationNotice(`Exit comparables applied to MOIC model (v${typed.thesis.version}).`);
          return;
        }
      }

      // Deterministic local MOIC preview update (for read-only reference case or preview-only responses)
      const adjusted = buildCompsAdjustedOutcomes(
        thesis.ventureReturns.input.outcomes,
        suggestedBaseMultiple,
        suggestedBullMultiple
      );
      setVrOutcomesOverride(adjusted);
      setExitCompsAppliedNote(
        thesis.readOnlyReference
          ? 'Applied suggested live exit multiples to interactive MOIC preview (Reference Case is read-only — clone to persist).'
          : 'Applied suggested live exit multiples to interactive MOIC model. Click "Save & Version Changes" to persist.'
      );
      setMutationNotice('Exit comparable multiples applied to interactive MOIC model.');
    } catch {
      setExitCompsError('Network error applying live exit comparables.');
    } finally {
      setExitCompsApplying(false);
    }
  }

  // Feature #7: Primary Diligence Document Upload / Paste Ingestion (POST /api/theses/${thesis.id}/ingest-doc)
  async function handleIngestPrimaryDoc(e: React.FormEvent) {
    e.preventDefault();
    setIngestError(null);

    if (ingestMode === 'file' && !ingestFile) {
      setIngestError('Select or drop a primary diligence document first, or switch to Paste Text.');
      return;
    }
    if (ingestMode === 'paste' && !ingestPasteText.trim()) {
      setIngestError('Paste primary diligence text, transcript excerpts, or CSV rows before ingesting.');
      return;
    }

    setIngestingDoc(true);
    try {
      let res: Response;
      if (ingestMode === 'file' && ingestFile) {
        const formData = new FormData();
        formData.append('file', ingestFile);
        formData.append('docType', ingestDocType);
        formData.append(
          'sourceLabel',
          ingestSourceLabel.trim() || `${PRIMARY_DOC_TYPE_LABELS[ingestDocType]} · ${ingestFile.name}`
        );
        res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/ingest-doc`, {
          method: 'POST',
          body: formData,
        });
      } else {
        res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/ingest-doc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: ingestPasteFilename.trim() || `${ingestDocType}.txt`,
            textContent: ingestPasteText.trim(),
            docType: ingestDocType,
            sourceLabel:
              ingestSourceLabel.trim() || `${PRIMARY_DOC_TYPE_LABELS[ingestDocType]} (Primary Excerpt)`,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setIngestError(data.error || 'Could not ingest primary diligence document.');
        return;
      }

      const rawDiff = (data.beforeAfterDiff ?? {}) as Partial<IngestDocBeforeAfterDiff>;
      const updatedThesis = (data.updatedThesis ?? thesis) as ThesisDocument;
      const typed: IngestDocResponse = {
        ok: true,
        thesisId: String(data.thesisId || thesis.id),
        readOnlyPreview: Boolean(data.readOnlyPreview),
        extractedFacts: Array.isArray(data.extractedFacts) ? data.extractedFacts : [],
        beforeAfterDiff: {
          beforeMoic: typeof rawDiff.beforeMoic === 'number' ? rawDiff.beforeMoic : liveVenture.expectedMoic,
          afterMoic: typeof rawDiff.afterMoic === 'number' ? rawDiff.afterMoic : updatedThesis.ventureReturns.expectedMoic,
          beforeContributionMarginPct:
            typeof rawDiff.beforeContributionMarginPct === 'number'
              ? rawDiff.beforeContributionMarginPct
              : liveUnitEcon.contributionMarginPct,
          afterContributionMarginPct:
            typeof rawDiff.afterContributionMarginPct === 'number'
              ? rawDiff.afterContributionMarginPct
              : updatedThesis.unitEconomics.contributionMarginPct,
          beforeUnknownCount: typeof rawDiff.beforeUnknownCount === 'number' ? rawDiff.beforeUnknownCount : 0,
          afterUnknownCount: typeof rawDiff.afterUnknownCount === 'number' ? rawDiff.afterUnknownCount : 0,
          beforeSkepticism:
            typeof rawDiff.beforeSkepticism === 'number'
              ? rawDiff.beforeSkepticism
              : (thesis.v5DevilsAdvocate?.overallSkepticismScore ?? 0),
          afterSkepticism:
            typeof rawDiff.afterSkepticism === 'number'
              ? rawDiff.afterSkepticism
              : (updatedThesis.v5DevilsAdvocate?.overallSkepticismScore ?? 0),
          appliedVariables: normalizeAppliedVariableLabels(rawDiff.appliedVariables),
          summary: String(rawDiff.summary || 'Primary diligence facts extracted and evaluated against thesis model.'),
        },
        updatedThesis,
      };
      setIngestResult(typed);
      if (data.updatedThesis) {
        onThesisUpdated(updatedThesis);
      }
      setIngestFile(null);
      setIngestPasteText('');
      setMutationNotice(
        typed.readOnlyPreview
          ? `Extracted ${typed.extractedFacts.length} primary fact(s) in Reference Preview mode (clone workspace to persist permanently).`
          : `Ingested ${typed.extractedFacts.length} primary fact(s) and recomputed thesis (v${updatedThesis.version}).`
      );
    } catch {
      setIngestError('Network error uploading primary diligence document.');
    } finally {
      setIngestingDoc(false);
    }
  }

  // Feature #8: Live Catalyst Signal Scan — Exa + Tavily (POST /api/monitoring/evolution)
  async function handleScanLiveCatalysts() {
    setScanningCatalysts(true);
    setCatalystScanError(null);
    try {
      const res = await fetch('/api/monitoring/evolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'scan_live_catalysts', thesisId: thesis.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setCatalystScanError(data.error || 'Could not execute live catalyst scan.');
        return;
      }
      const typed: LiveCatalystScanResponse = {
        ok: true,
        thesisId: String(data.thesisId || thesis.id),
        scannedAt: typeof data.scannedAt === 'string' && data.scannedAt ? data.scannedAt : new Date().toISOString(),
        sourcesQueried: normalizeSourceBadges(data.sourcesQueried),
        eventsCreated: Array.isArray(data.eventsCreated) ? data.eventsCreated : [],
        proposalsCreated: Array.isArray(data.proposalsCreated) ? data.proposalsCreated : [],
        triggeredFalsifications: Array.isArray(data.triggeredFalsifications) ? data.triggeredFalsifications : [],
        triggeredSafeBucket: Array.isArray(data.triggeredSafeBucket) ? data.triggeredSafeBucket : [],
        summary: String(data.summary || 'Live catalyst scan completed.'),
      };
      setCatalystScanResult(typed);
      await loadGraphAndEvolution();

      // Ensure newly created events & proposals appear even if store returned preview-only records
      if (typed.eventsCreated.length > 0) {
        setEvolutionEvents((prev) => {
          const seen = new Set(prev.map((ev) => ev.id));
          const additions = typed.eventsCreated.filter((ev) => !seen.has(ev.id));
          return additions.length > 0 ? [...additions, ...prev] : prev;
        });
      }
      if (typed.proposalsCreated.length > 0) {
        setRevisionProposals((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const additions = typed.proposalsCreated.filter((p) => !seen.has(p.id));
          return additions.length > 0 ? [...additions, ...prev] : prev;
        });
      }

      setMutationNotice(
        typed.summary ||
          `Live catalyst scan complete: ${typed.triggeredFalsifications.length} falsification alert(s), ${typed.triggeredSafeBucket.length} safe-bucket trigger(s).`
      );
    } catch {
      setCatalystScanError('Network error scanning live signals via Exa & Tavily.');
    } finally {
      setScanningCatalysts(false);
    }
  }

  async function handleAddPrimaryResearch(e: React.FormEvent) {
    e.preventDefault();
    if (!prTitle.trim() || !prSummary.trim()) return;
    await persistMutation(
      {
        primaryResearchEntry: {
          sourceType: prSourceType,
          title: prTitle.trim(),
          summary: prSummary.trim(),
          evidenceTag: prTag,
          impactNote: 'Added via Interactive Primary Research Toolkit — triggered thesis re-evaluation.',
        },
        changeReason: `Primary research ingested: ${prTitle.trim()}`,
      },
      'Primary research & recomputed rankings'
    );
    setPrTitle('');
    setPrSummary('');
  }

  async function handlePromoteToMeridian() {
    const company = liveCompanies.find((c) => c.id === selectedHandoffCompanyId) ?? liveCompanies[0];
    if (!company) return;
    setSendingHandoff(true);
    setHandoffResult(null);
    try {
      const res = await fetch('/api/handoff/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thesisId: thesis.id,
          companyId: company.id,
          companyName: company.companyName,
          sector: company.sector,
          stage: company.stage,
          geography: company.geography,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setHandoffResult(`Handoff failed: ${data.error || 'Could not promote company to MeridianVC.'}`);
      } else {
        setHandoffResult(
          `Built Ascension Handoff 1.0 packet (${data.packet?.packetId || 'ready'}) for ${company.companyName} with full thesis, rubric, evidence ledger, financials, known unknowns & diligence plan.`
        );
      }
    } catch {
      setHandoffResult('Network error building MeridianVC handoff packet.');
    } finally {
      setSendingHandoff(false);
    }
  }

  async function handleRunAssassination() {
    setRunningAssassination(true);
    setMutationNotice(null);
    try {
      const res = await fetch('/api/assassinate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thesisId: thesis.id,
          researchMode: thesis.researchMode ?? 'deep_research',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not execute Thesis Assassination.');
        return;
      }
      setAssassination(data.assassination as ThesisAssassinationReportV4);
      setMutationNotice(`Thesis Assassination completed: Verdict → ${data.assassination.investabilityVerdict}.`);
    } catch {
      setMutationNotice('Network error executing Thesis Assassination.');
    } finally {
      setRunningAssassination(false);
    }
  }

  async function handleRunInfoValue() {
    setRunningVoi(true);
    setMutationNotice(null);
    try {
      const res = await fetch('/api/info-value', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thesisId: thesis.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not compute VOI priorities.');
        return;
      }
      setVoiPlan(data.informationValue as InformationValuePlanV4);
      setMutationNotice(`Value-of-Information plan refreshed (${data.informationValue.prioritizedQuestions.length} ranked questions).`);
    } catch {
      setMutationNotice('Network error computing Value-of-Information plan.');
    } finally {
      setRunningVoi(false);
    }
  }

  async function handleSeedEvidenceGraph() {
    setSeedingGraph(true);
    setMutationNotice(null);
    try {
      const res = await fetch('/api/monitoring/evolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_graph', thesisId: thesis.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not seed evidence graph.');
        return;
      }
      setMutationNotice(`Seeded 9-tier Evidence Graph for "${thesis.title}".`);
      await loadGraphAndEvolution();
    } catch {
      setMutationNotice('Network error seeding 9-tier Evidence Graph.');
    } finally {
      setSeedingGraph(false);
    }
  }

  async function handleLogEvolutionSignal(e: React.FormEvent) {
    e.preventDefault();
    if (!sigTitle.trim() || !sigLearned.trim()) return;
    setLoggingSignal(true);
    setMutationNotice(null);
    try {
      const res = await fetch('/api/monitoring/evolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_signal',
          thesisId: thesis.id,
          signalTitle: sigTitle.trim(),
          whatWeBelieved: sigBelieved.trim() || thesis.centralThesis.nonConsensusView.headline,
          whatWeLearned: sigLearned.trim(),
          whyItChanged: sigWhy.trim() || 'New verified monitoring evidence observed',
          epistemicClass: sigEpistemic,
          impactType: sigImpact,
          materiality: sigMateriality,
          targetNodeIds: graphNodes.slice(0, 2).map((n) => n.id),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not record evolution signal.');
        return;
      }
      setSigTitle('');
      setSigBelieved('');
      setSigLearned('');
      setSigWhy('');
      setMutationNotice('Recorded thesis evolution signal and propagated incremental revision proposal.');
      await loadGraphAndEvolution();
    } catch {
      setMutationNotice('Network error recording thesis evolution signal.');
    } finally {
      setLoggingSignal(false);
    }
  }

  async function handleReviewProposal(proposalId: string, decision: 'accepted' | 'rejected') {
    try {
      const res = await fetch('/api/evidence-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review_proposal', proposalId, decision }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMutationNotice(data.error || 'Could not update revision proposal.');
        return;
      }
      setMutationNotice(`Revision proposal ${decision}.`);
      await loadGraphAndEvolution();
    } catch {
      setMutationNotice('Network error updating revision proposal.');
    }
  }

  async function handleAskIcAssistant(promptText?: string) {
    const q = (promptText ?? icPrompt).trim();
    if (!q) return;
    setAskingAssistant(true);
    setIcPrompt('');
    try {
      const groundedContext = [
        `Active Thesis: "${thesis.title}" (${thesis.industry}, ${thesis.geography}, v${thesis.version}).`,
        `Executive Verdict: ${thesis.executiveSummary.revisedAnswer}`,
        `Conviction: ${thesis.executiveSummary.convictionLevel}. Base Leader SOM: ${sym}${liveMarket.scenarios[1].somBrandNetRevenue}${unit}. Expected MOIC: ${liveVenture.expectedMoic}x @ ${sym}${vrEntryPost}${unit} post.`,
        `Pre-Marketing CM: ${sym}${liveUnitEcon.contributionBeforeMarketing} (${liveUnitEcon.contributionMarginPct}%), 12m LTV:Paid CAC: ${liveUnitEcon.ltvToPaidCac}x.`,
        `Top Ranked Companies: ${liveCompanies.slice(0, 3).map((c) => `${c.companyName} (${c.centreScore})`).join(', ')}.`,
        assassination ? `Assassination Verdict: ${assassination.investabilityVerdict}. Fatal Flaws: ${assassination.fatalFlaws.join('; ') || 'None'}.` : '',
        voiPlan ? `Top VOI Bottleneck: ${voiPlan.topDecisionBottleneck}.` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          activeEntityId: thesis.id,
          activeEntityName: thesis.title,
          activeView: 'thesis-reader-ic-prep',
          contextSummary: groundedContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setIcThread((prev) => [
          {
            id: `msg_${Date.now()}`,
            question: q,
            answer: data.error || 'Assistant unavailable.',
            citedEvidenceIds: [],
            knowledgeGaps: [],
          },
          ...prev,
        ]);
        return;
      }
      setIcThread((prev) => [
        {
          id: `msg_${Date.now()}`,
          question: q,
          answer: String(data.answer || ''),
          citedEvidenceIds: Array.isArray(data.citedEvidence)
            ? (data.citedEvidence as Array<{ id: string }>).map((e) => e.id)
            : [],
          knowledgeGaps: Array.isArray(data.knowledgeGaps) ? (data.knowledgeGaps as string[]) : [],
          gatewayMode: data.gatewayMode,
        },
        ...prev,
      ]);
    } catch {
      setIcThread((prev) => [
        {
          id: `msg_${Date.now()}`,
          question: q,
          answer: 'Network error reaching the IC Prep Assistant.',
          citedEvidenceIds: [],
          knowledgeGaps: [],
        },
        ...prev,
      ]);
    } finally {
      setAskingAssistant(false);
    }
  }

  const exportBase = `/api/theses/${encodeURIComponent(thesis.id)}/export`;

  async function handleDownloadExport(format: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'csv') {
    setExportingFormat(format);
    try {
      let res = await fetch(`${exportBase}?format=${format}`, { cache: 'no-store' });
      if (res.status === 404 && !thesis.isReferenceCase) {
        res = await fetch(exportBase, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ format, thesisSnapshot: thesis }),
        });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setMutationNotice((err as { error?: string }).error || `Could not export .${format.toUpperCase()}.`);
        return;
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const fnMatch = disp.match(/filename="([^"]+)"/i);
      const safeSlug = (thesis.slug || thesis.id).replace(/[^a-z0-9_-]/gi, '-');
      const filename = fnMatch?.[1] || `${safeSlug}-v${thesis.version}.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setMutationNotice(`Network error exporting .${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  }
  const effectiveVerdict: InvestabilityVerdictV4 =
    assassination?.investabilityVerdict ?? thesis.investabilityVerdict ?? 'investable_conditional';
  const verdictMeta = VERDICT_BADGE_STYLE[effectiveVerdict] ?? VERDICT_BADGE_STYLE.investable_conditional;

  return (
    <div className="space-y-6">
      {/* Header & Single-Source Binary Export Strip */}
      <div
        ref={headerSummaryRef}
        className="espresso-card rounded-2xl border-[#E6E1D6]/90 bg-gradient-to-b from-[#FCFBF7] to-white p-6 sm:p-7 space-y-4"
      >
        {/* Row 1: Navigation Back + Unified Action & Export Bar */}
        <div
          data-motion-header
          className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE4]"
        >
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#66625A] hover:text-[#1C1B18] transition interactive-press"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {backLabel || 'Back to Research Library'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenTracker && (
              <button
                type="button"
                onClick={() => onOpenTracker(thesis.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] text-xs font-semibold interactive-press"
              >
                <Radar className="h-3.5 w-3.5" />
                Open in Thesis Tracker
              </button>
            )}
            <button
              type="button"
              onClick={() => setRefineDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] interactive-press"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Ask &amp; Refine Section
            </button>
            {thesis.readOnlyReference && (
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18] text-xs font-semibold interactive-press disabled:opacity-60"
              >
                {isCloningRef ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Clone to Editable Workspace
              </button>
            )}
            <div
              role="group"
              aria-label="Export thesis document"
              className="inline-flex items-center max-w-full overflow-x-auto no-scrollbar rounded-xl border border-[#E6E1D6] bg-[#F4F1EA] p-0.5 divide-x divide-[#E6E1D6]"
            >
              {(
                [
                  { fmt: 'pdf', label: '.PDF', icon: Download, color: 'text-[#254EDB]' },
                  { fmt: 'docx', label: '.DOCX', icon: FileText, color: 'text-[#157363]' },
                  { fmt: 'pptx', label: '.PPTX', icon: Presentation, color: 'text-[#A15C07]' },
                  { fmt: 'xlsx', label: '.XLSX', icon: FileSpreadsheet, color: 'text-[#157363]' },
                  { fmt: 'csv', label: '.CSV', icon: Table2, color: 'text-[#66625A]' },
                ] as const
              ).map(({ fmt, label, icon: Icon, color }) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => void handleDownloadExport(fmt)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono text-[#4F4C45] hover:bg-white hover:text-[#1C1B18] first:rounded-l-[10px] last:rounded-r-[10px] whitespace-nowrap transition interactive-press disabled:opacity-55"
                >
                  {exportingFormat === fmt ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#1C1B18]" />
                  ) : (
                    <Icon className={`h-3 w-3 ${color}`} />
                  )}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Full-Width Editorial Title, Verdict Eyebrow & Subtitle */}
        <div data-motion-header className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-semibold tracking-wide ${verdictMeta.cls}`}
            >
              {verdictMeta.label}
            </span>
            <span className="font-mono text-[11px] text-[#7D786F] tabular-nums">
              v{thesis.version} · {thesis.preparedDate} · {thesis.geography}
              {thesis.researchMode ? ` · ${formatResearchModeLabel(thesis.researchMode)}` : ''}
              {thesis.provenance ? ` · ${thesis.provenance}` : ''}
              {thesis.executiveSummary.convictionLevel
                ? ` · Conviction: ${thesis.executiveSummary.convictionLevel}`
                : ''}
            </span>
          </div>

          <h1 className="font-serif text-[26px] sm:text-[34px] font-medium tracking-[-0.02em] leading-[1.15] text-[#1C1B18]">
            {thesis.title}
          </h1>
          <p className="max-w-[74ch] text-[14.5px] text-[#4F4C45] leading-relaxed">
            {thesis.subtitle}
          </p>
          <p className="text-[11px] text-[#7D786F] leading-relaxed">
            {thesis.provenanceDisclaimer}
          </p>
        </div>

        {/* Quiet Single-Line Hairline Pipeline Telemetry Footer (v5Telemetry) */}
        {thesis.v5Telemetry ? (
          <div
            data-motion-header
            className="border-t border-[#EFECE4] pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#7D786F] tabular-nums"
          >
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-[#4F4C45] font-medium">
                <Cpu className="h-3 w-3 text-[#7D786F]" />
                Pipeline Telemetry
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#8A847A]" />
                Elapsed:{' '}
                <strong className="font-medium text-[#1C1B18]">
                  {thesis.v5Telemetry.totalElapsedMs >= 1000
                    ? `${(thesis.v5Telemetry.totalElapsedMs / 1000).toFixed(1)}s`
                    : `${thesis.v5Telemetry.totalElapsedMs}ms`}
                </strong>
                {thesis.v5Telemetry.timeToFirstInsightMs > 0 && (
                  <span className="text-[#7D786F]">
                    {' '}
                    (TTFI{' '}
                    {thesis.v5Telemetry.timeToFirstInsightMs >= 1000
                      ? `${(thesis.v5Telemetry.timeToFirstInsightMs / 1000).toFixed(1)}s`
                      : `${thesis.v5Telemetry.timeToFirstInsightMs}ms`}
                    )
                  </span>
                )}
              </span>
              <span>
                Cache:{' '}
                <strong className="font-medium text-[#157363]">
                  {thesis.v5Telemetry.cacheHits} hits
                </strong>
                <span> / {thesis.v5Telemetry.cacheMisses} misses</span>
              </span>
              <span>
                Gateway:{' '}
                <strong className="font-medium text-[#1C1B18]">
                  {thesis.v5Telemetry.gatewayMode === 'gemini_direct_primary' ||
                  String(thesis.v5Telemetry.gatewayMode) === 'gemini_direct'
                    ? 'Gemini Direct'
                    : thesis.v5Telemetry.gatewayMode === 'openrouter_google_only'
                      ? 'OpenRouter Google'
                      : 'Deterministic Local'}
                </strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span
                title={
                  thesis.v5Telemetry.modelsUsed.length > 0
                    ? `Models: ${thesis.v5Telemetry.modelsUsed.join(', ')}`
                    : 'Deterministic TypeScript pipeline'
                }
              >
                LLM Cost:{' '}
                <strong className="font-medium text-[#1C1B18]">
                  ${thesis.v5Telemetry.estimatedCostUsd.toFixed(4)}
                </strong>
                <span> ({thesis.v5Telemetry.llmCallsCount} calls)</span>
              </span>
            </div>
          </div>
        ) : (
          <div
            data-motion-header
            className="border-t border-[#EFECE4] pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#7D786F] tabular-nums"
          >
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3 w-3 text-[#8A847A]" />
              Telemetry: Imported / deterministic snapshot (no live LLM pipeline run recorded)
            </span>
            {thesis.v5MandateAlignment && (
              <span className="text-[#66625A]">
                Mandate Fit:{' '}
                <strong className="font-medium text-[#1C1B18]">
                  {thesis.v5MandateAlignment.overallFitScore}/100
                </strong>
                {thesis.v5DevilsAdvocate && (
                  <>
                    {' '}
                    · Skepticism:{' '}
                    <strong className="font-medium text-[#A15C07]">
                      {thesis.v5DevilsAdvocate.overallSkepticismScore}/100
                    </strong>
                  </>
                )}
              </span>
            )}
          </div>
        )}

        {/* 3 Institutional Reading Modes + Evidence Graph Side Panel Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFECE4]">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2EFE8] border border-[#E6E1D6]">
            {(
              [
                { id: 'partner_brief', label: 'Partner Brief' },
                { id: 'full_thesis', label: 'Full Research Thesis' },
                { id: 'analyst_workspace', label: 'Analyst Evidence Workspace' },
              ] as Array<{ id: ReadingMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setReadingMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium interactive-press ${
                  readingMode === m.id
                    ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                    : 'text-[#66625A] hover:text-[#1C1B18]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGraphDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium tabular-nums interactive-press ${
              isGraphSideOpen
                ? 'bg-[#EEF2FF] border-[#D6E0FF] text-[#254EDB]'
                : 'bg-white border-[#E6E1D6] text-[#66625A] hover:text-[#1C1B18] hover:bg-[#FAF8F3]'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            Evidence Graph Panel ({graphNodes.length})
          </button>
        </div>

        {/* Section Tabs with Anime.js Sliding Hairline Underline */}
        {readingMode !== 'partner_brief' && (
          <ThesisReaderTabBar
            key={thesis.id}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            tabs={[
              { id: 'executive', label: '1. Executive & Thesis', icon: BookOpen },
              { id: 'financials', label: '2. Financial Lab', icon: FlaskConical },
              { id: 'companies', label: `3. Universe & Funnel (${liveCompanies.length})`, icon: Scale },
              { id: 'assassination', label: "4. Devil's Advocate", icon: Flame },
              { id: 'voi', label: '5. Information Value', icon: HelpCircle },
              { id: 'redteam', label: `6. Red-Team (${thesis.redTeamReview.questions.length})`, icon: ShieldAlert },
              { id: 'evidence', label: `7. Evidence (${thesis.evidenceRegister.length})`, icon: Layers },
              { id: 'versions', label: '8. Evolution & Revisions', icon: GitCompare },
              { id: 'icprep', label: '9. IC Prep & Assistant', icon: MessageSquare },
              { id: 'handoff', label: '10. Open in MeridianVC', icon: Send },
            ]}
          />
        )}

        {mutationNotice && (
          <div className="rounded-xl border border-[#CBE8DF] bg-[#EDF7F4] px-3.5 py-2.5 text-xs text-[#136556]">
            {mutationNotice}
          </div>
        )}
      </div>

      {/* 8-Stage Investment Decision Workflow Progression & Sticky Outline + Search-Within-Thesis */}
      <InvestmentDecisionWorkflowBar
        thesis={thesis}
        activeTab={activeTab}
        qualityAudit={qualityAudit}
        onSelectTab={(tab) => {
          setReadingMode('full_thesis');
          setActiveTab(tab as ReaderTab);
        }}
        onPersistStage={(st) => void handlePersistDecisionStage(st)}
      />

      <ThesisSearchAndStickyNavBar
        thesis={thesis}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setReadingMode('full_thesis');
          setActiveTab(tab as ReaderTab);
        }}
      />

      {/* MAIN CONTENT + INSPECTABLE EVIDENCE GRAPH SIDE PANEL */}
      <div className={isGraphSideOpen ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start' : ''}>
        <div className={isGraphSideOpen ? 'xl:col-span-8 space-y-6 min-w-0' : 'space-y-6'}>
          {/* READING MODE: PARTNER BRIEF */}
          {readingMode === 'partner_brief' && (
            <div key="partner_brief" className="tab-content-enter space-y-6">
              {/* Actionable Quality Gate visible in Partner Brief too so weak research is never hidden */}
              <ActionableResearchQualityPanel
                qualityAudit={qualityAudit}
                compact
                onJumpToPrimaryDoc={() => {
                  setReadingMode('full_thesis');
                  setActiveTab('evidence');
                }}
                onOpenRefineDrawer={() => setRefineDrawerOpen(true)}
                onJumpToAssassination={() => {
                  setReadingMode('full_thesis');
                  setActiveTab('assassination');
                }}
              />

              {/* 30-Second Partner Brief (v5ResearchDepth.thirtySecondBrief) */}
              {thesis.v5ResearchDepth?.thirtySecondBrief && (
                <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-medium">
                        30-Second Partner Executive Brief
                      </div>
                      <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1C1B18] mt-0.5">
                        Falsifiable Core Hypothesis &amp; Structural Catch
                      </h2>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold ${verdictMeta.cls}`}>
                      {verdictMeta.label}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-[#1C1B18] leading-relaxed bg-[#FAF8F3] border border-[#E6E1D6]/90 rounded-xl p-4 sm:p-5">
                    {thesis.v5ResearchDepth.thirtySecondBrief.oneSentenceHypothesis}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] p-4 space-y-1">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#BE123C]">
                        Structural Catch
                      </div>
                      <p className="text-[#4F4C45] leading-relaxed">
                        {thesis.v5ResearchDepth.thirtySecondBrief.structuralCatch}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#CBE8DF] bg-[#EDF7F4] p-4 space-y-1">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#157363]">
                        Recommended First Move
                      </div>
                      <p className="text-[#4F4C45] leading-relaxed">
                        {thesis.v5ResearchDepth.thirtySecondBrief.recommendedFirstMove}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* Compact Mandate Alignment + Epistemic Coverage Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                <MandateAlignmentRadarBar alignment={thesis.v5MandateAlignment} compact />
                <EpistemicDistributionStrip
                  breakdown={thesis.v5ResearchDepth?.epistemicBreakdown}
                  evidenceRegister={thesis.evidenceRegister}
                  title="Evidence Rigor Snapshot"
                />
              </div>

              <div ref={partnerKpiStripRef} className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {thesis.executiveSummary.headlineMetricSummary.map((m, idx) => (
                    <div key={idx} data-motion-kpi className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-4 sm:p-5 card-lift space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase text-[#7D786F]">{m.label}</span>
                        <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[m.tag]}`}>
                          [{m.tag}]
                        </span>
                      </div>
                      <div className="font-serif text-[22px] sm:text-[24px] leading-tight font-medium text-[#1C1B18] tabular-nums">{m.value}</div>
                    </div>
                  ))}
                </div>
                <section data-motion-kpi className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                      Partner Brief · 60-Second Investment Verdict
                    </h2>
                    <span className={`px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold ${verdictMeta.cls}`}>
                      {verdictMeta.label}
                    </span>
                  </div>
                  <p className="text-[14.5px] text-[#4F4C45] leading-relaxed">{thesis.executiveSummary.revisedAnswer}</p>
                  <div className="rounded-xl border border-[#D6E0FF] bg-[#EEF2FF]/70 p-4 sm:p-5 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">Non-Consensus View</div>
                    <div className="font-display text-base font-semibold text-[#1C1B18]">
                      {thesis.centralThesis.nonConsensusView.headline}
                    </div>
                    <p className="text-xs text-[#4F4C45] leading-relaxed">{thesis.centralThesis.nonConsensusView.explanation}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-2 text-xs">
                      <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">Top Ranked Candidates</div>
                      {liveCompanies.length === 0 ? (
                        <div className="text-[11px] text-[#7D786F] italic">
                          No startups indexed yet — zero fabricated companies.
                        </div>
                      ) : (
                        liveCompanies.slice(0, 4).map((c, i) => (
                          <div key={c.id} className="flex items-center justify-between gap-2 border-b border-[#EFECE4] pb-1.5 last:border-0">
                            <div>
                              <span className="font-mono text-[#7D786F] mr-1.5">#{i + 1}</span>
                              <span className="font-semibold text-[#1C1B18]">{c.companyName}</span>
                            </div>
                            <span className="font-mono text-[#157363] tabular-nums">
                              {c.centreScore} [{c.minScore}–{c.maxScore}]
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-2 text-xs">
                      <div className="font-mono text-[10px] uppercase text-[#BE123C] font-semibold">
                        Falsification Conditions
                      </div>
                      {thesis.centralThesis.falsificationConditions.slice(0, 4).map((f, i) => (
                        <div key={i} className="text-[11.5px] text-[#4F4C45] leading-relaxed">• {f}</div>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReadingMode('full_thesis');
                        setActiveTab('assassination');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-xs text-[#254EDB] font-medium interactive-press"
                    >
                      Open Devil&apos;s Advocate Scorecard →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReadingMode('full_thesis');
                        setActiveTab('voi');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] border border-[#C6E6DE] text-xs text-[#136556] font-medium interactive-press"
                    >
                      Inspect Information Value Priorities →
                    </button>
                    <button
                      type="button"
                      onClick={() => setReadingMode('full_thesis')}
                      className="px-3.5 py-2 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] interactive-press"
                    >
                      Expand Full 25-Section Thesis
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ACTIVE TAB CONTENT CONTAINER (crisp transition without zero-opacity SSR flicker) */}
          {readingMode !== 'partner_brief' && (
            <div key={activeTab} className="tab-content-enter space-y-6">
          {/* TAB 1: EXECUTIVE SUMMARY, CENTRAL THESIS, GEOGRAPHY, VALUE CHAIN & PLAY/SECTOR FRAMEWORK */}
          {activeTab === 'executive' && (
        <div className="space-y-6">
          {/* Actionable Chief Investment Research Reviewer Quality Audit & Verification Queue */}
          <ActionableResearchQualityPanel
            qualityAudit={qualityAudit}
            onJumpToPrimaryDoc={() => setActiveTab('evidence')}
            onOpenRefineDrawer={() => setRefineDrawerOpen(true)}
            onJumpToAssassination={() => setActiveTab('assassination')}
          />

          {/* 30-Second Partner Brief (v5ResearchDepth.thirtySecondBrief) */}
          {thesis.v5ResearchDepth?.thirtySecondBrief && (
            <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-medium">
                    30-Second Partner Executive Brief
                  </span>
                  <h2 className="font-display text-xl font-semibold text-[#1C1B18] mt-0.5">
                    Single-Sentence Hypothesis &amp; Why-Now Drivers
                  </h2>
                </div>
                <span className={`px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold ${verdictMeta.cls}`}>
                  {verdictMeta.label}
                </span>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 p-4 sm:p-5 text-[14.5px] font-medium text-[#1C1B18] leading-relaxed">
                {thesis.v5ResearchDepth.thirtySecondBrief.oneSentenceHypothesis}
              </div>

              {thesis.v5ResearchDepth.thirtySecondBrief.whyNowDrivers.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {thesis.v5ResearchDepth.thirtySecondBrief.whyNowDrivers.map((drv, idx) => {
                    const ep = EPISTEMIC_V5_META[drv.epistemicClass] ?? EPISTEMIC_V5_META.assumption;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#1C1B18]">{drv.label}</span>
                          <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${ep.pillCls}`}>
                            {ep.short}
                          </span>
                        </div>
                        <p className="text-[#4F4C45] leading-relaxed">{drv.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] p-4 space-y-1">
                  <div className="font-mono text-[10px] uppercase font-semibold text-[#BE123C]">
                    Structural Catch
                  </div>
                  <p className="text-[#4F4C45] leading-relaxed">
                    {thesis.v5ResearchDepth.thirtySecondBrief.structuralCatch}
                  </p>
                </div>
                <div className="rounded-xl border border-[#CBE8DF] bg-[#EDF7F4] p-4 space-y-1">
                  <div className="font-mono text-[10px] uppercase font-semibold text-[#157363]">
                    Recommended First Move
                  </div>
                  <p className="text-[#4F4C45] leading-relaxed">
                    {thesis.v5ResearchDepth.thirtySecondBrief.recommendedFirstMove}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Fund DNA Mandate Alignment Bar + Epistemic Distribution Strip */}
          <MandateAlignmentRadarBar alignment={thesis.v5MandateAlignment} />

          <EpistemicDistributionStrip
            breakdown={thesis.v5ResearchDepth?.epistemicBreakdown}
            evidenceRegister={thesis.evidenceRegister}
          />

          {/* Value Chain Margin Pool Map */}
          <ValueChainMarginMap
            key={`vc-${thesis.id}`}
            layers={thesis.v5ResearchDepth?.valueChainLayers}
            fallbackLayers={thesis.centralThesis.valueAccrualTable}
            industry={thesis.industry}
          />

          {/* Non-Obvious Insights (Progressive Disclosure: Full Thesis click-to-expand, Analyst Workspace expanded) */}
          {thesis.v5ResearchDepth && thesis.v5ResearchDepth.nonObviousInsights.length > 0 && (
            <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-medium">
                    Non-Consensus Structural Realities
                  </span>
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1C1B18] mt-0.5">
                    Non-Obvious Insights ({thesis.v5ResearchDepth.nonObviousInsights.length})
                  </h2>
                </div>
                <span className="font-mono text-[10px] text-[#7D786F]">
                  {readingMode === 'analyst_workspace'
                    ? 'Analyst Workspace: All diligence drill-downs expanded'
                    : 'Click any insight to inspect startup selection implication'}
                </span>
              </div>

              <div className="space-y-3.5">
                {thesis.v5ResearchDepth.nonObviousInsights.map((ins) => {
                  const ep = EPISTEMIC_V5_META[ins.epistemicClass] ?? EPISTEMIC_V5_META.investment_opinion;
                  const isOpen =
                    readingMode === 'analyst_workspace' || expandedInsightIds.has(ins.id);
                  return (
                    <div
                      key={ins.id}
                      className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setExpandedInsightIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(ins.id)) next.delete(ins.id);
                            else next.add(ins.id);
                            return next;
                          })
                        }
                        className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-white/70 transition"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold ${ep.pillCls}`}>
                              {ep.label}
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-[#1C1B18]">
                              {ins.headline}
                            </span>
                          </div>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-[#7D786F] shrink-0 mt-0.5" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[#7D786F] shrink-0 mt-0.5" />
                        )}
                      </button>

                      <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 space-y-1">
                          <div className="font-mono text-[9.5px] uppercase text-[#7D786F]">
                            Conventional Wisdom
                          </div>
                          <p className="text-[#4F4C45] leading-relaxed">{ins.conventionalWisdom}</p>
                        </div>
                        <div className="rounded-xl bg-white border border-[#D6E0FF] p-3.5 space-y-1">
                          <div className="font-mono text-[9.5px] uppercase text-[#254EDB] font-semibold">
                            Non-Obvious Reality
                          </div>
                          <p className="text-[#1C1B18] leading-relaxed">{ins.nonObviousReality}</p>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-4 py-3.5 border-t border-[#EFECE4] bg-white text-xs space-y-2">
                          <div className="text-[#157363] leading-relaxed">
                            <strong>Implication for Startup Selection:</strong>{' '}
                            <span className="text-[#4F4C45]">{ins.implicationForSelection}</span>
                          </div>
                          {ins.supportingEvidenceIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                              <span className="text-[#7D786F]">Evidence Refs:</span>
                              {ins.supportingEvidenceIds.map((evId) => (
                                <span
                                  key={evId}
                                  className="px-1.5 py-0.5 rounded bg-[#EEF2FF] border border-[#D6E0FF] text-[#254EDB]"
                                >
                                  {evId}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div ref={execKpiStripRef} className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {thesis.executiveSummary.headlineMetricSummary.map((m, idx) => (
                <div key={idx} data-motion-kpi className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-4 sm:p-5 card-lift space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#7D786F]">{m.label}</span>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[m.tag]}`}>
                      [{m.tag}]
                    </span>
                  </div>
                  <div className="font-serif text-[22px] sm:text-[24px] leading-tight font-medium text-[#1C1B18] tabular-nums">{m.value}</div>
                </div>
              ))}
            </div>

            <section data-motion-kpi className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                Section 1 · Executive Investment Verdict
              </h2>
              <p className="text-[14.5px] text-[#4F4C45] leading-relaxed">{thesis.executiveSummary.revisedAnswer}</p>
              <div className="space-y-2.5">
                <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">Immediate Recommendations</div>
                <ul className="space-y-2 text-[13px] text-[#4F4C45] leading-relaxed">
                  {thesis.executiveSummary.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#157363] mt-1 shrink-0" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {thesis.executiveSummary.versionComparisonTable && thesis.executiveSummary.versionComparisonTable.length > 0 && (
                <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-[#FAF8F3] text-[#7D786F] font-mono text-[10px] uppercase border-b border-[#EFECE4]">
                      <tr>
                        <th className="px-3.5 py-2.5">Investment Question</th>
                        <th className="px-3.5 py-2.5">Prior Version</th>
                        <th className="px-3.5 py-2.5">Current Revised Conclusion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {thesis.executiveSummary.versionComparisonTable.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#FAF8F3] transition-colors">
                          <td className="px-3.5 py-3 font-semibold text-[#1C1B18]">{row.question}</td>
                          <td className="px-3.5 py-3 text-[#7D786F]">{row.priorVersion}</td>
                          <td className="px-3.5 py-3 text-[#157363]">{row.currentVersion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
              Section 2 &amp; 3 · Central Non-Consensus Thesis &amp; Geography Analysis
            </h2>
            <div className="rounded-xl border border-[#D6E0FF] bg-[#EEF2FF]/70 p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">Non-Consensus Insight</span>
                <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[thesis.centralThesis.nonConsensusView.tag]}`}>
                  [{thesis.centralThesis.nonConsensusView.tag}]
                </span>
              </div>
              <div className="font-display text-base font-semibold text-[#1C1B18]">
                {thesis.centralThesis.nonConsensusView.headline}
              </div>
              <p className="text-[13px] text-[#4F4C45] leading-relaxed">
                {thesis.centralThesis.nonConsensusView.explanation}
              </p>
            </div>
            <p className="text-[13.5px] text-[#4F4C45] leading-relaxed">{thesis.centralThesis.whyNowAndHistory}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {thesis.centralThesis.whatIsChanging.map((s, idx) => (
                <div key={idx} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[#1C1B18]">{s.shift}</strong>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[s.tag]}`}>
                      [{s.tag}]
                    </span>
                  </div>
                  <p className="text-[#4F4C45] leading-relaxed">{s.evidence}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 sm:p-5 space-y-2 text-xs">
              <div className="font-semibold text-[#1C1B18]">{thesis.geographyAnalysis.title}</div>
              <p className="text-[#4F4C45] leading-relaxed">{thesis.geographyAnalysis.verdict}</p>
            </div>
          </section>

          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
              Section 10 &amp; 11 · {thesis.sectorFramework.frameworkName} &amp; Defensibility
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {thesis.sectorFramework.gates.map((g) => (
                <div key={g.code} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5">
                  <div className="font-mono text-[10px] text-[#254EDB] uppercase font-medium">
                    {g.code} · {g.label}
                  </div>
                  <div className="text-[#1C1B18] font-medium leading-relaxed">{g.revisedGate}</div>
                  <div className="text-[11px] text-[#7D786F] leading-relaxed">{g.basis}</div>
                </div>
              ))}
            </div>
            <p className="text-[11.5px] text-[#7D786F] leading-relaxed">{thesis.sectorFramework.caveatNote}</p>
            <div className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 sm:p-5 text-xs space-y-1.5">
              <div className="font-semibold text-[#1C1B18]">{thesis.defensibility.regulatoryTitle}</div>
              <p className="text-[#4F4C45] leading-relaxed">{thesis.defensibility.regulatoryAnalysis}</p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: INTERACTIVE DETERMINISTIC FINANCIAL, UNIT ECON & VENTURE RETURN LAB */}
      {activeTab === 'financials' && (
        <div className="space-y-6">
          {/* Live Interactive Charts directly synced to deterministic TypeScript models */}
          <MarketSizingBridgeChart
            marketSizing={liveMarket}
            currencySymbol={sym}
            unitLabel={unit}
            compiledModel={thesis.v4CompiledModel}
          />

          <MoicSensitivityHeatmap
            ventureReturns={liveVenture}
            compiledModel={thesis.v4CompiledModel}
          />

          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                  Interactive Deterministic Financial &amp; Robustness Laboratory
                </h2>
                <p className="text-xs text-[#4F4C45] leading-relaxed mt-0.5">
                  Edit TAM base, AOV/CAC/GM/Repeat, or Entry Post-Money below — both charts above and every table recalculate live in deterministic TypeScript (zero LLM arithmetic).
                </p>
              </div>
              <button
                type="button"
                disabled={savingMutation}
                onClick={() => void handleSaveFinancialsAndWeights()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] text-xs font-semibold transition interactive-press disabled:opacity-60"
              >
                {savingMutation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Save &amp; Version Changes
              </button>
            </div>

            {/* Editable Inputs */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">Base TAM ({sym}{unit})</span>
                <input
                  type="number"
                  value={mktInput.baseMarketRetailValue}
                  onChange={(e) => setMktInput({ ...mktInput, baseMarketRetailValue: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">Net AOV ({sym})</span>
                <input
                  type="number"
                  value={ueInput.netOrderValue}
                  onChange={(e) => setUeInput({ ...ueInput, netOrderValue: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">Gross Margin (%)</span>
                <input
                  type="number"
                  value={ueInput.grossMarginPct}
                  onChange={(e) => setUeInput({ ...ueInput, grossMarginPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">Paid CAC ({sym})</span>
                <input
                  type="number"
                  value={ueInput.paidCac}
                  onChange={(e) => setUeInput({ ...ueInput, paidCac: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">12m Orders/Cust</span>
                <input
                  type="number"
                  step="0.1"
                  value={ueInput.ordersPerCustomer12m}
                  onChange={(e) => setUeInput({ ...ueInput, ordersPerCustomer12m: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#7D786F]">Entry Post ({sym}{unit})</span>
                <input
                  type="number"
                  value={vrEntryPost}
                  onChange={(e) => setVrEntryPost(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                />
              </label>
            </div>

            {/* Live Computed KPI Cards */}
            <div ref={finKpiStripRef} className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 font-mono tabular-nums">
              <div data-motion-kpi className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] hover:border-[#D5CEC0] transition-colors p-4 space-y-1">
                <div className="text-[10px] uppercase text-[#7D786F]">Base Leader SOM</div>
                <div className="font-serif text-2xl font-medium text-[#157363] tabular-nums">
                  {sym}{liveMarket.scenarios[1].somBrandNetRevenue} {unit}
                </div>
                <div className="text-[10px] text-[#7D786F]">
                  SAM Share for target: {liveMarket.scenarios[1].shareSamLikeForLikePct}%
                </div>
              </div>
              <div data-motion-kpi className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] hover:border-[#D5CEC0] transition-colors p-4 space-y-1">
                <div className="text-[10px] uppercase text-[#7D786F]">Pre-Mktg CM / Order</div>
                <div className="font-serif text-2xl font-medium text-[#1C1B18] tabular-nums">
                  {sym}{liveUnitEcon.contributionBeforeMarketing} ({liveUnitEcon.contributionMarginPct}%)
                </div>
                <div className="text-[10px] text-[#7D786F]">
                  Break-even: {liveUnitEcon.breakEvenOrdersPaid} orders
                </div>
              </div>
              <div data-motion-kpi className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] hover:border-[#D5CEC0] transition-colors p-4 space-y-1">
                <div className="text-[10px] uppercase text-[#7D786F]">12m LTV : Paid CAC</div>
                <div className="font-serif text-2xl font-medium text-[#A15C07] tabular-nums">{liveUnitEcon.ltvToPaidCac}x</div>
                <div className="text-[10px] text-[#7D786F]">
                  Payback: {liveUnitEcon.paybackMonthsPaid} months
                </div>
              </div>
              <div data-motion-kpi className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] hover:border-[#D5CEC0] transition-colors p-4 space-y-1">
                <div className="text-[10px] uppercase text-[#7D786F]">Expected Venture MOIC</div>
                <div className="font-serif text-2xl font-medium text-[#254EDB] tabular-nums">{liveVenture.expectedMoic}x</div>
                <div className="text-[10px] text-[#7D786F]">
                  Prob sum: {liveVenture.probabilitySumPct}% ({liveVenture.probabilityValid ? 'Valid' : 'Invalid'})
                </div>
              </div>
            </div>

            {/* 6-Outcome Venture Return Table */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">
                  6-Outcome Probability-Weighted Venture Return Table
                </span>
                {vrOutcomesOverride && (
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#EDF7F4] border border-[#CBE8DF] font-mono text-[10px] text-[#157363]">
                      Live Comps Multiples Active
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setVrOutcomesOverride(null);
                        setExitCompsAppliedNote(null);
                      }}
                      className="px-2 py-0.5 rounded bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[10px] text-[#66625A] hover:text-[#1C1B18]"
                    >
                      Reset Multiples
                    </button>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#FAF8F3] text-[#7D786F] text-[10px] uppercase border-b border-[#EFECE4]">
                    <tr>
                      <th className="px-3.5 py-2.5">Outcome Scenario</th>
                      <th className="px-3.5 py-2.5">Prob %</th>
                      <th className="px-3.5 py-2.5">Exit Rev</th>
                      <th className="px-3.5 py-2.5">EV Mult</th>
                      <th className="px-3.5 py-2.5">Exit Own %</th>
                      <th className="px-3.5 py-2.5">Proceeds</th>
                      <th className="px-3.5 py-2.5">MOIC</th>
                      <th className="px-3.5 py-2.5">Scenario IRR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {liveVenture.outcomes.map((o) => (
                      <tr key={o.id} className="hover:bg-[#FAF8F3] transition-colors">
                        <td className="px-3.5 py-2.5 font-sans text-[#1C1B18]">{o.outcome}</td>
                        <td className="px-3.5 py-2.5 text-[#A15C07]">{o.probabilityPct}%</td>
                        <td className="px-3.5 py-2.5 text-[#4F4C45]">{sym}{o.exitRevenue}{unit}</td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#254EDB]">{o.evMultiple}x</td>
                        <td className="px-3.5 py-2.5 text-[#4F4C45]">{o.ownershipAtExitPct}%</td>
                        <td className="px-3.5 py-2.5 text-[#157363]">{sym}{o.proceeds}{unit}</td>
                        <td className="px-3.5 py-2.5 font-bold text-[#1C1B18]">{o.moic}x</td>
                        <td className="px-3.5 py-2.5 text-[#7D786F]">{o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[11px] text-[#7D786F] leading-relaxed">{liveVenture.irrMethodologyNote}</p>

            {/* Feature #9: Live Exit Comps Triangulation Panel (SEC + Exa + Tavily) */}
            <div className="rounded-2xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-semibold">
                    <Building2 className="h-3.5 w-3.5" />
                    Exit Comparables &amp; Live Multiple Triangulation
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#1C1B18]">
                    Public-Peer &amp; M&amp;A Exit Multiples Benchmark
                  </h3>
                  <p className="text-xs text-[#4F4C45] leading-relaxed max-w-2xl">
                    Ground exit EV/Revenue multiples against live SEC filings, public peers, and M&amp;A transactions via Exa &amp; Tavily before committing to MOIC assumptions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exitCompsLoading}
                  onClick={() => void handleTriangulateExitComps()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition interactive-press disabled:opacity-60"
                >
                  {exitCompsLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" />
                  )}
                  {exitCompsLoading
                    ? 'Triangulating Comps...'
                    : 'Triangulate Live Exit Comps (SEC + Exa + Tavily)'}
                </button>
              </div>

              {exitCompsError && (
                <div className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] px-3.5 py-2.5 text-xs text-[#BE123C] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{exitCompsError}</span>
                </div>
              )}

              {exitCompsAppliedNote && (
                <div className="rounded-xl border border-[#CBE8DF] bg-[#EDF7F4] px-3.5 py-2.5 text-xs text-[#157363] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{exitCompsAppliedNote}</span>
                </div>
              )}

              {exitCompsData && (
                <div className="space-y-3.5">
                  {/* Sources Queried + Suggested Base / Bull Multiples + 1-Click Apply */}
                  <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-xs tabular-nums">
                        <span className="text-[#7D786F] text-[10px] uppercase">Suggested Base:</span>
                        <strong className="text-[#157363]">
                          {exitCompsData.suggestedBaseMultiple !== null
                            ? `${exitCompsData.suggestedBaseMultiple.toFixed(2)}x EV/Rev`
                            : 'N/A'}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-xs tabular-nums">
                        <span className="text-[#7D786F] text-[10px] uppercase">Suggested Bull:</span>
                        <strong className="text-[#254EDB]">
                          {exitCompsData.suggestedBullMultiple !== null
                            ? `${exitCompsData.suggestedBullMultiple.toFixed(2)}x EV/Rev`
                            : 'N/A'}
                        </strong>
                      </span>
                      {exitCompsData.sourcesQueried.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {exitCompsData.sourcesQueried.map((src) => (
                            <span
                              key={src}
                              className="px-2 py-0.5 rounded bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[10px] text-[#4F4C45]"
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        exitCompsApplying ||
                        (exitCompsData.suggestedBaseMultiple === null &&
                          exitCompsData.suggestedBullMultiple === null)
                      }
                      onClick={() => void handleApplyExitCompsToMoic()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] text-xs font-semibold transition interactive-press disabled:opacity-50"
                    >
                      {exitCompsApplying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                      Apply Comps to MOIC Model
                    </button>
                  </div>

                  {exitCompsData.methodologyNote && (
                    <p className="text-[11px] text-[#4F4C45] leading-relaxed">
                      <strong className="text-[#1C1B18]">Methodology:</strong>{' '}
                      {exitCompsData.methodologyNote}
                    </p>
                  )}

                  {exitCompsData.comparables.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D5CEC0] bg-white p-4 text-xs text-[#7D786F]">
                      No live public-peer or M&amp;A comparables returned by connected sources — zero synthetic multiples fabricated.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl bg-white">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead className="bg-[#FAF8F3] text-[#7D786F] font-mono text-[10px] uppercase border-b border-[#EFECE4]">
                          <tr>
                            <th className="px-3.5 py-2.5">Peer / Transaction</th>
                            <th className="px-3.5 py-2.5">Multiple</th>
                            <th className="px-3.5 py-2.5">Revenue / EV Note &amp; Relevance</th>
                            <th className="px-3.5 py-2.5">Epistemic</th>
                            <th className="px-3.5 py-2.5">Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFECE4]">
                          {exitCompsData.comparables.map((comp, idx) => {
                            const tag = normalizeEvidenceTag(comp.epistemicTag);
                            return (
                              <tr key={`${comp.company}-${idx}`} className="hover:bg-[#FAF8F3] transition-colors">
                                <td className="px-3.5 py-2.5 align-top">
                                  <div className="font-semibold text-[#1C1B18]">{comp.company}</div>
                                  <div className="font-mono text-[10px] text-[#7D786F]">
                                    {comp.transactionOrPeerType}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 align-top font-mono tabular-nums whitespace-nowrap">
                                  <div className="font-bold text-[#254EDB]">{comp.multipleRange}</div>
                                  {typeof comp.multipleMidpoint === 'number' &&
                                    Number.isFinite(comp.multipleMidpoint) && (
                                      <div className="text-[10px] text-[#7D786F]">
                                        Mid: {comp.multipleMidpoint.toFixed(2)}x
                                      </div>
                                    )}
                                </td>
                                <td className="px-3.5 py-2.5 align-top space-y-1 max-w-md">
                                  <div className="text-[#1C1B18]">{comp.revenueOrEvNote}</div>
                                  <div className="text-[11px] text-[#4F4C45]">
                                    {comp.relevanceToThesis}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 align-top">
                                  <span
                                    title={EVIDENCE_TAG_LABELS[tag]}
                                    className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${EVIDENCE_TAG_COLORS[tag]}`}
                                  >
                                    [{tag}]
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 align-top">
                                  {isSafeHttpUrl(comp.sourceUrl) ? (
                                    <a
                                      href={comp.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] text-[#254EDB] hover:underline max-w-[180px]"
                                      title={comp.sourceTitle || comp.sourceUrl}
                                    >
                                      <span className="truncate">
                                        {comp.sourceTitle || 'Source'}
                                      </span>
                                      <ExternalLink className="h-3 w-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="text-[11px] text-[#7D786F]">
                                      {comp.sourceTitle || 'Recorded source'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Existing Thesis Baseline Exit Comparables */}
              {thesis.exitComparables.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#EFECE4]">
                  <div className="font-mono text-[10px] uppercase text-[#7D786F]">
                    Recorded Thesis Exit Comparables ({thesis.exitComparables.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {thesis.exitComparables.map((ec, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#1C1B18]">{ec.transaction}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] shrink-0 ${EVIDENCE_TAG_COLORS[ec.tag]}`}
                          >
                            [{ec.tag}]
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#157363] tabular-nums">
                          {ec.figure}
                        </div>
                        <div className="text-[11px] text-[#4F4C45] leading-relaxed">{ec.adjustment}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2D Sensitivity Grid: AOV vs CAC */}
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">
                {liveUnitEcon.sensitivityGrids.aovByCac.title}
              </div>
              <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#FAF8F3] text-[#7D786F] border-b border-[#EFECE4]">
                    <tr>
                      <th className="px-3.5 py-2.5">
                        {liveUnitEcon.sensitivityGrids.aovByCac.rowLabel} \ {liveUnitEcon.sensitivityGrids.aovByCac.colLabel}
                      </th>
                      {liveUnitEcon.sensitivityGrids.aovByCac.colValues.map((cv) => (
                        <th key={cv} className="px-3.5 py-2.5">{cv}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {liveUnitEcon.sensitivityGrids.aovByCac.rowValues.map((rv, rIdx) => (
                      <tr key={rv} className="hover:bg-[#FAF8F3] transition-colors">
                        <td className="px-3.5 py-2.5 font-bold text-[#1C1B18]">{rv}</td>
                        {liveUnitEcon.sensitivityGrids.aovByCac.cells[rIdx].map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3.5 py-2.5 ${
                              cell.status === 'strong'
                                ? 'text-[#157363]'
                                : cell.status === 'marginal'
                                  ? 'text-[#A15C07]'
                                  : 'text-[#BE123C]'
                            }`}
                          >
                            {cell.formatted}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Seeded Monte Carlo Tornado Verdict-Flip Summary */}
            <div className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 sm:p-5 space-y-3 text-xs tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">
                  Seeded Mulberry32 Robustness &amp; Verdict-Flip Lab (Seed {mcSeed} · {liveRobustness.iterations} runs)
                </span>
                <input
                  type="number"
                  value={mcSeed}
                  onChange={(e) => setMcSeed(Number(e.target.value) || 42)}
                  className="w-24 px-2.5 py-1 rounded-lg bg-white border border-[#E6E1D6] font-mono text-[11px] text-[#1C1B18] tabular-nums"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {liveRobustness.tornadoVariables.map((tv) => (
                  <div key={tv.variable} className="rounded-xl bg-white p-3.5 border border-[#E6E1D6]/90">
                    <div className="font-semibold text-[#1C1B18]">{tv.variable}</div>
                    <div className="text-[11px] text-[#4F4C45] tabular-nums mt-0.5">
                      Low {tv.lowMetric} → Base {tv.baseMetric} → High {tv.highMetric} ({tv.metricImpacted})
                    </div>
                    <div className="text-[10px] font-mono text-[#A15C07] mt-1 tabular-nums">{tv.verdictFlipThreshold}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMPANY UNIVERSE, VISUAL MARKET MAP, SCREENING FUNNEL & LIVE RUBRIC RE-RANKER */}
      {activeTab === 'companies' && (
        <div className="space-y-6">
          {/* View Toggle: Market Map | Funnel & Quadrant | All */}
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-[#254EDB]" />
              <span className="text-xs font-semibold text-[#1C1B18]">
                Universe Visualization Mode
              </span>
              <span className="font-mono text-[10px] text-[#7D786F] tabular-nums">
                ({liveCompanies.length} indexed)
              </span>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2EFE8] border border-[#E6E1D6]">
              {(
                [
                  { id: 'all', label: 'All Views' },
                  { id: 'market_map', label: 'Market Map' },
                  { id: 'funnel_quadrant', label: 'Funnel & Quadrant' },
                ] as Array<{ id: CompaniesVisualMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setCompaniesVisualMode(mode.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    companiesVisualMode === mode.id
                      ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                      : 'text-[#66625A] hover:text-[#1C1B18]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Feature #2: Interactive Visual Market Map */}
          {(companiesVisualMode === 'all' || companiesVisualMode === 'market_map') && (
            <MarketMapV5
              companies={liveCompanies}
              v4Scoring={thesis.v4Scoring}
              industry={thesis.industry}
              selectedCompanyId={selectedCompanyId}
              onSelectCompany={(id) =>
                setSelectedCompanyId((prev) => (prev === id ? null : id))
              }
            />
          )}

          {/* Interactive Multi-Gate Screening Funnel & Quadrant Scatter */}
          {(companiesVisualMode === 'all' || companiesVisualMode === 'funnel_quadrant') && (
            <>
              <ScreeningFunnelVisualizer
                screeningFunnel={thesis.screeningFunnel}
                companies={liveCompanies}
                safeBucket={thesis.rankingAnalysis.safeBucket}
                v4Scoring={thesis.v4Scoring}
                onSelectCompany={(id) => setSelectedCompanyId(id)}
              />

              <OpportunityConfidenceQuadrantChart
                companies={liveCompanies}
                v4Scoring={thesis.v4Scoring}
                selectedCompanyId={selectedCompanyId}
                onSelectCompany={(id) => setSelectedCompanyId(id)}
              />
            </>
          )}

          {/* Click-to-Inspect Company Decision Rationale Drawer */}
          {selectedCompanyDetail && (
            <section className="espresso-card rounded-2xl p-5 sm:p-6 border-[#D6E0FF] bg-[#FCFBF7] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-semibold">
                      Company Decision Rationale Inspector
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${
                        DISPOSITION_META[selectedCompanyDetail.disposition].badgeCls
                      }`}
                    >
                      {DISPOSITION_META[selectedCompanyDetail.disposition].label}
                    </span>
                    {(selectedCompanyDetail.v4Score?.stealthProtected ||
                      selectedCompanyDetail.company.sparseDataProtected) && (
                      <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] border border-[#D6E0FF] font-mono text-[10px] text-[#254EDB]">
                        Stealth-Protected
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#1C1B18]">
                    {selectedCompanyDetail.company.companyName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                    <span className="text-[#7D786F]">
                      {selectedCompanyDetail.company.subCategory} · {selectedCompanyDetail.company.stage} ·{' '}
                      {selectedCompanyDetail.company.geography}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#EEF2FF] border border-[#D6E0FF] font-mono text-[10.5px] font-semibold text-[#254EDB] tabular-nums">
                      Thesis Alignment:{' '}
                      {Math.round(
                        selectedCompanyDetail.v4Score?.decisionRationaleV5?.thesisAlignmentScore ??
                          selectedCompanyDetail.v4Score?.dimensions.fundFit ??
                          selectedCompanyDetail.company.centreScore
                      )}
                      /100
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#EDF7F4] border border-[#CBE8DF] font-mono text-[10.5px] font-semibold text-[#157363] tabular-nums">
                      Evidence Confidence:{' '}
                      {Math.round(
                        selectedCompanyDetail.v4Score?.dimensions.evidenceConfidence ??
                          selectedCompanyDetail.company.knownWeightPct
                      )}
                      /100 ({selectedCompanyDetail.v4Score?.decisionRationaleV5?.confidenceLevel ?? `${selectedCompanyDetail.company.knownWeightPct}% known`})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingWatchlistId === selectedCompanyDetail.company.id}
                    onClick={() => void handleSaveCompanyToOrgWatchlist(selectedCompanyDetail.company)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-[11px] font-medium interactive-press disabled:opacity-60"
                  >
                    {savingWatchlistId === selectedCompanyDetail.company.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Target className="h-3.5 w-3.5" />
                    )}
                    Save to Watchlist
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompareCompany(selectedCompanyDetail.company.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] hover:border-[#1F1E1B] text-[11px] font-medium text-[#1C1B18] interactive-press"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    {compareCompanyIds.includes(selectedCompanyDetail.company.id) ? 'Comparing' : 'Compare'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCompanyId(null)}
                    className="p-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#7D786F] hover:text-[#1C1B18] interactive-press"
                    aria-label="Close company inspector"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Cross-Module Contextual Handoffs (Zero Re-Entry Across All 6 Products) */}
              {onOpenCrossModule && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-[#EFECE4] text-[11px]">
                  <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#7D786F] mr-1">
                    Open in Module:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCrossModule('commercial-signals', {
                        companyName: selectedCompanyDetail.company.companyName,
                        thesisId: thesis.id,
                      })
                    }
                    className="px-2.5 py-1 rounded-md bg-white border border-[#E6E1D6] hover:border-[#157363] text-[#157363] font-medium interactive-press"
                  >
                    Commercial Signals →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCrossModule('deal-intelligence', {
                        companyName: selectedCompanyDetail.company.companyName,
                        thesisId: thesis.id,
                      })
                    }
                    className="px-2.5 py-1 rounded-md bg-white border border-[#E6E1D6] hover:border-[#254EDB] text-[#254EDB] font-medium interactive-press"
                  >
                    Evaluate in Deal Room →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCrossModule('financial-modelling', {
                        companyName: selectedCompanyDetail.company.companyName,
                        thesisId: thesis.id,
                      })
                    }
                    className="px-2.5 py-1 rounded-md bg-white border border-[#E6E1D6] hover:border-[#1C1B18] text-[#1C1B18] font-medium interactive-press"
                  >
                    Model Investment →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCrossModule('ic-pack', {
                        companyName: selectedCompanyDetail.company.companyName,
                        thesisId: thesis.id,
                      })
                    }
                    className="px-2.5 py-1 rounded-md bg-[#1F1E1B] hover:bg-[#2F2D28] text-white font-medium interactive-press"
                  >
                    Create IC Pack →
                  </button>
                </div>
              )}

              {/* 4 Explicit Investment Diligence Blocks (Never Drop Missing Info / Unknowns!) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">
                    Why It Matched Thesis
                  </div>
                  {(selectedCompanyDetail.v4Score?.decisionRationaleV5?.whyItMatched?.length ?? 0) > 0 ? (
                    selectedCompanyDetail.v4Score!.decisionRationaleV5!.whyItMatched!.map((w, i) => (
                      <div key={i} className="text-[#4F4C45] leading-relaxed">• {w}</div>
                    ))
                  ) : (
                    <div className="text-[#4F4C45] leading-relaxed">
                      {selectedCompanyDetail.v4Score?.decisionRationaleV5?.headlineReason ||
                        `${selectedCompanyDetail.company.subCategory} operating in ${selectedCompanyDetail.company.geography} (${selectedCompanyDetail.company.stage}).`}
                    </div>
                  )}
                </div>
                <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">
                    Investment Positives
                  </div>
                  {(
                    selectedCompanyDetail.v4Score?.decisionRationaleV5?.positiveSignals ??
                    selectedCompanyDetail.v4Score?.decisionRationaleV5?.strengthFactors ??
                    []
                  ).length > 0 ? (
                    (
                      selectedCompanyDetail.v4Score?.decisionRationaleV5?.positiveSignals ??
                      selectedCompanyDetail.v4Score?.decisionRationaleV5?.strengthFactors ??
                      []
                    ).map((s, i) => <div key={i} className="text-[#4F4C45] leading-relaxed">• {s}</div>)
                  ) : (
                    <div className="text-[#4F4C45] leading-relaxed">{selectedCompanyDetail.company.revenueSummary}</div>
                  )}
                </div>
                <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#BE123C] font-semibold">
                    Investment Concerns
                  </div>
                  {(
                    selectedCompanyDetail.v4Score?.decisionRationaleV5?.negativeSignals ??
                    selectedCompanyDetail.v4Score?.decisionRationaleV5?.riskOrGapFactors ??
                    []
                  ).length > 0 ? (
                    (
                      selectedCompanyDetail.v4Score?.decisionRationaleV5?.negativeSignals ??
                      selectedCompanyDetail.v4Score?.decisionRationaleV5?.riskOrGapFactors ??
                      []
                    ).map((r, i) => <div key={i} className="text-[#4F4C45] leading-relaxed">• {r}</div>)
                  ) : (
                    <div className="text-[#7D786F]">Verify unit economics, repeat cohorts &amp; distribution concentration.</div>
                  )}
                </div>
                <div className="rounded-xl border border-[#F6DFB1] bg-[#FEF6E7]/65 p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">
                    Missing Information ({selectedCompanyDetail.company.knownUnknowns.length})
                  </div>
                  {(
                    selectedCompanyDetail.v4Score?.decisionRationaleV5?.missingInformation?.length
                      ? selectedCompanyDetail.v4Score.decisionRationaleV5.missingInformation
                      : selectedCompanyDetail.company.knownUnknowns
                  ).length === 0 ? (
                    <div className="text-[#7D786F]">No open diligence gaps logged.</div>
                  ) : (
                    (
                      selectedCompanyDetail.v4Score?.decisionRationaleV5?.missingInformation?.length
                        ? selectedCompanyDetail.v4Score.decisionRationaleV5.missingInformation
                        : selectedCompanyDetail.company.knownUnknowns
                    )
                      .slice(0, 5)
                      .map((u, i) => <div key={i} className="text-[#4F4C45] leading-relaxed">• {u}</div>)
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Inline 2-Company Side-by-Side Comparison Card */}
          {compareCompanyIds.length === 2 && (() => {
            const pair = compareCompanyIds
              .map((cid) => liveCompanies.find((x) => x.id === cid))
              .filter((x): x is (typeof liveCompanies)[number] => Boolean(x));
            if (pair.length !== 2) return null;
            return (
              <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#1C1B18] flex items-center gap-1.5">
                    <GitCompare className="h-3.5 w-3.5" />
                    Inline Side-by-Side Startup Comparison
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareCompanyIds([])}
                    className="text-xs text-[#7D786F] hover:text-[#1C1B18]"
                  >
                    Clear comparison
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {pair.map((co) => {
                    const v4 = matchCompanyV4Score(co, thesis.v4Scoring);
                    const align = Math.round(v4?.decisionRationaleV5?.thesisAlignmentScore ?? v4?.dimensions.fundFit ?? co.centreScore);
                    const conf = Math.round(v4?.dimensions.evidenceConfidence ?? co.knownWeightPct);
                    return (
                      <div key={co.id} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-display text-base font-semibold text-[#1C1B18]">{co.companyName}</div>
                            <div className="text-[11px] text-[#66625A]">{co.subCategory} · {co.stage} · {co.geography}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleSaveCompanyToOrgWatchlist(co)}
                            className="px-2.5 py-1 rounded-md bg-[#1F1E1B] text-white text-[10.5px] font-medium hover:bg-[#2F2D28]"
                          >
                            Save
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 font-mono">
                          <div className="rounded-lg bg-white border border-[#E6E1D6]/90 p-2.5">
                            <div className="text-[9.5px] text-[#7D786F]">THESIS ALIGNMENT</div>
                            <div className="text-sm font-bold text-[#254EDB]">{align}/100</div>
                          </div>
                          <div className="rounded-lg bg-white border border-[#E6E1D6]/90 p-2.5">
                            <div className="text-[9.5px] text-[#7D786F]">EVIDENCE CONFIDENCE</div>
                            <div className="text-sm font-bold text-[#157363]">{conf}/100</div>
                          </div>
                        </div>
                        <div className="text-[11px] text-[#4F4C45]">
                          <strong className="text-[#1C1B18]">Revenue / Funding:</strong> {co.revenueSummary} · {co.fundingSummary}
                        </div>
                        <div className="text-[11px] text-[#157363]">
                          <strong>Top Positive:</strong> {v4?.decisionRationaleV5?.positiveSignals?.[0] || v4?.decisionRationaleV5?.strengthFactors?.[0] || 'Matches category wedge'}
                        </div>
                        <div className="text-[11px] text-[#A15C07]">
                          <strong>Key Missing Info:</strong> {v4?.decisionRationaleV5?.missingInformation?.[0] || co.knownUnknowns?.[0] || 'Audited repeat cohorts'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Live Weight Sliders */}
          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-base font-semibold text-[#1C1B18]">
                Live Rubric Weight Sensitivity Re-Ranker (Sum: {totalLiveWeight}%)
              </div>
              <button
                type="button"
                disabled={savingMutation || totalLiveWeight !== 100}
                onClick={() => void handleSaveFinancialsAndWeights()}
                className="px-3.5 py-1.5 rounded-lg bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold interactive-press disabled:opacity-50"
              >
                Persist Rubric Weights
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-7 gap-2.5 text-xs">
              {liveCriteria.map((crit) => (
                <label key={crit.key} className="rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 p-3 space-y-1">
                  <span className="block font-mono text-[10px] text-[#A15C07]">{crit.key} · {crit.weightPct}%</span>
                  <span className="block text-[10px] text-[#7D786F] truncate">{crit.label}</span>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={crit.weightPct}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setLiveCriteria((prev) =>
                        prev.map((c) => (c.key === crit.key ? { ...c, weightPct: v } : c))
                      );
                    }}
                    className="w-full accent-[#254EDB]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Ranked Universe Table */}
          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 overflow-x-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-sm font-semibold text-[#1C1B18]">
                Uncertainty-Bounded Ranked Universe ({liveCompanies.length})
              </div>
              <span className="font-mono text-[10px] text-[#7D786F]">
                Click any row to highlight in Quadrant &amp; inspect decision rationale
              </span>
            </div>

            {liveCompanies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D5CEC0] bg-[#FAF8F3] p-6 text-center text-xs text-[#7D786F]">
                No real startups indexed for this thesis yet — zero synthetic rows fabricated.
              </div>
            ) : (
              <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-[#FAF8F3] text-[#7D786F] font-mono text-[10px] uppercase border-b border-[#EFECE4]">
                    <tr>
                      <th className="px-3.5 py-2.5">#</th>
                      <th className="px-3.5 py-2.5">Company</th>
                      <th className="px-3.5 py-2.5">Disposition &amp; Funnel</th>
                      <th className="px-3.5 py-2.5">Live Rubric Score</th>
                      <th className="px-3.5 py-2.5">Evidence Confidence</th>
                      <th className="px-3.5 py-2.5">Revenue / Funding</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {liveCompanies.map((c, idx) => {
                      const v4 = matchCompanyV4Score(c, thesis.v4Scoring);
                      const disp = resolveCompanyDisposition(c, v4);
                      const dispMeta = DISPOSITION_META[disp];
                      const isSelected = c.id === selectedCompanyId;
                      const isComparing = compareCompanyIds.includes(c.id);
                      const liveRubricScore = Math.round(c.centreScore);
                      const v4AlignmentScore = v4
                        ? Math.round(
                            v4.decisionRationaleV5?.thesisAlignmentScore ?? v4.dimensions.fundFit
                          )
                        : null;
                      const confidenceScore = Math.round(
                        v4?.dimensions.evidenceConfidence ?? c.knownWeightPct
                      );
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedCompanyId(isSelected ? null : c.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#EEF2FF]/75 ring-1 ring-inset ring-[#D6E0FF]'
                              : 'hover:bg-[#FAF8F3]'
                          }`}
                        >
                          <td className="px-3.5 py-3 font-mono text-[#7D786F] tabular-nums">{idx + 1}</td>
                          <td className="px-3.5 py-3">
                            <div className="font-semibold text-[#1C1B18]">{c.companyName}</div>
                            <div className="text-[10px] text-[#7D786F]">{c.subCategory} · {c.stage} · {c.geography}</div>
                          </td>
                          <td className="px-3.5 py-3 space-y-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${dispMeta.badgeCls}`}
                            >
                              {dispMeta.shortLabel}
                            </span>
                            <div className="font-mono text-[9.5px] uppercase text-[#7D786F]">
                              {c.funnelStatus.replace(/_/g, ' ')}
                              {(v4?.stealthProtected || c.sparseDataProtected) && ' · Stealth'}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 font-mono font-bold text-[#254EDB] tabular-nums">
                            {liveRubricScore}/100
                            <div className="text-[9.5px] font-normal text-[#7D786F]">
                              [{c.minScore}–{c.maxScore}]
                              {v4AlignmentScore !== null && (
                                <span className="ml-1.5 text-[#66625A]">· V4 Align {v4AlignmentScore}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 font-mono font-semibold text-[#157363] tabular-nums">
                            {confidenceScore}/100
                            <div className="text-[9.5px] font-normal text-[#7D786F]">{c.knownWeightPct}% cov.</div>
                          </td>
                          <td className="px-3.5 py-3 text-[#4F4C45] max-w-xs truncate">{c.revenueSummary}</td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => toggleCompareCompany(c.id)}
                              className={`px-2 py-1 rounded text-[10px] font-medium border mr-1 transition interactive-press ${
                                isComparing
                                  ? 'bg-[#1F1E1B] text-white border-[#1F1E1B]'
                                  : 'bg-white text-[#4F4C45] border-[#E6E1D6] hover:border-[#1F1E1B]'
                              }`}
                            >
                              {isComparing ? 'Selected' : 'Compare'}
                            </button>
                            <button
                              type="button"
                              disabled={savingWatchlistId === c.id}
                              onClick={() => void handleSaveCompanyToOrgWatchlist(c)}
                              className="px-2 py-1 rounded text-[10px] font-medium bg-[#FAF8F3] border border-[#E6E1D6] hover:bg-[#1F1E1B] hover:border-[#1F1E1B] text-[#1C1B18] hover:text-white transition interactive-press disabled:opacity-50"
                            >
                              {savingWatchlistId === c.id ? '...' : 'Save'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Deep Investment Memos */}
          {thesis.investmentMemos.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {thesis.investmentMemos.map((memo) => (
                <div key={memo.companyId} className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#1C1B18]">{memo.companyName}</h3>
                      <p className="text-xs text-[#7D786F]">{memo.subtitle}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-[#EDF7F4] border border-[#CBE8DF] text-[#157363] font-mono text-[10px]">
                      {memo.verdictBadge}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {memo.lines.slice(0, 6).map((l, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 border-b border-[#EFECE4] pb-1.5 last:border-0">
                        <div className="leading-relaxed">
                          <strong className="text-[#A15C07]">{l.item}:</strong>{' '}
                          <span className="text-[#4F4C45]">{l.content}</span>
                        </div>
                        <span className={`px-1 rounded border font-mono text-[9px] shrink-0 ${EVIDENCE_TAG_COLORS[l.tag]}`}>
                          [{l.tag}]
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4 (V4/V5): DEVIL'S ADVOCATE 7-POINT SCORECARD + THESIS ASSASSINATION ENGINE (/api/assassinate) */}
      {activeTab === 'assassination' && (
        <div className="space-y-6">
          {/* Mandatory 7-Question Devil's Advocate Pre-IC Scorecard */}
          <DevilsAdvocateScorecard
            key={`da-${thesis.id}`}
            review={thesis.v5DevilsAdvocate}
            onRunAssassination={() => void handleRunAssassination()}
            runningAssassination={runningAssassination}
          />

          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#BE123C]">
                Adversarial Thesis Assassination Engine (POST /api/assassinate)
              </span>
              <h2 className="font-display text-xl font-semibold text-[#1C1B18] mt-0.5 flex items-center gap-2">
                <Flame className="h-5 w-5 text-[#BE123C]" />
                Disproof Stress Test, Downside Math &amp; Investability Verdict
              </h2>
              <p className="text-xs text-[#4F4C45] leading-relaxed mt-1">
                Actively attempts to disprove this thesis across 9 pillars and explicitly supports a <code className="font-mono text-[#BE123C]">not_investable</code> verdict when unit economics or fund math break.
              </p>
            </div>
            <button
              type="button"
              disabled={runningAssassination}
              onClick={() => void handleRunAssassination()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDF2F4] hover:bg-[#FCE4E8] text-[#BE123C] border border-[#F8CFD7] font-semibold text-xs transition interactive-press disabled:opacity-60"
            >
              {runningAssassination ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flame className="h-3.5 w-3.5" />}
              {assassination ? 'Re-Run Thesis Assassination' : 'Run Thesis Assassination'}
            </button>
          </div>

          {!assassination ? (
            <div className="p-6 rounded-xl bg-[#FAF8F3] border border-dashed border-[#D5CEC0] text-center text-xs text-[#7D786F]">
              Click &ldquo;Run Thesis Assassination&rdquo; to execute counterargument generation, downside financial stress, and investability verdict checks.
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-4 sm:p-5 rounded-xl border space-y-2 ${
                  assassination.doNotInvest ? 'bg-[#FDF2F4] border-[#F8CFD7]' : 'bg-[#FAF8F3] border-[#E6E1D6]/90'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-2.5 py-1 rounded-full border font-mono text-xs font-bold ${VERDICT_BADGE_STYLE[assassination.investabilityVerdict].cls}`}>
                    {VERDICT_BADGE_STYLE[assassination.investabilityVerdict].label}
                  </span>
                  <span className="font-mono text-[11px] text-[#A15C07]">
                    Conviction: {assassination.priorConviction} → {assassination.revisedConviction}
                    {assassination.convictionDowngraded ? ' (DOWNGRADED)' : ''}
                  </span>
                </div>
                <p className="text-xs text-[#4F4C45] leading-relaxed">{assassination.verdictRationale}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90">
                  <div className="text-[10px] text-[#7D786F]">Stressed CM %</div>
                  <div className="font-serif text-xl font-medium text-[#254EDB] tabular-nums mt-0.5">
                    {assassination.financialDownsideStress.stressedContributionMarginPct !== null
                      ? `${assassination.financialDownsideStress.stressedContributionMarginPct}%`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90">
                  <div className="text-[10px] text-[#7D786F]">Stressed LTV:CAC</div>
                  <div className="font-serif text-xl font-medium text-[#A15C07] tabular-nums mt-0.5">
                    {assassination.financialDownsideStress.stressedLtvToBlendedCac !== null
                      ? `${assassination.financialDownsideStress.stressedLtvToBlendedCac}x`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90">
                  <div className="text-[10px] text-[#7D786F]">Stressed MOIC</div>
                  <div className="font-serif text-xl font-medium text-[#BE123C] tabular-nums mt-0.5">
                    {assassination.financialDownsideStress.stressedExpectedMoic !== null
                      ? `${assassination.financialDownsideStress.stressedExpectedMoic}x`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90">
                  <div className="text-[10px] text-[#7D786F]">Breaks Unit / Fund?</div>
                  <div className="text-xs font-semibold text-[#1C1B18] mt-1.5">
                    UE: {assassination.financialDownsideStress.downsideBreaksUnitEconomics ? 'YES' : 'NO'} · Fund:{' '}
                    {assassination.financialDownsideStress.downsideBreaksFundMath ? 'YES' : 'NO'}
                  </div>
                </div>
              </div>

              {assassination.fatalFlaws.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FDF2F4] border border-[#F8CFD7] space-y-1.5 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#BE123C] font-semibold">
                    Fatal Flaws Identified ({assassination.fatalFlaws.length})
                  </div>
                  {assassination.fatalFlaws.map((flaw, i) => (
                    <div key={i} className="text-[#4F4C45] leading-relaxed">• {flaw}</div>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">
                  Adversarial Counterarguments &amp; Counter-Evidence ({assassination.challenges.length})
                </div>
                {assassination.challenges.map((ch) => (
                  <div key={ch.id} className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#254EDB]">
                        {ch.pillar.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase ${
                          ch.severity === 'fatal'
                            ? 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]'
                            : ch.severity === 'severe'
                              ? 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]'
                              : 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]'
                        }`}
                      >
                        {ch.severity}
                      </span>
                    </div>
                    <div className="font-semibold text-[#1C1B18]">Claim Challenged: {ch.challengedClaim}</div>
                    <div className="text-[#BE123C] leading-relaxed">
                      <strong>Counterargument:</strong> {ch.strongestCounterargument}
                    </div>
                    <div className="text-[#A15C07] leading-relaxed">
                      <strong>Financial Implication:</strong> {ch.financialImplication}
                    </div>
                    <div className="text-[#157363] leading-relaxed">
                      <strong>Falsification Condition:</strong> {ch.falsificationCondition}
                    </div>
                    {ch.counterEvidence.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#EFECE4]">
                        {ch.counterEvidence.map((ce, idx) => (
                          <div key={idx} className="text-[11px] text-[#4F4C45] flex items-center justify-between gap-2">
                            <span>• {ce.summary} ({ce.source})</span>
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${EPISTEMIC_V4_BADGES[ce.epistemicClass]?.style ?? ''}`}>
                              {EPISTEMIC_V4_BADGES[ce.epistemicClass]?.code ?? 'UNK'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
        </div>
      )}

      {/* TAB 5 (V4): INFORMATION VALUE (VOI) ENGINE (/api/info-value) */}
      {activeTab === 'voi' && (
        <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#157363]">
                Value-of-Information Diligence Engine (POST /api/info-value)
              </span>
              <h2 className="font-display text-xl font-semibold text-[#1C1B18] mt-0.5">
                Decision-Flipping Priority Questions, Founder Requests &amp; Interview Prompts
              </h2>
              <p className="font-mono text-[11px] text-[#A15C07] mt-1">
                Formula: VOI = (verdictFlipImpact × uncertaintyScore) ÷ verificationCost
              </p>
            </div>
            <button
              type="button"
              disabled={runningVoi}
              onClick={() => void handleRunInfoValue()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] font-semibold text-xs transition interactive-press disabled:opacity-60"
            >
              {runningVoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HelpCircle className="h-3.5 w-3.5" />}
              {voiPlan ? 'Refresh VOI Ranking' : 'Compute VOI Priorities'}
            </button>
          </div>

          {!voiPlan ? (
            <div className="p-6 rounded-xl bg-[#FAF8F3] border border-dashed border-[#D5CEC0] text-center text-xs text-[#7D786F]">
              Click &ldquo;Compute VOI Priorities&rdquo; to rank unanswered research gaps by verdict-flip impact and generate founder diligence checklists.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 sm:p-5 rounded-xl bg-[#EEF2FF]/70 border border-[#D6E0FF] text-xs text-[#4F4C45] leading-relaxed">
                <strong className="text-[#254EDB] font-mono uppercase text-[10px] block mb-1">
                  #1 Decision Bottleneck
                </strong>
                {voiPlan.topDecisionBottleneck}
              </div>

              <div className="overflow-x-auto border border-[#E6E1D6]/90 rounded-xl">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-[#FAF8F3] text-[#7D786F] font-mono text-[10px] uppercase border-b border-[#EFECE4]">
                    <tr>
                      <th className="px-3.5 py-2.5">#</th>
                      <th className="px-3.5 py-2.5">VOI Score</th>
                      <th className="px-3.5 py-2.5">Critical Diligence Question</th>
                      <th className="px-3.5 py-2.5">Channel</th>
                      <th className="px-3.5 py-2.5">Epistemic</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {voiPlan.prioritizedQuestions.map((item) => {
                      const eb = EPISTEMIC_V4_BADGES[item.currentEpistemicClass] ?? EPISTEMIC_V4_BADGES.unknown_information;
                      return (
                        <tr key={item.id} className="hover:bg-[#FAF8F3] transition-colors">
                          <td className="px-3.5 py-3 font-mono text-[#7D786F] tabular-nums">{item.rank}</td>
                          <td className="px-3.5 py-3 font-mono font-bold text-[#157363] tabular-nums">
                            {item.voiScore.toFixed(1)}
                            <div className="text-[9px] font-normal text-[#7D786F]">
                              Imp {item.verdictFlipImpact} · Unc {item.uncertaintyScore} · Cost {item.verificationCost}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-semibold text-[#1C1B18]">{item.question}</div>
                            <div className="text-[11px] text-[#4F4C45] mt-0.5 leading-relaxed">{item.decisionImpactExplanation}</div>
                          </td>
                          <td className="px-3.5 py-3 font-mono text-[10px] text-[#A15C07] whitespace-nowrap">
                            {item.recommendedChannel.replace(/_/g, ' ')}
                          </td>
                          <td className="px-3.5 py-3">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${eb.style}`}>
                              {eb.code}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">Founder Questions</div>
                  {voiPlan.founderQuestions.slice(0, 5).map((q, i) => (
                    <div key={i} className="text-[11.5px] text-[#4F4C45] leading-relaxed">• {q}</div>
                  ))}
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">Required Data-Room Docs</div>
                  {voiPlan.requiredDocuments.slice(0, 5).map((d, i) => (
                    <div key={i} className="text-[11.5px] text-[#4F4C45] leading-relaxed">• {d}</div>
                  ))}
                </div>
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">Customer &amp; Channel Prompts</div>
                  {voiPlan.customerAndChannelInterviewPrompts.slice(0, 5).map((p, i) => (
                    <div key={i} className="text-[11.5px] text-[#4F4C45] leading-relaxed">• {p}</div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 6: 24-QUESTION ADVERSARIAL RED-TEAM & PRIMARY RESEARCH DILIGENCE */}
      {activeTab === 'redteam' && (
        <div className="space-y-6">
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                Adversarial IC Red-Team ({thesis.redTeamReview.questions.length} Objections)
              </h2>
              <div className="flex flex-wrap gap-1">
                {redTeamAreas.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setQAreaFilter(area)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[10px] border transition ${
                      qAreaFilter === area
                        ? 'bg-[#1F1E1B] text-white border-[#1F1E1B] font-semibold'
                        : 'bg-[#FAF8F3] text-[#66625A] border-[#E6E1D6] hover:text-[#1C1B18]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredQuestions.map((q) => (
                <div key={q.id} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 sm:p-5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-[#254EDB] uppercase font-medium">
                      Q{q.number} · {q.area}
                    </span>
                    <span className="font-mono text-[10px] text-[#A15C07]">
                      Uncertainty: {q.uncertainty}
                    </span>
                  </div>
                  <div className="font-semibold text-[#1C1B18]">{q.question}</div>
                  <div className="text-[#BE123C] leading-relaxed">
                    <strong>Strongest Counter:</strong> {q.strongestCounter}
                  </div>
                  <div className="text-[#4F4C45] leading-relaxed">
                    <strong className="text-[#1C1B18]">Current Response:</strong> {q.response}
                  </div>
                  <div className="text-[#157363] leading-relaxed">
                    <strong>Verification Needed:</strong> {q.researchNeeded}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Primary Research Input Form -> Triggers Re-Evaluation */}
          <form onSubmit={handleAddPrimaryResearch} className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5">
            <h3 className="font-display text-lg font-semibold text-[#1C1B18]">
              Ingest Primary Research Evidence &amp; Recompute Thesis
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <input
                type="text"
                required
                value={prTitle}
                onChange={(e) => setPrTitle(e.target.value)}
                placeholder="Primary research title (e.g., 30-Parent Repeat Survey)"
                className="px-3 py-2 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
              />
              <select
                value={prSourceType}
                onChange={(e) => setPrSourceType(e.target.value as PrimaryResearchEntry['sourceType'])}
                className="px-3 py-2 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18]"
              >
                <option value="parent_or_customer_survey">Customer / Parent Survey</option>
                <option value="founder_data_room">Founder Data Room</option>
                <option value="mca_or_filing">MCA / Statutory Filing</option>
                <option value="channel_interview">Channel / Distributor Interview</option>
                <option value="shelf_audit">Shelf / Quick-Commerce Audit</option>
              </select>
              <select
                value={prTag}
                onChange={(e) => setPrTag(e.target.value as EvidenceTag)}
                className="px-3 py-2 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18]"
              >
                <option value="V">[V] Verified Primary Fact</option>
                <option value="F">[F] Founder / Company Reported</option>
                <option value="S">[S] Secondary Estimate</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={prSummary}
              onChange={(e) => setPrSummary(e.target.value)}
              placeholder="Verified quantitative findings, repeat rates, audited margin, or contradiction resolution..."
              className="w-full px-3 py-2 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-xs text-[#1C1B18] placeholder:text-[#969086]"
            />
            <button
              type="submit"
              disabled={savingMutation}
              className="px-4 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] text-xs font-semibold transition interactive-press"
            >
              Add Primary Evidence &amp; Recompute
            </button>
          </form>
        </div>
      )}

      {/* TAB 7: EVIDENCE REGISTER & PRIMARY DILIGENCE DOCUMENT INGESTION (FEATURE #7) */}
      {activeTab === 'evidence' && (
        <div className="space-y-6">
          {/* Feature #7: Primary Diligence Document Upload + Paste Fallback + Before/After Diff */}
          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-semibold">
                  <FileUp className="h-3.5 w-3.5" />
                  Primary Diligence Ingestion Engine (POST /api/theses/[id]/ingest-doc)
                </span>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1C1B18]">
                  Upload Primary Diligence Document &amp; Measure Thesis Impact
                </h2>
                <p className="text-xs text-[#4F4C45] leading-relaxed max-w-2xl">
                  Ingest a PDF founder deck, customer/channel interview transcript, survey CSV, or audited financial filing. Extracts strictly tagged facts (<code className="font-mono">[V]</code>/<code className="font-mono">[F]</code>/<code className="font-mono">[S]</code>) and computes a deterministic Before → After diff across MOIC, Contribution Margin, Unknowns, and Devil&apos;s Advocate Skepticism.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2EFE8] border border-[#E6E1D6]">
                <button
                  type="button"
                  onClick={() => setIngestMode('file')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    ingestMode === 'file'
                      ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                      : 'text-[#66625A] hover:text-[#1C1B18]'
                  }`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setIngestMode('paste')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    ingestMode === 'paste'
                      ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                      : 'text-[#66625A] hover:text-[#1C1B18]'
                  }`}
                >
                  Paste Text
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void handleIngestPrimaryDoc(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="block font-mono text-[10px] uppercase text-[#7D786F]">
                    Document Type
                  </span>
                  <select
                    value={ingestDocType}
                    onChange={(e) => setIngestDocType(e.target.value as PrimaryDocType)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18]"
                  >
                    <option value="founder_deck">PDF Founder Deck (founder_deck)</option>
                    <option value="interview_transcript">Interview Transcript (interview_transcript)</option>
                    <option value="survey_csv">Survey CSV (survey_csv)</option>
                    <option value="financial_filing">Audited Financial Filing (financial_filing)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block font-mono text-[10px] uppercase text-[#7D786F]">
                    Source Provenance Label
                  </span>
                  <input
                    type="text"
                    value={ingestSourceLabel}
                    onChange={(e) => setIngestSourceLabel(e.target.value)}
                    placeholder="e.g. FY25 Audited MCA Filing / 40-Parent Repeat Survey"
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
                  />
                </label>
              </div>

              {ingestMode === 'file' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIngestDragOver(true);
                  }}
                  onDragLeave={() => setIngestDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIngestDragOver(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) {
                      setIngestFile(dropped);
                      setIngestError(null);
                    }
                  }}
                  className={`rounded-xl border-2 border-dashed p-5 text-center transition ${
                    ingestDragOver
                      ? 'border-[#254EDB] bg-[#EEF2FF]/60'
                      : 'border-[#D5CEC0] bg-[#FAF8F3]'
                  }`}
                >
                  <input
                    id={`ingest-doc-input-${thesis.id}`}
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.tsv,.json,.doc,.docx"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      setIngestFile(picked);
                      setIngestError(null);
                    }}
                    className="sr-only"
                  />
                  <label
                    htmlFor={`ingest-doc-input-${thesis.id}`}
                    className="cursor-pointer flex flex-col items-center gap-1.5"
                  >
                    <Upload className="h-5 w-5 text-[#254EDB]" />
                    {ingestFile ? (
                      <>
                        <span className="text-xs font-semibold text-[#1C1B18]">
                          {ingestFile.name}{' '}
                          <span className="font-mono text-[10.5px] text-[#7D786F] tabular-nums">
                            ({(ingestFile.size / 1024).toFixed(1)} KB)
                          </span>
                        </span>
                        <span className="text-[11px] text-[#254EDB]">
                          Click to replace file or drop another document
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-xs font-semibold text-[#1C1B18]">
                          Drop a PDF, CSV, TXT, or transcript here — or click to browse
                        </span>
                        <span className="text-[11px] text-[#7D786F]">
                          Supports PDF Founder Decks, Interview Transcripts, Survey CSVs, and Financial Filings
                        </span>
                      </>
                    )}
                  </label>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <input
                    type="text"
                    value={ingestPasteFilename}
                    onChange={(e) => setIngestPasteFilename(e.target.value)}
                    placeholder={`Filename (optional, e.g. ${ingestDocType}.txt)`}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
                  />
                  <textarea
                    rows={5}
                    value={ingestPasteText}
                    onChange={(e) => setIngestPasteText(e.target.value)}
                    placeholder="Paste founder deck text, customer interview transcript, CSV survey rows, or financial filing notes (e.g. gross margin 61%, net AOV 1150, paid CAC 420, 12m repeat 2.4x)..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-xs font-mono text-[#1C1B18] placeholder:text-[#969086]"
                  />
                </div>
              )}

              {ingestError && (
                <div className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] px-3.5 py-2.5 text-xs text-[#BE123C] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{ingestError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[10px] text-[#7D786F]">
                  {thesis.readOnlyReference
                    ? 'Reference Benchmark Case: uploads run in non-destructive Reference Preview mode (clone workspace to persist).'
                    : 'Editable Workspace: extracted metrics update the thesis model and create a new version snapshot.'}
                </span>
                <button
                  type="submit"
                  disabled={
                    ingestingDoc ||
                    (ingestMode === 'file' ? !ingestFile : !ingestPasteText.trim())
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition interactive-press disabled:opacity-50"
                >
                  {ingestingDoc ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileUp className="h-3.5 w-3.5" />
                  )}
                  {ingestingDoc
                    ? 'Extracting & Recomputing...'
                    : 'Ingest Primary Document & Compute Diff'}
                </button>
              </div>
            </form>

            {/* Side-by-Side Before -> After Primary Evidence Diff Card + Extracted Facts */}
            {ingestResult && (
              <div className="rounded-2xl border border-[#D6E0FF] bg-[#FAF8F3] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-semibold">
                      Before → After Primary Evidence Impact Diff
                    </div>
                    <p className="text-xs text-[#1C1B18] font-medium">
                      {ingestResult.beforeAfterDiff.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ingestResult.readOnlyPreview ? (
                      <>
                        <span className="px-2.5 py-1 rounded-md bg-[#FEF6E7] border border-[#F6DFB1] font-mono text-[10px] font-semibold text-[#A15C07]">
                          Reference Preview (Not Persisted)
                        </span>
                        {thesis.readOnlyReference && (
                          <button
                            type="button"
                            disabled={isCloningRef}
                            onClick={onCloneReference}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1F1E1B] text-white text-[11px] font-semibold disabled:opacity-60"
                          >
                            <Copy className="h-3 w-3" />
                            Clone to Persist
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="px-2.5 py-1 rounded-md bg-[#EDF7F4] border border-[#CBE8DF] font-mono text-[10px] font-semibold text-[#157363]">
                        Persisted · Thesis v{ingestResult.updatedThesis.version}
                      </span>
                    )}
                  </div>
                </div>

                {/* 4 Side-by-Side Before -> After Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                  {(() => {
                    const diff = ingestResult.beforeAfterDiff;
                    const moicDelta = diff.afterMoic - diff.beforeMoic;
                    const cmDelta = diff.afterContributionMarginPct - diff.beforeContributionMarginPct;
                    const unkDelta = diff.afterUnknownCount - diff.beforeUnknownCount;
                    const skepDelta = diff.afterSkepticism - diff.beforeSkepticism;

                    const cards = [
                      {
                        label: 'Expected MOIC',
                        before: `${diff.beforeMoic.toFixed(2)}x`,
                        after: `${diff.afterMoic.toFixed(2)}x`,
                        deltaStr: formatSignedDelta(moicDelta, 'x', 2),
                        tone:
                          moicDelta > 0.005
                            ? 'text-[#157363] bg-[#EDF7F4] border-[#CBE8DF]'
                            : moicDelta < -0.005
                              ? 'text-[#BE123C] bg-[#FDF2F4] border-[#F8CFD7]'
                              : 'text-[#5F5B53] bg-[#F4F1EA] border-[#E6E1D6]',
                      },
                      {
                        label: 'Contribution Margin %',
                        before: `${diff.beforeContributionMarginPct.toFixed(1)}%`,
                        after: `${diff.afterContributionMarginPct.toFixed(1)}%`,
                        deltaStr: formatSignedDelta(cmDelta, ' pts', 1),
                        tone:
                          cmDelta > 0.05
                            ? 'text-[#157363] bg-[#EDF7F4] border-[#CBE8DF]'
                            : cmDelta < -0.05
                              ? 'text-[#BE123C] bg-[#FDF2F4] border-[#F8CFD7]'
                              : 'text-[#5F5B53] bg-[#F4F1EA] border-[#E6E1D6]',
                      },
                      {
                        label: 'Unknown Variables',
                        before: `${diff.beforeUnknownCount}`,
                        after: `${diff.afterUnknownCount}`,
                        deltaStr: formatSignedDelta(unkDelta, '', 0),
                        tone:
                          unkDelta < 0
                            ? 'text-[#157363] bg-[#EDF7F4] border-[#CBE8DF]'
                            : unkDelta > 0
                              ? 'text-[#A15C07] bg-[#FEF6E7] border-[#F6DFB1]'
                              : 'text-[#5F5B53] bg-[#F4F1EA] border-[#E6E1D6]',
                      },
                      {
                        label: "Devil's Adv. Skepticism",
                        before: `${diff.beforeSkepticism}/100`,
                        after: `${diff.afterSkepticism}/100`,
                        deltaStr: formatSignedDelta(skepDelta, ' pts', 0),
                        tone:
                          skepDelta < 0
                            ? 'text-[#157363] bg-[#EDF7F4] border-[#CBE8DF]'
                            : skepDelta > 0
                              ? 'text-[#BE123C] bg-[#FDF2F4] border-[#F8CFD7]'
                              : 'text-[#5F5B53] bg-[#F4F1EA] border-[#E6E1D6]',
                      },
                    ];

                    return cards.map((card) => (
                      <div
                        key={card.label}
                        className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase text-[#7D786F]">{card.label}</span>
                          <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${card.tone}`}>
                            {card.deltaStr}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <span className="text-[#7D786F]">{card.before}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#254EDB] shrink-0" />
                          <span className="font-bold text-[#1C1B18]">{card.after}</span>
                        </div>
                      </div>
                    ));
                  })()}
                </div>

                {/* Applied Model Variables */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-mono text-[10px] uppercase text-[#7D786F]">
                    Applied Variables:
                  </span>
                  {ingestResult.beforeAfterDiff.appliedVariables.length === 0 ? (
                    <span className="text-[11px] text-[#7D786F]">
                      None overwritten — facts recorded directly in Evidence Register.
                    </span>
                  ) : (
                    ingestResult.beforeAfterDiff.appliedVariables.map((v) => (
                      <span
                        key={v}
                        className="px-2 py-0.5 rounded-md bg-white border border-[#D6E0FF] font-mono text-[10px] text-[#254EDB]"
                      >
                        {v}
                      </span>
                    ))
                  )}
                </div>

                {/* Extracted Facts with Epistemic Tags */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">
                    Extracted Primary Facts ({ingestResult.extractedFacts.length})
                  </div>
                  {ingestResult.extractedFacts.length === 0 ? (
                    <div className="rounded-xl bg-white border border-dashed border-[#D5CEC0] p-3 text-xs text-[#7D786F]">
                      No structured facts extracted from this document.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {ingestResult.extractedFacts.map((fact, idx) => {
                        const tag = normalizeEvidenceTag(fact.tag);
                        return (
                          <div
                            key={idx}
                            className="rounded-xl bg-white border border-[#E6E1D6]/90 p-3.5 text-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <span className="font-semibold text-[#1C1B18] leading-snug">
                                {fact.claim}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {fact.metricKey && (
                                  <span className="px-2 py-0.5 rounded bg-[#FAF8F3] border border-[#E6E1D6] font-mono text-[10px] text-[#254EDB] tabular-nums">
                                    {fact.metricKey}
                                    {typeof fact.numericValue === 'number'
                                      ? `: ${fact.numericValue}${fact.unit ? ` ${fact.unit}` : ''}`
                                      : ''}
                                  </span>
                                )}
                                <span
                                  title={EVIDENCE_TAG_LABELS[tag]}
                                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${EVIDENCE_TAG_COLORS[tag]}`}
                                >
                                  [{tag}] {EVIDENCE_TAG_LABELS[tag]}
                                </span>
                              </div>
                            </div>
                            {fact.excerpt && (
                              <blockquote className="pl-3 border-l-2 border-[#D5CEC0] text-[11px] text-[#4F4C45] italic leading-relaxed">
                                &ldquo;{fact.excerpt}&rdquo;
                              </blockquote>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Inspectable Evidence Register */}
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                Inspectable Evidence Register ({filteredEvidence.length})
              </h2>
              <div className="flex flex-wrap gap-1">
                {(['ALL', 'V', 'F', 'S', 'I', 'A', 'H', 'U'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTagFilter(t)}
                    className={`px-2 py-1 rounded-md font-mono text-[10px] border transition ${
                      tagFilter === t
                        ? 'bg-[#1F1E1B] text-white border-[#1F1E1B] font-semibold'
                        : 'bg-[#FAF8F3] text-[#66625A] border-[#E6E1D6] hover:text-[#1C1B18]'
                    }`}
                  >
                    {t === 'ALL' ? 'ALL' : `[${t}] ${EVIDENCE_TAG_LABELS[t]}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredEvidence.map((item) => {
                const freshness = classifySourceFreshness(item.period);
                const freshnessBadge =
                  freshness === 'fresh'
                    ? { label: 'Fresh', cls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]' }
                    : freshness === 'aging'
                      ? { label: 'Aging', cls: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]' }
                      : freshness === 'stale'
                        ? { label: 'Stale', cls: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]' }
                        : null;
                return (
                  <div key={item.id} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#7D786F]">
                        {item.id} · {item.period || 'Period unstated'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {freshnessBadge && (
                          <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-semibold uppercase ${freshnessBadge.cls}`}>
                            {freshnessBadge.label}
                          </span>
                        )}
                        <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[item.tag]}`}>
                          [{item.tag}] {EVIDENCE_TAG_LABELS[item.tag]}
                        </span>
                      </div>
                    </div>
                    <div className="text-[#4F4C45] leading-relaxed">{item.claim}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D786F]">
                      <span>Source: {item.source}</span>
                      {isSafeHttpUrl(item.url) && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-[#254EDB] hover:underline"
                        >
                          Verify Source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8 (V4): THESIS EVOLUTION, LIVE CATALYST SCANNER, REVISION PROPOSALS & VERSION HISTORY */}
      {activeTab === 'versions' && (
        <div className="space-y-6">
          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#157363]">
                  Continuous Thesis Evolution Engine (/api/monitoring/evolution)
                </span>
                <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
                  Belief Evolution &amp; Incremental Revision Proposals
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={scanningCatalysts}
                  onClick={() => void handleScanLiveCatalysts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition interactive-press disabled:opacity-60"
                >
                  {scanningCatalysts ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Radio className="h-3.5 w-3.5" />
                  )}
                  {scanningCatalysts
                    ? 'Scanning Exa & Tavily...'
                    : 'Check for New Signals (Exa + Tavily)'}
                </button>
                <button
                  type="button"
                  disabled={seedingGraph}
                  onClick={() => void handleSeedEvidenceGraph()}
                  className="px-3 py-1.5 rounded-xl bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-xs text-[#A15C07] font-medium transition interactive-press"
                >
                  {seedingGraph ? 'Seeding...' : 'Seed Evidence Graph'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadGraphAndEvolution()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-xs text-[#1C1B18] font-medium transition interactive-press"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingEvolution ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {catalystScanError && (
              <div className="rounded-xl border border-[#F8CFD7] bg-[#FDF2F4] px-3.5 py-2.5 text-xs text-[#BE123C] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{catalystScanError}</span>
              </div>
            )}

            {/* Feature #8: Live Catalyst Scan Results (Falsification Alerts + Safe-Bucket Bring-Back Triggers) */}
            {catalystScanResult && (
              <div className="rounded-2xl border border-[#D6E0FF] bg-[#FAF8F3] p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[#EFECE4]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB] font-semibold">
                        Live Catalyst Scan Report
                      </span>
                      <span className="font-mono text-[10px] text-[#7D786F] tabular-nums">
                        Scanned {catalystScanResult.scannedAt.slice(0, 19).replace('T', ' ')} UTC
                      </span>
                    </div>
                    <p className="text-xs text-[#4F4C45] leading-relaxed">
                      {catalystScanResult.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
                    {catalystScanResult.sourcesQueried.map((src) => (
                      <span
                        key={src}
                        className="px-2 py-0.5 rounded bg-white border border-[#E6E1D6] text-[#4F4C45]"
                      >
                        {src}
                      </span>
                    ))}
                    <span className="px-2 py-0.5 rounded bg-[#EDF7F4] border border-[#CBE8DF] text-[#157363]">
                      +{catalystScanResult.eventsCreated.length} events
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#EEF2FF] border border-[#D6E0FF] text-[#254EDB]">
                      +{catalystScanResult.proposalsCreated.length} proposals
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs">
                  {/* Triggered Falsification Alerts */}
                  <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase font-semibold text-[#BE123C] inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Triggered Falsification Alerts ({catalystScanResult.triggeredFalsifications.length})
                      </span>
                    </div>
                    {catalystScanResult.triggeredFalsifications.length === 0 ? (
                      <div className="rounded-lg bg-[#EDF7F4] border border-[#CBE8DF] px-3 py-2 text-[11px] text-[#157363]">
                        0 falsification conditions triggered across live Exa &amp; Tavily signals.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {catalystScanResult.triggeredFalsifications.map((alert, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-[#F8CFD7] bg-[#FDF2F4] p-3 space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-[#1C1B18] leading-snug">
                                {alert.signalTitle}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-white border border-[#F8CFD7] text-[#BE123C] font-mono text-[9.5px] uppercase shrink-0">
                                {alert.materiality}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#BE123C]">
                              <strong>Condition Matched:</strong> {alert.condition}
                            </div>
                            {isSafeHttpUrl(alert.sourceUrl) && (
                              <a
                                href={alert.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#254EDB] hover:underline"
                              >
                                Inspect Live Source <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Safe-Bucket Bring-Back Triggers */}
                  <div className="rounded-xl bg-white border border-[#E6E1D6]/90 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase font-semibold text-[#A15C07] inline-flex items-center gap-1.5">
                        <Target className="h-3.5 w-3.5" />
                        Safe-Bucket Bring-Back Triggers ({catalystScanResult.triggeredSafeBucket.length})
                      </span>
                    </div>
                    {catalystScanResult.triggeredSafeBucket.length === 0 ? (
                      <div className="rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] px-3 py-2 text-[11px] text-[#7D786F]">
                        0 safe-bucket bring-back milestones triggered in this scan.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {catalystScanResult.triggeredSafeBucket.map((item, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-[#F6DFB1] bg-[#FEF6E7]/70 p-3 space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-[#1C1B18]">
                                {item.companyName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#EDF7F4] text-[#157363] border border-[#CBE8DF] font-mono text-[9.5px] uppercase shrink-0">
                                Re-Evaluate
                              </span>
                            </div>
                            <div className="text-[11px] text-[#4F4C45]">
                              <strong className="text-[#1C1B18]">Signal:</strong> {item.signalTitle}
                            </div>
                            <div className="text-[11px] text-[#A15C07]">
                              <strong>Trigger Matched:</strong>{' '}
                              {item.bringBackTrigger ?? item.trigger ?? 'Re-entry milestone matched'}
                            </div>
                            {isSafeHttpUrl(item.sourceUrl) && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#254EDB] hover:underline"
                              >
                                Inspect Live Source <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {revisionProposals.length > 0 && (
              <div className="space-y-2.5">
                <div className="font-mono text-[10px] uppercase text-[#254EDB] font-semibold">
                  Incremental Revision Proposals ({revisionProposals.length})
                </div>
                {revisionProposals.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl bg-[#FAF8F3] border border-[#D6E0FF] text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#254EDB]">
                        {p.materiality} materiality · {p.status} · {p.affectedNodeIds.length} affected claim(s)
                      </span>
                      <span className="font-mono text-[10px] text-[#7D786F]">{p.createdAt.slice(0, 10)}</span>
                    </div>
                    <div className="text-[#4F4C45] leading-relaxed">{p.summary}</div>
                    {p.status === 'pending_review' && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleReviewProposal(p.id, 'accepted')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] font-semibold text-[11px] transition interactive-press"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Accept Revision
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewProposal(p.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white hover:bg-[#FDF2F4] border border-[#E6E1D6] hover:border-[#F8CFD7] text-[#BE123C] text-[11px] transition interactive-press"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">
                Thesis Evolution Timeline ({evolutionEvents.length})
              </div>
              {evolutionEvents.length === 0 ? (
                <p className="text-xs text-[#7D786F] leading-relaxed">
                  No post-publication evolution events recorded yet. Log a monitoring signal below to propagate an incremental revision without overwriting history.
                </p>
              ) : (
                evolutionEvents.map((ev) => (
                  <div key={ev.id} className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 text-xs space-y-1.5 leading-relaxed">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[#A15C07] uppercase">{ev.materiality} materiality · {ev.sourceCategory}</span>
                      <span className="text-[#7D786F]">{ev.createdAt.slice(0, 10)}</span>
                    </div>
                    <div className="text-[#7D786F]"><strong>What we believed:</strong> {ev.whatWeBelieved}</div>
                    <div className="text-[#1C1B18]"><strong>What we learned:</strong> {ev.whatWeLearned}</div>
                    <div className="text-[#157363]"><strong>What changed:</strong> {ev.whatChanged}</div>
                    <div className="text-[#4F4C45]"><strong>Why it changed:</strong> {ev.whyItChanged}</div>
                    <div className="text-[#254EDB]"><strong>Decision implication:</strong> {ev.decisionImplication}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleLogEvolutionSignal(e)} className="p-4 sm:p-5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 space-y-3 text-xs">
              <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">
                Log New Thesis Evolution Signal (Triggers Incremental Propagation)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={sigTitle}
                  onChange={(e) => setSigTitle(e.target.value)}
                  placeholder="Signal headline"
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
                />
                <select
                  value={sigImpact}
                  onChange={(e) => setSigImpact(e.target.value as typeof sigImpact)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18]"
                >
                  <option value="challenges">Challenges existing claim</option>
                  <option value="contradicts">Contradicts existing claim</option>
                  <option value="supports">Supports existing claim</option>
                  <option value="supersedes">Supersedes prior figure</option>
                </select>
                <select
                  value={sigMateriality}
                  onChange={(e) => setSigMateriality(e.target.value as typeof sigMateriality)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18]"
                >
                  <option value="critical">Critical materiality</option>
                  <option value="high">High materiality</option>
                  <option value="medium">Medium materiality</option>
                  <option value="low">Low materiality</option>
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={sigBelieved}
                  onChange={(e) => setSigBelieved(e.target.value)}
                  placeholder="What we previously believed..."
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
                />
                <select
                  value={sigEpistemic}
                  onChange={(e) => setSigEpistemic(e.target.value as EpistemicClassV4)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18]"
                >
                  <option value="independently_verified_fact">[IVF] Independently Verified Fact</option>
                  <option value="primary_source_statement">[PSS] Primary-Source Statement</option>
                  <option value="company_reported_information">[CRI] Company-Reported</option>
                  <option value="secondary_estimate">[SEC] Secondary Estimate</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={sigLearned}
                onChange={(e) => setSigLearned(e.target.value)}
                placeholder="What we learned (specific verified evidence, metric shift, or regulatory change)..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
              />
              <input
                type="text"
                value={sigWhy}
                onChange={(e) => setSigWhy(e.target.value)}
                placeholder="Why it changed our thesis or conviction..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1D6] text-[#1C1B18] placeholder:text-[#969086]"
              />
              <button
                type="submit"
                disabled={loggingSignal}
                className="px-4 py-2 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white font-semibold text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition interactive-press disabled:opacity-60"
              >
                {loggingSignal ? 'Propagating...' : 'Record Signal & Queue Revision Proposal'}
              </button>
            </form>
          </section>

          <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5">
            <h2 className="font-display text-xl font-semibold text-[#1C1B18] tabular-nums">
              Thesis Version Evolution ({thesis.versionHistory.length} Versions)
            </h2>
            {thesis.versionHistory.map((v) => (
              <div key={v.version} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1">
                <div className="flex flex-wrap justify-between gap-1 font-mono text-[10px] text-[#A15C07] tabular-nums">
                  <span>v{v.version} · {v.updatedBy}</span>
                  <span>{v.updatedAt.slice(0, 10)} · SOM {sym}{v.somBaseRevenue}{unit} · MOIC {v.expectedMoic}x</span>
                </div>
                <div className="font-semibold text-[#1C1B18]">{v.changeReason}</div>
                <div className="text-[#4F4C45] leading-relaxed">{v.diffSummary}</div>
              </div>
            ))}
          </section>

          {thesis.revisionLog.length > 0 && (
            <section className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-3.5">
              <h3 className="font-display text-lg font-semibold text-[#1C1B18]">Methodological Revision Audit Log</h3>
              {thesis.revisionLog.map((r, i) => (
                <div key={i} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5 leading-relaxed">
                  <div className="text-[#BE123C]"><strong>Prior Flaw:</strong> {r.wasWrong}</div>
                  <div className="text-[#157363]"><strong>Revised Position:</strong> {r.now}</div>
                  <div className="text-[#7D786F]"><strong>Open Verification:</strong> {r.open}</div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* TAB 9: DYNAMIC ANALYST IC PREPARATION PACK + INTERACTIVE IC PREP ASSISTANT */}
      {activeTab === 'icprep' && (
        <div className="space-y-6">
          <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4 border-[#CBE8DF]">
            <div>
              <span className="font-mono text-[10px] uppercase text-[#157363] font-semibold">
                Interactive IC Prep Assistant (POST /api/assistant · Grounded in Active Thesis)
              </span>
              <h2 className="font-display text-lg font-semibold text-[#1C1B18] flex items-center gap-2 mt-0.5">
                <MessageSquare className="h-4 w-4 text-[#157363]" />
                Rehearse Partner Pushback &amp; Number Defences
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Defend the base SOM and SAM denominator against partner skepticism',
                'What single finding flips this thesis to Not Investable?',
                'Prepare a calibrated rebuttal for CAC & repeat-rate pushback',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={askingAssistant}
                  onClick={() => void handleAskIcAssistant(chip)}
                  className="px-2.5 py-1 rounded-lg bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-[11px] text-[#A15C07] transition interactive-press"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskIcAssistant();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={icPrompt}
                onChange={(e) => setIcPrompt(e.target.value)}
                placeholder="Ask a hostile IC partner question grounded in this thesis..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-xs text-[#1C1B18] placeholder:text-[#969086]"
              />
              <button
                type="submit"
                disabled={askingAssistant || !icPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] font-semibold text-xs transition interactive-press disabled:opacity-50"
              >
                {askingAssistant ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Ask IC Assistant
              </button>
            </form>

            {icThread.length > 0 && (
              <div className="space-y-3 pt-1">
                {icThread.map((m) => (
                  <div key={m.id} className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#A15C07]">Q: {m.question}</span>
                      {m.gatewayMode && (
                        <span className="font-mono text-[9px] text-[#7D786F] uppercase">{m.gatewayMode}</span>
                      )}
                    </div>
                    <div className="text-[#4F4C45] whitespace-pre-wrap leading-relaxed">{m.answer}</div>
                    {m.citedEvidenceIds.length > 0 && (
                      <div className="font-mono text-[10px] text-[#157363]">
                        Cited evidence: {m.citedEvidenceIds.join(', ')}
                      </div>
                    )}
                    {m.knowledgeGaps.length > 0 && (
                      <div className="text-[11px] text-[#254EDB]">
                        Gaps flagged: {m.knowledgeGaps.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">
                  Private Analyst Preparation Workspace · Dynamically Derived From v{liveIcPrep.thesisVersion}
                </span>
                <h2 className="font-display text-xl font-semibold text-[#1C1B18] mt-0.5">
                  Investment Committee Preparation Pack
                </h2>
              </div>
            </div>

            <div className="rounded-xl border border-[#D6E0FF] bg-[#EEF2FF]/70 p-4 sm:p-5 text-xs text-[#4F4C45] leading-relaxed">
              <strong className="text-[#1C1B18]">60-Second Executive Opener:</strong> {liveIcPrep.oneLineVerdict}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {liveIcPrep.keyFiguresQuickRef.map((kf, i) => (
                <div key={i} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-3.5">
                  <div className="font-mono text-[10px] text-[#7D786F]">{kf.label}</div>
                  <div className="font-serif text-lg font-medium text-[#157363] mt-0.5 tabular-nums">{kf.value}</div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <div className="font-mono text-[10px] uppercase text-[#A15C07] font-semibold">Number-Defence Cards</div>
              {liveIcPrep.numberDefenceCards.map((card, i) => (
                <div key={i} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5 leading-relaxed">
                  <div className="font-semibold text-[#1C1B18]">{card.figure}</div>
                  <div className="text-[#7D786F]"><strong>Origin:</strong> {card.origin}</div>
                  <div className="text-[#157363]"><strong>Concise Answer:</strong> {card.conciseAnswer}</div>
                  <div className="text-[#A15C07]"><strong>Weakness &amp; Honest Fallback:</strong> {card.weaknessAndFallback}</div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <div className="font-mono text-[10px] uppercase text-[#BE123C] font-semibold">Top 5 Hostile Attacks &amp; Calibrated Rebuttals</div>
              {liveIcPrep.fiveStrongestAttacks.map((atk, i) => (
                <div key={i} className="rounded-xl border border-[#E6E1D6]/90 bg-[#FAF8F3] p-4 text-xs space-y-1.5 leading-relaxed">
                  <div className="font-semibold text-[#BE123C]">{atk.attack}</div>
                  <div className="text-[#4F4C45]">{atk.rebuttal}</div>
                  <div className="text-[#157363]"><strong>What stays true:</strong> {atk.whatStaysTrue}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 10: OPEN IN MERIDIANVC (ASCENSION HANDOFF 1.0) */}
      {activeTab === 'handoff' && (
        <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-[#254EDB]" />
            <h2 className="font-display text-xl font-semibold text-[#1C1B18]">
              Open Shortlisted Opportunity in MeridianVC (Ascension Handoff 1.0)
            </h2>
          </div>
          <p className="text-xs text-[#4F4C45] leading-relaxed">
            Transfers the shortlisted company together with its full industry thesis, fund rubric, uncertainty-bounded score, evidence register, financial assumptions, known unknowns, and diligence checklist directly into MeridianVC without repeating research.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {liveCompanies.length === 0 ? (
              <div className="text-xs text-[#7D786F] p-4 rounded-xl bg-[#FAF8F3] border border-dashed border-[#D5CEC0]">
                No shortlisted companies are attached to this thesis yet. Discover or import companies in the Companies tab first to promote one into MeridianVC.
              </div>
            ) : (
              <>
                <select
                  value={selectedHandoffCompanyId}
                  onChange={(e) => setSelectedHandoffCompanyId(e.target.value)}
                  className="flex-1 min-w-[240px] px-3 py-2 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6] text-xs text-[#1C1B18]"
                >
                  {liveCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} — Score {c.centreScore} ({c.funnelStatus.replace(/_/g, ' ')})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={sendingHandoff || !selectedHandoffCompanyId}
                  onClick={() => void handlePromoteToMeridian()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] interactive-press disabled:opacity-50"
                >
                  {sendingHandoff ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Open in MeridianVC
                </button>
              </>
            )}
          </div>
          {handoffResult && (
            <div className="rounded-xl border border-[#CBE8DF] bg-[#EDF7F4] p-4 text-xs text-[#136556]">
              {handoffResult}
            </div>
          )}
        </div>
      )}
            </div>
          )}
        </div>

        {/* INSPECTABLE EVIDENCE GRAPH SIDE PANEL (9-TIER EPISTEMIC BADGES) */}
        {isGraphSideOpen && (
          <aside className="xl:col-span-4 espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 space-y-3.5 sticky top-28">
            <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase text-[#157363] font-semibold">
                  9-Tier Epistemic Evidence Graph
                </div>
                <div className="text-xs font-semibold text-[#1C1B18]">
                  {graphNodes.length} Nodes · {graphEdges.length} Edges
                </div>
              </div>
              <button
                type="button"
                disabled={seedingGraph}
                onClick={() => void handleSeedEvidenceGraph()}
                className="px-2.5 py-1 rounded-lg bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] font-mono text-[10px] text-[#A15C07] transition interactive-press"
              >
                {seedingGraph ? 'Seeding...' : 'Seed Graph'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {(Object.entries(EPISTEMIC_V4_BADGES) as Array<[EpistemicClassV4, (typeof EPISTEMIC_V4_BADGES)[EpistemicClassV4]]>).map(
                ([k, meta]) => (
                  <span key={k} title={meta.label} className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${meta.style}`}>
                    T{meta.tier}:{meta.code}
                  </span>
                )
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {['ALL', 'claim', 'source', 'financial_input', 'hypothesis', 'risk'].map((nt) => (
                <button
                  key={nt}
                  type="button"
                  onClick={() => setGraphNodeTypeFilter(nt)}
                  className={`px-2 py-0.5 rounded font-mono text-[9.5px] uppercase border transition ${
                    graphNodeTypeFilter === nt
                      ? 'bg-[#1F1E1B] text-white border-[#1F1E1B] font-semibold'
                      : 'bg-[#FAF8F3] text-[#66625A] border-[#E6E1D6] hover:text-[#1C1B18]'
                  }`}
                >
                  {nt}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">
              {filteredGraphNodes.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-dashed border-[#D5CEC0] text-[11px] text-[#7D786F] space-y-2">
                  <div>No Evidence Graph nodes seeded for this thesis yet.</div>
                  <button
                    type="button"
                    disabled={seedingGraph}
                    onClick={() => void handleSeedEvidenceGraph()}
                    className="px-3 py-1.5 rounded-lg bg-[#EAF5F2] hover:bg-[#DCF0EA] text-[#136556] border border-[#C6E6DE] font-semibold text-[11px] transition"
                  >
                    Seed 9-Tier Graph From Thesis
                  </button>
                </div>
              ) : (
                filteredGraphNodes.map((n) => {
                  const eb = EPISTEMIC_V4_BADGES[n.epistemicClass] ?? EPISTEMIC_V4_BADGES.unknown_information;
                  const linkedCount = graphEdges.filter((e) => e.fromNodeId === n.id || e.toNodeId === n.id).length;
                  return (
                    <div key={n.id} className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E6E1D6]/90 text-xs space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[#1C1B18] leading-snug">{n.label}</span>
                        <span title={eb.label} className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${eb.style}`}>
                          T{eb.tier}·{eb.code}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4F4C45] leading-relaxed">{n.content}</p>
                      <div className="flex items-center justify-between font-mono text-[9.5px] text-[#7D786F]">
                        <span>{n.nodeType} · {n.verificationStatus}</span>
                        <span>{linkedCount} edge{linkedCount === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {thesis.unresolvedContradictions.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#FDF2F4] border border-[#F8CFD7] space-y-1 text-[11px]">
                <div className="font-mono text-[9.5px] uppercase text-[#BE123C] font-semibold flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Unresolved Contradictions ({thesis.unresolvedContradictions.length})
                </div>
                {thesis.unresolvedContradictions.slice(0, 3).map((c, i) => (
                  <div key={i} className="text-[#4F4C45] leading-relaxed">• {c}</div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Section-Level Grounded Follow-Up Q&A & Targeted Regeneration Drawer */}
      <ThesisRefineDrawer
        open={refineDrawerOpen}
        thesis={thesis}
        onClose={() => setRefineDrawerOpen(false)}
        onThesisUpdated={onThesisUpdated}
        onCloneReference={onCloneReference}
        isCloningRef={isCloningRef}
        onSelectEvidenceId={() => {
          setReadingMode('full_thesis');
          setActiveTab('evidence');
        }}
      />
    </div>
  );
}
