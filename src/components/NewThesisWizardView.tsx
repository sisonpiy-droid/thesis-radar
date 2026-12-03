'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Globe,
  Loader2,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_SEVEN_CRITERIA,
  type BusinessModelArchetype,
  type CurrencyCode,
  type RubricCriterion,
  type ThesisDocument,
} from '@/lib/radar/v3Types';

interface NewThesisWizardViewProps {
  onThesisGenerated: (thesis: ThesisDocument) => void;
  onCancel: () => void;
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

  const [checkSize, setCheckSize] = useState(5);
  const [entryPostMoney, setEntryPostMoney] = useState(60);
  const [fundSize, setFundSize] = useState(300);
  const [targetRevenueScale, setTargetRevenueScale] = useState(1000);
  const [horizonYears, setHorizonYears] = useState(8);

  const [criteria, setCriteria] = useState<RubricCriterion[]>(() =>
    DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }))
  );

  const [enableLivePublicDiscovery, setEnableLivePublicDiscovery] = useState(true);
  const [targetUrlsText, setTargetUrlsText] = useState('');
  const [seedCsvText, setSeedCsvText] = useState('');
  const [primaryNotes, setPrimaryNotes] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const weightTotal = criteria.reduce((acc, c) => acc + c.weightPct, 0);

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
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#E07A5F]">
            5-Step Autonomous Research Control Plane
          </span>
          <h1 className="font-display text-2xl font-bold text-[#F5EFE6] mt-0.5">
            Create New Investment Thesis
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#B8ADA0] hover:text-[#F5EFE6]"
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
                ? 'bg-[#E07A5F] text-[#0E0C0A] border-[#E07A5F] font-semibold'
                : step > item.n
                  ? 'bg-[#2EC4B6]/10 text-[#2EC4B6] border-[#2EC4B6]/40'
                  : 'bg-[#171411] text-[#857A6D] border-[#2A241E]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="espresso-card rounded-2xl p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#F5EFE6]">
              Step 1: Define Target Industry &amp; Business Model Archetype
            </h2>
            <p className="text-xs text-[#B8ADA0]">
              Every industry generates its own tailored taxonomy, regulatory audit, unit economics waterfall, sector gate framework, and 24-question red-team — never inheriting toy figures.
            </p>

            <div className="flex flex-wrap gap-2">
              {SECTOR_QUICK_PICKS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyQuickPick(p)}
                  className="px-3 py-1.5 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs text-[#D4A373] transition"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                  Industry / Sector *
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g., Pet Nutrition, Healthy Snacks, Vertical Fintech..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                  Geography Focus
                </label>
                <input
                  type="text"
                  value={geography}
                  onChange={(e) => setGeography(e.target.value)}
                  placeholder="e.g., India, US & India, Europe..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                  Sub-Sector / Wedge Description
                </label>
                <input
                  type="text"
                  value={subSector}
                  onChange={(e) => setSubSector(e.target.value)}
                  placeholder="e.g., Clean-label consumable refills, regulated EHR workflows..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                  Business Model Archetype
                </label>
                <select
                  value={archetype}
                  onChange={(e) => setArchetype(e.target.value as BusinessModelArchetype)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm text-[#F5EFE6]"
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
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#F5EFE6]">
              Step 2: Fund Economics &amp; Underwriting Parameters
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Reporting Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm text-[#F5EFE6]"
                >
                  <option value="INR_CR">INR Crore (₹ cr)</option>
                  <option value="USD_M">USD Millions ($M)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Initial Cheque ({sym} {unit})</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={checkSize}
                  onChange={(e) => setCheckSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm font-mono text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Entry Post-Money ({sym} {unit})</label>
                <input
                  type="number"
                  min={1}
                  value={entryPostMoney}
                  onChange={(e) => setEntryPostMoney(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm font-mono text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Fund Size ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={fundSize}
                  onChange={(e) => setFundSize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm font-mono text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Breakout Scale Target ({sym} {unit})</label>
                <input
                  type="number"
                  min={10}
                  value={targetRevenueScale}
                  onChange={(e) => setTargetRevenueScale(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm font-mono text-[#F5EFE6]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">Model Horizon (Years)</label>
                <input
                  type="number"
                  min={6}
                  max={10}
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] text-sm font-mono text-[#F5EFE6]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#F5EFE6] flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#D4A373]" />
                Step 3: 7-Criterion Scoring Rubric Weights
              </h2>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold ${
                  Math.abs(weightTotal - 100) < 0.5
                    ? 'bg-[#2EC4B6]/15 text-[#2EC4B6]'
                    : 'bg-[#D4A373]/15 text-[#D4A373]'
                }`}
              >
                Sum: {weightTotal}% (auto-normalizes to 100%)
              </span>
            </div>
            <div className="space-y-3">
              {criteria.map((c, idx) => (
                <div key={c.key} className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#F5EFE6]">
                      <span className="font-mono text-[#E07A5F] mr-1.5">{c.key}</span>
                      {c.label}
                    </div>
                    <div className="text-[11px] text-[#857A6D]">{c.description}</div>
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
                      className="w-32 accent-[#E07A5F]"
                    />
                    <span className="w-10 text-right font-mono text-xs font-bold text-[#F5EFE6]">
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
            <h2 className="font-display text-lg font-semibold text-[#F5EFE6] flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#2EC4B6]" />
              Step 4: Live Public Discovery &amp; Optional Seed Companies
            </h2>

            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#120F0D] border border-[#2F2821] cursor-pointer">
              <input
                type="checkbox"
                checked={enableLivePublicDiscovery}
                onChange={(e) => setEnableLivePublicDiscovery(e.target.checked)}
                className="accent-[#2EC4B6] h-4 w-4"
              />
              <div>
                <div className="text-xs font-semibold text-[#F5EFE6]">
                  Enable Live Public Source Harvesting (Wikipedia + HN Algolia + GitHub Public API)
                </div>
                <div className="text-[11px] text-[#857A6D]">
                  Executes SSRF-guarded live fetches and records timestamped Evidence Ledger entries. Zero fabricated companies if APIs return few hits.
                </div>
              </div>
            </label>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                Optional Target Public URLs (one per line)
              </label>
              <textarea
                rows={2}
                value={targetUrlsText}
                onChange={(e) => setTargetUrlsText(e.target.value)}
                placeholder="https://example-company.com"
                className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs font-mono text-[#F5EFE6]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                Optional Seed Startup CSV (companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote)
              </label>
              <textarea
                rows={3}
                value={seedCsvText}
                onChange={(e) => setSeedCsvText(e.target.value)}
                placeholder={'companyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote\nFreshPaws Nutrition,https://freshpaws.example,Pet Nutrition,Seed,India,Clean-label canine meals with 48% repeat,₹1.2 cr monthly net revenue'}
                className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs font-mono text-[#F5EFE6]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                Optional Analyst Hypothesis / Primary Context Notes
              </label>
              <textarea
                rows={2}
                value={primaryNotes}
                onChange={(e) => setPrimaryNotes(e.target.value)}
                placeholder="Paste any partner hypotheses, survey targets, or diligence context..."
                className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#F5EFE6] flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#E07A5F]" />
              Step 5: Execute Durable 7-Step Autonomous Thesis Pipeline
            </h2>

            <div className="p-4 rounded-xl bg-[#120F0D] border border-[#2F2821] grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
              <div>
                <div className="text-[10px] text-[#857A6D] uppercase">Industry</div>
                <div className="text-[#F5EFE6] font-semibold mt-0.5">{industry || 'Not set'}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#857A6D] uppercase">Geography</div>
                <div className="text-[#F5EFE6] font-semibold mt-0.5">{geography}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#857A6D] uppercase">Cheque / Entry</div>
                <div className="text-[#2EC4B6] font-semibold mt-0.5">
                  {sym}{checkSize}{unit} @ {sym}{entryPostMoney}{unit}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#857A6D] uppercase">Target Scale</div>
                <div className="text-[#D4A373] font-semibold mt-0.5">
                  {sym}{targetRevenueScale.toLocaleString()}{unit} ({horizonYears}y)
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {PIPELINE_STEPS.map((st) => (
                <div
                  key={st.key}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#120F0D] border border-[#26201B] text-xs"
                >
                  <span className="text-[#F5EFE6] flex items-center gap-2">
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 text-[#2EC4B6] animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#857A6D]" />
                    )}
                    {st.label}
                  </span>
                  <span className="font-mono text-[10px] text-[#857A6D]">{st.key}</span>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#E63946]/15 border border-[#E63946]/40 text-xs text-[#F5EFE6]">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handleGenerate()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] disabled:opacity-60 text-[#0E0C0A] font-semibold text-sm transition shadow-[0_8px_24px_rgba(224,122,95,0.28)]"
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
        <div className="flex items-center justify-between pt-4 border-t border-[#2A241E]">
          <button
            type="button"
            disabled={step === 1 || isRunning}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#211C17] disabled:opacity-40 text-xs text-[#F5EFE6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          {step < 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] text-[#0E0C0A] font-semibold text-xs"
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
