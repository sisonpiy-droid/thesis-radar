'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileCheck2,
  History,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  FollowUpAnswer,
  RefinableSection,
  RefineThesisSectionResult,
} from '@/lib/radar/thesisRefiner';
import {
  EVIDENCE_TAG_LABELS,
  type EvidenceRegisterItem,
  type EvidenceTag,
  type ThesisDocument,
} from '@/lib/radar/v3Types';

interface ThesisRefineDrawerProps {
  open: boolean;
  thesis: ThesisDocument;
  onClose: () => void;
  onThesisUpdated: (updated: ThesisDocument) => void;
  onCloneReference: () => void;
  isCloningRef: boolean;
  onSelectEvidenceId?: (evidenceId: string) => void;
}

interface SectionOption {
  key: RefinableSection;
  label: string;
  hint: string;
  group: 'core' | 'v5';
}

const REFINABLE_SECTION_OPTIONS: ReadonlyArray<SectionOption> = [
  { key: 'executive_summary', label: 'Executive Summary', hint: 'Verdict, conviction & top partner recommendations', group: 'core' },
  { key: 'market_sizing', label: 'Market Sizing (TAM / SAM / SOM)', hint: 'Bottom-up tiers & like-for-like SAM share', group: 'core' },
  { key: 'unit_economics', label: 'Unit Economics & Payback', hint: 'Contribution margin, CAC, organic share & repeat', group: 'core' },
  { key: 'value_chain_and_distribution', label: 'Value Chain & Distribution', hint: 'Channel waterfalls, margins & working capital', group: 'core' },
  { key: 'competitive_moat', label: 'Competitive Moat & Regulatory', hint: 'Compounding advantages & compliance barriers', group: 'core' },
  { key: 'startup_funnel_and_ranking', label: 'Startup Funnel & Ranking', hint: 'Uncertainty-bounded universe & Safe Bucket', group: 'core' },
  { key: 'risks_and_bear_case', label: 'Risks & Bear Case', hint: 'Adversarial critic flaws & downside stress', group: 'core' },
  { key: 'exits_and_returns', label: 'Exits & Venture Returns', hint: '6-outcome MOIC model & entry valuation discipline', group: 'core' },
  { key: 'go_no_go_decision', label: 'Go / No-Go Decision', hint: 'Falsification triggers & mandatory IC gates', group: 'core' },
  {
    key: 'v5DevilsAdvocate',
    label: "7-Point Devil's Advocate",
    hint: 'Skepticism score, fatal flaws & 7 IC grilling challenges',
    group: 'v5',
  },
  {
    key: 'v5MandateAlignment',
    label: 'Mandate Alignment',
    hint: 'Fund DNA fit score, exclusions & entry valuation cap check',
    group: 'v5',
  },
  {
    key: 'v5ResearchDepth',
    label: '30-Sec Brief & Value Chain',
    hint: 'Partner brief, margin pools & non-obvious insights',
    group: 'v5',
  },
];

const CORE_SECTION_OPTIONS = REFINABLE_SECTION_OPTIONS.filter((o) => o.group === 'core');
const V5_SECTION_OPTIONS = REFINABLE_SECTION_OPTIONS.filter((o) => o.group === 'v5');
const V5_SECTION_KEYS = new Set<string>(V5_SECTION_OPTIONS.map((o) => o.key));

function formatSectionLabel(section: string): string {
  const match = REFINABLE_SECTION_OPTIONS.find((o) => o.key === section);
  if (match) return match.label;
  return section.replace(/_/g, ' ');
}

const SUGGESTED_QUESTIONS: Array<{ label: string; section: RefinableSection }> = [
  { label: 'What breaks the unit economics?', section: 'unit_economics' },
  { label: 'Which claims lack independent verification?', section: 'risks_and_bear_case' },
  { label: 'How sensitive is MOIC to entry valuation?', section: 'exits_and_returns' },
  { label: 'Why should IC NOT invest right now?', section: 'v5DevilsAdvocate' },
  { label: 'Where does this align or clash with Fund DNA?', section: 'v5MandateAlignment' },
  { label: 'What is the non-obvious value-chain profit pool?', section: 'v5ResearchDepth' },
];

