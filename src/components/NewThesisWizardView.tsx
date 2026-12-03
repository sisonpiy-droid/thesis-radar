'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Cpu,
  Globe,
  Loader2,
  Scale,
  Sliders,
  Sparkles,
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
  ResearchModeV4,
  UserModelInputOverrideV4,
} from '@/lib/radar/v4Types';

interface NewThesisWizardViewProps {
  onThesisGenerated: (thesis: ThesisDocument) => void;
  onCancel: () => void;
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

const PIPELINE_STEPS = [
  { key: 'tr.plan_research', label: '1. Plan Sector Taxonomy & Framework' },
  { key: 'tr.harvest_industry_sources', label: '2. Harvest Live Public Evidence (Web/HN/GitHub/Wikipedia)' },
  { key: 'tr.discover_startups', label: '3. Discover & Deduplicate Canonical Startups' },
  { key: 'tr.build_financial_models', label: '4. Build Deterministic Financial Models' },
  { key: 'tr.score_and_rank', label: '5. Uncertainty-Bounded Scoring & Mulberry32 Monte Carlo' },
  { key: 'tr.red_team_adversarial', label: '6. 24-Question Adversarial IC Red-Team' },
  { key: 'tr.synthesize_thesis', label: '7. Synthesise 25-Section Thesis & Analyst IC Prep Pack' },
];

export function NewThesisWizardView({ onThesisGenerated, onCancel }: NewThesisWizardViewProps) {
  const [step, setStep] = useState(1);
  const [industry, setIndustry] = useState('');
  const [subSector, setSubSector] = useState('');
  const [geography, setGeography] = useState('India');
  const [archetype, setArchetype] = useState<BusinessModelArchetype>('consumer_repeat_cpg');
  const [currency, setCurrency] = useState<CurrencyCode>('INR_CR');
  const [researchMode, setResearchMode] = useState<ResearchModeV4>('deep_research');

  const [checkSize, setCheckSize] = useState(5);
  const [entryPostMoney, setEntryPostMoney] = useState(60);
  const [fundSize, setFundSize] = useState(300);
  const [targetRevenueScale, setTargetRevenueScale] = useState(1000);
  const [horizonYears, setHorizonYears] = useState(8);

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

  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (pick.currency === 'USD_M') {
      setCheckSize(2);
      setEntryPostMoney(18);
      setFundSize(100);
      setTargetRevenueScale(100);
    } else {
      setCheckSize(5);
      setEntryPostMoney(60);
      setFundSize(300);
      setTargetRevenueScale(1000);
    }
  }

  async function handleGenerate() {
    if (!industry.trim()) {
      setErrorMsg('Please specify an industry or sector name in Step 1.');
      setStep(1);
      return;
    }
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const targetUrls = targetUrlsText
        .split(/\r?\n/)
        .map((u) => u.trim())
        .filter(Boolean);

      const assumptionPayload = buildExplicitAssumptionOverrides();

      const res = await fetch('/api/theses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          industry: industry.trim(),
          subSector: subSector.trim(),
          geography: geography.trim() || 'India',
          businessModelArchetype: archetype,
          currency,
          researchMode,
          ...assumptionPayload,
          fundParameters: {
            currency,
            checkSize,
            entryPostMoney,
            fundSize,
            targetRevenueScale,
            horizonYears,
            geographyFocus: geography.trim() || 'India',
          },
          rubric: {
            id: `rub_wiz_${Date.now().toString(36)}`,
            orgId: 'active',
            name: `${industry.trim()} Custom Rubric`,
            version: 1,
            description: `Custom rubric created for ${industry.trim()}`,
            fundParameters: {
              fundName: 'Active Investment Workspace',
              currency,
              currencySymbol: currency === 'INR_CR' ? '₹' : '$',
              unitLabel: currency === 'INR_CR' ? 'cr' : 'M',
              fxInrPerUsd: 94,
              checkSize,
              entryPostMoney,
              fundSize,
              targetRevenueScale,
              horizonYears,
              stageFocus: 'Pre-Seed to Seed',
              geographyFocus: geography.trim() || 'India',
            },
            criteria,
            mandatoryGates: [],
            softPreferences: [],
            exclusions: [],
            unknownCriteria: [],
            exploratoryHypotheses: [],
            createdBy: 'workspace-user',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          targetUrls,
          seedCompaniesCsv: seedCsvText.trim() || undefined,
          enableLivePublicDiscovery,
          primaryContextNotes: primaryNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.thesis) {
        throw new Error(data.error || 'Autonomous thesis generation failed.');
      }
      onThesisGenerated(data.thesis as ThesisDocument);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Generation error.');
    } finally {
      setIsRunning(false);
    }
  }

