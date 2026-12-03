'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileUp,
  History,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Scale,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_SEVEN_CRITERIA,
  type MandateGate,
  type RubricCriterion,
  type RubricCriterionKey,
} from '@/lib/radar/v3Types';
import type {
  DataDependentConditionV4,
  FundDnaExtractionProposalV4,
  FundDnaMandateV4,
  FundDnaParameters23,
  RankOverlapGuardV4,
} from '@/lib/radar/v4Types';

type DnaTab = 'parameters' | 'rules' | 'extract' | 'sandbox' | 'history';

interface VersionHistoryRow {
  version: number;
  diffSummary: string;
  approvedBy?: string;
  createdBy: string;
  createdAt: string;
}

interface SandboxResult {
  mutatedActiveMandate: false;
  baselineRanking: Array<{
    companyId: string;
    companyName: string;
    rank: number;
    opportunityQuality: number | null;
    fundFit: number;
    scoreBand: [number, number];
  }>;
  sandboxRanking: Array<{
    companyId: string;
    companyName: string;
    rank: number;
    rankDelta: number;
    opportunityQuality: number | null;
    qualityDelta: number;
    fundFit: number;
    fundFitDelta: number;
    scoreBand: [number, number];
  }>;
  sandboxOverlapGuards: RankOverlapGuardV4[];
  summary: string;
}

const DEFAULT_PARAMS_23: FundDnaParameters23 = {
  fundName: 'Institutional Early-Stage Fund I',
  fundVintageYear: 2026,
  fundSize: 300,
  currency: 'INR',
  unitLabel: 'cr',
  strategyType: 'early_stage_vc',
  stageFocus: ['Pre-Seed', 'Seed'],
  geographyFocus: ['India'],
  sectorMandates: ['Consumer Brands', 'B2B Software', 'Fintech'],
  subSectorThemes: ['High-repeat consumables', 'System-of-record vertical workflows'],
  targetCheckMin: 3,
  targetCheckMax: 8,
  entryValuationCap: 60,
  targetOwnershipPct: 10,
  reserveRatioPct: 45,
  fundHorizonYears: 8,
  targetFundReturnMultiple: 3.5,
  targetIrrPct: 28,
  leadOrCoInvestPreference: 'lead_preferred',
  boardSeatPolicy: 'observer_or_seat',
  businessModelPreferences: ['Owned brand/IP', 'High repeat retention', 'Capital-efficient GTM'],
  grossMarginFloorPct: 50,
  esgAndEthicalExclusions: ['Gambling', 'Unregulated crypto tokens', 'Predatory lending'],
  portfolioConcentrationCapPct: 12,
};

function parseCsvList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatCsvList(items: string[]): string {
  return items.join(', ');
}

