'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GitCompare,
  Layers,
  Loader2,
  Presentation,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Table2,
  Target,
} from 'lucide-react';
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

interface ThesisReaderV3ViewProps {
  thesis: ThesisDocument;
  onBack: () => void;
  onThesisUpdated: (updated: ThesisDocument) => void;
  onCloneReference: () => void;
  isCloningRef: boolean;
}

type ReaderTab =
  | 'executive'
  | 'financials'
  | 'companies'
  | 'redteam'
  | 'evidence'
  | 'versions'
  | 'icprep'
  | 'handoff';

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
  const [activeTab, setActiveTab] = useState<ReaderTab>('executive');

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

  const exportBase = `/api/theses/${encodeURIComponent(thesis.id)}/export`;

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

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#2A241E]">
          {(
            [
              { id: 'executive', label: '1. Executive & Thesis', icon: BookOpen },
              { id: 'financials', label: '2. Financial & Return Lab', icon: FlaskConical },
              { id: 'companies', label: `3. Universe & Re-Ranker (${liveCompanies.length})`, icon: Scale },
              { id: 'redteam', label: `4. Red-Team (${thesis.redTeamReview.questions.length} Qs) & Diligence`, icon: ShieldAlert },
              { id: 'evidence', label: `5. Evidence Register (${thesis.evidenceRegister.length})`, icon: Layers },
              { id: 'versions', label: `6. Evolution & Versions (${thesis.versionHistory.length})`, icon: GitCompare },
              { id: 'icprep', label: '7. Analyst IC Prep Pack', icon: Sparkles },
              { id: 'handoff', label: '8. Open in MeridianVC', icon: Send },
            ] as Array<{ id: ReaderTab; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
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

        {mutationNotice && (
          <div className="rounded-xl border border-[#2EC4B6]/40 bg-[#2EC4B6]/10 px-3.5 py-2 text-xs text-[#F5EFE6]">
            {mutationNotice}
          </div>
        )}
      </div>

      {/* TAB 1: EXECUTIVE SUMMARY, CENTRAL THESIS, GEOGRAPHY, VALUE CHAIN & PLAY/SECTOR FRAMEWORK */}
      {activeTab === 'executive' && (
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
      {activeTab === 'financials' && (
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
      {activeTab === 'companies' && (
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

      {/* TAB 4: 24-QUESTION ADVERSARIAL RED-TEAM & PRIMARY RESEARCH DILIGENCE */}
      {activeTab === 'redteam' && (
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

      {/* TAB 5: EVIDENCE REGISTER */}
      {activeTab === 'evidence' && (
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

      {/* TAB 6: VERSION HISTORY & REVISION LOG */}
      {activeTab === 'versions' && (
        <div className="space-y-4">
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

      {/* TAB 7: DYNAMIC ANALYST IC PREPARATION PACK */}
      {activeTab === 'icprep' && (
        <div className="space-y-4">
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

      {/* TAB 8: OPEN IN MERIDIANVC (ASCENSION HANDOFF 1.0) */}
      {activeTab === 'handoff' && (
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
  );
}