  const sym = currency === 'INR_CR' ? '₹' : '$';
  const unit = currency === 'INR_CR' ? 'cr' : 'M';

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#D93A0F]">
            5-Step Autonomous Research Control Plane
          </span>
          <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
            Create New Investment Thesis
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#B3C6BC] text-xs text-[#3F4542] hover:text-[#14171A]"
        >
          Back to Home
        </button>
      </div>

      {/* Stepper Indicator */}
      <div className="grid grid-cols-5 gap-2">
        {[
          { n: 1, label: '1. Industry' },
          { n: 2, label: '2. Fund Math' },
          { n: 3, label: '3. Rubric' },
          { n: 4, label: '4. Sources' },
          { n: 5, label: '5. Execute' },
        ].map((item) => (
          <button
            key={item.n}
            type="button"
            disabled={isRunning}
            onClick={() => setStep(item.n)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium text-left transition ${
              step === item.n
                ? 'bg-[#D93A0F] text-[#E4EAE7] border-[#D93A0F] font-semibold'
                : step > item.n
                  ? 'bg-[#17694A]/10 text-[#17694A] border-[#17694A]/40'
                  : 'bg-[#FBFAF6] text-[#626A66] border-[#BECEC6]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="espresso-card rounded-2xl p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#14171A]">
              Step 1: Define Target Industry &amp; Business Model Archetype
            </h2>
            <p className="text-xs text-[#3F4542]">
              Every industry generates its own tailored taxonomy, regulatory audit, unit economics waterfall, sector gate framework, and 24-question red-team — never inheriting toy figures.
            </p>

            <div className="flex flex-wrap gap-2">
              {SECTOR_QUICK_PICKS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyQuickPick(p)}
                  className="px-3 py-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#8A5A12] transition"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Industry / Sector *
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g., Pet Nutrition, Healthy Snacks, Vertical Fintech..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Geography Focus
                </label>
                <input
                  type="text"
                  value={geography}
                  onChange={(e) => setGeography(e.target.value)}
                  placeholder="e.g., India, US & India, Europe..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Sub-Sector / Wedge Description
                </label>
                <input
                  type="text"
                  value={subSector}
                  onChange={(e) => setSubSector(e.target.value)}
                  placeholder="e.g., Clean-label consumable refills, regulated EHR workflows..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm text-[#14171A]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                  Business Model Archetype
                </label>
                <select
                  value={archetype}
                  onChange={(e) => setArchetype(e.target.value as BusinessModelArchetype)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm text-[#14171A]"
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

            <div className="space-y-2 pt-2 border-t border-[#BECEC6]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#17694A]">
                Research Execution Mode (Controls Real Loop Depth, Counter-Evidence &amp; Monte Carlo Budget)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {RESEARCH_MODES.map((m) => {
                  const active = researchMode === m.mode;
                  return (
                    <button
                      key={m.mode}
                      type="button"
                      onClick={() => {
                        setResearchMode(m.mode);
                        setPlanPreview(null);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition space-y-1.5 ${
                        active
                          ? 'bg-[#D7E1DC] border-[#D93A0F] shadow-[0_4px_16px_rgba(224,122,95,0.18)]'
                          : 'bg-[#F6F4EE] border-[#D7E1DC] hover:border-[#A5B9AF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#14171A]">{m.label}</span>
                        {active && <CheckCircle2 className="h-3.5 w-3.5 text-[#D93A0F] shrink-0" />}
                      </div>
                      <div className="font-mono text-[10px] text-[#8A5A12]">{m.badge}</div>
                      <p className="text-[11px] text-[#3F4542] leading-relaxed">{m.details}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#14171A]">
              Step 2: Fund Economics &amp; Optional Explicit Model Assumptions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Reporting Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm text-[#14171A]"
                >
                  <option value="INR_CR">INR Crore (₹ cr)</option>
                  <option value="USD_M">USD Millions ($M)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Initial Cheque ({sym} {unit})</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={checkSize}
                  onChange={(e) => setCheckSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm font-mono text-[#14171A]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Entry Post-Money ({sym} {unit})</label>
                <input
                  type="number"
                  min={1}
                  value={entryPostMoney}
                  onChange={(e) => setEntryPostMoney(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm font-mono text-[#14171A]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Fund Size ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={fundSize}
                  onChange={(e) => setFundSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm font-mono text-[#14171A]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Breakout Scale Target ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={targetRevenueScale}
                  onChange={(e) => setTargetRevenueScale(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm font-mono text-[#14171A]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Model Horizon (Years)</label>
                <input
                  type="number"
                  min={6}
                  max={10}
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-sm font-mono text-[#14171A]"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#14171A] flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5 text-[#8A5A12]" />
                    Optional Explicit Model Assumptions ({enteredAssumptionsCount} entered)
                  </div>
                  <p className="text-[11px] text-[#626A66]">
                    Leave blank unless entering verified figures or explicit scenarios. Blank fields stay honestly marked <code className="font-mono text-[#D93A0F]">unknown</code> until researched — never fabricated.
                  </p>
                </div>
                <select
                  value={assumptionTag}
                  onChange={(e) => setAssumptionTag(e.target.value as 'user_provided' | 'explicit_scenario_assumption')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#E3EAE6] border border-[#B3C6BC] font-mono text-[10px] text-[#8A5A12]"
                >
                  <option value="user_provided">Tag: User-Provided Assumption (UPA)</option>
                  <option value="explicit_scenario_assumption">Tag: Explicit Scenario Assumption (HYP)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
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
                    <span className="block text-[10px] text-[#626A66]">{f.label}</span>
                    <input
                      type="number"
                      step="any"
                      value={assumptionDraft[f.key]}
                      onChange={(e) => setAssumptionDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder="Blank (unknown)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#BECEC6] text-[#14171A] placeholder:text-[#4B5E55]"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#14171A] flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#8A5A12]" />
                Step 3: 7-Criterion Scoring Rubric Weights
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold ${
                  Math.abs(weightTotal - 100) < 0.5
                    ? 'bg-[#17694A]/15 text-[#17694A]'
                    : 'bg-[#8A5A12]/15 text-[#8A5A12]'
                }`}
              >
                Sum: {weightTotal}% (auto-normalizes to 100%)
              </span>
            </div>
            <div className="space-y-3">
              {criteria.map((c, idx) => (
                <div key={c.key} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#14171A]">
                      <span className="font-mono text-[#D93A0F] mr-1.5">{c.key}</span>
                      {c.label}
                    </div>
                    <div className="text-[11px] text-[#626A66]">{c.description}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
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
                      className="w-32 accent-[#D93A0F]"
                    />
                    <span className="w-10 text-right font-mono text-xs font-bold text-[#14171A]">
                      {c.weightPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#14171A] flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#17694A]" />
                Step 4: Live Dynamic Research Plan Preview &amp; Sources
              </h2>
              <button
                type="button"
                disabled={loadingPlan || !industry.trim()}
                onClick={() => void handlePreviewResearchPlan()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-50"
              >
                {loadingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5" />}
                Preview Dynamic Plan (/api/research/plan)
              </button>
            </div>

            {planPreview && (
              <div className="p-4 rounded-xl bg-[#F6F4EE] border border-[#17694A]/40 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#14171A]">
                    Vertical: <span className="text-[#17694A]">{planPreview.vertical.replace(/_/g, ' ')}</span> · Mode:{' '}
                    <span className="text-[#8A5A12]">{planPreview.modeBudget.label}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#17694A]">
                    {planPreview.modeBudget.maxIterations} iters · {planPreview.modeBudget.maxQueries} queries · 0 hardcoded facts
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#626A66] mb-1">
                      Primary Source Categories ({planPreview.sourcePlan.primaryCategories.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {planPreview.sourcePlan.primaryCategories.map((c) => (
                        <span key={c} className="px-1.5 py-0.5 rounded bg-[#17694A]/10 border border-[#17694A]/30 font-mono text-[9.5px] text-[#17694A]">
                          {c.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[#B3122A] mb-1">
                      Excluded Sources ({planPreview.sourcePlan.excludedCategories.length})
                    </div>
                    {planPreview.sourcePlan.excludedCategories.slice(0, 3).map((ex) => (
                      <div key={ex.category} className="text-[11px] text-[#3F4542]">
                        <span className="font-mono text-[#B3122A]">{ex.category}:</span> {ex.reason}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] text-[#3F4542]">
                  <strong className="text-[#8A5A12]">Regulatory Frame:</strong> {planPreview.regulatoryMap.title} ({planPreview.regulatoryMap.governingBodies.join(', ')})
                </div>
              </div>
            )}

            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] cursor-pointer">
              <input
                type="checkbox"
                checked={enableLivePublicDiscovery}
                onChange={(e) => setEnableLivePublicDiscovery(e.target.checked)}
                className="accent-[#17694A] h-4 w-4"
              />
              <div>
                <div className="text-xs font-semibold text-[#14171A]">
                  Enable Live Vertical-Aware Source Harvesting
                </div>
                <div className="text-[11px] text-[#626A66]">
                  Executes SSRF-guarded live fetches across industry-appropriate registries (OpenAlex, CrossRef, SEC EDGAR, RSS, Tavily/Exa when configured; GitHub/HN strictly restricted to tech verticals).
                </div>
              </div>
            </label>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                Optional Target Public URLs (one per line)
              </label>
              <textarea
                rows={2}
                value={targetUrlsText}
                onChange={(e) => setTargetUrlsText(e.target.value)}
                placeholder="https://example-company.com"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                Optional Seed Startup CSV (companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote)
              </label>
              <textarea
                rows={3}
                value={seedCsvText}
                onChange={(e) => setSeedCsvText(e.target.value)}
                placeholder={'companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote'}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">
                Optional Analyst Hypothesis / Primary Context Notes
              </label>
              <textarea
                rows={2}
                value={primaryNotes}
                onChange={(e) => setPrimaryNotes(e.target.value)}
                placeholder="Paste any partner hypotheses, survey targets, or diligence context..."
                className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#14171A] flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#D93A0F]" />
              Step 5: Execute Durable 7-Step Autonomous Thesis Pipeline
            </h2>

            <div className="p-4 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
              <div>
                <div className="text-[10px] text-[#626A66] uppercase">Industry</div>
                <div className="text-[#14171A] font-semibold mt-0.5">{industry || 'Not set'}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#626A66] uppercase">Research Mode</div>
                <div className="text-[#D93A0F] font-semibold mt-0.5">
                  {RESEARCH_MODES.find((m) => m.mode === researchMode)?.label}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#626A66] uppercase">Geography</div>
                <div className="text-[#14171A] font-semibold mt-0.5">{geography}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#626A66] uppercase">Cheque / Entry</div>
                <div className="text-[#17694A] font-semibold mt-0.5">
                  {sym}{checkSize}{unit} @ {sym}{entryPostMoney}{unit}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#626A66] uppercase">Explicit Inputs</div>
                <div className="text-[#8A5A12] font-semibold mt-0.5">
                  {enteredAssumptionsCount === 0 ? 'None (0 fabricated)' : `${enteredAssumptionsCount} tagged`}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {PIPELINE_STEPS.map((st) => (
                <div
                  key={st.key}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-xs"
                >
                  <span className="text-[#14171A] flex items-center gap-2">
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 text-[#17694A] animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#626A66]" />
                    )}
                    {st.label}
                  </span>
                  <span className="font-mono text-[10px] text-[#626A66]">{st.key}</span>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#B3122A]/15 border border-[#B3122A]/40 text-xs text-[#14171A]">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handleGenerate()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] disabled:opacity-60 text-[#E4EAE7] font-semibold text-sm transition shadow-[0_8px_24px_rgba(224,122,95,0.28)]"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Executing Control-Plane Handlers &amp; Live Public Harvest...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Launch Autonomous 25-Section Thesis Run
                </>
              )}
            </button>
          </div>
        )}

        {/* Footer Stepper Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-[#BECEC6]">
          <button
            type="button"
            disabled={step === 1 || isRunning}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DFE6E2] disabled:opacity-40 text-xs text-[#14171A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          {step < 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] hover:bg-[#125A3E] text-[#E4EAE7] font-semibold text-xs"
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
