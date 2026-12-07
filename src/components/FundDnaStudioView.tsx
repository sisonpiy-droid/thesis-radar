'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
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

const ACTIVE_MANDATE_LAUNCH_STORAGE_KEY = 'thesisradar:activeFundDnaLaunchContext';
const DEFAULT_SHORTLIST_THRESHOLD = 68;
const DEFAULT_SAFE_BUCKET_FLOOR = 45;

export interface FundDnaStudioViewProps {
  onLaunchResearch?: (mandate: FundDnaMandateV4 | null) => void;
}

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

export function FundDnaStudioView({ onLaunchResearch }: FundDnaStudioViewProps = {}) {
  const [activeTab, setActiveTab] = useState<DnaTab>('parameters');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [launchingResearch, setLaunchingResearch] = useState(false);
  const [thresholdsDirty, setThresholdsDirty] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'ok' | 'warn' | 'err' } | null>(null);

  const [activeMandate, setActiveMandate] = useState<FundDnaMandateV4 | null>(null);
  const [mandates, setMandates] = useState<FundDnaMandateV4[]>([]);
  const [versionHistory, setVersionHistory] = useState<VersionHistoryRow[]>([]);
  const [parameterKeys23, setParameterKeys23] = useState<string[]>([]);

  // Configurable Rubric Decision Thresholds (paired with Rubric Studio)
  const [shortlistThreshold, setShortlistThreshold] = useState<number>(DEFAULT_SHORTLIST_THRESHOLD);
  const [safeBucketFloor, setSafeBucketFloor] = useState<number>(DEFAULT_SAFE_BUCKET_FLOOR);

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

  const clampThresholds = useCallback((nextShortlist: number, nextSafeFloor: number) => {
    const sl = Math.max(20, Math.min(98, Math.round(Number.isFinite(nextShortlist) ? nextShortlist : DEFAULT_SHORTLIST_THRESHOLD)));
    const sf = Math.max(10, Math.min(sl - 1, Math.round(Number.isFinite(nextSafeFloor) ? nextSafeFloor : DEFAULT_SAFE_BUCKET_FLOOR)));
    return { shortlistThreshold: sl, safeBucketFloor: sf };
  }, []);

  const persistMandateContextForResearch = useCallback(
    (mandate: FundDnaMandateV4 | null, sl: number, sf: number) => {
      if (typeof window === 'undefined') return;
      try {
        if (mandate) {
          window.sessionStorage.setItem(
            ACTIVE_MANDATE_LAUNCH_STORAGE_KEY,
            JSON.stringify({
              mandate,
              shortlistThreshold: sl,
              safeBucketFloor: sf,
              launchedAt: new Date().toISOString(),
            })
          );
        }
        window.dispatchEvent(
          new CustomEvent('thesisradar-fund-dna-updated', {
            detail: { mandate, shortlistThreshold: sl, safeBucketFloor: sf },
          })
        );
      } catch {
        // Ignore storage quota errors in restricted browsers
      }
    },
    []
  );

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
    setThresholdsDirty(false);
  }, []);

  const loadFundDna = useCallback(async () => {
    setLoading(true);
    try {
      const [res, rubRes] = await Promise.all([
        fetch('/api/fund-dna', { cache: 'no-store' }),
        fetch('/api/rubrics', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!res.ok) {
        setStatusBanner({ text: 'Could not load Fund DNA configuration.', tone: 'err' });
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.parameterKeys23)) {
        setParameterKeys23(data.parameterKeys23 as string[]);
      }
      const list = Array.isArray(data.mandates) ? (data.mandates as FundDnaMandateV4[]) : [];
      setMandates(list);
      setVersionHistory(Array.isArray(data.versionHistory) ? (data.versionHistory as VersionHistoryRow[]) : []);

      let resolvedShortlist = DEFAULT_SHORTLIST_THRESHOLD;
      let resolvedSafeFloor = DEFAULT_SAFE_BUCKET_FLOOR;
      const active = (data.activeMandate as FundDnaMandateV4 | null) ?? null;

      if (rubRes && rubRes.ok) {
        const rubData = await rubRes.json();
        const rubList = Array.isArray(rubData.rubrics)
          ? (rubData.rubrics as Array<{ id: string; shortlistThreshold?: number; safeBucketFloor?: number }>)
          : [];
        const matchedRubric =
          (active ? rubList.find((r) => r.id === active.rubricId) : undefined) ??
          rubList[0] ??
          (rubData.defaultTemplate as { shortlistThreshold?: number; safeBucketFloor?: number } | undefined);
        if (matchedRubric) {
          const clamped = clampThresholds(
            matchedRubric.shortlistThreshold ?? DEFAULT_SHORTLIST_THRESHOLD,
            matchedRubric.safeBucketFloor ?? DEFAULT_SAFE_BUCKET_FLOOR
          );
          resolvedShortlist = clamped.shortlistThreshold;
          resolvedSafeFloor = clamped.safeBucketFloor;
        }
      }

      setShortlistThreshold(resolvedShortlist);
      setSafeBucketFloor(resolvedSafeFloor);

      if (active) {
        setActiveMandate(active);
        hydrateFromMandate(active);
        persistMandateContextForResearch(active, resolvedShortlist, resolvedSafeFloor);
      } else {
        setActiveMandate(null);
        if (data.defaultParameters) setParams(data.defaultParameters as FundDnaParameters23);
        if (Array.isArray(data.defaultDataDependentConditions)) {
          setDataConditions(data.defaultDataDependentConditions as DataDependentConditionV4[]);
        }
      }
    } catch {
      setStatusBanner({ text: 'Network error loading Fund DNA configuration.', tone: 'err' });
    } finally {
      setLoading(false);
    }
  }, [hydrateFromMandate, clampThresholds, persistMandateContextForResearch]);

  useEffect(() => {
    void loadFundDna();
  }, [loadFundDna]);

  const weightTotal = useMemo(
    () => criteria.reduce((acc, c) => acc + c.weightPct, 0),
    [criteria]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (thresholdsDirty) return true;
    if (!activeMandate) return false;
    return (
      mandateName !== activeMandate.name ||
      philosophy !== (activeMandate.philosophy || '') ||
      JSON.stringify(params) !== JSON.stringify(activeMandate.parameters) ||
      JSON.stringify(criteria) !== JSON.stringify(activeMandate.weightedCriteria) ||
      JSON.stringify(mandatoryGates) !== JSON.stringify(activeMandate.mandatoryGates) ||
      JSON.stringify(softPreferences) !== JSON.stringify(activeMandate.softPreferences) ||
      JSON.stringify(exclusions) !== JSON.stringify(activeMandate.exclusions) ||
      JSON.stringify(exploratoryHypotheses) !== JSON.stringify(activeMandate.exploratoryHypotheses) ||
      JSON.stringify(dataConditions) !== JSON.stringify(activeMandate.dataDependentConditions)
    );
  }, [
    thresholdsDirty,
    activeMandate,
    mandateName,
    philosophy,
    params,
    criteria,
    mandatoryGates,
    softPreferences,
    exclusions,
    exploratoryHypotheses,
    dataConditions,
  ]);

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

  async function saveRubricThresholdsForMandate(
    mandate: FundDnaMandateV4,
    sl: number,
    sf: number
  ): Promise<void> {
    const isInr = mandate.parameters.currency === 'INR';
    const currencyCode = isInr ? 'INR_CR' : 'USD_M';
    const avgCheck =
      Math.round(((mandate.parameters.targetCheckMin + mandate.parameters.targetCheckMax) / 2) * 10) / 10;
    await fetch('/api/rubrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save',
        rubric: {
          id: mandate.rubricId || undefined,
          name: `${mandate.name} Rubric`,
          description: mandate.philosophy || `Fund DNA rubric for ${mandate.parameters.fundName}`,
          shortlistThreshold: sl,
          safeBucketFloor: sf,
          criteria: mandate.weightedCriteria,
          mandatoryGates: mandate.mandatoryGates,
          softPreferences: mandate.softPreferences,
          exclusions: mandate.exclusions,
          exploratoryHypotheses: mandate.exploratoryHypotheses,
          fundParameters: {
            fundName: mandate.parameters.fundName,
            currency: currencyCode,
            currencySymbol: isInr ? '₹' : '$',
            unitLabel: isInr ? 'cr' : 'M',
            fxInrPerUsd: 94,
            checkSize: Math.max(0.5, avgCheck),
            entryPostMoney: mandate.parameters.entryValuationCap,
            fundSize: mandate.parameters.fundSize,
            targetRevenueScale: isInr ? 1000 : 100,
            horizonYears: mandate.parameters.fundHorizonYears,
            stageFocus: mandate.parameters.stageFocus.join(' / ') || 'Pre-Seed to Seed',
            geographyFocus: mandate.parameters.geographyFocus.join(', ') || 'India',
          },
        },
      }),
    }).catch(() => {
      // Non-fatal if rubric sync skipped
    });
  }

  async function handleSaveActiveMandate(overrideMandate?: FundDnaMandateV4): Promise<FundDnaMandateV4 | null> {
    setSaving(true);
    setStatusBanner(null);
    const clamped = clampThresholds(shortlistThreshold, safeBucketFloor);
    setShortlistThreshold(clamped.shortlistThreshold);
    setSafeBucketFloor(clamped.safeBucketFloor);

    const payload = overrideMandate
      ? {
          action: 'save',
          id: overrideMandate.id,
          name: overrideMandate.name,
          philosophy: overrideMandate.philosophy,
          status: 'active',
          parameters: overrideMandate.parameters,
          weightedCriteria: overrideMandate.weightedCriteria,
          mandatoryGates: overrideMandate.mandatoryGates,
          softPreferences: overrideMandate.softPreferences,
          exploratoryHypotheses: overrideMandate.exploratoryHypotheses,
          dataDependentConditions: overrideMandate.dataDependentConditions,
          exclusions: overrideMandate.exclusions,
          diffSummary: `Activated mandate "${overrideMandate.name}" (Shortlist >= ${clamped.shortlistThreshold}, Safe Bucket >= ${clamped.safeBucketFloor}).`,
        }
      : {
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
          diffSummary:
            diffSummary.trim() ||
            `Updated Fund DNA (Shortlist >= ${clamped.shortlistThreshold}, Safe Bucket >= ${clamped.safeBucketFloor}).`,
        };

    try {
      const res = await fetch('/api/fund-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.mandate) {
        setStatusBanner({
          text: data.error || 'Could not save Fund DNA.',
          tone: 'err',
        });
        return null;
      }
      const savedMandate = data.mandate as FundDnaMandateV4;
      await saveRubricThresholdsForMandate(
        savedMandate,
        clamped.shortlistThreshold,
        clamped.safeBucketFloor
      );

      // Immediately update local state so there is zero stale window before refresh settles
      setActiveMandate(savedMandate);
      hydrateFromMandate(savedMandate);
      setMandates((prev) => {
        const rest = prev
          .filter((m) => m.id !== savedMandate.id)
          .map((m) => (m.status === 'active' ? { ...m, status: 'archived' as const } : m));
        return [savedMandate, ...rest];
      });
      persistMandateContextForResearch(
        savedMandate,
        clamped.shortlistThreshold,
        clamped.safeBucketFloor
      );
      setDiffSummary('');
      setThresholdsDirty(false);
      setStatusBanner({
        text: `Saved & activated "${savedMandate.name}" (v${savedMandate.version}) · Shortlist >= ${clamped.shortlistThreshold}, Safe Bucket >= ${clamped.safeBucketFloor}.`,
        tone: 'ok',
      });
      await loadFundDna();
      return savedMandate;
    } catch {
      setStatusBanner({ text: 'Network error saving Fund DNA.', tone: 'err' });
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleLaunchResearchUnderMandate() {
    setLaunchingResearch(true);
    try {
      let targetMandate = activeMandate;
      if (!targetMandate || hasUnsavedChanges) {
        const saved = await handleSaveActiveMandate();
        if (saved) targetMandate = saved;
      }

      const clamped = clampThresholds(shortlistThreshold, safeBucketFloor);
      const effectiveMandate: FundDnaMandateV4 = targetMandate ?? {
        id: mandateId || 'fdna_draft_launch',
        orgId: 'active',
        fundId: 'fund_active',
        rubricId: 'rub_active',
        name: mandateName.trim() || params.fundName,
        philosophy: philosophy.trim(),
        version: 1,
        status: 'active',
        parameters: params,
        weightedCriteria: criteria,
        mandatoryGates,
        softPreferences,
        exploratoryHypotheses,
        dataDependentConditions: dataConditions,
        exclusions,
        createdBy: 'workspace-user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      persistMandateContextForResearch(
        effectiveMandate,
        clamped.shortlistThreshold,
        clamped.safeBucketFloor
      );

      if (onLaunchResearch) {
        onLaunchResearch(effectiveMandate);
        return;
      }

      // Seamlessly navigate to the mounted ThesisRadarApp research launcher without reloading
      if (typeof document !== 'undefined') {
        const headerButtons = Array.from(document.querySelectorAll('header button'));
        const newThesisBtn = headerButtons.find((btn) => {
          const txt = (btn.textContent || '').trim();
          return txt === 'New Thesis' || txt === 'New' || txt.includes('New Thesis');
        }) as HTMLButtonElement | undefined;
        if (newThesisBtn) {
          newThesisBtn.click();
          return;
        }
      }
      setStatusBanner({
        text: `Active mandate "${effectiveMandate.name}" locked in for research. Open New Thesis to launch.`,
        tone: 'ok',
      });
    } finally {
      setLaunchingResearch(false);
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
      const confirmedMandate = data.mandate as FundDnaMandateV4;
      setProposal(null);
      setActiveMandate(confirmedMandate);
      hydrateFromMandate(confirmedMandate);
      await saveRubricThresholdsForMandate(
        confirmedMandate,
        shortlistThreshold,
        safeBucketFloor
      );
      persistMandateContextForResearch(
        confirmedMandate,
        shortlistThreshold,
        safeBucketFloor
      );
      setStatusBanner({
        text: `Human confirmation recorded: "${confirmedMandate.name}" (v${confirmedMandate.version}) is now active.`,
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

  const renderDecisionThresholdsCard = () => (
    <section className="espresso-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#0F172A] uppercase tracking-wide flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#1D4ED8]" />
            Rubric Decision Thresholds (Shortlist &amp; Safe-Bucket Cutoffs)
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Controls automatic startup disposition bands during scoring and thesis screening. Missing data remains protected via uncertainty bounds rather than triggering false rejections.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11px] tabular-nums text-[#0F172A]">
          Shortlist &ge; {shortlistThreshold} · Safe Bucket {safeBucketFloor}–{shortlistThreshold - 1}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="fund-dna-shortlist-threshold" className="font-mono text-[10px] uppercase font-semibold text-[#0F766E]">
              Shortlist Cutoff Score
            </label>
            <input
              id="fund-dna-shortlist-threshold"
              type="number"
              min={20}
              max={98}
              value={shortlistThreshold}
              onChange={(e) => {
                const next = clampThresholds(Number(e.target.value), safeBucketFloor);
                setShortlistThreshold(next.shortlistThreshold);
                setSafeBucketFloor(next.safeBucketFloor);
                setThresholdsDirty(true);
              }}
              className="w-16 px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] font-mono text-xs text-right font-bold text-[#0F766E] tabular-nums"
            />
          </div>
          <input
            type="range"
            min={20}
            max={98}
            step={1}
            value={shortlistThreshold}
            onChange={(e) => {
              const next = clampThresholds(Number(e.target.value), safeBucketFloor);
              setShortlistThreshold(next.shortlistThreshold);
              setSafeBucketFloor(next.safeBucketFloor);
              setThresholdsDirty(true);
            }}
            className="w-full cobalt-slider"
          />
          <div className="text-[11px] text-[#475569]">
            Companies clearing mandatory gates with Opportunity Quality &ge; <strong className="font-mono">{shortlistThreshold}/100</strong> advance directly to <strong>Shortlisted</strong>.
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="fund-dna-safe-bucket-floor" className="font-mono text-[10px] uppercase font-semibold text-[#B45309]">
              Safe-Bucket Minimum Score
            </label>
            <input
              id="fund-dna-safe-bucket-floor"
              type="number"
              min={10}
              max={Math.max(10, shortlistThreshold - 1)}
              value={safeBucketFloor}
              onChange={(e) => {
                const next = clampThresholds(shortlistThreshold, Number(e.target.value));
                setShortlistThreshold(next.shortlistThreshold);
                setSafeBucketFloor(next.safeBucketFloor);
                setThresholdsDirty(true);
              }}
              className="w-16 px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] font-mono text-xs text-right font-bold text-[#B45309] tabular-nums"
            />
          </div>
          <input
            type="range"
            min={10}
            max={Math.max(10, shortlistThreshold - 1)}
            step={1}
            value={safeBucketFloor}
            onChange={(e) => {
              const next = clampThresholds(shortlistThreshold, Number(e.target.value));
              setShortlistThreshold(next.shortlistThreshold);
              setSafeBucketFloor(next.safeBucketFloor);
              setThresholdsDirty(true);
            }}
            className="w-full cobalt-slider"
          />
          <div className="text-[11px] text-[#475569]">
            Borderline startups scoring <strong className="font-mono">{safeBucketFloor}–{shortlistThreshold - 1}</strong> are preserved in the <strong>Safe Bucket</strong> with measurable bring-back triggers instead of silently discarded.
          </div>
        </div>
      </div>

      {/* Live 3-Band Score Disposition Spectrum */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full overflow-hidden flex border border-[#E2E8F0]">
          <div
            style={{ width: `${safeBucketFloor}%` }}
            className="bg-[#B91C1C]/75"
            title={`Below Safe-Bucket Floor: 0–${safeBucketFloor - 1}`}
          />
          <div
            style={{ width: `${Math.max(1, shortlistThreshold - safeBucketFloor)}%` }}
            className="bg-[#B45309]/80"
            title={`Safe Bucket Band: ${safeBucketFloor}–${shortlistThreshold - 1}`}
          />
          <div
            style={{ width: `${Math.max(1, 100 - shortlistThreshold)}%` }}
            className="bg-[#0F766E]"
            title={`Shortlist Bar: ${shortlistThreshold}–100`}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[#64748B]">
          <span className="text-[#B91C1C]">0–{safeBucketFloor - 1}: Pass / Below Floor</span>
          <span className="text-[#B45309]">{safeBucketFloor}–{shortlistThreshold - 1}: Safe Bucket (Bring-Back Trigger)</span>
          <span className="text-[#0F766E]">{shortlistThreshold}–100: Shortlisted for IC Diligence</span>
        </div>
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
                Fund DNA Studio · 23 Parameters &amp; Rubric Thresholds
              </span>
              <span className="px-2 py-0.5 rounded bg-[#0F766E]/10 border border-[#0F766E]/30 font-mono text-[10px] text-[#0F766E] tabular-nums">
                {populatedParamCount}/23 Parameters Configured
              </span>
              {activeMandate ? (
                <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-[10px] text-[#0F172A] tabular-nums">
                  Active: {activeMandate.name} · v{activeMandate.version}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-[#B45309]/10 border border-[#B45309]/30 font-mono text-[10px] text-[#B45309]">
                  Unsaved Default Draft
                </span>
              )}
              {hasUnsavedChanges && (
                <span className="px-2 py-0.5 rounded bg-[#B45309]/10 border border-[#B45309]/30 font-mono text-[10px] text-[#B45309]">
                  Unsaved Changes
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">
              Institutional Fund DNA, Mandate Rules &amp; Visual Ranking Sandbox
            </h1>
            <p className="text-xs text-[#475569] max-w-3xl">
              Configure all 23 fund economics, stage/geo/sector mandates, Shortlist &amp; Safe-Bucket thresholds, mandatory gates, anti-thesis exclusions, data-dependent conditions, confirmation-gated PDF extraction, and non-mutating sandbox simulations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadFundDna()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs text-[#334155] hover:text-[#0F172A] transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveActiveMandate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#D4D0C7] text-[#111318] font-medium text-xs disabled:opacity-60 transition"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#0F766E]" />}
              Save &amp; Activate DNA
            </button>
            <button
              type="button"
              disabled={launchingResearch || saving}
              onClick={() => void handleLaunchResearchUnderMandate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-medium text-xs disabled:opacity-60 transition shadow-sm"
            >
              {launchingResearch ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5" />
              )}
              Launch Research Under This Mandate
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E2E8F0]">
          {(
            [
              { id: 'parameters', label: '1. 23-Parameter DNA & Thresholds', icon: Sliders },
              { id: 'rules', label: '2. Gates, Criteria & Cutoffs', icon: Scale },
              { id: 'extract', label: '3. Document Extraction (Gated)', icon: FileUp },
              { id: 'sandbox', label: '4. Visual Ranking Sandbox', icon: Layers },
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
                    ? 'bg-[#111318] text-white font-semibold'
                    : 'bg-[#F4F2EC] text-[#52525B] hover:text-[#111318]'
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
                ? 'bg-[#0F766E]/10 border-[#0F766E]/35 text-[#0F172A]'
                : statusBanner.tone === 'warn'
                  ? 'bg-[#B45309]/10 border-[#B45309]/35 text-[#0F172A]'
                  : 'bg-[#B91C1C]/10 border-[#B91C1C]/35 text-[#0F172A]'
            }`}
          >
            {statusBanner.text}
          </div>
        )}
      </div>

      {/* TAB 1: 23-PARAMETER FUND DNA */}
      {activeTab === 'parameters' && (
        <div className="space-y-4">
          {renderDecisionThresholdsCard()}
          <section className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#626A66] mb-1">
                  Mandate Name
                </label>
                <input
                  type="text"
                  value={mandateName}
                  onChange={(e) => setMandateName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#626A66] mb-1">
                  Version Change Note (Optional)
                </label>
                <input
                  type="text"
                  value={diffSummary}
                  onChange={(e) => setDiffSummary(e.target.value)}
                  placeholder="e.g., Tightened entry valuation cap and gross margin floor for Q4 IC"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase text-[#626A66] mb-1">
                Investment Philosophy
              </label>
              <textarea
                rows={2}
                value={philosophy}
                onChange={(e) => setPhilosophy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
              />
            </div>
          </section>

          {/* Group A: Fund Identity & Strategy (Params 1-5) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#14171A] uppercase tracking-wide flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#D93A0F]" />
              1–5 · Fund Identity, Vehicle &amp; Strategy
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">1. Fund Name</span>
                <input
                  type="text"
                  value={params.fundName}
                  onChange={(e) => setParams({ ...params, fundName: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">2. Vintage Year</span>
                <input
                  type="number"
                  value={params.fundVintageYear}
                  onChange={(e) => setParams({ ...params, fundVintageYear: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">
                  3. Fund Size ({currencySym} {unitLabel})
                </span>
                <input
                  type="number"
                  value={params.fundSize}
                  onChange={(e) => setParams({ ...params, fundSize: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">4. Native Currency</span>
                <select
                  value={params.currency}
                  onChange={(e) => {
                    const c = e.target.value as FundDnaParameters23['currency'];
                    setParams({ ...params, currency: c, unitLabel: c === 'INR' ? 'cr' : 'M' });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                >
                  <option value="INR">INR (₹ cr)</option>
                  <option value="USD">USD ($ M)</option>
                  <option value="EUR">EUR (€ M)</option>
                  <option value="GBP">GBP (£ M)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">5. Strategy Type</span>
                <select
                  value={params.strategyType}
                  onChange={(e) =>
                    setParams({ ...params, strategyType: e.target.value as FundDnaParameters23['strategyType'] })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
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
            <h2 className="font-display text-sm font-bold text-[#14171A] uppercase tracking-wide">
              6–9 · Stage, Geography &amp; Sector Scope (Comma-Separated)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">6. Stage Focus</span>
                <input
                  type="text"
                  value={formatCsvList(params.stageFocus)}
                  onChange={(e) => setParams({ ...params, stageFocus: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">7. Geography Focus</span>
                <input
                  type="text"
                  value={formatCsvList(params.geographyFocus)}
                  onChange={(e) => setParams({ ...params, geographyFocus: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">8. Sector Mandates</span>
                <input
                  type="text"
                  value={formatCsvList(params.sectorMandates)}
                  onChange={(e) => setParams({ ...params, sectorMandates: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">9. Sub-Sector Themes</span>
                <input
                  type="text"
                  value={formatCsvList(params.subSectorThemes)}
                  onChange={(e) => setParams({ ...params, subSectorThemes: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
            </div>
          </section>

          {/* Group C: Cheque, Valuation, Ownership & Return Targets (Params 10-17) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#14171A] uppercase tracking-wide">
              10–17 · Cheque Construction, Valuation Cap, Ownership &amp; Return Targets
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">
                  10. Min Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetCheckMin}
                  onChange={(e) => setParams({ ...params, targetCheckMin: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">
                  11. Max Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetCheckMax}
                  onChange={(e) => setParams({ ...params, targetCheckMax: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">
                  12. Entry Val Cap ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  value={params.entryValuationCap}
                  onChange={(e) => setParams({ ...params, entryValuationCap: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#17694A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">13. Target Ownership %</span>
                <input
                  type="number"
                  step="0.5"
                  value={params.targetOwnershipPct}
                  onChange={(e) => setParams({ ...params, targetOwnershipPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">14. Reserve Ratio %</span>
                <input
                  type="number"
                  value={params.reserveRatioPct}
                  onChange={(e) => setParams({ ...params, reserveRatioPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">15. Fund Horizon (Yrs)</span>
                <input
                  type="number"
                  value={params.fundHorizonYears}
                  onChange={(e) => setParams({ ...params, fundHorizonYears: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">16. Target Fund MOIC (x)</span>
                <input
                  type="number"
                  step="0.1"
                  value={params.targetFundReturnMultiple}
                  onChange={(e) => setParams({ ...params, targetFundReturnMultiple: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#8A5A12]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] text-[#626A66]">17. Target Net IRR %</span>
                <input
                  type="number"
                  value={params.targetIrrPct}
                  onChange={(e) => setParams({ ...params, targetIrrPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
            </div>
          </section>

          {/* Group D: Governance, Margin Floor, Business Models & Risk Limits (Params 18-23) */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#14171A] uppercase tracking-wide">
              18–23 · Governance, Margin Floor, ESG Exclusions &amp; Concentration Limits
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">18. Lead / Co-Invest Policy</span>
                <select
                  value={params.leadOrCoInvestPreference}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      leadOrCoInvestPreference: e.target.value as FundDnaParameters23['leadOrCoInvestPreference'],
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                >
                  <option value="lead_only">Lead Only</option>
                  <option value="lead_preferred">Lead Preferred</option>
                  <option value="co_invest_flexible">Co-Invest Flexible</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">19. Board Seat Policy</span>
                <select
                  value={params.boardSeatPolicy}
                  onChange={(e) =>
                    setParams({ ...params, boardSeatPolicy: e.target.value as FundDnaParameters23['boardSeatPolicy'] })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                >
                  <option value="required">Board Seat Required</option>
                  <option value="observer_or_seat">Observer or Board Seat</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">21. Gross Margin Floor %</span>
                <input
                  type="number"
                  value={params.grossMarginFloorPct}
                  onChange={(e) => setParams({ ...params, grossMarginFloorPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#D93A0F]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">23. Concentration Cap %</span>
                <input
                  type="number"
                  value={params.portfolioConcentrationCapPct}
                  onChange={(e) => setParams({ ...params, portfolioConcentrationCapPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">
                  20. Business Model &amp; Retention Preferences (Comma-Separated)
                </span>
                <input
                  type="text"
                  value={formatCsvList(params.businessModelPreferences)}
                  onChange={(e) => setParams({ ...params, businessModelPreferences: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-[#626A66]">
                  22. ESG &amp; Ethical Exclusions (Comma-Separated)
                </span>
                <input
                  type="text"
                  value={formatCsvList(params.esgAndEthicalExclusions)}
                  onChange={(e) => setParams({ ...params, esgAndEthicalExclusions: parseCsvList(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MANDATORY GATES, WEIGHTED CRITERIA, SOFT PREFERENCES, EXCLUSIONS & DATA-DEPENDENT CONDITIONS */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          {renderDecisionThresholdsCard()}
          {/* Weighted Criteria */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#14171A]">
                Weighted Scoring Criteria (Auto-Normalizes to 100%)
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold ${
                  weightTotal === 100 ? 'bg-[#17694A]/15 text-[#17694A]' : 'bg-[#8A5A12]/15 text-[#8A5A12]'
                }`}
              >
                Current Sum: {weightTotal}%
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {criteria.map((c, idx) => (
                <div
                  key={c.key}
                  className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#14171A]">
                      <span className="font-mono text-[#D93A0F] mr-1.5">{c.key}</span>
                      {c.label}
                    </div>
                    <div className="text-[11px] text-[#626A66] truncate">{c.description}</div>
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
                      className="w-24 accent-[#D93A0F]"
                    />
                    <span className="w-9 text-right font-mono text-xs font-bold text-[#14171A]">{c.weightPct}%</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4 Rule Buckets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Mandatory Gates */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#17694A] font-semibold">
                Mandatory Hard Gates ({mandatoryGates.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGateText}
                  onChange={(e) => setNewGateText(e.target.value)}
                  placeholder="e.g., Verified landed gross margin >= 50%"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] text-[#17694A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {mandatoryGates.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                    <span>{g.label}</span>
                    <button
                      type="button"
                      onClick={() => setMandatoryGates((prev) => prev.filter((x) => x.id !== g.id))}
                      className="text-[#626A66] hover:text-[#B3122A]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {mandatoryGates.length === 0 && (
                  <p className="text-[11px] text-[#626A66]">No mandatory hard gates added yet.</p>
                )}
              </div>
            </section>

            {/* Anti-Thesis Exclusions */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#B3122A] font-semibold">
                Anti-Thesis Exclusions ({exclusions.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExclusionText}
                  onChange={(e) => setNewExclusionText(e.target.value)}
                  placeholder="e.g., Pure white-label dropshipping without IP"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] text-[#B3122A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {exclusions.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                    <span>{ex.label}</span>
                    <button
                      type="button"
                      onClick={() => setExclusions((prev) => prev.filter((x) => x.id !== ex.id))}
                      className="text-[#626A66] hover:text-[#B3122A]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {exclusions.length === 0 && (
                  <p className="text-[11px] text-[#626A66]">No anti-thesis exclusions configured yet.</p>
                )}
              </div>
            </section>

            {/* Soft Preferences */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#8A5A12] font-semibold">
                Soft Preferences ({softPreferences.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPrefText}
                  onChange={(e) => setNewPrefText(e.target.value)}
                  placeholder="e.g., Founder with prior category operating tenure"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] text-[#8A5A12]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {softPreferences.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                    <span>{p.label}</span>
                    <button
                      type="button"
                      onClick={() => setSoftPreferences((prev) => prev.filter((x) => x.id !== p.id))}
                      className="text-[#626A66] hover:text-[#B3122A]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {softPreferences.length === 0 && (
                  <p className="text-[11px] text-[#626A66]">No soft preferences added yet.</p>
                )}
              </div>
            </section>

            {/* Exploratory Hypotheses */}
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[#D93A0F] font-semibold">
                Exploratory Hypotheses ({exploratoryHypotheses.length})
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newHypothesisText}
                  onChange={(e) => setNewHypothesisText(e.target.value)}
                  placeholder="e.g., Quick-commerce accelerates trial but compresses CM unless organic repeat > 40%"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] text-[#D93A0F]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {exploratoryHypotheses.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                    <span>{h.label}</span>
                    <button
                      type="button"
                      onClick={() => setExploratoryHypotheses((prev) => prev.filter((x) => x.id !== h.id))}
                      className="text-[#626A66] hover:text-[#B3122A]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {exploratoryHypotheses.length === 0 && (
                  <p className="text-[11px] text-[#626A66]">No exploratory hypotheses logged yet.</p>
                )}
              </div>
            </section>
          </div>

          {/* Data-Dependent Conditions */}
          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#14171A]">
              Data-Dependent Conditions ({dataConditions.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 text-xs">
              <input
                type="text"
                value={newCondLabel}
                onChange={(e) => setNewCondLabel(e.target.value)}
                placeholder="Condition label"
                className="md:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
              <input
                type="text"
                value={newCondMetric}
                onChange={(e) => setNewCondMetric(e.target.value)}
                placeholder="triggerMetric"
                className="px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
              />
              <select
                value={newCondOp}
                onChange={(e) => setNewCondOp(e.target.value as DataDependentConditionV4['operator'])}
                className="px-2 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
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
                className="px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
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
                className="px-3 py-1.5 rounded-lg bg-[#17694A] text-[#E4EAE7] font-semibold"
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
                className="px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#3F4542]"
              />
              <input
                type="text"
                value={newCondActionFail}
                onChange={(e) => setNewCondActionFail(e.target.value)}
                placeholder="Action if condition failed"
                className="px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-[#3F4542]"
              />
            </div>

            <div className="space-y-2 pt-1">
              {dataConditions.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] flex flex-wrap items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#14171A]">
                      {c.label}{' '}
                      <span className="font-mono text-[11px] text-[#17694A]">
                        ({c.triggerMetric} {c.operator} {c.thresholdValue})
                      </span>
                    </div>
                    <div className="text-[11px] text-[#3F4542]">
                      <span className="text-[#17694A]">If met:</span> {c.actionIfMet} ·{' '}
                      <span className="text-[#D93A0F]">If failed:</span> {c.actionIfFailed}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDataConditions((prev) => prev.filter((x) => x.id !== c.id))}
                    className="text-[#626A66] hover:text-[#B3122A]"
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
              <h2 className="font-display text-lg font-bold text-[#14171A] flex items-center gap-2">
                <FileUp className="h-4 w-4 text-[#17694A]" />
                Upload Mandate PDF / Markdown or Paste Partner Notes
              </h2>
              <p className="text-xs text-[#3F4542] mt-1">
                Document extraction strictly saves a <strong className="text-[#8A5A12]">DRAFT</strong> mandate (<code className="font-mono">autoApplied: false</code>). Active Fund DNA is never overwritten until a partner or analyst explicitly clicks Confirm &amp; Activate.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] cursor-pointer">
              <FileUp className="h-3.5 w-3.5 text-[#8A5A12]" />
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
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={extracting || !rawMandateText.trim()}
              onClick={() => void handleExtractText()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs disabled:opacity-50 transition"
            >
              {extracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sliders className="h-3.5 w-3.5" />}
              Extract Draft Mandate Proposal
            </button>
          </div>

          {proposal && (
            <div className="rounded-2xl border border-[#8A5A12]/45 bg-[#F6F4EE] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BECEC6] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#8A5A12]/15 border border-[#8A5A12]/40 font-mono text-[10px] text-[#8A5A12] uppercase">
                      {proposal.status} · autoApplied: {String(proposal.autoApplied)}
                    </span>
                    <span className="font-mono text-[10px] text-[#626A66]">
                      {proposal.sourceFilename} ({proposal.extractedChars} chars)
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#14171A]">
                    Draft ID: <code className="font-mono text-[#17694A]">{proposal.draftMandateId}</code>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProposal(null)}
                    className="px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#B3C6BC] text-xs text-[#3F4542]"
                  >
                    Dismiss Preview
                  </button>
                  <button
                    type="button"
                    disabled={confirmingDraft}
                    onClick={() => void handleConfirmDraft(proposal.draftMandateId)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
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
                <div className="p-3 rounded-xl bg-[#EAEFEC] border border-[#D7E1DC] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#17694A]">Proposed Parameters</div>
                  <pre className="font-mono text-[11px] text-[#262A28] whitespace-pre-wrap break-words">
                    {JSON.stringify(proposal.proposedParameters, null, 2)}
                  </pre>
                </div>
                <div className="p-3 rounded-xl bg-[#EAEFEC] border border-[#D7E1DC] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                    Proposed Mandatory Gates ({proposal.proposedMandatoryGates.length})
                  </div>
                  <ul className="list-disc list-inside text-[#262A28] space-y-0.5">
                    {proposal.proposedMandatoryGates.map((g, i) => (
                      <li key={i}>{g.label}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-[#EAEFEC] border border-[#D7E1DC] space-y-1">
                  <div className="font-mono text-[10px] uppercase text-[#B3122A]">
                    Proposed Exclusions ({proposal.proposedExclusions.length})
                  </div>
                  <ul className="list-disc list-inside text-[#262A28] space-y-0.5">
                    {proposal.proposedExclusions.map((e, i) => (
                      <li key={i}>{e.label}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="text-[11px] text-[#626A66] space-y-0.5">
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
                <h2 className="font-display text-lg font-bold text-[#14171A]">
                  Interactive Visual Ranking Sandbox (Non-Mutating What-If)
                </h2>
                <p className="text-xs text-[#3F4542]">
                  Test hypothetical criterion weights, valuation caps, or gross margin floors against your workspace&apos;s living company profiles without mutating active Fund DNA.
                </p>
              </div>
              <button
                type="button"
                disabled={runningSandbox}
                onClick={() => void handleRunSandbox()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs disabled:opacity-60 transition"
              >
                {runningSandbox ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
                Run What-If Re-Rank Simulation
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <label className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1">
                <span className="block text-[10px] text-[#626A66]">
                  Hypothetical Entry Val Cap ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  value={sandboxValCap}
                  onChange={(e) => setSandboxValCap(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[#14171A]"
                />
              </label>
              <label className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1">
                <span className="block text-[10px] text-[#626A66]">Hypothetical Gross Margin Floor (%)</span>
                <input
                  type="number"
                  value={sandboxGmFloor}
                  onChange={(e) => setSandboxGmFloor(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[#14171A]"
                />
              </label>
              <label className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1">
                <span className="block text-[10px] text-[#626A66]">
                  Hypothetical Max Cheque ({currencySym}{unitLabel})
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={sandboxCheckMax}
                  onChange={(e) => setSandboxCheckMax(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[#14171A]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#626A66] uppercase text-[10px]">Hypothetical 7-Criterion Weights</span>
                <span className="text-[#8A5A12]">Sum: {sandboxWeightTotal}% (auto-normalized in sandbox)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {criteria.map((c) => (
                  <label key={c.key} className="p-2.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[#D93A0F] font-semibold">{c.key}</span>
                      <span className="text-[#14171A]">{sandboxWeights[c.key]}%</span>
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
                      className="w-full accent-[#17694A]"
                    />
                  </label>
                ))}
              </div>
            </div>
          </section>

          {sandboxResult && (
            <section className="espresso-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#14171A] font-medium">{sandboxResult.summary}</div>
                <span className="px-2.5 py-1 rounded-full bg-[#17694A]/15 border border-[#17694A]/40 font-mono text-[10px] text-[#17694A]">
                  mutatedActiveMandate: false
                </span>
              </div>

              {sandboxResult.sandboxRanking.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#B3C6BC] bg-[#F6F4EE] p-5 text-center text-xs text-[#626A66]">
                  No living company profiles exist in this workspace yet. Discover or add companies in Company Profiles (Startup Discovery 2.0) to simulate ranking shifts.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#BECEC6] rounded-xl">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-[#E3EAE6] text-[#626A66] text-[10px] uppercase">
                      <tr>
                        <th className="px-3 py-2">New Rank</th>
                        <th className="px-3 py-2">Company</th>
                        <th className="px-3 py-2">Rank Delta</th>
                        <th className="px-3 py-2">Opp. Quality</th>
                        <th className="px-3 py-2">Fund Fit</th>
                        <th className="px-3 py-2">Uncertainty Band</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#BECEC6]">
                      {sandboxResult.sandboxRanking.map((r) => (
                        <tr key={r.companyId} className="hover:bg-[#DFE6E2]">
                          <td className="px-3 py-2 font-bold text-[#14171A]">#{r.rank}</td>
                          <td className="px-3 py-2 font-sans font-semibold text-[#14171A]">{r.companyName}</td>
                          <td className="px-3 py-2">
                            {r.rankDelta > 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[#17694A]">
                                <ArrowUp className="h-3 w-3" />+{r.rankDelta}
                              </span>
                            ) : r.rankDelta < 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[#B3122A]">
                                <ArrowDown className="h-3 w-3" />{r.rankDelta}
                              </span>
                            ) : (
                              <span className="text-[#626A66]">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#17694A]">
                            {r.opportunityQuality !== null ? r.opportunityQuality : 'Unknown'}{' '}
                            {r.qualityDelta !== 0 && (
                              <span className="text-[10px] text-[#8A5A12]">
                                ({r.qualityDelta > 0 ? '+' : ''}{r.qualityDelta})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#8A5A12]">
                            {r.fundFit}{' '}
                            {r.fundFitDelta !== 0 && (
                              <span className="text-[10px] text-[#3F4542]">
                                ({r.fundFitDelta > 0 ? '+' : ''}{r.fundFitDelta})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#3F4542]">
                            [{r.scoreBand[0]} – {r.scoreBand[1]}]
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {sandboxResult.sandboxOverlapGuards.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#8A5A12]/35 space-y-1 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#8A5A12] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Uncertainty Rank-Overlap Warnings ({sandboxResult.sandboxOverlapGuards.length})
                  </div>
                  {sandboxResult.sandboxOverlapGuards.slice(0, 4).map((g, i) => (
                    <div key={i} className="text-[11px] text-[#3F4542]">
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
            <h2 className="font-display text-base font-bold text-[#14171A]">
              Saved Fund DNA Mandates &amp; Pending Drafts ({mandates.length})
            </h2>
            {mandates.length === 0 ? (
              <p className="text-xs text-[#626A66]">No Fund DNA mandates saved yet. Click Save &amp; Version Active DNA above.</p>
            ) : (
              <div className="space-y-2.5">
                {mandates.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#14171A]">{m.name}</span>
                        <span className="ml-2 font-mono text-[10px] text-[#626A66]">v{m.version}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                          m.status === 'active'
                            ? 'bg-[#17694A]/15 text-[#17694A]'
                            : m.status === 'draft'
                              ? 'bg-[#8A5A12]/15 text-[#8A5A12]'
                              : 'bg-[#DFE6E2] text-[#626A66]'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-[#3F4542]">
                      {m.parameters.fundName} · {m.parameters.currency} {m.parameters.fundSize}{m.parameters.unitLabel} · Cap {m.parameters.entryValuationCap}{m.parameters.unitLabel} · GM Floor {m.parameters.grossMarginFloorPct}%
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hydrateFromMandate(m);
                          setActiveTab('parameters');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[11px] text-[#0F172A] transition"
                      >
                        Load into Editor
                      </button>
                      {m.status === 'draft' && (
                        <button
                          type="button"
                          disabled={confirmingDraft}
                          onClick={() => void handleConfirmDraft(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-semibold text-[11px] transition"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Confirm &amp; Activate
                        </button>
                      )}
                      {m.status === 'archived' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveActiveMandate(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-[11px] transition"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Activate Mandate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="espresso-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#14171A]">
              Active Rubric Version History ({versionHistory.length})
            </h2>
            {versionHistory.length === 0 ? (
              <p className="text-xs text-[#626A66]">No version history entries recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {versionHistory.map((v) => (
                  <div
                    key={`${v.version}-${v.createdAt}`}
                    className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs space-y-1"
                  >
                    <div className="flex justify-between font-mono text-[10px] text-[#8A5A12]">
                      <span>v{v.version} · {v.createdBy}</span>
                      <span>{v.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <div className="text-[#14171A]">{v.diffSummary}</div>
                    {v.approvedBy && (
                      <div className="font-mono text-[10px] text-[#17694A]">Approved by: {v.approvedBy}</div>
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