export function FundDnaStudioView() {
  const [activeTab, setActiveTab] = useState<DnaTab>('parameters');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'ok' | 'warn' | 'err' } | null>(null);

  const [activeMandate, setActiveMandate] = useState<FundDnaMandateV4 | null>(null);
  const [mandates, setMandates] = useState<FundDnaMandateV4[]>([]);
  const [versionHistory, setVersionHistory] = useState<VersionHistoryRow[]>([]);
  const [parameterKeys23, setParameterKeys23] = useState<string[]>([]);

  // Editable Fund DNA form state
  const [mandateId, setMandateId] = useState<string | undefined>(undefined);
  const [mandateName, setMandateName] = useState('Primary Fund DNA Mandate');
  const [philosophy, setPhilosophy] = useState(
    'Back capital-efficient early-stage businesses with verifiable unit economics, compounding defensibility, and disciplined entry ownership.'
  );
  const [params, setParams] = useState<FundDnaParameters23>(DEFAULT_PARAMS_23);
  const [criteria, setCriteria] = useState<RubricCriterion[]>(() =>
    DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }))
  );
  const [mandatoryGates, setMandatoryGates] = useState<MandateGate[]>([]);
  const [softPreferences, setSoftPreferences] = useState<MandateGate[]>([]);
  const [exclusions, setExclusions] = useState<MandateGate[]>([]);
  const [exploratoryHypotheses, setExploratoryHypotheses] = useState<MandateGate[]>([]);
  const [dataConditions, setDataConditions] = useState<DataDependentConditionV4[]>([]);
  const [diffSummary, setDiffSummary] = useState('');

  // Quick-add rule inputs
  const [newGateText, setNewGateText] = useState('');
  const [newPrefText, setNewPrefText] = useState('');
  const [newExclusionText, setNewExclusionText] = useState('');
  const [newHypothesisText, setNewHypothesisText] = useState('');
  const [newCondLabel, setNewCondLabel] = useState('');
  const [newCondMetric, setNewCondMetric] = useState('gross_margin_pct');
  const [newCondOp, setNewCondOp] = useState<DataDependentConditionV4['operator']>('>=');
  const [newCondThreshold, setNewCondThreshold] = useState('55%');
  const [newCondActionMet, setNewCondActionMet] = useState('Advance to IC Diligence Priority');
  const [newCondActionFail, setNewCondActionFail] = useState('Hold in Reconsideration Watchlist');

  // Mandate Document Extraction (Human Confirmation Gate)
  const [rawMandateText, setRawMandateText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [confirmingDraft, setConfirmingDraft] = useState(false);
  const [proposal, setProposal] = useState<FundDnaExtractionProposalV4 | null>(null);

  // Visual Sandbox Re-Ranker (Non-Mutating What-If)
  const [sandboxWeights, setSandboxWeights] = useState<Record<RubricCriterionKey, number>>({
    RQ: 20,
    MO: 20,
    UE: 15,
    CA: 15,
    FM: 10,
    DA: 10,
    VF: 10,
  });
  const [sandboxValCap, setSandboxValCap] = useState<number>(60);
  const [sandboxGmFloor, setSandboxGmFloor] = useState<number>(50);
  const [sandboxCheckMax, setSandboxCheckMax] = useState<number>(8);
  const [runningSandbox, setRunningSandbox] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<SandboxResult | null>(null);

  const hydrateFromMandate = useCallback((m: FundDnaMandateV4) => {
    setMandateId(m.id);
    setMandateName(m.name);
    setPhilosophy(m.philosophy || '');
    setParams(m.parameters);
    setCriteria(m.weightedCriteria.map((c) => ({ ...c })));
    setMandatoryGates(m.mandatoryGates);
    setSoftPreferences(m.softPreferences);
    setExclusions(m.exclusions);
    setExploratoryHypotheses(m.exploratoryHypotheses);
    setDataConditions(m.dataDependentConditions);
    const wMap = {} as Record<RubricCriterionKey, number>;
    m.weightedCriteria.forEach((c) => {
      wMap[c.key] = c.weightPct;
    });
    setSandboxWeights((prev) => ({ ...prev, ...wMap }));
    setSandboxValCap(m.parameters.entryValuationCap);
    setSandboxGmFloor(m.parameters.grossMarginFloorPct);
    setSandboxCheckMax(m.parameters.targetCheckMax);
  }, []);

  const loadFundDna = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/fund-dna', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.parameterKeys23)) {
        setParameterKeys23(data.parameterKeys23 as string[]);
      }
      const list = Array.isArray(data.mandates) ? (data.mandates as FundDnaMandateV4[]) : [];
      setMandates(list);
      setVersionHistory(Array.isArray(data.versionHistory) ? (data.versionHistory as VersionHistoryRow[]) : []);
      if (data.activeMandate) {
        const active = data.activeMandate as FundDnaMandateV4;
        setActiveMandate(active);
        hydrateFromMandate(active);
      } else {
        setActiveMandate(null);
        if (data.defaultParameters) setParams(data.defaultParameters as FundDnaParameters23);
        if (Array.isArray(data.defaultDataDependentConditions)) {
          setDataConditions(data.defaultDataDependentConditions as DataDependentConditionV4[]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [hydrateFromMandate]);

  useEffect(() => {
    void loadFundDna();
  }, [loadFundDna]);

  const weightTotal = useMemo(
    () => criteria.reduce((acc, c) => acc + c.weightPct, 0),
    [criteria]
  );

  const sandboxWeightTotal = useMemo(
    () => Object.values(sandboxWeights).reduce((a, b) => a + b, 0),
    [sandboxWeights]
  );

  const populatedParamCount = useMemo(() => {
    const keys = parameterKeys23.length > 0 ? parameterKeys23 : Object.keys(DEFAULT_PARAMS_23).filter((k) => k !== 'unitLabel');
    return keys.filter((k) => {
      const v = (params as unknown as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v.length > 0;
      if (typeof v === 'string') return v.trim().length > 0;
      return typeof v === 'number' && !Number.isNaN(v);
    }).length;
  }, [params, parameterKeys23]);

  async function handleSaveActiveMandate() {
    setSaving(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/fund-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          id: mandateId,
          name: mandateName.trim() || params.fundName,
          philosophy: philosophy.trim(),
          status: 'active',
          parameters: params,
          weightedCriteria: criteria,
          mandatoryGates,
          softPreferences,
          exploratoryHypotheses,
          dataDependentConditions: dataConditions,
          exclusions,
          diffSummary: diffSummary.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner({
          text: data.error || 'Could not save Fund DNA (ensure Analyst/Partner role).',
          tone: 'err',
        });
        return;
      }
      setDiffSummary('');
      setStatusBanner({
        text: `Saved & activated "${data.mandate.name}" (v${data.mandate.version}) across 23 parameters.`,
        tone: 'ok',
      });
      await loadFundDna();
    } catch {
      setStatusBanner({ text: 'Network error saving Fund DNA.', tone: 'err' });
    } finally {
      setSaving(false);
    }
  }

  async function handleExtractText() {
    if (!rawMandateText.trim()) return;
    setExtracting(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/fund-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extract_document',
          rawText: rawMandateText.trim(),
          filename: 'pasted-mandate.txt',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Mandate extraction failed.');
      setProposal(data.proposal as FundDnaExtractionProposalV4);
      setStatusBanner({
        text: `Draft "${data.proposal.draftMandateId}" extracted. Active Fund DNA is untouched until you explicitly confirm below.`,
        tone: 'warn',
      });
      await loadFundDna();
    } catch (err) {
      setStatusBanner({
        text: err instanceof Error ? err.message : 'Extraction failed.',
        tone: 'err',
      });
    } finally {
      setExtracting(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setStatusBanner(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/fund-dna', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document upload extraction failed.');
      setProposal(data.proposal as FundDnaExtractionProposalV4);
      setStatusBanner({
        text: `Extracted draft "${data.proposal.draftMandateId}" from ${file.name} (autoApplied: false). Explicit confirmation required.`,
        tone: 'warn',
      });
      await loadFundDna();
    } catch (err) {
      setStatusBanner({
        text: err instanceof Error ? err.message : 'Upload extraction failed.',
        tone: 'err',
      });
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  }

  async function handleConfirmDraft(draftId: string) {
    setConfirmingDraft(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/fund-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          mandateId: draftId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Confirmation failed.');
      setProposal(null);
      setStatusBanner({
        text: `Human confirmation recorded: "${data.mandate.name}" (v${data.mandate.version}) is now active.`,
        tone: 'ok',
      });
      await loadFundDna();
    } catch (err) {
      setStatusBanner({
        text: err instanceof Error ? err.message : 'Could not confirm draft.',
        tone: 'err',
      });
    } finally {
      setConfirmingDraft(false);
    }
  }

  async function handleRunSandbox() {
    setRunningSandbox(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/fund-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sandbox',
          mandateId: activeMandate?.id,
          hypotheticalWeightOverrides: sandboxWeights,
          hypotheticalParameterOverrides: {
            entryValuationCap: sandboxValCap,
            grossMarginFloorPct: sandboxGmFloor,
            targetCheckMax: sandboxCheckMax,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Save an active Fund DNA mandate first before running the sandbox.');
      }
      setSandboxResult(data.simulation as SandboxResult);
    } catch (err) {
      setStatusBanner({
        text: err instanceof Error ? err.message : 'Sandbox simulation failed.',
        tone: 'err',
      });
    } finally {
      setRunningSandbox(false);
    }
  }

  const currencySym =
    params.currency === 'INR' ? '₹' : params.currency === 'EUR' ? '€' : params.currency === 'GBP' ? '£' : '$';
  const unitLabel = params.currency === 'INR' ? 'cr' : 'M';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#E07A5F]">
                Project Ascension V4 · 23-Parameter Fund DNA Studio
              </span>
              <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/15 border border-[#2EC4B6]/35 font-mono text-[10px] text-[#2EC4B6]">
                {populatedParamCount}/23 Parameters Configured
              </span>
              {activeMandate ? (
                <span className="px-2 py-0.5 rounded bg-[#211C17] border border-[#332B23] font-mono text-[10px] text-[#D4A373]">
                  Active: v{activeMandate.version} · {activeMandate.status.toUpperCase()}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-[#D4A373]/15 border border-[#D4A373]/35 font-mono text-[10px] text-[#D4A373]">
                  Unsaved Default Draft
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold text-[#F5EFE6]">
              Institutional Fund DNA, Mandate Rules &amp; Visual Ranking Sandbox
            </h1>
            <p className="text-xs text-[#B8ADA0] max-w-3xl">
              Configure all 23 fund economics, stage/geo/sector mandates, mandatory gates, anti-thesis exclusions, data-dependent conditions, confirmation-gated PDF extraction, and non-mutating sandbox simulations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadFundDna()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs text-[#B8ADA0] hover:text-[#F5EFE6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveActiveMandate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save &amp; Version Active DNA
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#2A241E]">
          {(
            [
              { id: 'parameters', label: '1. 23-Parameter DNA', icon: Sliders },
              { id: 'rules', label: '2. Gates, Criteria & Conditions', icon: Scale },
              { id: 'extract', label: '3. Document Extraction (Gated)', icon: FileUp },
              { id: 'sandbox', label: '4. Visual Ranking Sandbox', icon: Sparkles },
              { id: 'history', label: `5. Versions & Drafts (${mandates.length})`, icon: History },
            ] as Array<{ id: DnaTab; label: string; icon: React.ComponentType<{ className?: string }> }>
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

        {statusBanner && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs border ${
              statusBanner.tone === 'ok'
                ? 'bg-[#2EC4B6]/10 border-[#2EC4B6]/40 text-[#F5EFE6]'
                : statusBanner.tone === 'warn'
                  ? 'bg-[#D4A373]/10 border-[#D4A373]/40 text-[#F5EFE6]'
                  : 'bg-[#E63946]/15 border-[#E63946]/45 text-[#F5EFE6]'
            }`}
          >
            {statusBanner.text}
          </div>
        )}
      </div>

      {/* TAB 1: 23-PARAMETER FUND DNA */}
      {activeTab === 'parameters' && (
        <div className="space-y-4">
          <section className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#857A6D] mb-1">
                  Mandate Name
                </label>
                <input
                  type="text"
                  value={mandateName}
                  onChange={(e) => setMandateName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#857A6D] mb-1">
                  Version Change Note (Optional)
                </label>
                <input
                  type="text"
                  value={diffSummary}
                  onChange={(e) => setDiffSummary(e.target.value)}
                  placeholder="e.g., Tightened entry valuation cap and gross margin floor for Q4 IC"
                  className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase text-[#857A6D] mb-1">
                Investment Philosophy
              </label>
              <textarea
                rows={2}
                value={philosophy}
                onChange={(e) => setPhilosophy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
              />
            </div>
          </section>

          {/* Group A: Fund Identity & Strategy (Params 1-5) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#F5EFE6] uppercase tracking-wide flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#E07A5F]" />
              1–5 · Fund Identity, Vehicle &amp; Strategy
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">1. Fund Name</span>
                <input
                  type="text"
                  value={params.fundName}
                  onChange={(e) => setParams({ ...params, fundName: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">2. Vintage Year</span>
                <input
                  type="number"
                  value={params.fundVintageYear}
                  onChange={(e) => setParams({ ...params, fundVintageYear: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">
                  3. Fund Size ({currencySym} {unitLabel})
                </span>
                <input
                  type="number"
                  value={params.fundSize}
                  onChange={(e) => setParams({ ...params, fundSize: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">4. Native Currency</span>
                <select
                  value={params.currency}
                  onChange={(e) => {
                    const c = e.target.value as FundDnaParameters23['currency'];
                    setParams({ ...params, currency: c, unitLabel: c === 'INR' ? 'cr' : 'M' });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                >
                  <option value="INR">INR (₹ cr)</option>
                  <option value="USD">USD ($ M)</option>
                  <option value="EUR">EUR (€ M)</option>
                  <option value="GBP">GBP (£ M)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">5. Strategy Type</span>
                <select
                  value={params.strategyType}
                  onChange={(e) =>
                    setParams({ ...params, strategyType: e.target.value as FundDnaParameters23['strategyType'] })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                >
                  <option value="early_stage_vc">Early-Stage VC</option>
                  <option value="consumer_specialist">Consumer Specialist</option>
                  <option value="growth_vc">Growth VC</option>
                  <option value="deep_tech">Deep Tech</option>
                  <option value="multi_stage">Multi-Stage</option>
                </select>
              </label>
            </div>
          </section>

          {/* Group B: Stage, Geography & Sector Scope (Params 6-9) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#F5EFE6] uppercase tracking-wide">
              6–9 · Stage, Geography &amp; Sector Scope (Comma-Separated)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">6. Stage Focus</span>
                <input
                  type="text"
                  value={formatCsvList(params.stageFocus)}
                  onChange={(e) => setParams({ ...params, stageFocus: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">7. Geography Focus</span>
                <input
                  type="text"
                  value={formatCsvList(params.geographyFocus)}
                  onChange={(e) => setParams({ ...params, geographyFocus: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">8. Sector Mandates</span>
                <input
                  type="text"
                  value={formatCsvList(params.sectorMandates)}
                  onChange={(e) => setParams({ ...params, sectorMandates: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">9. Sub-Sector Themes</span>
                <input
                  type="text"
                  value={formatCsvList(params.subSectorThemes)}
                  onChange={(e) => setParams({ ...params, subSectorThemes: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
            </div>
          </section>

          {/* Group C: Cheque, Valuation, Ownership & Return Targets (Params 10-17) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#F5EFE6] uppercase tracking-wide">
              10–17 · Cheque Construction, Valuation Cap, Ownership &amp; Return Targets
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">
                  10. Min Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetCheckMin}
                  onChange={(e) => setParams({ ...params, targetCheckMin: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">
                  11. Max Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetCheckMax}
                  onChange={(e) => setParams({ ...params, targetCheckMax: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">
                  12. Entry Val Cap ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  value={params.entryValuationCap}
                  onChange={(e) => setParams({ ...params, entryValuationCap: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#2EC4B6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">13. Target Ownership %</span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetOwnershipPct}
                  onChange={(e) => setParams({ ...params, targetOwnershipPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">14. Reserve Ratio %</span>
                <input
                  type="number"
                  value={params.reserveRatioPct}
                  onChange={(e) => setParams({ ...params, reserveRatioPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">15. Fund Horizon (Yrs)</span>
                <input
                  type="number"
                  value={params.fundHorizonYears}
                  onChange={(e) => setParams({ ...params, fundHorizonYears: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">16. Target Fund MOIC (x)</span>
                <input
                  type="number"
                  step="0.1"
                  value={params.targetFundReturnMultiple}
                  onChange={(e) => setParams({ ...params, targetFundReturnMultiple: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#D4A373]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#857A6D]">17. Target Net IRR %</span>
                <input
                  type="number"
                  value={params.targetIrrPct}
                  onChange={(e) => setParams({ ...params, targetIrrPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
            </div>
          </section>

          {/* Group D: Governance, Margin Floor, Business Models & Risk Limits (Params 18-23) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#F5EFE6] uppercase tracking-wide">
              18–23 · Governance, Margin Floor, ESG Exclusions &amp; Concentration Limits
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">18. Lead / Co-Invest Policy</span>
                <select
                  value={params.leadOrCoInvestPreference}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      leadOrCoInvestPreference: e.target.value as FundDnaParameters23['leadOrCoInvestPreference'],
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                >
                  <option value="lead_only">Lead Only</option>
                  <option value="lead_preferred">Lead Preferred</option>
                  <option value="co_invest_flexible">Co-Invest Flexible</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">19. Board Seat Policy</span>
                <select
                  value={params.boardSeatPolicy}
                  onChange={(e) =>
                    setParams({ ...params, boardSeatPolicy: e.target.value as FundDnaParameters23['boardSeatPolicy'] })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                >
                  <option value="required">Board Seat Required</option>
                  <option value="observer_or_seat">Observer or Board Seat</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">21. Gross Margin Floor %</span>
                <input
                  type="number"
                  value={params.grossMarginFloorPct}
                  onChange={(e) => setParams({ ...params, grossMarginFloorPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#E07A5F]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">23. Concentration Cap %</span>
                <input
                  type="number"
                  value={params.portfolioConcentrationCapPct}
                  onChange={(e) => setParams({ ...params, portfolioConcentrationCapPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#F5EFE6]"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">
                  20. Business Model &amp; Retention Preferences (Comma-Separated)
                </span>
                <input
                  type="text"
                  value={formatCsvList(params.businessModelPreferences)}
                  onChange={(e) => setParams({ ...params, businessModelPreferences: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#857A6D]">
                  22. ESG &amp; Ethical Exclusions (Comma-Separated)
                </span>
                <input
                  type="text"
                  value={formatCsvList(params.esgAndEthicalExclusions)}
                  onChange={(e) => setParams({ ...params, esgAndEthicalExclusions: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MANDATORY GATES, WEIGHTED CRITERIA, SOFT PREFERENCES, EXCLUSIONS & DATA-DEPENDENT CONDITIONS */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          {/* Weighted Criteria */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#F5EFE6]">
                Weighted Scoring Criteria (Auto-Normalizes to 100%)
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold ${
                  weightTotal === 100 ? 'bg-[#2EC4B6]/15 text-[#2EC4B6]' : 'bg-[#D4A373]/15 text-[#D4A373]'
                }`}
              >
                Current Sum: {weightTotal}%
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {criteria.map((c, idx) => (
                <div
                  key={c.key}
                  className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F5EFE6]">
                      <span className="font-mono text-[#E07A5F] mr-1.5">{c.key}</span>
                      {c.label}
                    </div>
                    <div className="text-[11px] text-[#857A6D] truncate">{c.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="range"
                      min={0}
                      max={45}
                      step={5}
                      value={c.weightPct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCriteria((prev) => prev.map((it, i) => (i === idx ? { ...it, weightPct: val } : it)));
                      }}
                      className="w-24 accent-[#E07A5F]"
                    />
                    <span className="w-9 text-right font-mono text-xs font-bold text-[#F5EFE6]">{c.weightPct}%</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4 Rule Buckets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Mandatory Gates */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#2EC4B6] font-semibold">
                Mandatory Hard Gates ({mandatoryGates.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGateText}
                  onChange={(e) => setNewGateText(e.target.value)}
                  placeholder="e.g., Verified landed gross margin >= 50%"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newGateText.trim()) return;
                    setMandatoryGates((prev) => [
                      ...prev,
                      {
                        id: `gate_${Date.now().toString(36)}`,
                        label: newGateText.trim(),
                        ruleType: 'mandatory_gate',
                        expression: newGateText.trim(),
                        rationale: 'Mandatory fund gate',
                      },
                    ]);
                    setNewGateText('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] text-[#2EC4B6]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {mandatoryGates.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#120F0D] text-xs text-[#F5EFE6]">
                    <span>{g.label}</span>
                    <button
                      type="button"
                      onClick={() => setMandatoryGates((prev) => prev.filter((x) => x.id !== g.id))}
                      className="text-[#857A6D] hover:text-[#E63946]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {mandatoryGates.length === 0 && (
                  <p className="text-[11px] text-[#857A6D]">No mandatory hard gates added yet.</p>
                )}
              </div>
            </section>

            {/* Anti-Thesis Exclusions */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#E63946] font-semibold">
                Anti-Thesis Exclusions ({exclusions.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExclusionText}
                  onChange={(e) => setNewExclusionText(e.target.value)}
                  placeholder="e.g., Pure white-label dropshipping without IP"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newExclusionText.trim()) return;
                    setExclusions((prev) => [
                      ...prev,
                      {
                        id: `excl_${Date.now().toString(36)}`,
                        label: newExclusionText.trim(),
                        ruleType: 'exclusion',
                        expression: newExclusionText.trim(),
                        rationale: 'Anti-thesis exclusion',
                      },
                    ]);
                    setNewExclusionText('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] text-[#E63946]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {exclusions.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#120F0D] text-xs text-[#F5EFE6]">
                    <span>{ex.label}</span>
                    <button
                      type="button"
                      onClick={() => setExclusions((prev) => prev.filter((x) => x.id !== ex.id))}
                      className="text-[#857A6D] hover:text-[#E63946]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {exclusions.length === 0 && (
                  <p className="text-[11px] text-[#857A6D]">No anti-thesis exclusions configured yet.</p>
                )}
              </div>
            </section>

            {/* Soft Preferences */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#D4A373] font-semibold">
                Soft Preferences ({softPreferences.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPrefText}
                  onChange={(e) => setNewPrefText(e.target.value)}
                  placeholder="e.g., Founder with prior category operating tenure"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPrefText.trim()) return;
                    setSoftPreferences((prev) => [
                      ...prev,
                      {
                        id: `pref_${Date.now().toString(36)}`,
                        label: newPrefText.trim(),
                        ruleType: 'soft_preference',
                        expression: newPrefText.trim(),
                        rationale: 'Soft investment preference',
                      },
                    ]);
                    setNewPrefText('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] text-[#D4A373]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {softPreferences.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#120F0D] text-xs text-[#F5EFE6]">
                    <span>{p.label}</span>
                    <button
                      type="button"
                      onClick={() => setSoftPreferences((prev) => prev.filter((x) => x.id !== p.id))}
                      className="text-[#857A6D] hover:text-[#E63946]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {softPreferences.length === 0 && (
                  <p className="text-[11px] text-[#857A6D]">No soft preferences added yet.</p>
                )}
              </div>
            </section>

            {/* Exploratory Hypotheses */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#E07A5F] font-semibold">
                Exploratory Hypotheses ({exploratoryHypotheses.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newHypothesisText}
                  onChange={(e) => setNewHypothesisText(e.target.value)}
                  placeholder="e.g., Quick-commerce accelerates trial but compresses CM unless organic repeat > 40%"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newHypothesisText.trim()) return;
                    setExploratoryHypotheses((prev) => [
                      ...prev,
                      {
                        id: `hyp_${Date.now().toString(36)}`,
                        label: newHypothesisText.trim(),
                        ruleType: 'exploratory_hypothesis',
                        expression: newHypothesisText.trim(),
                        rationale: 'Falsifiable mandate hypothesis',
                      },
                    ]);
                    setNewHypothesisText('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#211C17] border border-[#332B23] text-[#E07A5F]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {exploratoryHypotheses.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#120F0D] text-xs text-[#F5EFE6]">
                    <span>{h.label}</span>
                    <button
                      type="button"
                      onClick={() => setExploratoryHypotheses((prev) => prev.filter((x) => x.id !== h.id))}
                      className="text-[#857A6D] hover:text-[#E63946]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {exploratoryHypotheses.length === 0 && (
                  <p className="text-[11px] text-[#857A6D]">No exploratory hypotheses logged yet.</p>
                )}
              </div>
            </section>
          </div>

          {/* Data-Dependent Conditions */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#F5EFE6]">
              Data-Dependent Conditions ({dataConditions.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 text-xs">
              <input
                type="text"
                value={newCondLabel}
                onChange={(e) => setNewCondLabel(e.target.value)}
                placeholder="Condition label"
                className="md:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
              />
              <input
                type="text"
                value={newCondMetric}
                onChange={(e) => setNewCondMetric(e.target.value)}
                placeholder="triggerMetric"
                className="px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#F5EFE6]"
              />
              <select
                value={newCondOp}
                onChange={(e) => setNewCondOp(e.target.value as DataDependentConditionV4['operator'])}
                className="px-2 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] font-mono text-[#F5EFE6]"
              >
                <option value=">=">&gt;=</option>
                <option value="<=">&lt;=</option>
                <option value=">">&gt;</option>
                <option value="<">&lt;</option>
                <option value="==">==</option>
                <option value="verified">verified</option>
              </select>
              <input
                type="text"
                value={newCondThreshold}
                onChange={(e) => setNewCondThreshold(e.target.value)}
                placeholder="Threshold"
                className="px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#F5EFE6]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCondLabel.trim()) return;
                  setDataConditions((prev) => [
                    ...prev,
                    {
                      id: `ddc_${Date.now().toString(36)}`,
                      label: newCondLabel.trim(),
                      triggerMetric: newCondMetric.trim() || 'metric',
                      operator: newCondOp,
                      thresholdValue: newCondThreshold.trim(),
                      actionIfMet: newCondActionMet.trim(),
                      actionIfFailed: newCondActionFail.trim(),
                    },
                  ]);
                  setNewCondLabel('');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#2EC4B6] text-[#0E0C0A] font-semibold"
              >
                Add Rule
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={newCondActionMet}
                onChange={(e) => setNewCondActionMet(e.target.value)}
                placeholder="Action if condition met"
                className="px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#B8ADA0]"
              />
              <input
                type="text"
                value={newCondActionFail}
                onChange={(e) => setNewCondActionFail(e.target.value)}
                placeholder="Action if condition failed"
                className="px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2F2821] text-[#B8ADA0]"
              />
            </div>

            <div className="space-y-2 pt-1">
              {dataConditions.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] flex flex-wrap items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#F5EFE6]">
                      {c.label}{' '}
                      <span className="font-mono text-[11px] text-[#2EC4B6]">
                        ({c.triggerMetric} {c.operator} {c.thresholdValue})
                      </span>
                    </div>
                    <div className="text-[11px] text-[#B8ADA0]">
                      <span className="text-[#2EC4B6]">If met:</span> {c.actionIfMet} ·{' '}
                      <span className="text-[#E07A5F]">If failed:</span> {c.actionIfFailed}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDataConditions((prev) => prev.filter((x) => x.id !== c.id))}
                    className="text-[#857A6D] hover:text-[#E63946]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: MANDATE DOCUMENT EXTRACTION WITH HUMAN CONFIRMATION GATE */}
      {activeTab === 'extract' && (
        <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F5EFE6] flex items-center gap-2">
                <FileUp className="h-4 w-4 text-[#2EC4B6]" />
                Upload Mandate PDF / Markdown or Paste Partner Notes
              </h2>
              <p className="text-xs text-[#B8ADA0] mt-1">
                Document extraction strictly saves a <strong className="text-[#D4A373]">DRAFT</strong> mandate (<code className="font-mono">autoApplied: false</code>). Active Fund DNA is never overwritten until a partner or analyst explicitly clicks Confirm &amp; Activate.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] cursor-pointer">
              <FileUp className="h-3.5 w-3.5 text-[#D4A373]" />
              Upload .PDF / .TXT / .MD
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={5}
            value={rawMandateText}
            onChange={(e) => setRawMandateText(e.target.value)}
            placeholder="Paste investment committee mandate memo (e.g., Fund size ₹300 cr, Seed ₹3-8 cr cheques capped at ₹60 cr post-money, target 10% ownership, gross margin floor >= 55%, prioritize high-repeat consumables & owned IP, exclude dropshipping and unregulated crypto)..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={extracting || !rawMandateText.trim()}
              onClick={() => void handleExtractText()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs disabled:opacity-50"
            >
              {extracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Extract Draft Mandate Proposal
            </button>
          </div>

          {proposal && (
            <div className="rounded-2xl border border-[#D4A373]/45 bg-[#120F0D] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A241E] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#D4A373]/15 border border-[#D4A373]/40 font-mono text-[10px] text-[#D4A373] uppercase">
                      {proposal.status} · autoApplied: {String(proposal.autoApplied)}
                    </span>
                    <span className="font-mono text-[10px] text-[#857A6D]">
                      {proposal.sourceFilename} ({proposal.extractedChars} chars)
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#F5EFE6]">
                    Draft ID: <code className="font-mono text-[#2EC4B6]">{proposal.draftMandateId}</code>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProposal(null)}
                    className="px-3 py-2 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#B8ADA0]"
                  >
                    Dismiss Preview
                  </button>
                  <button
                    type="button"
                    disabled={confirmingDraft}
                    onClick={() => void handleConfirmDraft(proposal.draftMandateId)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
                  >
                    {confirmingDraft ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    Confirm &amp; Activate Draft Mandate
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#191512] border border-[#26201B] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#2EC4B6]">Proposed Parameters</div>
                  <pre className="font-mono text-[11px] text-[#E5DDD0] whitespace-pre-wrap break-words">
                    {JSON.stringify(proposal.proposedParameters, null, 2)}
                  </pre>
                </div>
                <div className="p-3 rounded-xl bg-[#191512] border border-[#26201B] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#D4A373]">
                    Proposed Mandatory Gates ({proposal.proposedMandatoryGates.length})
                  </div>
                  <ul className="list-disc list-inside text-[#E5DDD0] space-y-0.5">
                    {proposal.proposedMandatoryGates.map((g, i) => (
                      <li key={i}>{g.label}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-[#191512] border border-[#26201B] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#E63946]">
                    Proposed Exclusions ({proposal.proposedExclusions.length})
                  </div>
                  <ul className="list-disc list-inside text-[#E5DDD0] space-y-0.5">
                    {proposal.proposedExclusions.map((e, i) => (
                      <li key={i}>{e.label}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="text-[11px] text-[#857A6D] space-y-0.5">
                {proposal.extractionNotes.map((n, i) => (
                  <div key={i}>• {n}</div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: VISUAL RANKING SANDBOX (NON-MUTATING WHAT-IF) */}
      {activeTab === 'sandbox' && (
        <div className="space-y-4">
          <section className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F5EFE6]">
                  Interactive Visual Ranking Sandbox (Non-Mutating What-If)
                </h2>
                <p className="text-xs text-[#B8ADA0]">
                  Test hypothetical criterion weights, valuation caps, or gross margin floors against your workspace&apos;s living company profiles without mutating active Fund DNA.
                </p>
              </div>
              <button
                type="button"
                disabled={runningSandbox}
                onClick={() => void handleRunSandbox()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
              >
                {runningSandbox ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Run What-If Re-Rank Simulation
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <label className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1">
                <span className="block text-[10px] text-[#857A6D]">
                  Hypothetical Entry Val Cap ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  value={sandboxValCap}
                  onChange={(e) => setSandboxValCap(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                />
              </label>
              <label className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1">
                <span className="block text-[10px] text-[#857A6D]">Hypothetical Gross Margin Floor (%)</span>
                <input
                  type="number"
                  value={sandboxGmFloor}
                  onChange={(e) => setSandboxGmFloor(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                />
              </label>
              <label className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1">
                <span className="block text-[10px] text-[#857A6D]">
                  Hypothetical Max Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={sandboxCheckMax}
                  onChange={(e) => setSandboxCheckMax(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#191512] border border-[#332B23] text-[#F5EFE6]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#857A6D] uppercase text-[10px]">Hypothetical 7-Criterion Weights</span>
                <span className="text-[#D4A373]">Sum: {sandboxWeightTotal}% (auto-normalized in sandbox)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {criteria.map((c) => (
                  <label key={c.key} className="p-2.5 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-1">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[#E07A5F] font-semibold">{c.key}</span>
                      <span className="text-[#F5EFE6]">{sandboxWeights[c.key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={sandboxWeights[c.key]}
                      onChange={(e) =>
                        setSandboxWeights((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-[#2EC4B6]"
                    />
                  </label>
                ))}
              </div>
            </div>
          </section>

          {sandboxResult && (
            <section className="espresso-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#F5EFE6] font-medium">{sandboxResult.summary}</div>
                <span className="px-2.5 py-1 rounded-full bg-[#2EC4B6]/15 border border-[#2EC4B6]/40 font-mono text-[10px] text-[#2EC4B6]">
                  mutatedActiveMandate: false
                </span>
              </div>

              {sandboxResult.sandboxRanking.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#332B23] bg-[#120F0D] p-5 text-center text-xs text-[#857A6D]">
                  No living company profiles exist in this workspace yet. Discover or add companies in Company Profiles (Startup Discovery 2.0) to simulate ranking shifts.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#2A241E] rounded-xl">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-[#1B1713] text-[#857A6D] text-[10px] uppercase">
                      <tr>
                        <th className="px-3 py-2">New Rank</th>
                        <th className="px-3 py-2">Company</th>
                        <th className="px-3 py-2">Rank Delta</th>
                        <th className="px-3 py-2">Opp. Quality</th>
                        <th className="px-3 py-2">Fund Fit</th>
                        <th className="px-3 py-2">Uncertainty Band</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A241E]">
                      {sandboxResult.sandboxRanking.map((r) => (
                        <tr key={r.companyId} className="hover:bg-[#1E1A16]">
                          <td className="px-3 py-2 font-bold text-[#F5EFE6]">#{r.rank}</td>
                          <td className="px-3 py-2 font-sans font-semibold text-[#F5EFE6]">{r.companyName}</td>
                          <td className="px-3 py-2">
                            {r.rankDelta > 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[#2EC4B6]">
                                <ArrowUp className="h-3 w-3" />+{r.rankDelta}
                              </span>
                            ) : r.rankDelta < 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[#E63946]">
                                <ArrowDown className="h-3 w-3" />{r.rankDelta}
                              </span>
                            ) : (
                              <span className="text-[#857A6D]">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#2EC4B6]">
                            {r.opportunityQuality !== null ? r.opportunityQuality : 'Unknown'}{' '}
                            {r.qualityDelta !== 0 && (
                              <span className="text-[10px] text-[#D4A373]">
                                ({r.qualityDelta > 0 ? '+' : ''}{r.qualityDelta})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#D4A373]">
                            {r.fundFit}{' '}
                            {r.fundFitDelta !== 0 && (
                              <span className="text-[10px] text-[#B8ADA0]">
                                ({r.fundFitDelta > 0 ? '+' : ''}{r.fundFitDelta})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#B8ADA0]">
                            [{r.scoreBand[0]} – {r.scoreBand[1]}]
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {sandboxResult.sandboxOverlapGuards.length > 0 && (
                <div className="p-3 rounded-xl bg-[#120F0D] border border-[#D4A373]/35 space-y-1 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#D4A373] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Uncertainty Rank-Overlap Warnings ({sandboxResult.sandboxOverlapGuards.length})
                  </div>
                  {sandboxResult.sandboxOverlapGuards.slice(0, 4).map((g, i) => (
                    <div key={i} className="text-[11px] text-[#B8ADA0]">
                      • {g.explanation}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 5: VERSION HISTORY & SAVED MANDATES */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#F5EFE6]">
              Saved Fund DNA Mandates &amp; Pending Drafts ({mandates.length})
            </h2>
            {mandates.length === 0 ? (
              <p className="text-xs text-[#857A6D]">No Fund DNA mandates saved yet. Click Save &amp; Version Active DNA above.</p>
            ) : (
              <div className="space-y-2.5">
                {mandates.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-[#120F0D] border border-[#26201B] space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#F5EFE6]">{m.name}</span>
                        <span className="ml-2 font-mono text-[10px] text-[#857A6D]">v{m.version}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                          m.status === 'active'
                            ? 'bg-[#2EC4B6]/15 text-[#2EC4B6]'
                            : m.status === 'draft'
                              ? 'bg-[#D4A373]/15 text-[#D4A373]'
                              : 'bg-[#211C17] text-[#857A6D]'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-[#B8ADA0]">
                      {m.parameters.fundName} · {m.parameters.currency} {m.parameters.fundSize}{m.parameters.unitLabel} · Cap {m.parameters.entryValuationCap}{m.parameters.unitLabel} · GM Floor {m.parameters.grossMarginFloorPct}%
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hydrateFromMandate(m);
                          setActiveTab('parameters');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#211C17] border border-[#332B23] text-[11px] text-[#F5EFE6]"
                      >
                        Load into Editor
                      </button>
                      {m.status === 'draft' && (
                        <button
                          type="button"
                          disabled={confirmingDraft}
                          onClick={() => void handleConfirmDraft(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Confirm &amp; Activate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#F5EFE6]">
              Active Rubric Version History ({versionHistory.length})
            </h2>
            {versionHistory.length === 0 ? (
              <p className="text-xs text-[#857A6D]">No version history entries recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {versionHistory.map((v) => (
                  <div
                    key={`${v.version}-${v.createdAt}`}
                    className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] text-xs space-y-1"
                  >
                    <div className="flex justify-between font-mono text-[10px] text-[#D4A373]">
                      <span>v{v.version} · {v.createdBy}</span>
                      <span>{v.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <div className="text-[#F5EFE6]">{v.diffSummary}</div>
                    {v.approvedBy && (
                      <div className="font-mono text-[10px] text-[#2EC4B6]">Approved by: {v.approvedBy}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
