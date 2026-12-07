'use client';

// Phase C & D Institutional Thesis Workspace Enhancements:
// 1. 8-Stage VC Investment Decision Workflow Progression Bar (Industry Thesis -> Investment Decision)
//    with per-stage guidance (what to understand, evidence basis, unknowns, next logical action).
// 2. Persistent Sticky Section Navigation & Instant Search-Within-Thesis bar.
// 3. Actionable Research Quality Score Breakdown & Verification Queue (explains why a thesis scored e.g. 68/100
//    and wires every unverified claim directly to Primary Doc Ingestion or Section Refinement).
// 4. Explicit Epistemic Distinction Legend (Verified Fact vs Estimate vs Assumption vs Hypothesis vs Open Question).

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSearch,
  FileUp,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import type { ResearchQualityAuditV5 } from '@/lib/radar/v4Types';

export interface DecisionStageDef {
  stage: number;
  shortLabel: string;
  title: string;
  targetTab: string;
  whatToUnderstand: string;
  requiredEvidence: string;
  nextActionLabel: string;
  nextTab: string;
}

export const VC_DECISION_STAGES: DecisionStageDef[] = [
  {
    stage: 1,
    shortLabel: 'Industry Thesis',
    title: '1. Industry Thesis & Mandate Fit',
    targetTab: 'executive',
    whatToUnderstand: 'Why this sector is structurally venture-backable under your fund mandate right now.',
    requiredEvidence: 'Primary structural tailwinds, regulatory catalysts, and explicit fund-fit screening.',
    nextActionLabel: 'Inspect Market Sizing & TAM/SAM/SOM',
    nextTab: 'financials',
  },
  {
    stage: 2,
    shortLabel: 'Market Opportunity',
    title: '2. Market Opportunity & Unit Economics',
    targetTab: 'financials',
    whatToUnderstand: 'Whether realistic SOM, gross margins, and payback support target fund-return MOIC.',
    requiredEvidence: 'Bottom-up category sizing, channel contribution margins, and entry valuation sensitivity.',
    nextActionLabel: 'Review Value Chain & Margin Pools',
    nextTab: 'executive',
  },
  {
    stage: 3,
    shortLabel: 'Value Chain',
    title: '3. Value Chain & Structural Moats',
    targetTab: 'executive',
    whatToUnderstand: 'Where pricing power and margin pools sit — and which layers are commoditized traps.',
    requiredEvidence: 'Layer-by-layer margin capture, incumbent distribution control, and switching costs.',
    nextActionLabel: 'Stress-Test Investment Hypotheses',
    nextTab: 'assassination',
  },
  {
    stage: 4,
    shortLabel: 'Hypotheses',
    title: '4. Investment Hypotheses & Devil’s Advocate',
    targetTab: 'assassination',
    whatToUnderstand: 'The specific conditions that would break the thesis before deploying capital.',
    requiredEvidence: '7-point Devil’s Advocate critique, falsification thresholds, and counter-evidence.',
    nextActionLabel: 'Explore Discovered Startup Landscape',
    nextTab: 'companies',
  },
  {
    stage: 5,
    shortLabel: 'Startup Discovery',
    title: '5. Startup Discovery & Sourcing Funnel',
    targetTab: 'companies',
    whatToUnderstand: 'Which verified startups operate in the high-margin wedge vs noisy comparators.',
    requiredEvidence: 'Deduplicated startup universe with separate Thesis Alignment and Evidence Confidence.',
    nextActionLabel: 'Evaluate & Compare Top Companies',
    nextTab: 'companies',
  },
  {
    stage: 6,
    shortLabel: 'Company Eval',
    title: '6. Company Evaluation & Watchlist Triage',
    targetTab: 'companies',
    whatToUnderstand: 'Why top candidates match the thesis, what concerns exist, and what data is still missing.',
    requiredEvidence: 'Criterion-level scorecards, side-by-side comparison, and explicit diligence gaps.',
    nextActionLabel: 'Close Unknowns via VOI Diligence',
    nextTab: 'voi',
  },
  {
    stage: 7,
    shortLabel: 'Due Diligence',
    title: '7. Primary Due Diligence & Evidence Audit',
    targetTab: 'voi',
    whatToUnderstand: 'Which high-VOI unknowns must be answered via founder decks, calls, or MIS before IC.',
    requiredEvidence: 'Uploaded primary docs, audited cohort/repeat metrics, and resolved verification queue.',
    nextActionLabel: 'Prepare IC Decision Pack',
    nextTab: 'icprep',
  },
  {
    stage: 8,
    shortLabel: 'IC Decision',
    title: '8. Investment Decision & Handoff',
    targetTab: 'icprep',
    whatToUnderstand: 'Final Invest / Conditional / Monitor / Pass recommendation backed by traceable evidence.',
    requiredEvidence: 'QA readiness check, partner red-team prep, and auditable decision record.',
    nextActionLabel: 'Review Full Evidence Audit Trail',
    nextTab: 'evidence',
  },
];

