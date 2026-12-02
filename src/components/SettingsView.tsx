'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  SlidersHorizontal,
  KeyRound,
  Plus,
  X,
  Download,
  Upload,
  RotateCcw,
  Compass,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  ShieldAlert,
  Play,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { MANDATE_TEMPLATES } from '@/lib/radar/presets';
import type {
  LlmConfig,
  LlmProvider,
  SourcingMandate,
  SourcingStage,
} from '@/lib/radar/types';

interface SettingsViewProps {
  mandate: SourcingMandate;
  llmConfig: LlmConfig;
  onUpdateMandate: (next: SourcingMandate) => void;
  onApplyTemplateAndScan: (mandate: SourcingMandate) => Promise<void>;
  onUpdateLlmConfig: (cfg: LlmConfig) => void;
  onTestModel: (cfg: LlmConfig) => Promise<{ ok: boolean; message: string; latencyMs?: number }>;
  onExportWorkspace: () => void;
  onImportWorkspace: (rawJson: string) => { ok: boolean; message: string };
  onResetDefaults: () => void;
  onResetOnboarding: () => void;
}

const STAGES: SourcingStage[] = ['Pre-Seed', 'Seed', 'Series A', 'Series B'];

const PROVIDERS: Array<{
  id: LlmProvider;
  label: string;
  badge: string;
  defaultModel: string;
  desc: string;
}> = [
  {
    id: 'local',
    label: 'Local Signal Engine',
    badge: '$0 · Instant',
    defaultModel: 'thesisradar-deterministic-v1',
    desc: 'Zero external key required. Deterministic 7-node scoring, skeptic hype-filter & cited notes.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    badge: 'BYOK Session',
    defaultModel: 'gemini-2.0-flash',
    desc: 'Enriches partner why-now summaries and bespoke warm-intro outreach notes.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    badge: 'BYOK Session',
    defaultModel: 'gpt-4o-mini',
    desc: 'Uses OpenAI chat completions for partner cold notes & diligence question refinement.',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    badge: 'BYOK Session',
    defaultModel: 'claude-3-5-haiku-latest',
    desc: 'Uses Claude messages API for skeptical red-team commentary and partner outreach.',
  },
];