const TAG_BADGE_CLS: Record<EvidenceTag, string> = {
  V: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/25',
  F: 'bg-[#475569]/10 text-[#334155] border-[#475569]/25',
  S: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  I: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  A: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/25',
  H: 'bg-[#64748B]/10 text-[#475569] border-[#64748B]/25',
  U: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25',
};

interface AskHistoryItem {
  id: string;
  section: RefinableSection;
  question: string;
  answer: FollowUpAnswer;
  timestamp: string;
}

interface RegenConfirmation {
  fromVersion: number;
  toVersion: number;
  section: RefinableSection;
  diffSummary: string;
  answer: FollowUpAnswer;
}

export function ThesisRefineDrawer({
  open,
  thesis,
  onClose,
  onThesisUpdated,
  onCloneReference,
  isCloningRef,
  onSelectEvidenceId,
}: ThesisRefineDrawerProps) {
  const [tab, setTab] = useState<'ask' | 'regenerate'>('ask');
  const [section, setSection] = useState<RefinableSection>('unit_economics');

  // Ask tab state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askHistory, setAskHistory] = useState<AskHistoryItem[]>([]);
  const [inspectedEvId, setInspectedEvId] = useState<string | null>(null);

  // Regenerate tab state
  const nonCogsVariablePct = useMemo(
    () =>
      thesis.unitEconomics.input.paymentFeePct +
      thesis.unitEconomics.input.fulfilmentPct +
      thesis.unitEconomics.input.returnsRtoPct +
      thesis.unitEconomics.input.platformFeePct,
    [thesis.unitEconomics.input]
  );

  const [entryPostDraft, setEntryPostDraft] = useState(String(thesis.ventureReturns.input.entryPostMoney));
  const [cmDraft, setCmDraft] = useState(
    thesis.unitEconomics.input.netOrderValue > 0 ? String(thesis.unitEconomics.contributionMarginPct) : ''
  );
  const [cacDraft, setCacDraft] = useState(
    thesis.unitEconomics.input.paidCac > 0 ? String(thesis.unitEconomics.input.paidCac) : ''
  );
  const [organicDraft, setOrganicDraft] = useState(String(thesis.unitEconomics.input.organicSharePct));
  const [orderValueDraft, setOrderValueDraft] = useState(
    thesis.unitEconomics.input.netOrderValue > 0 ? String(thesis.unitEconomics.input.netOrderValue) : ''
  );
  const [customNote, setCustomNote] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [lastRegen, setLastRegen] = useState<RegenConfirmation | null>(null);

  // Re-sync draft inputs whenever active thesis id/version changes
  useEffect(() => {
    setEntryPostDraft(String(thesis.ventureReturns.input.entryPostMoney));
    setCmDraft(
      thesis.unitEconomics.input.netOrderValue > 0 ? String(thesis.unitEconomics.contributionMarginPct) : ''
    );
    setCacDraft(thesis.unitEconomics.input.paidCac > 0 ? String(thesis.unitEconomics.input.paidCac) : '');
    setOrganicDraft(String(thesis.unitEconomics.input.organicSharePct));
    setOrderValueDraft(
      thesis.unitEconomics.input.netOrderValue > 0 ? String(thesis.unitEconomics.input.netOrderValue) : ''
    );
  }, [thesis.id, thesis.version, thesis.ventureReturns.input.entryPostMoney, thesis.unitEconomics]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const evidenceById = useMemo(() => {
    const map = new Map<string, EvidenceRegisterItem>();
    for (const item of thesis.evidenceRegister) map.set(item.id, item);
    return map;
  }, [thesis.evidenceRegister]);

  const inspectedEvidence = inspectedEvId ? evidenceById.get(inspectedEvId) ?? null : null;

  if (!open) return null;

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  async function handleAskSubmit(overrideQ?: string, overrideSection?: RefinableSection) {
    const qText = (overrideQ ?? question).trim();
    const targetSec = overrideSection ?? section;
    if (!qText) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ask',
          section: targetSec,
          question: qText,
          ...(thesis.isReferenceCase ? {} : { thesisSnapshot: thesis }),
        }),
      });
      const data = (await res.json()) as RefineThesisSectionResult & { error?: string };
      if (!res.ok || !data.answer) {
        setAskError(data.error || 'Could not retrieve grounded follow-up answer.');
        return;
      }
      setAskHistory((prev) => [
        {
          id: `qa_${Date.now()}`,
          section: data.section,
          question: qText,
          answer: data.answer,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Network error calling refine endpoint.');
    } finally {
      setAsking(false);
    }
  }

  async function handleRegenerateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (thesis.readOnlyReference) return;

    const assumptionPatch: Record<string, unknown> = {};

    const nextEntry = Number(entryPostDraft);
    if (
      entryPostDraft.trim() !== '' &&
      Number.isFinite(nextEntry) &&
      nextEntry > 0 &&
      nextEntry !== thesis.ventureReturns.input.entryPostMoney
    ) {
      assumptionPatch.ventureReturnsInput = { entryPostMoney: nextEntry };
    }

    const uePatch: Record<string, number> = {};
    const parsedAov = Number(orderValueDraft);
    if (
      orderValueDraft.trim() !== '' &&
      Number.isFinite(parsedAov) &&
      parsedAov > 0 &&
      parsedAov !== thesis.unitEconomics.input.netOrderValue
    ) {
      uePatch.netOrderValue = parsedAov;
    }

    const parsedCm = Number(cmDraft);
    if (
      cmDraft.trim() !== '' &&
      Number.isFinite(parsedCm) &&
      parsedCm >= 0 &&
      parsedCm <= 95 &&
      (thesis.unitEconomics.input.netOrderValue === 0 ||
        Math.abs(parsedCm - thesis.unitEconomics.contributionMarginPct) >= 0.05)
    ) {
      const impliedGm = Math.min(99, Math.max(1, Math.round((parsedCm + nonCogsVariablePct) * 10) / 10));
      uePatch.grossMarginPct = impliedGm;
    }

    const parsedCac = Number(cacDraft);
    if (
      cacDraft.trim() !== '' &&
      Number.isFinite(parsedCac) &&
      parsedCac > 0 &&
      parsedCac !== thesis.unitEconomics.input.paidCac
    ) {
      uePatch.paidCac = parsedCac;
    }

    const parsedOrg = Number(organicDraft);
    if (
      organicDraft.trim() !== '' &&
      Number.isFinite(parsedOrg) &&
      parsedOrg >= 0 &&
      parsedOrg <= 95 &&
      parsedOrg !== thesis.unitEconomics.input.organicSharePct
    ) {
      uePatch.organicSharePct = parsedOrg;
    }

    if (Object.keys(uePatch).length > 0) {
      assumptionPatch.unitEconomicsInput = uePatch;
    }

    const trimmedNote = customNote.trim();
    if (trimmedNote) {
      assumptionPatch.customRefinementNote = trimmedNote;
    }

    const isV5Section = V5_SECTION_KEYS.has(section);
    let refinementInstruction: string | undefined;

    if (Object.keys(assumptionPatch).length === 0) {
      if (isV5Section) {
        refinementInstruction =
          section === 'v5MandateAlignment'
            ? 'Re-evaluate Mandate Alignment against active Fund DNA and latest financial models.'
            : section === 'v5DevilsAdvocate'
              ? "Re-run 7-Point Devil's Advocate skepticism audit against current thesis evidence and stress models."
              : 'Refresh 30-Second Partner Brief, Value-Chain Margin Pools, and Non-Obvious Insights.';
      } else {
        setRegenError('Modify at least one assumption or add a refinement note before regenerating this section.');
        return;
      }
    }

    const prevVersion = thesis.version;
    setRegenerating(true);
    setRegenError(null);
    setLastRegen(null);

    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(thesis.id)}/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'regenerate',
          section,
          expectedVersion: thesis.version,
          assumptionPatch: Object.keys(assumptionPatch).length > 0 ? assumptionPatch : undefined,
          refinementInstruction,
          changeReason: `Targeted section regeneration (${formatSectionLabel(section)})`,
          ...(thesis.isReferenceCase ? {} : { thesisSnapshot: thesis }),
        }),
      });
      const data = (await res.json()) as RefineThesisSectionResult & {
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.thesis) {
        if (res.status === 409 && data.code === 'VERSION_CONFLICT') {
          setRegenError(
            `${data.error || 'A teammate updated this thesis while you were editing.'} Refresh the thesis to load the latest version before regenerating.`
          );
          return;
        }
        setRegenError(data.error || 'Could not regenerate section.');
        return;
      }

      onThesisUpdated(data.thesis);
      setLastRegen({
        fromVersion: prevVersion,
        toVersion: data.thesis.version,
        section: data.section,
        diffSummary: data.diffSummary || `Regenerated ${formatSectionLabel(data.section)}.`,
        answer: data.answer,
      });
      setCustomNote('');
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : 'Network error regenerating section.');
    } finally {
      setRegenerating(false);
    }
  }

  function handleEvidencePillClick(evId: string) {
    setInspectedEvId((prev) => (prev === evId ? null : evId));
    onSelectEvidenceId?.(evId);
  }

  const parsedCmPreview = Number(cmDraft);
  const impliedGmPreview =
    cmDraft.trim() !== '' && Number.isFinite(parsedCmPreview)
      ? Math.min(99, Math.max(1, Math.round((parsedCmPreview + nonCogsVariablePct) * 10) / 10))
      : null;

  const isSelectedV5 = V5_SECTION_KEYS.has(section);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/35 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ask and Refine Thesis Section"
    >
      <div
        className="relative flex h-full w-full max-w-2xl flex-col bg-white border-l border-[#E5E7EB] shadow-2xl view-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-3 bg-[#F9FAFB]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#1D4ED8] shrink-0" />
              <h2 className="font-display text-base font-semibold text-[#0F172A] truncate">
                Ask &amp; Refine Section
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] font-mono text-[10px] text-[#475569]">
                v{thesis.version}
              </span>
            </div>
            <p className="text-xs text-[#64748B] truncate mt-0.5">
              {thesis.title} · Grounded in {thesis.evidenceRegister.length} tracked evidence items
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#475569] hover:text-[#0F172A] transition"
            aria-label="Close section refiner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-5 pt-3 pb-3 border-b border-[#E5E7EB] bg-white">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setTab('ask')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                tab === 'ask'
                  ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Ask Follow-Up
            </button>
            <button
              type="button"
              onClick={() => setTab('regenerate')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                tab === 'regenerate'
                  ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Refine &amp; Regenerate Section
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Shared Section Selector (9 Core + 3 Flagship V5 Intelligence Sections) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="refine-section-select"
                className="block font-mono text-[11px] uppercase tracking-wider text-[#64748B]"
              >
                Target Thesis Section (12 Targeted Sections)
              </label>
              {isSelectedV5 && (
                <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 font-mono text-[10px] font-semibold text-[#1D4ED8]">
                  V5 Targeted Intelligence
                </span>
              )}
            </div>
            <select
              id="refine-section-select"
              value={section}
              onChange={(e) => {
                setSection(e.target.value as RefinableSection);
                setRegenError(null);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E5E7EB] text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            >
              <optgroup label="Core Thesis Sections (9)">
                {CORE_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label} — {opt.hint}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Flagship V5 Intelligence Sections (3)">
                {V5_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    [V5] {opt.label} — {opt.hint}
                  </option>
                ))}
              </optgroup>
            </select>

            {/* Quick V5 Intelligence Section Pills for 1-click selection */}
            <div className="flex flex-wrap items-center gap-1.5">
              {V5_SECTION_OPTIONS.map((opt) => {
                const active = section === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setSection(opt.key);
                      setRegenError(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[10px] transition ${
                      active
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] font-semibold'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Live V5 Context Snapshot when a V5 section is targeted */}
            {section === 'v5DevilsAdvocate' && thesis.v5DevilsAdvocate && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="uppercase tracking-wider text-[#B91C1C] font-semibold">
                    Current 7-Point Devil&apos;s Advocate State
                  </span>
                  <span className="tabular-nums text-[#0F172A] font-semibold">
                    Skepticism {thesis.v5DevilsAdvocate.overallSkepticismScore}/100 ·{' '}
                    {thesis.v5DevilsAdvocate.fatalFlawsCount} fatal flaw(s) ·{' '}
                    {thesis.v5DevilsAdvocate.verdictImpact.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[#475569] leading-snug line-clamp-2">
                  {thesis.v5DevilsAdvocate.executiveBearSummary}
                </p>
              </div>
            )}

            {section === 'v5MandateAlignment' && thesis.v5MandateAlignment && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="uppercase tracking-wider text-[#1D4ED8] font-semibold">
                    Current Mandate Alignment ({thesis.v5MandateAlignment.fundName})
                  </span>
                  <span className="tabular-nums text-[#0F172A] font-semibold">
                    Fit {thesis.v5MandateAlignment.overallFitScore}/100 ·{' '}
                    {thesis.v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[#475569] leading-snug line-clamp-2">
                  {thesis.v5MandateAlignment.partnerHeadline}
                </p>
              </div>
            )}

            {section === 'v5ResearchDepth' && thesis.v5ResearchDepth && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="uppercase tracking-wider text-[#0F766E] font-semibold">
                    Current 30-Sec Brief &amp; Value Chain
                  </span>
                  <span className="tabular-nums text-[#0F172A] font-semibold">
                    {thesis.v5ResearchDepth.valueChainLayers.length} value-chain layers ·{' '}
                    {thesis.v5ResearchDepth.nonObviousInsights.length} insights
                  </span>
                </div>
                <p className="text-[#475569] leading-snug line-clamp-2">
                  {thesis.v5ResearchDepth.thirtySecondBrief.oneSentenceHypothesis}
                </p>
              </div>
            )}
          </div>

          {/* Inline Inspected Citation Card */}
          {inspectedEvidence && (
            <div className="rounded-xl border border-[#1D4ED8]/25 bg-[#1D4ED8]/[0.04] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                    [{inspectedEvidence.id}]
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] ${TAG_BADGE_CLS[inspectedEvidence.tag]}`}>
                    [{inspectedEvidence.tag}] {EVIDENCE_TAG_LABELS[inspectedEvidence.tag]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedEvId(null)}
                  className="text-xs text-[#64748B] hover:text-[#0F172A]"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-xs text-[#0F172A] leading-relaxed">{inspectedEvidence.claim}</p>
              <div className="font-mono text-[11px] text-[#64748B]">
                Source: {inspectedEvidence.source} · {inspectedEvidence.period}
              </div>
            </div>
          )}

          {/* TAB 1: ASK FOLLOW-UP */}
          {tab === 'ask' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                  Suggested Partner Questions
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((sq) => (
                    <button
                      key={sq.label}
                      type="button"
                      disabled={asking}
                      onClick={() => {
                        setSection(sq.section);
                        void handleAskSubmit(sq.label, sq.section);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB]/80 border border-[#E5E7EB] text-xs text-[#0F172A] transition text-left"
                    >
                      {sq.label}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskSubmit();
                }}
                className="space-y-2.5"
              >
                <textarea
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask any IC partner question grounded strictly in this thesis's evidence register & financial models..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] leading-relaxed"
                />
                {askError && (
                  <div className="rounded-xl border border-[#B91C1C]/30 bg-[#B91C1C]/[0.05] px-3 py-2 text-xs text-[#B91C1C] flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{askError}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#64748B]">
                    Read-only · Zero fabricated figures
                  </span>
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    {asking ? 'Analyzing Evidence...' : 'Ask Follow-Up'}
                  </button>
                </div>
              </form>

              {/* Grounded Answers Feed */}
              {askHistory.length > 0 && (
                <div className="space-y-4 pt-2 border-t border-[#E5E7EB]">
                  {askHistory.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3 archival-rise"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-[#0F172A]">{item.question}</div>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E5E7EB] font-mono text-[10px] text-[#64748B] shrink-0">
                          {formatSectionLabel(item.section)}
                        </span>
                      </div>

                      <p className="text-xs text-[#334155] leading-relaxed whitespace-pre-wrap">
                        {item.answer.answer}
                      </p>

                      {/* Clickable [EV-xx] Citation Pills */}
                      {item.answer.citedEvidenceIds.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                            Cited Evidence (Click to Inspect)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {item.answer.citedEvidenceIds.map((evId) => (
                              <button
                                key={evId}
                                type="button"
                                onClick={() => handleEvidencePillClick(evId)}
                                className={`px-2 py-0.5 rounded-md border font-mono text-[11px] font-medium transition ${
                                  inspectedEvId === evId
                                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                    : 'bg-white text-[#1D4ED8] border-[#1D4ED8]/25 hover:bg-[#1D4ED8]/[0.06]'
                                }`}
                              >
                                [{evId}]
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Epistemic Basis Tags */}
                      {item.answer.epistemicBasis.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                            Epistemic Basis:
                          </span>
                          {item.answer.epistemicBasis.map((basis) => (
                            <span
                              key={basis}
                              className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] font-mono text-[10px] text-[#475569]"
                            >
                              {basis.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Relevant Deterministic Metrics */}
                      {item.answer.relevantMetrics.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {item.answer.relevantMetrics.map((m, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg bg-white border border-[#E5E7EB] px-2.5 py-2 space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] text-[#64748B] truncate">{m.label}</span>
                                <span className={`px-1 rounded border font-mono text-[9px] shrink-0 ${TAG_BADGE_CLS[m.epistemicTag]}`}>
                                  {m.epistemicTag}
                                </span>
                              </div>
                              <div className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums truncate">
                                {m.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Suggested Assumptions to Test */}
                      {item.answer.suggestedAssumptionsToTest.length > 0 && (
                        <div className="pt-2 border-t border-[#E5E7EB] space-y-1">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309]">
                            Open Assumptions / VOI Checks
                          </div>
                          {item.answer.suggestedAssumptionsToTest.slice(0, 3).map((s, idx) => (
                            <div key={idx} className="text-[11px] text-[#475569] leading-snug">
                              • {s}
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: REFINE & REGENERATE SECTION */}
          {tab === 'regenerate' && (
            <div className="space-y-4">
              {thesis.readOnlyReference ? (
                <div className="rounded-2xl border border-[#B45309]/25 bg-[#B45309]/[0.04] p-5 space-y-3">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-[#B45309] font-semibold">
                    Read-Only Reference Benchmark
                  </div>
                  <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                    Clone this Reference Study to regenerate sections &amp; test custom assumptions
                  </h3>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    The isolated Reference Study stays immutable so all comparisons have a clean baseline. Clone a private editable copy into your workspace to run targeted section regeneration and versioned assumption edits.
                  </p>
                  <button
                    type="button"
                    disabled={isCloningRef}
                    onClick={onCloneReference}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition disabled:opacity-60"
                  >
                    {isCloningRef ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
                    {isCloningRef ? 'Cloning to Workspace...' : 'Clone to Editable Workspace'}
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleRegenerateSubmit(e)} className="space-y-4">
                  <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#475569] font-semibold">
                        Targeted Assumption Adjustments
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        Untouched sections remain intact
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="block font-mono text-[11px] text-[#475569]">
                          Entry Post-Money ({sym}{unit})
                        </span>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          value={entryPostDraft}
                          onChange={(e) => setEntryPostDraft(e.target.value)}
                          placeholder={String(thesis.ventureReturns.input.entryPostMoney)}
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] font-mono text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="block font-mono text-[11px] text-[#475569]">
                          Contribution Margin (%)
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="95"
                          value={cmDraft}
                          onChange={(e) => setCmDraft(e.target.value)}
                          placeholder={
                            thesis.unitEconomics.input.netOrderValue > 0
                              ? String(thesis.unitEconomics.contributionMarginPct)
                              : 'unknown'
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] font-mono text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                        />
                        {impliedGmPreview !== null && (
                          <span className="block font-mono text-[10px] text-[#64748B]">
                            Implies {impliedGmPreview}% Gross Margin
                          </span>
                        )}
                      </label>

                      <label className="space-y-1">
                        <span className="block font-mono text-[11px] text-[#475569]">
                          Paid CAC ({sym})
                        </span>
                        <input
                          type="number"
                          step="10"
                          min="1"
                          value={cacDraft}
                          onChange={(e) => setCacDraft(e.target.value)}
                          placeholder={
                            thesis.unitEconomics.input.paidCac > 0
                              ? String(thesis.unitEconomics.input.paidCac)
                              : 'unknown'
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] font-mono text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="block font-mono text-[11px] text-[#475569]">
                          Organic Share (%)
                        </span>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="95"
                          value={organicDraft}
                          onChange={(e) => setOrganicDraft(e.target.value)}
                          placeholder={String(thesis.unitEconomics.input.organicSharePct)}
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] font-mono text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </label>
                    </div>

                    {thesis.unitEconomics.input.netOrderValue === 0 && (
                      <label className="block space-y-1 pt-1 border-t border-[#E5E7EB]">
                        <span className="block font-mono text-[11px] text-[#B45309]">
                          Optional Net Order / Contract Value ({sym}) — currently unknown (0)
                        </span>
                        <input
                          type="number"
                          step="50"
                          min="1"
                          value={orderValueDraft}
                          onChange={(e) => setOrderValueDraft(e.target.value)}
                          placeholder="Supply net order value to unlock deterministic LTV:CAC"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] font-mono text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </label>
                    )}

                    <label className="block space-y-1">
                      <span className="block font-mono text-[11px] text-[#475569]">
                        Custom Refinement Note / Partner Directive
                      </span>
                      <textarea
                        rows={3}
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                        placeholder="e.g., Stress-test quick-commerce take rate rising 400bps or enforce a strict ₹35 cr post-money entry cap..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] leading-relaxed"
                      />
                    </label>
                  </div>

                  {regenError && (
                    <div className="rounded-xl border border-[#B91C1C]/30 bg-[#B91C1C]/[0.05] px-3.5 py-2.5 text-xs text-[#B91C1C] flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{regenError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {isSelectedV5
                        ? `Updates only ${formatSectionLabel(section)} · Creates v${thesis.version + 1}`
                        : `Updates only selected section · Creates v${thesis.version + 1}`}
                    </span>
                    <button
                      type="submit"
                      disabled={regenerating}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition disabled:opacity-50"
                    >
                      {regenerating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {regenerating
                        ? 'Regenerating Section...'
                        : isSelectedV5
                          ? `Regenerate ${formatSectionLabel(section)}`
                          : 'Regenerate Section'}
                    </button>
                  </div>
                </form>
              )}

              {/* Live Regeneration Diff Confirmation */}
              {lastRegen && (
                <div className="rounded-2xl border border-[#0F766E]/30 bg-[#0F766E]/[0.05] p-4 space-y-3 archival-rise">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                      <CheckCircle2 className="h-4 w-4" />
                      {formatSectionLabel(lastRegen.section)} Regenerated &amp; Saved
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#0F766E]/30 font-mono text-[11px] font-semibold text-[#0F766E]">
                      v{lastRegen.fromVersion} → v{lastRegen.toVersion}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-[#0F172A] leading-relaxed">
                    {lastRegen.diffSummary}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{lastRegen.answer.answer}</p>
                  {lastRegen.answer.citedEvidenceIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {lastRegen.answer.citedEvidenceIds.map((evId) => (
                        <button
                          key={evId}
                          type="button"
                          onClick={() => handleEvidencePillClick(evId)}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#1D4ED8]/25 font-mono text-[11px] text-[#1D4ED8] hover:bg-[#1D4ED8]/[0.06]"
                        >
                          [{evId}]
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Section Refinement Audit Log */}
              {thesis.sectionRefinementLog && thesis.sectionRefinementLog.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                    <History className="h-3.5 w-3.5" />
                    Section Refinement History ({thesis.sectionRefinementLog.length})
                  </div>
                  <div className="space-y-2">
                    {[...thesis.sectionRefinementLog].reverse().slice(0, 5).map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B]">
                          <span className="text-[#1D4ED8] font-semibold uppercase">
                            v{entry.thesisVersion} · {formatSectionLabel(entry.section)}
                          </span>
                          <span>{entry.refinedAt.slice(0, 10)}</span>
                        </div>
                        <div className="text-[#0F172A] leading-snug">{entry.diffSummary}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
