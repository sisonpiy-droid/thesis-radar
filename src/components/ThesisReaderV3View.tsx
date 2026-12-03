'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  FlaskConical,
  GitCompare,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquare,
  PanelRight,
  Presentation,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Table2,
  Target,
  XCircle,
} from 'lucide-react';
import type {
  EpistemicClassV4,
  EvidenceGraphEdge,
  EvidenceGraphNode,
  RevisionProposal,
} from '@/lib/platform/evidenceGraph';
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
} from '@/lib/radar/v3Types';
import type {
  InformationValuePlanV4,
  InvestabilityVerdictV4,
  ThesisAssassinationReportV4,
  ThesisEvolutionEventV4,
} from '@/lib/radar/v4Types';

interface ThesisReaderV3ViewProps {
  thesis: ThesisDocument;
  onBack: () => void;
  onThesisUpdated: (updated: ThesisDocument) => void;
  onCloneReference: () => void;
  isCloningRef: boolean;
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
  independently_verified_fact: { tier: 1, code: 'IVF', label: 'Independently Verified Fact', style: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/45' },
  primary_source_statement: { tier: 2, code: 'PSS', label: 'Primary-Source Statement', style: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35' },
  company_reported_information: { tier: 3, code: 'CRI', label: 'Company-Reported', style: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/40' },
  founder_reported_information: { tier: 4, code: 'FRI', label: 'Founder-Reported', style: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35' },
  secondary_estimate: { tier: 5, code: 'SEC', label: 'Secondary Estimate', style: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/40' },
  analytical_inference: { tier: 6, code: 'INF', label: 'Analytical Inference', style: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/35' },
  user_provided_assumption: { tier: 7, code: 'UPA', label: 'User-Provided Assumption', style: 'bg-[#857A6D]/20 text-[#F5EFE6] border-[#857A6D]/45' },
  hypothetical_scenario: { tier: 8, code: 'HYP', label: 'Hypothetical Scenario', style: 'bg-[#857A6D]/20 text-[#B8ADA0] border-[#857A6D]/40' },
  unknown_information: { tier: 9, code: 'UNK', label: 'Unknown Information', style: 'bg-[#E63946]/15 text-[#E63946] border-[#E63946]/45' },
};

const VERDICT_BADGE_STYLE: Record<InvestabilityVerdictV4, { label: string; cls: string }> = {
  investable_high_conviction: { label: 'INVESTABLE · HIGH CONVICTION', cls: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/45' },
  investable_conditional: { label: 'INVESTABLE · CONDITIONAL', cls: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/45' },
  monitor_only: { label: 'MONITOR ONLY', cls: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/45' },
  not_investable: { label: 'NOT INVESTABLE (DO NOT INVEST)', cls: 'bg-[#E63946]/20 text-[#E63946] border-[#E63946]/60' },
};

interface IcAssistantMessage {
  id: string;
  question: string;
  answer: string;
  citedEvidenceIds: string[];
  knowledgeGaps: string[];
  gatewayMode?: string;
}

const EVIDENCE_TAG_COLORS: Record<EvidenceTag, string> = {
  V: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/40',
  F: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/40',
  S: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/40',
  I: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/40',
  A: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/40',
  H: 'bg-[#857A6D]/20 text-[#B8ADA0] border-[#857A6D]/40',
  U: 'bg-[#E63946]/15 text-[#E63946] border-[#E63946]/40',
};

export function ThesisReaderV3View({
  thesis,
  onBack,
  onThesisUpdated,
  onCloneReference,
  isCloningRef,
}: ThesisReaderV3ViewProps) {
  const [readingMode, setReadingMode] = useState<ReadingMode>('full_thesis');
  const [activeTab, setActiveTab] = useState<ReaderTab>('executive');
  const [showGraphDrawer, setShowGraphDrawer] = useState(false);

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
  const [handoffResult, setHandoffResult] = useState<string | null>(null);
  const [sendingHandoff, setSendingHandoff] = useState(false);

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const isGraphSideOpen = readingMode === 'analyst_workspace' || showGraphDrawer;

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
      }),
    [thesis.ventureReturns.input, vrCheckSize, vrEntryPost, vrFollowOn]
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
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not save mutation (ensure you are signed in as Analyst/Partner).');
        return;
      }
      if (data.thesis) {
        onThesisUpdated(data.thesis as ThesisDocument);
        setMutationNotice(`${label} saved (v${data.thesis.version}). Version snapshot preserved.`);
      }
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
        },
        changeReason: 'Interactive Financial Lab & Rubric Weight Sensitivity Update',
      },
      'Financial & Rubric changes'
    );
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
      const data = await res.json();
      if (!res.ok) {
        setHandoffResult(`Handoff failed: ${data.error || 'Sign in as Analyst/Partner to promote.'}`);
      } else {
        setHandoffResult(
          `Built Ascension Handoff 1.0 packet (${data.packet?.packetId || 'ready'}) for ${company.companyName} with full thesis, rubric, evidence ledger, financials, known unknowns & diligence plan.`
        );
      }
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
      const data = await res.json();
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not execute Thesis Assassination (sign in as Analyst/Partner).');
        return;
      }
      setAssassination(data.assassination as ThesisAssassinationReportV4);
      setMutationNotice(`Thesis Assassination completed: Verdict → ${data.assassination.investabilityVerdict}.`);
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
      const data = await res.json();
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not compute VOI priorities (sign in as Analyst/Partner).');
        return;
      }
      setVoiPlan(data.informationValue as InformationValuePlanV4);
      setMutationNotice(`Value-of-Information plan refreshed (${data.informationValue.prioritizedQuestions.length} ranked questions).`);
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
      const data = await res.json();
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not seed evidence graph (sign in as Analyst/Partner).');
        return;
      }
      setMutationNotice(`Seeded 9-tier Evidence Graph for "${thesis.title}".`);
      await loadGraphAndEvolution();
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
      const data = await res.json();
      if (!res.ok) {
        setMutationNotice(data.error || 'Could not record evolution signal (sign in as Analyst/Partner).');
        return;
      }
      setSigTitle('');
      setSigBelieved('');
      setSigLearned('');
      setSigWhy('');
      setMutationNotice('Recorded thesis evolution signal and propagated incremental revision proposal.');
      await loadGraphAndEvolution();
    } finally {
      setLoggingSignal(false);
    }
  }

  async function handleReviewProposal(proposalId: string, decision: 'accepted' | 'rejected') {
    const res = await fetch('/api/evidence-graph', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'review_proposal', proposalId, decision }),
    });
    if (res.ok) {
      setMutationNotice(`Revision proposal ${decision}.`);
      await loadGraphAndEvolution();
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
    } finally {
      setAskingAssistant(false);
    }
  }

  const exportBase = `/api/theses/${encodeURIComponent(thesis.id)}/export`;
  const effectiveVerdict: InvestabilityVerdictV4 =
    assassination?.investabilityVerdict ?? thesis.investabilityVerdict ?? 'investable_conditional';
  const verdictMeta = VERDICT_BADGE_STYLE[effectiveVerdict] ?? VERDICT_BADGE_STYLE.investable_conditional;

  return (
    <div className="space-y-5">
      {/* Header & Single-Source Binary Export Strip */}
      <div className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-xs font-mono text-[#D4A373] hover:text-[#F5EFE6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Research Library
            </button>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="px-2 py-0.5 rounded bg-[#E07A5F]/15 border border-[#E07A5F]/40 text-[#E07A5F] font-mono text-[10px] uppercase">
                {thesis.provenance}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#211C17] border border-[#332B23] text-[#B8ADA0] font-mono text-[10px]">
                v{thesis.version} · {thesis.preparedDate} · {thesis.geography}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/15 border border-[#2EC4B6]/35 text-[#2EC4B6] font-mono text-[10px]">
                Conviction: {thesis.executiveSummary.convictionLevel}
              </span>
              {thesis.researchMode && (
                <span className="px-2 py-0.5 rounded bg-[#211C17] border border-[#332B23] text-[#D4A373] font-mono text-[10px] uppercase">
                  Mode: {thesis.researchMode.replace(/_/g, ' ')}
                </span>
              )}
              <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${verdictMeta.cls}`}>
                {verdictMeta.label}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6]">
              {thesis.title}
            </h1>
            <p className="text-xs text-[#B8ADA0] max-w-3xl">{thesis.subtitle}</p>
            <p className="text-[11px] font-mono text-[#857A6D]">{thesis.provenanceDisclaimer}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {thesis.readOnlyReference && (
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] text-xs font-semibold"
              >
                {isCloningRef ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
                Clone to Editable Workspace
              </button>
            )}
            <a
              href={`${exportBase}?format=pdf`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs font-mono text-[#F5EFE6]"
            >
              <Download className="h-3.5 w-3.5 text-[#E07A5F]" /> .PDF
            </a>
            <a
              href={`${exportBase}?format=docx`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs font-mono text-[#F5EFE6]"
            >
              <FileText className="h-3.5 w-3.5 text-[#2EC4B6]" /> .DOCX
            </a>
            <a
              href={`${exportBase}?format=pptx`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs font-mono text-[#F5EFE6]"
            >
              <Presentation className="h-3.5 w-3.5 text-[#D4A373]" /> .PPTX
            </a>
            <a
              href={`${exportBase}?format=xlsx`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs font-mono text-[#F5EFE6]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#2EC4B6]" /> .XLSX
            </a>
            <a
              href={`${exportBase}?format=csv`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs font-mono text-[#F5EFE6]"
            >
              <Table2 className="h-3.5 w-3.5 text-[#B8ADA0]" /> .CSV
            </a>
          </div>
        </div>

        {/* 3 Institutional Reading Modes + Evidence Graph Side Panel Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2A241E]">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#100E0C] border border-[#26201B]">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  readingMode === m.id
                    ? 'bg-[#2EC4B6] text-[#0E0C0A] font-semibold'
                    : 'text-[#B8ADA0] hover:text-[#F5EFE6]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGraphDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition ${
              isGraphSideOpen
                ? 'bg-[#26201A] border-[#D4A373] text-[#D4A373]'
                : 'bg-[#211C17] border-[#332B23] text-[#B8ADA0] hover:text-[#F5EFE6]'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            Evidence Graph Panel ({graphNodes.length})
          </button>
        </div>

        {/* Section Tabs */}
        {readingMode !== 'partner_brief' && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#2A241E]">
            {(
              [
                { id: 'executive', label: '1. Executive & Thesis', icon: BookOpen },
                { id: 'financials', label: '2. Financial Lab', icon: FlaskConical },
                { id: 'companies', label: `3. Universe (${liveCompanies.length})`, icon: Scale },
                { id: 'assassination', label: '4. Thesis Assassination', icon: Flame },
                { id: 'voi', label: '5. Information Value', icon: HelpCircle },
                { id: 'redteam', label: `6. Red-Team (${thesis.redTeamReview.questions.length})`, icon: ShieldAlert },
                { id: 'evidence', label: `7. Evidence (${thesis.evidenceRegister.length})`, icon: Layers },
                { id: 'versions', label: '8. Evolution & Revisions', icon: GitCompare },
                { id: 'icprep', label: '9. IC Prep & Assistant', icon: Sparkles },
                { id: 'handoff', label: '10. Open in MeridianVC', icon: Send },
              ] as Array<{ id: ReaderTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                    activeTab === t.id
                      ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                      : 'bg-[#211C17] text-[#B8ADA0] hover:text-[#F5EFE6]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        {mutationNotice && (
          <div className="rounded-xl border border-[#2EC4B6]/40 bg-[#2EC4B6]/10 px-3.5 py-2 text-xs text-[#F5EFE6]">
            {mutationNotice}
          </div>
        )}
      </div>

      {/* MAIN CONTENT + INSPECTABLE EVIDENCE GRAPH SIDE PANEL */}
      <div className={isGraphSideOpen ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : ''}>
        <div className={isGraphSideOpen ? 'xl:col-span-8 space-y-5 min-w-0' : 'space-y-5'}>
          {/* READING MODE: PARTNER BRIEF */}
          {readingMode === 'partner_brief' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {thesis.executiveSummary.headlineMetricSummary.map((m, idx) => (
                  <div key={idx} className="espresso-card rounded-xl p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#857A6D]">{m.label}</span>
                      <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[m.tag]}`}>
                        [{m.tag}]
                      </span>
                    </div>
                    <div className="font-mono text-lg font-bold text-[#F5EFE6]">{m.value}</div>
                  </div>
                ))}
              </div>
              <section className="espresso-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
                    Partner Brief · 60-Second Investment Verdict
                  </h2>
                  <span className={`px-2.5 py-1 rounded border font-mono text-[10px] font-semibold ${verdictMeta.cls}`}>
                    {verdictMeta.label}
                  </span>
                </div>
                <p className="text-sm text-[#E5DDD0] leading-relaxed">{thesis.executiveSummary.revisedAnswer}</p>
                <div className="rounded-xl border border-[#E07A5F]/40 bg-[#E07A5F]/10 p-4 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#E07A5F]">Non-Consensus View</div>
                  <div className="font-display text-base font-bold text-[#F5EFE6]">
                    {thesis.centralThesis.nonConsensusView.headline}
                  </div>
                  <p className="text-xs text-[#E5DDD0]">{thesis.centralThesis.nonConsensusView.explanation}</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-2 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#2EC4B6]">Top Ranked Candidates</div>
                    {liveCompanies.slice(0, 4).map((c, i) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 border-b border-[#26201B] pb-1.5 last:border-0">
                        <div>
                          <span className="font-mono text-[#857A6D] mr-1.5">#{i + 1}</span>
                          <span className="font-semibold text-[#F5EFE6]">{c.companyName}</span>
                        </div>
                        <span className="font-mono text-[#2EC4B6]">
                          {c.centreScore} [{c.minScore}–{c.maxScore}]
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="p-4 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-2 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#E63946]">
                      Falsification Conditions
                    </div>
                    {thesis.centralThesis.falsificationConditions.slice(0, 4).map((f, i) => (
                      <div key={i} className="text-[11px] text-[#C7BDB0]">• {f}</div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReadingMode('full_thesis');
                      setActiveTab('assassination');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#E07A5F] font-medium"
                  >
                    Open Thesis Assassination →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReadingMode('full_thesis');
                      setActiveTab('voi');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#2EC4B6] font-medium"
                  >
                    Inspect Information Value Priorities →
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingMode('full_thesis')}
                    className="px-3.5 py-2 rounded-xl bg-[#E07A5F] text-[#0E0C0A] text-xs font-semibold"
                  >
                    Expand Full 25-Section Thesis
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* TAB 1: EXECUTIVE SUMMARY, CENTRAL THESIS, GEOGRAPHY, VALUE CHAIN & PLAY/SECTOR FRAMEWORK */}
          {readingMode !== 'partner_brief' && activeTab === 'executive' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {thesis.executiveSummary.headlineMetricSummary.map((m, idx) => (
              <div key={idx} className="espresso-card rounded-xl p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase text-[#857A6D]">{m.label}</span>
                  <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[m.tag]}`}>
                    [{m.tag}]
                  </span>
                </div>
                <div className="font-mono text-lg font-bold text-[#F5EFE6]">{m.value}</div>
              </div>
            ))}
          </div>

          <section className="espresso-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Section 1 · Executive Investment Verdict
            </h2>
            <p className="text-sm text-[#E5DDD0] leading-relaxed">{thesis.executiveSummary.revisedAnswer}</p>
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#D4A373]">Immediate Recommendations</div>
              <ul className="space-y-1.5 text-xs text-[#C7BDB0]">
                {thesis.executiveSummary.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2EC4B6] mt-0.5 shrink-0" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>

            {thesis.executiveSummary.versionComparisonTable && thesis.executiveSummary.versionComparisonTable.length > 0 && (
              <div className="overflow-x-auto border border-[#2A241E] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1B1713] text-[#857A6D] font-mono text-[10px] uppercase">
                    <tr>
                      <th className="px-3 py-2">Investment Question</th>
                      <th className="px-3 py-2">Prior Version</th>
                      <th className="px-3 py-2">Current Revised Conclusion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A241E]">
                    {thesis.executiveSummary.versionComparisonTable.map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-semibold text-[#F5EFE6]">{row.question}</td>
                        <td className="px-3 py-2 text-[#857A6D]">{row.priorVersion}</td>
                        <td className="px-3 py-2 text-[#2EC4B6]">{row.currentVersion}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="espresso-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Section 2 &amp; 3 · Central Non-Consensus Thesis &amp; Geography Analysis
            </h2>
            <div className="rounded-xl border border-[#E07A5F]/40 bg-[#E07A5F]/10 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#E07A5F]">Non-Consensus Insight</span>
                <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[thesis.centralThesis.nonConsensusView.tag]}`}>
                  [{thesis.centralThesis.nonConsensusView.tag}]
                </span>
              </div>
              <div className="font-display text-base font-bold text-[#F5EFE6]">
                {thesis.centralThesis.nonConsensusView.headline}
              </div>
              <p className="text-xs text-[#E5DDD0] leading-relaxed">
                {thesis.centralThesis.nonConsensusView.explanation}
              </p>
            </div>
            <p className="text-xs text-[#C7BDB0] leading-relaxed">{thesis.centralThesis.whyNowAndHistory}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {thesis.centralThesis.whatIsChanging.map((s, idx) => (
                <div key={idx} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[#F5EFE6]">{s.shift}</strong>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[s.tag]}`}>
                      [{s.tag}]
                    </span>
                  </div>
                  <p className="text-[#B8ADA0]">{s.evidence}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#F5EFE6]">{thesis.geographyAnalysis.title}</div>
              <p className="text-[#B8ADA0]">{thesis.geographyAnalysis.verdict}</p>
            </div>
          </section>

          <section className="espresso-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Section 10 &amp; 11 · {thesis.sectorFramework.frameworkName} &amp; Defensibility
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {thesis.sectorFramework.gates.map((g) => (
                <div key={g.code} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                  <div className="font-mono text-[10px] text-[#E07A5F] uppercase">
                    {g.code} · {g.label}
                  </div>
                  <div className="text-[#F5EFE6] font-medium">{g.revisedGate}</div>
                  <div className="text-[11px] text-[#857A6D]">{g.basis}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#857A6D]">{thesis.sectorFramework.caveatNote}</p>
            <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-4 text-xs space-y-1.5">
              <div className="font-semibold text-[#F5EFE6]">{thesis.defensibility.regulatoryTitle}</div>
              <p className="text-[#B8ADA0]">{thesis.defensibility.regulatoryAnalysis}</p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: INTERACTIVE DETERMINISTIC FINANCIAL, UNIT ECON & VENTURE RETURN LAB */}
      {readingMode !== 'partner_brief' && activeTab === 'financials' && (
        <div className="space-y-5">
          <div className="espresso-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
                  Interactive Deterministic Financial &amp; Robustness Laboratory
                </h2>
                <p className="text-xs text-[#B8ADA0]">
                  Edit TAM base, AOV/CAC/GM/Repeat, or Entry Post-Money below — every calculation runs deterministically in TypeScript (zero LLM arithmetic).
                </p>
              </div>
              <button
                type="button"
                disabled={savingMutation}
                onClick={() => void handleSaveFinancialsAndWeights()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] text-xs font-semibold"
              >
                {savingMutation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Save &amp; Version Changes
              </button>
            </div>

            {/* Editable Inputs */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">Base TAM ({sym}{unit})</span>
                <input
                  type="number"
                  value={mktInput.baseMarketRetailValue}
                  onChange={(e) => setMktInput({ ...mktInput, baseMarketRetailValue: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">Net AOV ({sym})</span>
                <input
                  type="number"
                  value={ueInput.netOrderValue}
                  onChange={(e) => setUeInput({ ...ueInput, netOrderValue: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">Gross Margin (%)</span>
                <input
                  type="number"
                  value={ueInput.grossMarginPct}
                  onChange={(e) => setUeInput({ ...ueInput, grossMarginPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">Paid CAC ({sym})</span>
                <input
                  type="number"
                  value={ueInput.paidCac}
                  onChange={(e) => setUeInput({ ...ueInput, paidCac: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">12m Orders/Cust</span>
                <input
                  type="number"
                  step="0.1"
                  value={ueInput.ordersPerCustomer12m}
                  onChange={(e) => setUeInput({ ...ueInput, ordersPerCustomer12m: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">Entry Post ({sym}{unit})</span>
                <input
                  type="number"
                  value={vrEntryPost}
                  onChange={(e) => setVrEntryPost(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[#F5EFE6]"
                />
              </label>
            </div>

            {/* Live Computed KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5">
                <div className="text-[10px] uppercase text-[#857A6D]">Base Leader SOM</div>
                <div className="text-xl font-bold text-[#2EC4B6]">
                  {sym}{liveMarket.scenarios[1].somBrandNetRevenue} {unit}
                </div>
                <div className="text-[10px] text-[#857A6D]">
                  SAM Share for target: {liveMarket.scenarios[1].shareSamLikeForLikePct}%
                </div>
              </div>
              <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5">
                <div className="text-[10px] uppercase text-[#857A6D]">Pre-Mktg CM / Order</div>
                <div className="text-xl font-bold text-[#F5EFE6]">
                  {sym}{liveUnitEcon.contributionBeforeMarketing} ({liveUnitEcon.contributionMarginPct}%)
                </div>
                <div className="text-[10px] text-[#857A6D]">
                  Break-even: {liveUnitEcon.breakEvenOrdersPaid} orders
                </div>
              </div>
              <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5">
                <div className="text-[10px] uppercase text-[#857A6D]">12m LTV : Paid CAC</div>
                <div className="text-xl font-bold text-[#D4A373]">{liveUnitEcon.ltvToPaidCac}x</div>
                <div className="text-[10px] text-[#857A6D]">
                  Payback: {liveUnitEcon.paybackMonthsPaid} months
                </div>
              </div>
              <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5">
                <div className="text-[10px] uppercase text-[#857A6D]">Expected Venture MOIC</div>
                <div className="text-xl font-bold text-[#E07A5F]">{liveVenture.expectedMoic}x</div>
                <div className="text-[10px] text-[#857A6D]">
                  Prob sum: {liveVenture.probabilitySumPct}% ({liveVenture.probabilityValid ? 'Valid' : 'Invalid'})
                </div>
              </div>
            </div>

            {/* 6-Outcome Venture Return Table */}
            <div className="overflow-x-auto border border-[#2A241E] rounded-xl">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#1B1713] text-[#857A6D] text-[10px] uppercase">
                  <tr>
                    <th className="px-3 py-2">Outcome Scenario</th>
                    <th className="px-3 py-2">Prob %</th>
                    <th className="px-3 py-2">Exit Rev</th>
                    <th className="px-3 py-2">EV Mult</th>
                    <th className="px-3 py-2">Exit Own %</th>
                    <th className="px-3 py-2">Proceeds</th>
                    <th className="px-3 py-2">MOIC</th>
                    <th className="px-3 py-2">Scenario IRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A241E]">
                  {liveVenture.outcomes.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 font-sans text-[#F5EFE6]">{o.outcome}</td>
                      <td className="px-3 py-2 text-[#D4A373]">{o.probabilityPct}%</td>
                      <td className="px-3 py-2">{sym}{o.exitRevenue}{unit}</td>
                      <td className="px-3 py-2">{o.evMultiple}x</td>
                      <td className="px-3 py-2">{o.ownershipAtExitPct}%</td>
                      <td className="px-3 py-2 text-[#2EC4B6]">{sym}{o.proceeds}{unit}</td>
                      <td className="px-3 py-2 font-bold">{o.moic}x</td>
                      <td className="px-3 py-2 text-[#857A6D]">{o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#857A6D]">{liveVenture.irrMethodologyNote}</p>

            {/* 2D Sensitivity Grid: AOV vs CAC */}
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#D4A373]">
                {liveUnitEcon.sensitivityGrids.aovByCac.title}
              </div>
              <div className="overflow-x-auto border border-[#2A241E] rounded-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#1B1713] text-[#857A6D]">
                    <tr>
                      <th className="px-3 py-2">
                        {liveUnitEcon.sensitivityGrids.aovByCac.rowLabel} \ {liveUnitEcon.sensitivityGrids.aovByCac.colLabel}
                      </th>
                      {liveUnitEcon.sensitivityGrids.aovByCac.colValues.map((cv) => (
                        <th key={cv} className="px-3 py-2">{cv}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A241E]">
                    {liveUnitEcon.sensitivityGrids.aovByCac.rowValues.map((rv, rIdx) => (
                      <tr key={rv}>
                        <td className="px-3 py-2 font-bold text-[#F5EFE6]">{rv}</td>
                        {liveUnitEcon.sensitivityGrids.aovByCac.cells[rIdx].map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3 py-2 ${
                              cell.status === 'strong'
                                ? 'text-[#2EC4B6]'
                                : cell.status === 'marginal'
                                  ? 'text-[#D4A373]'
                                  : 'text-[#E63946]'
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
            <div className="rounded-xl border border-[#2A241E] bg-[#191512] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#E07A5F]">
                  Seeded Mulberry32 Robustness &amp; Verdict-Flip Lab (Seed {mcSeed} · {liveRobustness.iterations} runs)
                </span>
                <input
                  type="number"
                  value={mcSeed}
                  onChange={(e) => setMcSeed(Number(e.target.value) || 42)}
                  className="w-24 px-2 py-1 rounded bg-[#211C17] border border-[#332B23] font-mono text-[11px]"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {liveRobustness.tornadoVariables.map((tv) => (
                  <div key={tv.variable} className="rounded-lg bg-[#211C17] p-2.5 border border-[#2A241E]">
                    <div className="font-semibold text-[#F5EFE6]">{tv.variable}</div>
                    <div className="text-[11px] text-[#B8ADA0]">
                      Low {tv.lowMetric} → Base {tv.baseMetric} → High {tv.highMetric} ({tv.metricImpacted})
                    </div>
                    <div className="text-[10px] font-mono text-[#D4A373] mt-0.5">{tv.verdictFlipThreshold}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMPANY UNIVERSE, SCREENING FUNNEL & LIVE RUBRIC RE-RANKER */}
      {readingMode !== 'partner_brief' && activeTab === 'companies' && (
        <div className="space-y-5">
          {/* Funnel Stages */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {thesis.screeningFunnel.stages.map((s) => (
              <div key={s.stage} className="espresso-card rounded-xl p-4 space-y-1">
                <div className="font-mono text-[10px] uppercase text-[#857A6D]">{s.stage}</div>
                <div className="font-mono text-2xl font-bold text-[#E07A5F]">{s.count}</div>
                <div className="text-[11px] text-[#B8ADA0]">{s.rule}</div>
              </div>
            ))}
          </div>

          {/* Live Weight Sliders */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-base font-bold text-[#F5EFE6]">
                Live Rubric Weight Sensitivity Re-Ranker (Sum: {totalLiveWeight}%)
              </div>
              <button
                type="button"
                disabled={savingMutation || totalLiveWeight !== 100}
                onClick={() => void handleSaveFinancialsAndWeights()}
                className="px-3 py-1.5 rounded-lg bg-[#E07A5F] text-[#0E0C0A] text-xs font-semibold disabled:opacity-50"
              >
                Persist Rubric Weights
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-7 gap-2.5 text-xs">
              {liveCriteria.map((crit) => (
                <label key={crit.key} className="rounded-lg bg-[#191512] border border-[#2A241E] p-2.5 space-y-1">
                  <span className="block font-mono text-[10px] text-[#D4A373]">{crit.key} · {crit.weightPct}%</span>
                  <span className="block text-[10px] text-[#857A6D] truncate">{crit.label}</span>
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
                    className="w-full accent-[#E07A5F]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Ranked Universe Table */}
          <section className="espresso-card rounded-2xl p-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1B1713] text-[#857A6D] font-mono text-[10px] uppercase">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Centre Score</th>
                  <th className="px-3 py-2">Uncertainty Band</th>
                  <th className="px-3 py-2">Evidence Cov %</th>
                  <th className="px-3 py-2">Revenue / Funding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A241E]">
                {liveCompanies.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-[#1E1A16]">
                    <td className="px-3 py-2 font-mono text-[#857A6D]">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-[#F5EFE6]">{c.companyName}</div>
                      <div className="text-[10px] text-[#857A6D]">{c.subCategory} · {c.stage}</div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] uppercase text-[#D4A373]">
                      {c.funnelStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-[#2EC4B6]">{c.centreScore}</td>
                    <td className="px-3 py-2 font-mono text-[#B8ADA0]">
                      [{c.minScore} – {c.maxScore}]
                    </td>
                    <td className="px-3 py-2 font-mono text-[#B8ADA0]">{c.knownWeightPct}%</td>
                    <td className="px-3 py-2 text-[#C7BDB0] max-w-xs truncate">{c.revenueSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Deep Investment Memos */}
          {thesis.investmentMemos.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {thesis.investmentMemos.map((memo) => (
                <div key={memo.companyId} className="espresso-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#F5EFE6]">{memo.companyName}</h3>
                      <p className="text-xs text-[#857A6D]">{memo.subtitle}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/15 text-[#2EC4B6] font-mono text-[10px]">
                      {memo.verdictBadge}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {memo.lines.slice(0, 6).map((l, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 border-b border-[#2A241E]/60 pb-1">
                        <div>
                          <strong className="text-[#D4A373]">{l.item}:</strong>{' '}
                          <span className="text-[#C7BDB0]">{l.content}</span>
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

      {/* TAB 4 (V4): THESIS ASSASSINATION ENGINE (/api/assassinate) */}
      {readingMode !== 'partner_brief' && activeTab === 'assassination' && (
        <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#E63946]">
                Adversarial Thesis Assassination Engine (POST /api/assassinate)
              </span>
              <h2 className="font-display text-xl font-bold text-[#F5EFE6] mt-0.5 flex items-center gap-2">
                <Flame className="h-5 w-5 text-[#E63946]" />
                Disproof Stress Test, Downside Math &amp; Investability Verdict
              </h2>
              <p className="text-xs text-[#B8ADA0] mt-1">
                Actively attempts to disprove this thesis across 9 pillars and explicitly supports a <code className="font-mono text-[#E63946]">not_investable</code> verdict when unit economics or fund math break.
              </p>
            </div>
            <button
              type="button"
              disabled={runningAssassination}
              onClick={() => void handleRunAssassination()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E63946] hover:bg-[#F04A57] text-[#F5EFE6] font-semibold text-xs disabled:opacity-60"
            >
              {runningAssassination ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flame className="h-3.5 w-3.5" />}
              {assassination ? 'Re-Run Thesis Assassination' : 'Run Thesis Assassination'}
            </button>
          </div>

          {!assassination ? (
            <div className="p-6 rounded-xl bg-[#120F0D] border border-dashed border-[#332B23] text-center text-xs text-[#857A6D]">
              Click &ldquo;Run Thesis Assassination&rdquo; to execute counterargument generation, downside financial stress, and investability verdict checks.
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  assassination.doNotInvest ? 'bg-[#E63946]/15 border-[#E63946]/60' : 'bg-[#120F0D] border-[#2F2821]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`px-2.5 py-1 rounded border font-mono text-xs font-bold ${VERDICT_BADGE_STYLE[assassination.investabilityVerdict].cls}`}>
                    {VERDICT_BADGE_STYLE[assassination.investabilityVerdict].label}
                  </span>
                  <span className="font-mono text-[11px] text-[#D4A373]">
                    Conviction: {assassination.priorConviction} → {assassination.revisedConviction}
                    {assassination.convictionDowngraded ? ' (DOWNGRADED)' : ''}
                  </span>
                </div>
                <p className="text-xs text-[#F5EFE6] leading-relaxed">{assassination.verdictRationale}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
                  <div className="text-[10px] text-[#857A6D]">Stressed CM %</div>
                  <div className="text-base font-bold text-[#E07A5F]">
                    {assassination.financialDownsideStress.stressedContributionMarginPct !== null
                      ? `${assassination.financialDownsideStress.stressedContributionMarginPct}%`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
                  <div className="text-[10px] text-[#857A6D]">Stressed LTV:CAC</div>
                  <div className="text-base font-bold text-[#D4A373]">
                    {assassination.financialDownsideStress.stressedLtvToBlendedCac !== null
                      ? `${assassination.financialDownsideStress.stressedLtvToBlendedCac}x`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
                  <div className="text-[10px] text-[#857A6D]">Stressed MOIC</div>
                  <div className="text-base font-bold text-[#E63946]">
                    {assassination.financialDownsideStress.stressedExpectedMoic !== null
                      ? `${assassination.financialDownsideStress.stressedExpectedMoic}x`
                      : 'Unknown'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
                  <div className="text-[10px] text-[#857A6D]">Breaks Unit / Fund?</div>
                  <div className="text-xs font-bold text-[#F5EFE6] mt-1">
                    UE: {assassination.financialDownsideStress.downsideBreaksUnitEconomics ? 'YES' : 'NO'} · Fund:{' '}
                    {assassination.financialDownsideStress.downsideBreaksFundMath ? 'YES' : 'NO'}
                  </div>
                </div>
              </div>

              {assassination.fatalFlaws.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#E63946]/10 border border-[#E63946]/40 space-y-1 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#E63946] font-semibold">
                    Fatal Flaws Identified ({assassination.fatalFlaws.length})
                  </div>
                  {assassination.fatalFlaws.map((flaw, i) => (
                    <div key={i} className="text-[#F5EFE6]">• {flaw}</div>
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="font-mono text-[10px] uppercase text-[#D4A373]">
                  Adversarial Counterarguments &amp; Counter-Evidence ({assassination.challenges.length})
                </div>
                {assassination.challenges.map((ch) => (
                  <div key={ch.id} className="p-4 rounded-xl bg-[#120F0D] border border-[#26201B] text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#E07A5F]">
                        {ch.pillar.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                          ch.severity === 'fatal'
                            ? 'bg-[#E63946]/20 text-[#E63946]'
                            : ch.severity === 'severe'
                              ? 'bg-[#E07A5F]/15 text-[#E07A5F]'
                              : 'bg-[#D4A373]/15 text-[#D4A373]'
                        }`}
                      >
                        {ch.severity}
                      </span>
                    </div>
                    <div className="font-semibold text-[#F5EFE6]">Claim Challenged: {ch.challengedClaim}</div>
                    <div className="text-[#E63946]">
                      <strong>Counterargument:</strong> {ch.strongestCounterargument}
                    </div>
                    <div className="text-[#D4A373]">
                      <strong>Financial Implication:</strong> {ch.financialImplication}
                    </div>
                    <div className="text-[#2EC4B6]">
                      <strong>Falsification Condition:</strong> {ch.falsificationCondition}
                    </div>
                    {ch.counterEvidence.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-[#26201B]">
                        {ch.counterEvidence.map((ce, idx) => (
                          <div key={idx} className="text-[11px] text-[#B8ADA0] flex items-center justify-between gap-2">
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
      )}

      {/* TAB 5 (V4): INFORMATION VALUE (VOI) ENGINE (/api/info-value) */}
      {readingMode !== 'partner_brief' && activeTab === 'voi' && (
        <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#2EC4B6]">
                Value-of-Information Diligence Engine (POST /api/info-value)
              </span>
              <h2 className="font-display text-xl font-bold text-[#F5EFE6] mt-0.5">
                Decision-Flipping Priority Questions, Founder Requests &amp; Interview Prompts
              </h2>
              <p className="font-mono text-[11px] text-[#D4A373] mt-1">
                Formula: VOI = (verdictFlipImpact × uncertaintyScore) ÷ verificationCost
              </p>
            </div>
            <button
              type="button"
              disabled={runningVoi}
              onClick={() => void handleRunInfoValue()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
            >
              {runningVoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HelpCircle className="h-3.5 w-3.5" />}
              {voiPlan ? 'Refresh VOI Ranking' : 'Compute VOI Priorities'}
            </button>
          </div>

          {!voiPlan ? (
            <div className="p-6 rounded-xl bg-[#120F0D] border border-dashed border-[#332B23] text-center text-xs text-[#857A6D]">
              Click &ldquo;Compute VOI Priorities&rdquo; to rank unanswered research gaps by verdict-flip impact and generate founder diligence checklists.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#E07A5F]/10 border border-[#E07A5F]/40 text-xs text-[#F5EFE6]">
                <strong className="text-[#E07A5F] font-mono uppercase text-[10px] block mb-1">
                  #1 Decision Bottleneck
                </strong>
                {voiPlan.topDecisionBottleneck}
              </div>

              <div className="overflow-x-auto border border-[#2A241E] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1B1713] text-[#857A6D] font-mono text-[10px] uppercase">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">VOI Score</th>
                      <th className="px-3 py-2">Critical Diligence Question</th>
                      <th className="px-3 py-2">Channel</th>
                      <th className="px-3 py-2">Epistemic</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A241E]">
                    {voiPlan.prioritizedQuestions.map((item) => {
                      const eb = EPISTEMIC_V4_BADGES[item.currentEpistemicClass] ?? EPISTEMIC_V4_BADGES.unknown_information;
                      return (
                        <tr key={item.id} className="hover:bg-[#1E1A16]">
                          <td className="px-3 py-2 font-mono text-[#857A6D]">{item.rank}</td>
                          <td className="px-3 py-2 font-mono font-bold text-[#2EC4B6]">
                            {item.voiScore.toFixed(1)}
                            <div className="text-[9px] font-normal text-[#857A6D]">
                              Imp {item.verdictFlipImpact} · Unc {item.uncertaintyScore} · Cost {item.verificationCost}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-[#F5EFE6]">{item.question}</div>
                            <div className="text-[11px] text-[#857A6D] mt-0.5">{item.decisionImpactExplanation}</div>
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] text-[#D4A373] whitespace-nowrap">
                            {item.recommendedChannel.replace(/_/g, ' ')}
                          </td>
                          <td className="px-3 py-2">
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#E07A5F]">Founder Questions</div>
                  {voiPlan.founderQuestions.slice(0, 5).map((q, i) => (
                    <div key={i} className="text-[11px] text-[#C7BDB0]">• {q}</div>
                  ))}
                </div>
                <div className="p-3.5 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#2EC4B6]">Required Data-Room Docs</div>
                  {voiPlan.requiredDocuments.slice(0, 5).map((d, i) => (
                    <div key={i} className="text-[11px] text-[#C7BDB0]">• {d}</div>
                  ))}
                </div>
                <div className="p-3.5 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#D4A373]">Customer &amp; Channel Prompts</div>
                  {voiPlan.customerAndChannelInterviewPrompts.slice(0, 5).map((p, i) => (
                    <div key={i} className="text-[11px] text-[#C7BDB0]">• {p}</div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 6: 24-QUESTION ADVERSARIAL RED-TEAM & PRIMARY RESEARCH DILIGENCE */}
      {readingMode !== 'partner_brief' && activeTab === 'redteam' && (
        <div className="space-y-5">
          <div className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
                Adversarial IC Red-Team ({thesis.redTeamReview.questions.length} Objections)
              </h2>
              <div className="flex flex-wrap gap-1">
                {redTeamAreas.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setQAreaFilter(area)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[10px] ${
                      qAreaFilter === area
                        ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                        : 'bg-[#211C17] text-[#B8ADA0]'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredQuestions.map((q) => (
                <div key={q.id} className="rounded-xl border border-[#2A241E] bg-[#191512] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-[#E07A5F] uppercase">
                      Q{q.number} · {q.area}
                    </span>
                    <span className="font-mono text-[10px] text-[#D4A373]">
                      Uncertainty: {q.uncertainty}
                    </span>
                  </div>
                  <div className="font-semibold text-[#F5EFE6]">{q.question}</div>
                  <div className="text-[#E63946]/90">
                    <strong>Strongest Counter:</strong> {q.strongestCounter}
                  </div>
                  <div className="text-[#C7BDB0]">
                    <strong>Current Response:</strong> {q.response}
                  </div>
                  <div className="text-[#2EC4B6]">
                    <strong>Verification Needed:</strong> {q.researchNeeded}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Primary Research Input Form -> Triggers Re-Evaluation */}
          <form onSubmit={handleAddPrimaryResearch} className="espresso-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#F5EFE6]">
              Ingest Primary Research Evidence &amp; Recompute Thesis
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <input
                type="text"
                required
                value={prTitle}
                onChange={(e) => setPrTitle(e.target.value)}
                placeholder="Primary research title (e.g., 30-Parent Repeat Survey)"
                className="px-3 py-2 rounded-lg bg-[#211C17] border border-[#332B23] text-[#F5EFE6]"
              />
              <select
                value={prSourceType}
                onChange={(e) => setPrSourceType(e.target.value as PrimaryResearchEntry['sourceType'])}
                className="px-3 py-2 rounded-lg bg-[#211C17] border border-[#332B23] text-[#F5EFE6]"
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
                className="px-3 py-2 rounded-lg bg-[#211C17] border border-[#332B23] text-[#F5EFE6]"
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
              className="w-full px-3 py-2 rounded-lg bg-[#211C17] border border-[#332B23] text-xs text-[#F5EFE6]"
            />
            <button
              type="submit"
              disabled={savingMutation}
              className="px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] text-xs font-semibold"
            >
              Add Primary Evidence &amp; Recompute
            </button>
          </form>
        </div>
      )}

      {/* TAB 7: EVIDENCE REGISTER */}
      {readingMode !== 'partner_brief' && activeTab === 'evidence' && (
        <div className="espresso-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Inspectable Evidence Register ({filteredEvidence.length})
            </h2>
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'V', 'F', 'S', 'I', 'A', 'H', 'U'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTagFilter(t)}
                  className={`px-2 py-1 rounded font-mono text-[10px] ${
                    tagFilter === t ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold' : 'bg-[#211C17] text-[#B8ADA0]'
                  }`}
                >
                  {t === 'ALL' ? 'ALL' : `[${t}] ${EVIDENCE_TAG_LABELS[t]}`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredEvidence.map((item) => (
              <div key={item.id} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#857A6D]">
                    {item.id} · {item.period}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${EVIDENCE_TAG_COLORS[item.tag]}`}>
                    [{item.tag}] {EVIDENCE_TAG_LABELS[item.tag]}
                  </span>
                </div>
                <div className="text-[#F5EFE6]">{item.claim}</div>
                <div className="text-[11px] text-[#857A6D]">Source: {item.source}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 8 (V4): THESIS EVOLUTION, REVISION PROPOSALS & VERSION HISTORY */}
      {readingMode !== 'partner_brief' && activeTab === 'versions' && (
        <div className="space-y-4">
          <section className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#2EC4B6]">
                  Continuous Thesis Evolution Engine (/api/monitoring/evolution)
                </span>
                <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
                  Belief Evolution &amp; Incremental Revision Proposals
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={seedingGraph}
                  onClick={() => void handleSeedEvidenceGraph()}
                  className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#D4A373]"
                >
                  {seedingGraph ? 'Seeding...' : 'Seed Evidence Graph'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadGraphAndEvolution()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#F5EFE6]"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingEvolution ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {revisionProposals.length > 0 && (
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase text-[#E07A5F]">
                  Incremental Revision Proposals ({revisionProposals.length})
                </div>
                {revisionProposals.map((p) => (
                  <div key={p.id} className="p-3.5 rounded-xl bg-[#120F0D] border border-[#E07A5F]/35 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-[#E07A5F]">
                        {p.materiality} materiality · {p.status} · {p.affectedNodeIds.length} affected claim(s)
                      </span>
                      <span className="font-mono text-[10px] text-[#857A6D]">{p.createdAt.slice(0, 10)}</span>
                    </div>
                    <div className="text-[#F5EFE6]">{p.summary}</div>
                    {p.status === 'pending_review' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewProposal(p.id, 'accepted')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Accept Revision
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewProposal(p.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#211C17] border border-[#332B23] text-[#E63946] text-[11px]"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#2EC4B6]">
                Thesis Evolution Timeline ({evolutionEvents.length})
              </div>
              {evolutionEvents.length === 0 ? (
                <p className="text-xs text-[#857A6D]">
                  No post-publication evolution events recorded yet. Log a monitoring signal below to propagate an incremental revision without overwriting history.
                </p>
              ) : (
                evolutionEvents.map((ev) => (
                  <div key={ev.id} className="p-4 rounded-xl bg-[#120F0D] border border-[#26201B] text-xs space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[#D4A373] uppercase">{ev.materiality} materiality · {ev.sourceCategory}</span>
                      <span className="text-[#857A6D]">{ev.createdAt.slice(0, 10)}</span>
                    </div>
                    <div className="text-[#857A6D]"><strong>What we believed:</strong> {ev.whatWeBelieved}</div>
                    <div className="text-[#F5EFE6]"><strong>What we learned:</strong> {ev.whatWeLearned}</div>
                    <div className="text-[#2EC4B6]"><strong>What changed:</strong> {ev.whatChanged}</div>
                    <div className="text-[#B8ADA0]"><strong>Why it changed:</strong> {ev.whyItChanged}</div>
                    <div className="text-[#E07A5F]"><strong>Decision implication:</strong> {ev.decisionImplication}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleLogEvolutionSignal(e)} className="p-4 rounded-xl bg-[#120F0D] border border-[#2F2821] space-y-2.5 text-xs">
              <div className="font-mono text-[10px] uppercase text-[#D4A373]">
                Log New Thesis Evolution Signal (Triggers Incremental Propagation)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={sigTitle}
                  onChange={(e) => setSigTitle(e.target.value)}
                  placeholder="Signal headline"
                  className="px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                />
                <select
                  value={sigImpact}
                  onChange={(e) => setSigImpact(e.target.value as typeof sigImpact)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                >
                  <option value="challenges">Challenges existing claim</option>
                  <option value="contradicts">Contradicts existing claim</option>
                  <option value="supports">Supports existing claim</option>
                  <option value="supersedes">Supersedes prior figure</option>
                </select>
                <select
                  value={sigMateriality}
                  onChange={(e) => setSigMateriality(e.target.value as typeof sigMateriality)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                >
                  <option value="critical">Critical materiality</option>
                  <option value="high">High materiality</option>
                  <option value="medium">Medium materiality</option>
                  <option value="low">Low materiality</option>
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={sigBelieved}
                  onChange={(e) => setSigBelieved(e.target.value)}
                  placeholder="What we previously believed..."
                  className="px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                />
                <select
                  value={sigEpistemic}
                  onChange={(e) => setSigEpistemic(e.target.value as EpistemicClassV4)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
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
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
              />
              <input
                type="text"
                value={sigWhy}
                onChange={(e) => setSigWhy(e.target.value)}
                placeholder="Why it changed our thesis or conviction..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
              />
              <button
                type="submit"
                disabled={loggingSignal}
                className="px-4 py-2 rounded-xl bg-[#E07A5F] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
              >
                {loggingSignal ? 'Propagating...' : 'Record Signal & Queue Revision Proposal'}
              </button>
            </form>
          </section>

          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Thesis Version Evolution ({thesis.versionHistory.length} Versions)
            </h2>
            {thesis.versionHistory.map((v) => (
              <div key={v.version} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-[#D4A373]">
                  <span>v{v.version} · {v.updatedBy}</span>
                  <span>{v.updatedAt.slice(0, 10)} · SOM {sym}{v.somBaseRevenue}{unit} · MOIC {v.expectedMoic}x</span>
                </div>
                <div className="font-semibold text-[#F5EFE6]">{v.changeReason}</div>
                <div className="text-[#B8ADA0]">{v.diffSummary}</div>
              </div>
            ))}
          </section>

          {thesis.revisionLog.length > 0 && (
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#F5EFE6]">Methodological Revision Audit Log</h3>
              {thesis.revisionLog.map((r, i) => (
                <div key={i} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                  <div className="text-[#E63946]"><strong>Prior Flaw:</strong> {r.wasWrong}</div>
                  <div className="text-[#2EC4B6]"><strong>Revised Position:</strong> {r.now}</div>
                  <div className="text-[#857A6D]"><strong>Open Verification:</strong> {r.open}</div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* TAB 9: DYNAMIC ANALYST IC PREPARATION PACK + INTERACTIVE IC PREP ASSISTANT */}
      {readingMode !== 'partner_brief' && activeTab === 'icprep' && (
        <div className="space-y-4">
          <section className="espresso-card rounded-2xl p-5 space-y-3 border-[#2EC4B6]/35">
            <div>
              <span className="font-mono text-[10px] uppercase text-[#2EC4B6]">
                Interactive IC Prep Assistant (POST /api/assistant · Grounded in Active Thesis)
              </span>
              <h2 className="font-display text-lg font-bold text-[#F5EFE6] flex items-center gap-2 mt-0.5">
                <MessageSquare className="h-4 w-4 text-[#2EC4B6]" />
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
                  className="px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-[11px] text-[#D4A373]"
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
                className="flex-1 px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
              />
              <button
                type="submit"
                disabled={askingAssistant || !icPrompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs disabled:opacity-50"
              >
                {askingAssistant ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Ask IC Assistant
              </button>
            </form>

            {icThread.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {icThread.map((m) => (
                  <div key={m.id} className="p-3.5 rounded-xl bg-[#120F0D] border border-[#26201B] text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#D4A373]">Q: {m.question}</span>
                      {m.gatewayMode && (
                        <span className="font-mono text-[9px] text-[#857A6D] uppercase">{m.gatewayMode}</span>
                      )}
                    </div>
                    <div className="text-[#F5EFE6] whitespace-pre-wrap leading-relaxed">{m.answer}</div>
                    {m.citedEvidenceIds.length > 0 && (
                      <div className="font-mono text-[10px] text-[#2EC4B6]">
                        Cited evidence: {m.citedEvidenceIds.join(', ')}
                      </div>
                    )}
                    {m.knowledgeGaps.length > 0 && (
                      <div className="text-[11px] text-[#E07A5F]">
                        Gaps flagged: {m.knowledgeGaps.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#D4A373]">
                  Private Analyst Preparation Workspace · Dynamically Derived From v{liveIcPrep.thesisVersion}
                </span>
                <h2 className="font-display text-xl font-bold text-[#F5EFE6] mt-0.5">
                  Investment Committee Preparation Pack
                </h2>
              </div>
            </div>

            <div className="rounded-xl border border-[#E07A5F]/40 bg-[#E07A5F]/10 p-4 text-xs text-[#F5EFE6]">
              <strong>60-Second Executive Opener:</strong> {liveIcPrep.oneLineVerdict}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              {liveIcPrep.keyFiguresQuickRef.map((kf, i) => (
                <div key={i} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3">
                  <div className="font-mono text-[10px] text-[#857A6D]">{kf.label}</div>
                  <div className="font-mono text-sm font-bold text-[#2EC4B6] mt-0.5">{kf.value}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <div className="font-mono text-[10px] uppercase text-[#D4A373]">Number-Defence Cards</div>
              {liveIcPrep.numberDefenceCards.map((card, i) => (
                <div key={i} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-[#F5EFE6]">{card.figure}</div>
                  <div className="text-[#857A6D]"><strong>Origin:</strong> {card.origin}</div>
                  <div className="text-[#2EC4B6]"><strong>Concise Answer:</strong> {card.conciseAnswer}</div>
                  <div className="text-[#D4A373]"><strong>Weakness &amp; Honest Fallback:</strong> {card.weaknessAndFallback}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <div className="font-mono text-[10px] uppercase text-[#E63946]">Top 5 Hostile Attacks &amp; Calibrated Rebuttals</div>
              {liveIcPrep.fiveStrongestAttacks.map((atk, i) => (
                <div key={i} className="rounded-xl border border-[#2A241E] bg-[#191512] p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-[#E63946]">{atk.attack}</div>
                  <div className="text-[#F5EFE6]">{atk.rebuttal}</div>
                  <div className="text-[#2EC4B6]"><strong>What stays true:</strong> {atk.whatStaysTrue}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 10: OPEN IN MERIDIANVC (ASCENSION HANDOFF 1.0) */}
      {readingMode !== 'partner_brief' && activeTab === 'handoff' && (
        <div className="espresso-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-[#E07A5F]" />
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              Open Shortlisted Opportunity in MeridianVC (Ascension Handoff 1.0)
            </h2>
          </div>
          <p className="text-xs text-[#B8ADA0]">
            Transfers the shortlisted company together with its full industry thesis, fund rubric, uncertainty-bounded score, evidence register, financial assumptions, known unknowns, and diligence checklist directly into MeridianVC without repeating research.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedHandoffCompanyId}
              onChange={(e) => setSelectedHandoffCompanyId(e.target.value)}
              className="flex-1 min-w-[240px] px-3 py-2 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#F5EFE6]"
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
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] text-xs font-semibold disabled:opacity-50"
            >
              {sendingHandoff ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Open in MeridianVC
            </button>
          </div>
          {handoffResult && (
            <div className="rounded-xl border border-[#2EC4B6]/40 bg-[#2EC4B6]/10 p-3.5 text-xs text-[#F5EFE6]">
              {handoffResult}
            </div>
          )}
        </div>
      )}
        </div>

        {/* INSPECTABLE EVIDENCE GRAPH SIDE PANEL (9-TIER EPISTEMIC BADGES) */}
        {isGraphSideOpen && (
          <aside className="xl:col-span-4 espresso-card rounded-2xl p-4 space-y-3 sticky top-28">
            <div className="flex items-center justify-between gap-2 border-b border-[#2A241E] pb-2.5">
              <div>
                <div className="font-mono text-[10px] uppercase text-[#2EC4B6]">
                  9-Tier Epistemic Evidence Graph
                </div>
                <div className="text-xs font-semibold text-[#F5EFE6]">
                  {graphNodes.length} Nodes · {graphEdges.length} Edges
                </div>
              </div>
              <button
                type="button"
                disabled={seedingGraph}
                onClick={() => void handleSeedEvidenceGraph()}
                className="px-2.5 py-1 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[10px] text-[#D4A373]"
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
                  className={`px-2 py-0.5 rounded font-mono text-[9.5px] uppercase ${
                    graphNodeTypeFilter === nt
                      ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                      : 'bg-[#120F0D] text-[#857A6D]'
                  }`}
                >
                  {nt}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              {filteredGraphNodes.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#120F0D] border border-dashed border-[#332B23] text-[11px] text-[#857A6D] space-y-2">
                  <div>No Evidence Graph nodes seeded for this thesis yet.</div>
                  <button
                    type="button"
                    disabled={seedingGraph}
                    onClick={() => void handleSeedEvidenceGraph()}
                    className="px-3 py-1 rounded-lg bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-[11px]"
                  >
                    Seed 9-Tier Graph From Thesis
                  </button>
                </div>
              ) : (
                filteredGraphNodes.map((n) => {
                  const eb = EPISTEMIC_V4_BADGES[n.epistemicClass] ?? EPISTEMIC_V4_BADGES.unknown_information;
                  const linkedCount = graphEdges.filter((e) => e.fromNodeId === n.id || e.toNodeId === n.id).length;
                  return (
                    <div key={n.id} className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] text-xs space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[#F5EFE6] leading-snug">{n.label}</span>
                        <span title={eb.label} className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${eb.style}`}>
                          T{eb.tier}·{eb.code}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#B8ADA0] leading-relaxed">{n.content}</p>
                      <div className="flex items-center justify-between font-mono text-[9.5px] text-[#857A6D]">
                        <span>{n.nodeType} · {n.verificationStatus}</span>
                        <span>{linkedCount} edge{linkedCount === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {thesis.unresolvedContradictions.length > 0 && (
              <div className="p-3 rounded-xl bg-[#E63946]/10 border border-[#E63946]/35 space-y-1 text-[11px]">
                <div className="font-mono text-[9.5px] uppercase text-[#E63946] flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Unresolved Contradictions ({thesis.unresolvedContradictions.length})
                </div>
                {thesis.unresolvedContradictions.slice(0, 3).map((c, i) => (
                  <div key={i} className="text-[#F5EFE6]">• {c}</div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