export function SettingsView({
  mandate,
  llmConfig,
  onUpdateMandate,
  onApplyTemplateAndScan,
  onUpdateLlmConfig,
  onTestModel,
  onExportWorkspace,
  onImportWorkspace,
  onResetDefaults,
  onResetOnboarding,
}: SettingsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'mandate' | 'models'>('mandate');
  const [newPosKeyword, setNewPosKeyword] = useState('');
  const [newAntiKeyword, setNewAntiKeyword] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingModel, setTestingModel] = useState(false);
  const [modelTestResult, setModelTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  useEffect(() => animateStaggerEntrance(containerRef.current), [activeTab]);

  function addPositiveKeyword() {
    const kw = newPosKeyword.trim().toLowerCase();
    if (!kw || mandate.positiveKeywords.includes(kw)) return;
    onUpdateMandate({
      ...mandate,
      positiveKeywords: [...mandate.positiveKeywords, kw],
    });
    setNewPosKeyword('');
  }

  function removePositiveKeyword(kw: string) {
    onUpdateMandate({
      ...mandate,
      positiveKeywords: mandate.positiveKeywords.filter((k) => k !== kw),
    });
  }

  function addAntiKeyword() {
    const kw = newAntiKeyword.trim().toLowerCase();
    if (!kw || mandate.antiThesisExclusions.includes(kw)) return;
    onUpdateMandate({
      ...mandate,
      antiThesisExclusions: [...mandate.antiThesisExclusions, kw],
    });
    setNewAntiKeyword('');
  }

  function removeAntiKeyword(kw: string) {
    onUpdateMandate({
      ...mandate,
      antiThesisExclusions: mandate.antiThesisExclusions.filter((k) => k !== kw),
    });
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportWorkspace(text);
      setImportStatus(res);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleTestModel() {
    setTestingModel(true);
    setModelTestResult(null);
    try {
      const res = await onTestModel(llmConfig);
      setModelTestResult(res);
    } finally {
      setTestingModel(false);
    }
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header + Tabs */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] tracking-tight">
              Workspace Settings &amp; Mandate Control
            </h2>
            <p className="text-xs sm:text-sm text-[#B8ADA0] mt-1">
              Tailor ThesisRadar to your exact investment mandate, anti-thesis guardrails, and optional BYOK AI provider.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#13100E] border border-[#2A241E] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('mandate')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'mandate'
                  ? 'bg-[#E07A5F] text-[#0E0C0A]'
                  : 'text-[#B8ADA0] hover:text-[#F5EFE6]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Your Sourcing Mandate
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('models')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'models'
                  ? 'bg-[#2EC4B6] text-[#0E0C0A]'
                  : 'text-[#B8ADA0] hover:text-[#F5EFE6]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              AI Models (BYOK)
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'mandate' ? (
        <div className="space-y-6">
          {/* 3 One-Click Starter VC Mandates */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                  One-Click Starter VC Mandates
                </h3>
                <p className="text-xs text-[#857A6D]">
                  Instantly load a complete fund thesis, keyword vectors &amp; anti-thesis guards, then re-scan
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#D4A373]">3 PRESET TEMPLATES</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MANDATE_TEMPLATES.map((tpl) => {
                const isActive = mandate.mandateTitle === tpl.mandate.mandateTitle;
                return (
                  <div
                    key={tpl.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between transition ${
                      isActive
                        ? 'bg-[#231D18] border-[#E07A5F]'
                        : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 rounded bg-[#D4A373]/15 text-[#D4A373] font-mono text-[10px]">
                          {tpl.badge}
                        </span>
                        <span className="font-mono text-[10px] text-[#857A6D]">
                          {tpl.mandate.targetCheckRange}
                        </span>
                      </div>
                      <h4 className="font-display text-sm font-semibold text-[#F5EFE6]">
                        {tpl.label}
                      </h4>
                      <p className="text-xs text-[#857A6D] mt-1">{tpl.mandate.fundName}</p>
                      <p className="text-xs text-[#B8ADA0] mt-2 line-clamp-3 leading-relaxed">
                        {tpl.mandate.thesisStatement}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onApplyTemplateAndScan(tpl.mandate)}
                      className={`mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                        isActive
                          ? 'bg-[#E07A5F] text-[#0E0C0A]'
                          : 'bg-[#211C17] hover:bg-[#E07A5F] text-[#F5EFE6] hover:text-[#0E0C0A] border border-[#3A3128]'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {isActive ? 'Active · Re-Scan Now' : 'Load Mandate & Scan'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mandate Editor Form */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A241E]">
              <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                Fund Identity &amp; Investment Thesis
              </h3>
              <button
                type="button"
                onClick={() => void onApplyTemplateAndScan(mandate)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Apply Changes &amp; Re-Scan Radar
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Fund Name
                </label>
                <input
                  type="text"
                  value={mandate.fundName}
                  onChange={(e) => onUpdateMandate({ ...mandate, fundName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Partner / Desk Name
                </label>
                <input
                  type="text"
                  value={mandate.partnerName}
                  onChange={(e) => onUpdateMandate({ ...mandate, partnerName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Target Check Range
                </label>
                <input
                  type="text"
                  value={mandate.targetCheckRange}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, targetCheckRange: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-1">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Mandate Title
                </label>
                <input
                  type="text"
                  value={mandate.mandateTitle}
                  onChange={(e) => onUpdateMandate({ ...mandate, mandateTitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Stage Focus
                </label>
                <select
                  value={mandate.stageFocus}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, stageFocus: e.target.value as SourcingStage })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Geography Focus
                </label>
                <input
                  type="text"
                  value={mandate.geographyFocus}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, geographyFocus: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                Core Thesis Statement
              </label>
              <textarea
                rows={3}
                value={mandate.thesisStatement}
                onChange={(e) =>
                  onUpdateMandate({ ...mandate, thesisStatement: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] leading-relaxed focus:outline-none focus:border-[#E07A5F]"
              />
            </div>

            {/* Keyword Tag Editors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
              {/* Positive Signal Keywords */}
              <div className="p-4 rounded-xl bg-[#13100E] border border-[#2A241E] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#2EC4B6]">
                    Positive Signal Keywords ({mandate.positiveKeywords.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#857A6D]">BOOSTS THESIS FIT</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPosKeyword}
                    onChange={(e) => setNewPosKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addPositiveKeyword();
                      }
                    }}
                    placeholder="Add keyword (e.g. deterministic, rust, quick-commerce)"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#1C1814] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                  />
                  <button
                    type="button"
                    onClick={addPositiveKeyword}
                    className="px-3 py-1.5 rounded-lg bg-[#2EC4B6]/15 hover:bg-[#2EC4B6] text-[#2EC4B6] hover:text-[#0E0C0A] text-xs font-semibold transition inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mandate.positiveKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2EC4B6]/12 border border-[#2EC4B6]/30 text-xs font-mono text-[#2EC4B6]"
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() => removePositiveKeyword(kw)}
                        className="hover:text-[#F5EFE6]"
                        aria-label={`Remove positive keyword ${kw}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Hard Anti-Thesis Exclusions */}
              <div className="p-4 rounded-xl bg-[#13100E] border border-[#2A241E] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#E63946] inline-flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Hard Anti-Thesis Exclusions ({mandate.antiThesisExclusions.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#857A6D]">AUTO-DEMOTES</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAntiKeyword}
                    onChange={(e) => setNewAntiKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addAntiKeyword();
                      }
                    }}
                    placeholder="Add exclusion (e.g. crypto token, wrapper, agency)"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#1C1814] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E63946]"
                  />
                  <button
                    type="button"
                    onClick={addAntiKeyword}
                    className="px-3 py-1.5 rounded-lg bg-[#E63946]/15 hover:bg-[#E63946] text-[#E63946] hover:text-[#F5EFE6] text-xs font-semibold transition inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mandate.antiThesisExclusions.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E63946]/12 border border-[#E63946]/35 text-xs font-mono text-[#E63946]"
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() => removeAntiKeyword(kw)}
                        className="hover:text-[#F5EFE6]"
                        aria-label={`Remove exclusion ${kw}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Threshold Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-[#13100E] border border-[#2A241E]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[#F5EFE6]">Min Thesis Fit Threshold</span>
                  <span className="font-mono font-bold text-[#E07A5F] tabular-nums">
                    {mandate.minThesisFitScore} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={95}
                  value={mandate.minThesisFitScore}
                  onChange={(e) =>
                    onUpdateMandate({
                      ...mandate,
                      minThesisFitScore: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#E07A5F]"
                />
                <p className="text-[11px] text-[#857A6D] mt-1">
                  Controls the horizontal split on the Thesis × Velocity Matrix and Tier-1 eligibility.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#13100E] border border-[#2A241E]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[#F5EFE6]">Min Momentum Velocity Threshold</span>
                  <span className="font-mono font-bold text-[#2EC4B6] tabular-nums">
                    {mandate.minVelocityScore} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={95}
                  value={mandate.minVelocityScore}
                  onChange={(e) =>
                    onUpdateMandate({
                      ...mandate,
                      minVelocityScore: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2EC4B6]"
                />
                <p className="text-[11px] text-[#857A6D] mt-1">
                  Controls the vertical split distinguishing Pre-Consensus Gems from Breakout Meet-Nows.
                </p>
              </div>
            </div>
          </div>

          {/* Data Portability & Onboarding Reset */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5">
            <h3 className="font-display text-base font-semibold text-[#F5EFE6] mb-1">
              Workspace JSON Backup &amp; Reset Controls
            </h3>
            <p className="text-xs text-[#857A6D] mb-4">
              Export your complete mandate, custom startups, pipeline stages, and webhook configuration to share across partners.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] transition"
              >
                <Download className="h-3.5 w-3.5 text-[#D4A373]" />
                Export Workspace JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] transition"
              >
                <Upload className="h-3.5 w-3.5 text-[#2EC4B6]" />
                Import Workspace JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                className="hidden"
              />

              <button
                type="button"
                onClick={onResetOnboarding}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs font-medium text-[#D4A373] transition"
              >
                <Compass className="h-3.5 w-3.5" />
                Reset Onboarding
              </button>

              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#E63946]/12 hover:bg-[#E63946]/25 border border-[#E63946]/35 text-xs font-medium text-[#E63946] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>

            {importStatus && (
              <div
                className={`mt-3 px-3.5 py-2 rounded-xl text-xs flex items-center gap-2 ${
                  importStatus.ok
                    ? 'bg-[#2EC4B6]/12 text-[#2EC4B6] border border-[#2EC4B6]/30'
                    : 'bg-[#E63946]/12 text-[#E63946] border border-[#E63946]/30'
                }`}
              >
                {importStatus.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" />
                )}
                {importStatus.message}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* AI Models (BYOK) Tab */
        <div className="space-y-5">
          <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                Select Signal &amp; Outreach Reasoning Engine
              </h3>
              <p className="text-xs text-[#B8ADA0] mt-1">
                API keys are stored strictly in browser <code className="font-mono text-[#D4A373]">sessionStorage</code> (wiped when this tab closes) and sent only for direct live requests.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {PROVIDERS.map((p) => {
                const selected = llmConfig.provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onUpdateLlmConfig({
                        provider: p.id,
                        apiKey: p.id === 'local' ? '' : llmConfig.apiKey ?? '',
                        model: p.id === 'local' ? '' : p.defaultModel,
                      });
                      setModelTestResult(null);
                    }}
                    className={`p-4 rounded-xl border text-left transition ${
                      selected
                        ? 'bg-[#231D18] border-[#2EC4B6]'
                        : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-display text-sm font-semibold text-[#F5EFE6]">
                        {p.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                          p.id === 'local'
                            ? 'bg-[#2EC4B6]/15 text-[#2EC4B6]'
                            : 'bg-[#D4A373]/15 text-[#D4A373]'
                        }`}
                      >
                        {p.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[#B8ADA0] leading-relaxed">{p.desc}</p>
                  </button>
                );
              })}
            </div>

            {llmConfig.provider !== 'local' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#2A241E]">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                    {llmConfig.provider.toUpperCase()} API Key (Session-Only)
                  </label>
                  <input
                    type="password"
                    autoComplete="off"
                    value={llmConfig.apiKey ?? ''}
                    onChange={(e) =>
                      onUpdateLlmConfig({ ...llmConfig, apiKey: e.target.value })
                    }
                    placeholder="Paste your provider API key..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                    Model ID (Optional Override)
                  </label>
                  <input
                    type="text"
                    value={llmConfig.model ?? ''}
                    onChange={(e) =>
                      onUpdateLlmConfig({ ...llmConfig, model: e.target.value })
                    }
                    placeholder="Default model for selected provider"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testingModel}
                onClick={() => void handleTestModel()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] disabled:opacity-60 text-[#0E0C0A] font-semibold text-xs transition"
              >
                {testingModel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Test Connection via /api/test-model
              </button>

              {modelTestResult && (
                <div
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-mono ${
                    modelTestResult.ok
                      ? 'bg-[#2EC4B6]/15 text-[#2EC4B6] border border-[#2EC4B6]/35'
                      : 'bg-[#E63946]/15 text-[#E63946] border border-[#E63946]/35'
                  }`}
                >
                  {modelTestResult.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  <span>{modelTestResult.message}</span>
                  {typeof modelTestResult.latencyMs === 'number' && (
                    <span className="opacity-80">({modelTestResult.latencyMs}ms)</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