export function inferCurrentStageFromTab(tab: string, savedStage?: number): number {
  switch (tab) {
    case 'executive':
      return savedStage && savedStage <= 3 ? savedStage : 1;
    case 'financials':
      return 2;
    case 'assassination':
    case 'redteam':
      return 4;
    case 'companies':
      return 5;
    case 'voi':
    case 'evidence':
    case 'versions':
      return 7;
    case 'icprep':
    case 'handoff':
      return 8;
    default:
      return savedStage ?? 1;
  }
}

export function InvestmentDecisionWorkflowBar({
  thesis,
  activeTab,
  qualityAudit,
  onSelectTab,
  onPersistStage,
}: {
  thesis: ThesisDocument;
  activeTab: string;
  qualityAudit: ResearchQualityAuditV5;
  onSelectTab: (tab: string) => void;
  onPersistStage?: (stage: number) => void;
}) {
  const [expandedGuide, setExpandedGuide] = useState(false);
  const currentStage = inferCurrentStageFromTab(activeTab, thesis.decisionStage);
  const def = VC_DECISION_STAGES[Math.max(0, Math.min(VC_DECISION_STAGES.length - 1, currentStage - 1))];

  const evCounts = useMemo(() => {
    let verified = 0;
    let estimates = 0;
    let assumptions = 0;
    for (const item of thesis.evidenceRegister ?? []) {
      if (item.tag === 'V' || item.status === 'user_verified') verified += 1;
      else if (item.tag === 'S' || item.tag === 'F') estimates += 1;
      else assumptions += 1;
    }
    const openQuestions =
      (thesis.v4InformationValue?.prioritizedQuestions?.length ?? 0) +
      (qualityAudit.claimsRequiringVerification?.length ?? 0);
    return { verified, estimates, assumptions, openQuestions };
  }, [thesis.evidenceRegister, thesis.v4InformationValue, qualityAudit.claimsRequiringVerification]);

  const topUnknown =
    thesis.v4InformationValue?.topDecisionBottleneck ||
    qualityAudit.claimsRequiringVerification?.[0]?.claimOrGap ||
    thesis.primaryResearchPlan?.outstandingItems?.[0] ||
    'Verify primary cohort economics and customer retention before IC commitment.';

  const weakGateWarning =
    (activeTab === 'icprep' || activeTab === 'handoff') &&
    (qualityAudit.readinessStatus === 'weak_research_flagged' ||
      thesis.investabilityVerdict === 'not_investable');

  return (
    <section className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#52525B]">
            Investment Decision Workflow
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10px] text-[#111318]">
            Stage {currentStage} / 8 · {def.shortLabel}
          </span>
          {thesis.lastEditedByName && (
            <span className="text-[11px] text-[#71717A]">
              Last updated by <strong className="text-[#3F3F46] font-medium">{thesis.lastEditedByName}</strong>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpandedGuide((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#111318] transition"
        >
          {expandedGuide ? 'Hide stage checklist' : 'Stage guidance & epistemic key'}
          {expandedGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* 8-Stage Horizontal Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
        {VC_DECISION_STAGES.map((s) => {
          const isActive = s.stage === currentStage;
          const isCompleted = (thesis.decisionStage ?? 1) > s.stage;
          return (
            <button
              key={s.stage}
              type="button"
              onClick={() => {
                onSelectTab(s.targetTab);
                if (!thesis.readOnlyReference && onPersistStage) {
                  onPersistStage(s.stage);
                }
              }}
              className={`px-2.5 py-2 rounded-lg border text-left transition ${
                isActive
                  ? 'bg-[#111318] text-white border-[#111318]'
                  : isCompleted
                    ? 'bg-[#ECFDF5]/60 text-[#0F766E] border-[#A7F3D0]/70 hover:bg-[#ECFDF5]'
                    : 'bg-[#FAF9F6] text-[#52525B] border-[#E6E4DE] hover:border-[#D4D4D8] hover:text-[#111318]'
              }`}
            >
              <div className="font-mono text-[9.5px] opacity-75">0{s.stage}</div>
              <div className="text-[11px] font-medium truncate mt-0.5">{s.shortLabel}</div>
            </button>
          );
        })}
      </div>

      {/* Compact Stage Guidance + Next Logical Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#F0EEE8] text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#52525B]">
          <span>
            <strong className="text-[#0F766E] font-mono">{evCounts.verified}</strong> Verified Facts
          </span>
          <span>
            <strong className="text-[#1D4ED8] font-mono">{evCounts.estimates}</strong> Estimates
          </span>
          <span>
            <strong className="text-[#B45309] font-mono">{evCounts.assumptions}</strong> Assumptions
          </span>
          <span>
            <strong className="text-[#B91C1C] font-mono">{evCounts.openQuestions}</strong> Open Questions
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab(def.nextTab)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F2EC] hover:bg-[#111318] text-[#111318] hover:text-white border border-[#E2DFD7] text-[11px] font-medium transition"
        >
          <span>Next: {def.nextActionLabel}</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {weakGateWarning && (
        <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C1C]" />
          <div>
            <strong>IC Gate Warning:</strong> This thesis currently carries a{' '}
            <code className="font-mono">{qualityAudit.overallQualityScore}/100</code> quality audit ({qualityAudit.readinessStatus.replace(/_/g, ' ')}) or adverse investability verdict. Resolve open verification items before committing capital or handing off to IC.
          </div>
        </div>
      )}

      {expandedGuide && (
        <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <div className="font-mono text-[10px] uppercase text-[#71717A] font-semibold">
              What to Understand Now
            </div>
            <p className="text-[#111318] mt-1 leading-relaxed">{def.whatToUnderstand}</p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase text-[#71717A] font-semibold">
              Evidence Required
            </div>
            <p className="text-[#3F3F46] mt-1 leading-relaxed">{def.requiredEvidence}</p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase text-[#B45309] font-semibold">
              Top Open Unknown
            </div>
            <p className="text-[#3F3F46] mt-1 leading-relaxed">{topUnknown}</p>
          </div>
          <div className="md:col-span-3 pt-2 border-t border-[#E6E4DE] flex flex-wrap items-center gap-2 text-[10.5px]">
            <span className="font-mono uppercase text-[#71717A]">Epistemic Key:</span>
            <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E]">
              [V] Verified Fact — Filing / Audited
            </span>
            <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8]">
              [S/F] Estimate / Secondary Report
            </span>
            <span className="px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
              [A/H] Assumption / Hypothesis (Not a Fact)
            </span>
            <span className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
              [?] Open Question — Requires Primary Proof
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

interface SearchHit {
  tab: string;
  sectionLabel: string;
  snippet: string;
}

export function ThesisSearchAndStickyNavBar({
  thesis,
  activeTab,
  onSelectTab,
}: {
  thesis: ThesisDocument;
  activeTab: string;
  onSelectTab: (tab: string) => void;
}) {
  const [query, setQuery] = useState('');

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: SearchHit[] = [];

    const check = (tab: string, sectionLabel: string, text: string | undefined) => {
      if (!text) return;
      const idx = text.toLowerCase().indexOf(q);
      if (idx === -1) return;
      const start = Math.max(0, idx - 36);
      const end = Math.min(text.length, idx + q.length + 72);
      out.push({
        tab,
        sectionLabel,
        snippet: (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : ''),
      });
    };

    check('executive', 'Executive Summary', thesis.executiveSummary?.revisedAnswer);
    check('executive', '30-Sec Partner Brief', thesis.v5ResearchDepth?.thirtySecondBrief?.oneSentenceHypothesis);
    check('executive', 'Structural Catch', thesis.v5ResearchDepth?.thirtySecondBrief?.structuralCatch);
    for (const layer of thesis.v5ResearchDepth?.valueChainLayers ?? []) {
      check('executive', `Value Chain: ${layer.layer}`, `${layer.role} ${layer.structuralInsight}`);
    }
    for (const c of thesis.companies ?? []) {
      check('companies', `Startup: ${c.companyName}`, `${c.subCategory} ${c.geography} ${c.revenueSummary} ${(c.knownUnknowns || []).join(' ')}`);
    }
    for (const flaw of thesis.v4Assassination?.fatalFlaws ?? []) {
      check('assassination', 'Devil’s Advocate Flaw', flaw);
    }
    for (const rq of thesis.v5DevilsAdvocate?.sevenPointChallenge ?? []) {
      check('assassination', `Devil’s Advocate Q`, `${rq.question} ${rq.answer}`);
    }
    for (const ev of thesis.evidenceRegister ?? []) {
      check('evidence', `Evidence ${ev.id}`, `${ev.claim} ${ev.source}`);
    }
    return out.slice(0, 8);
  }, [query, thesis]);

  const navItems: Array<{ id: string; label: string }> = [
    { id: 'executive', label: '1. Summary & Value Chain' },
    { id: 'financials', label: '2. Market & Unit Econ' },
    { id: 'companies', label: `3. Startups (${thesis.companies?.length ?? 0})` },
    { id: 'assassination', label: '4. Devil’s Advocate' },
    { id: 'voi', label: '5. Primary Diligence' },
    { id: 'evidence', label: `6. Evidence (${thesis.evidenceRegister?.length ?? 0})` },
    { id: 'icprep', label: '7. IC Decision Pack' },
    { id: 'versions', label: '8. Versions & Audit' },
  ];

  return (
    <div className="sticky top-12 z-20 rounded-xl bg-white/95 backdrop-blur border border-[#E6E4DE] px-3.5 py-2.5 shadow-sm space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Sticky thesis section outline" className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-[#111318] text-white'
                    : 'text-[#52525B] hover:bg-[#F4F2EC] hover:text-[#111318]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search within thesis..."
            aria-label="Search within thesis"
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] placeholder:text-[#71717A] focus:outline-none focus:border-[#111318]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#111318]"
              aria-label="Clear thesis search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {query.trim().length >= 2 && (
        <div className="border-t border-[#F0EEE8] pt-2">
          {hits.length === 0 ? (
            <div className="text-[11px] text-[#71717A] px-1">
              No matches found for &ldquo;{query.trim()}&rdquo; in this thesis.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
              {hits.map((h, i) => (
                <button
                  key={`${h.tab}-${i}`}
                  type="button"
                  onClick={() => {
                    onSelectTab(h.tab);
                    setQuery('');
                  }}
                  className="text-left px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E6E4DE] transition"
                >
                  <div className="font-mono text-[10px] font-semibold text-[#1D4ED8] uppercase">
                    {h.sectionLabel}
                  </div>
                  <div className="text-[11px] text-[#3F3F46] line-clamp-2 mt-0.5">{h.snippet}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ActionableResearchQualityPanel({
  qualityAudit,
  onJumpToPrimaryDoc,
  onOpenRefineDrawer,
  onJumpToAssassination,
  compact = false,
}: {
  qualityAudit: ResearchQualityAuditV5;
  onJumpToPrimaryDoc: () => void;
  onOpenRefineDrawer: () => void;
  onJumpToAssassination: () => void;
  compact?: boolean;
}) {
  const [expandedDim, setExpandedDim] = useState<string | null>(null);
  const [showAllClaims, setShowAllClaims] = useState(false);

  const sortedChecks = useMemo(
    () => [...qualityAudit.checks].sort((a, b) => a.score - b.score),
    [qualityAudit.checks]
  );
  const weakest = sortedChecks.filter((c) => c.status !== 'pass');
  const claims = qualityAudit.claimsRequiringVerification ?? [];
  const visibleClaims = showAllClaims ? claims : claims.slice(0, compact ? 3 : 6);

  const badgeClass =
    qualityAudit.readinessStatus === 'ic_ready'
      ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
      : qualityAudit.readinessStatus === 'needs_verification'
        ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
        : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';

  return (
    <section className="rounded-xl bg-white border border-[#E6E4DE] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#52525B] inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#111318]" />
              Research Quality Audit — Why This Scored {qualityAudit.overallQualityScore}/100
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${badgeClass}`}>
              {qualityAudit.readinessStatus.replace(/_/g, ' ').toUpperCase()}
            </span>
          </div>
          <p className="text-xs text-[#3F3F46] max-w-3xl leading-relaxed">
            {qualityAudit.reviewerSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToPrimaryDoc}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium transition"
          >
            <FileUp className="h-3.5 w-3.5" />
            Upload Primary Proof
          </button>
          <button
            type="button"
            onClick={onOpenRefineDrawer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium transition"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Refine Weak Section
          </button>
        </div>
      </div>

      {/* Plain-English Weakest Dimensions Callout */}
      {weakest.length > 0 && (
        <div className="rounded-lg bg-[#FFFBEB]/70 border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#78350F]">
          <span className="font-semibold">What pulled the score down: </span>
          {weakest.slice(0, 3).map((w, i) => (
            <span key={w.checkId}>
              {i > 0 ? ' · ' : ''}
              <strong>{w.label}</strong> ({w.score}/100 — {w.detail})
            </span>
          ))}
        </div>
      )}

      {/* 8 Clickable Expandable Dimension Tiles (Sorted Weakest First) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {sortedChecks.map((chk) => {
          const isOpen = expandedDim === chk.checkId;
          const barColor =
            chk.status === 'pass'
              ? 'bg-[#0F766E]'
              : chk.status === 'warn'
                ? 'bg-[#D97706]'
                : 'bg-[#B91C1C]';
          return (
            <button
              key={chk.checkId}
              type="button"
              onClick={() => setExpandedDim(isOpen ? null : chk.checkId)}
              className="text-left rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] hover:border-[#111318]/40 p-3 transition space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#111318] truncate">{chk.label}</span>
                <span className="font-mono text-[11px] font-bold text-[#111318] tabular-nums">
                  {chk.score}/100
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E6E4DE] overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.max(4, Math.min(100, chk.score))}%` }} />
              </div>
              <p className={`text-[11px] text-[#52525B] leading-snug ${isOpen ? '' : 'line-clamp-2'}`}>
                {chk.detail}
              </p>
              {isOpen && chk.status !== 'pass' && (
                <div className="pt-1.5 border-t border-[#E6E4DE] text-[10.5px] text-[#111318]">
                  <strong>How to improve:</strong> Upload primary evidence (founder MIS / audited filings) or run Section Refinement to close this gap.
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Actionable Verification Queue */}
      {claims.length > 0 && (
        <div className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
              <FileSearch className="h-3.5 w-3.5 text-[#B45309]" />
              Actionable Verification Queue ({claims.length} Claims Requiring Proof)
            </div>
            {claims.length > (compact ? 3 : 6) && (
              <button
                type="button"
                onClick={() => setShowAllClaims((v) => !v)}
                className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
              >
                {showAllClaims ? 'Show fewer' : `Show all ${claims.length} claims`}
              </button>
            )}
          </div>
          <div className="divide-y divide-[#E6E4DE] bg-white rounded-lg border border-[#E6E4DE]">
            {visibleClaims.map((item) => (
              <div key={item.id} className="p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] font-mono text-[9.5px] uppercase font-semibold text-[#B45309]">
                      {item.priority}
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A]">{item.area}</span>
                    <span className="text-[10.5px] text-[#71717A]">· {item.reasonFlagged}</span>
                  </div>
                  <div className="text-xs font-medium text-[#111318] leading-snug">{item.claimOrGap}</div>
                  <div className="text-[11px] text-[#52525B]">
                    Recommended verification: {item.recommendedSource}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onJumpToPrimaryDoc}
                    className="px-2.5 py-1 rounded-md bg-[#F4F2EC] hover:bg-[#111318] text-[#111318] hover:text-white text-[10.5px] font-medium transition"
                  >
                    Verify w/ Doc
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRefineDrawer}
                    className="px-2.5 py-1 rounded-md bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#3F3F46] text-[10.5px] font-medium transition"
                  >
                    Refine
                  </button>
                  <button
                    type="button"
                    onClick={onJumpToAssassination}
                    className="px-2 py-1 rounded-md text-[10.5px] text-[#71717A] hover:text-[#B91C1C] transition"
                    title="Stress-test in Devil's Advocate"
                  >
                    Challenge
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {claims.length === 0 && (
        <div className="flex items-center gap-2 text-xs text-[#0F766E]">
          <CheckCircle2 className="h-4 w-4" />
          All critical thesis claims have verified or filing-backed citations.
        </div>
      )}
    </section>
  );
}
