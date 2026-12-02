'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  Github,
  Sparkles,
  Upload,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  Copy,
  Check,
  Eye,
  Trash2,
  RotateCcw,
  ArrowRight,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Zap,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { parseUniversalInput } from '@/lib/radar/smartInput';
import type {
  LiveHarvestResult,
  RankedStartupDossier,
  SourcingStage,
  StartupCandidateInput,
} from '@/lib/radar/types';

export interface LiveScoutPayload {
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector?: string;
  stage?: SourcingStage;
  geography?: string;
  founderSummary?: string;
  pitchDescription?: string;
}

export interface LiveScoutResponse {
  candidate: StartupCandidateInput;
  dossier: RankedStartupDossier;
  harvest: LiveHarvestResult;
  runMeta?: {
    runId: string;
    traceId: string;
    totalLatencyMs: number;
    mode: string;
    providerUsed: string;
  };
}

interface LiveScoutViewProps {
  candidates: StartupCandidateInput[];
  isScouting: boolean;
  isScanning: boolean;
  lastScoutResult: LiveScoutResponse | null;
  onScoutTarget: (payload: LiveScoutPayload) => Promise<LiveScoutResponse | null>;
  onImportCsvCandidates: (rows: StartupCandidateInput[]) => Promise<void>;
  onRemoveCandidate: (id: string) => void;
  onResetCandidates: () => void;
  onOpenDossier: (dossier: RankedStartupDossier) => void;
  onGoToRadar: () => void;
}

const SAMPLE_CSV = `company,website,github,sector,stage,founders,pitch
Kova Audit AI,https://linear.app,vercel/ai,Regulated FinOps AI,Seed,Ex-Stripe Risk Lead & Ex-IIT Kanpur ML Engineer,Deterministic autonomous reconciliation and SOC2 compliance agent for multi-entity treasury ops with live ERP connectors.
PulseRelay Voice,https://stripe.com,,Healthcare Voice AI,Seed,Ex-Twilio Telephony Architect & Ex-Epic Integration Lead,Sub-300ms HIPAA compliant patient intake and prior-auth voice agent integrated directly with EHR queues.
HypeGPT Wrapper Co,https://example.com,,Consumer AI,Pre-Seed,Viral growth marketer,Generic chatbot wrapper and AI headshot prompt marketplace with 35k waitlist signups and zero enterprise pilots.
RustEdge Telemetry,https://cloudflare.com,supabase/supabase,Open-Source DevTools,Seed,Ex-Datadog Principal Systems Engineer (Rust),Open-source low-latency eBPF observability collector for production Kubernetes and LLM agent sandboxes.`;

const SCOUT_PRESETS: Array<{ label: string; data: LiveScoutPayload }> = [
  {
    label: 'Vercel AI SDK (vercel/ai)',
    data: {
      companyName: 'Vercel AI SDK',
      websiteUrl: 'https://sdk.vercel.ai',
      githubRepo: 'vercel/ai',
      sector: 'Agentic Developer Infrastructure',
      stage: 'Seed',
      geography: 'US & Global',
      founderSummary: 'Core Next.js & TypeScript SDK engineering team.',
      pitchDescription:
        'Open-source TypeScript toolkit for building production deterministic AI agents, structured tool calls, and streaming enterprise workflows.',
    },
  },
  {
    label: 'Linear (linear.app)',
    data: {
      companyName: 'Linear',
      websiteUrl: 'https://linear.app',
      githubRepo: '',
      sector: 'Workflow Productivity Infra',
      stage: 'Seed',
      geography: 'US & Europe',
      founderSummary: 'Ex-Airbnb & Ex-Coinbase Staff Product Engineers.',
      pitchDescription:
        'High-velocity issue tracking and automated engineering workflow system built with sync-engine latency under 50ms.',
    },
  },
  {
    label: 'Supabase (supabase/supabase)',
    data: {
      companyName: 'Supabase',
      websiteUrl: 'https://supabase.com',
      githubRepo: 'supabase/supabase',
      sector: 'Open-Source Database Infra',
      stage: 'Seed',
      geography: 'Global Remote',
      founderSummary: 'Repeat YC infrastructure founders & Postgres core contributors.',
      pitchDescription:
        'Open-source Postgres developer platform with instant APIs, vector pgvector indexing, auth, and edge functions.',
    },
  },
];

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function normalizeStage(raw?: string): SourcingStage {
  const s = (raw ?? '').toLowerCase();
  if (s.includes('pre-seed') || s.includes('preseed')) return 'Pre-Seed';
  if (s.includes('series b')) return 'Series B';
  if (s.includes('series a')) return 'Series A';
  return 'Seed';
}

function parseSourcingCsv(csvText: string): StartupCandidateInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxOf = (names: string[]) =>
    header.findIndex((h) => names.some((n) => h.includes(n)));

  const cIdx = idxOf(['company', 'name', 'startup']);
  const wIdx = idxOf(['website', 'url', 'domain']);
  const gIdx = idxOf(['github', 'repo']);
  const sIdx = idxOf(['sector', 'category']);
  const stIdx = idxOf(['stage']);
  const fIdx = idxOf(['founder', 'team']);
  const pIdx = idxOf(['pitch', 'description', 'notes']);

  const parsed: StartupCandidateInput[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const companyName = cols[cIdx >= 0 ? cIdx : 0]?.trim();
    if (!companyName) continue;

    const websiteUrl = wIdx >= 0 ? cols[wIdx]?.trim() || undefined : undefined;
    const githubRepo = gIdx >= 0 ? cols[gIdx]?.trim() || undefined : undefined;
    const sector = (sIdx >= 0 ? cols[sIdx]?.trim() : '') || 'Enterprise AI';
    const stage = normalizeStage(stIdx >= 0 ? cols[stIdx] : 'Seed');
    const founderSummary =
      (fIdx >= 0 ? cols[fIdx]?.trim() : '') || 'Technical founding team sourced via CSV.';
    const pitchDescription =
      (pIdx >= 0 ? cols[pIdx]?.trim() : '') ||
      `${companyName} operating in ${sector}.`;

    const slug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);
    parsed.push({
      id: `csv-${slug}-${Date.now().toString(36).slice(-4)}-${i}`,
      companyName,
      websiteUrl,
      githubRepo,
      sector,
      stage,
      geography: 'US & India',
      foundedYear: 2025,
      founderSummary,
      priorCompanies: founderSummary
        .split(/[,&+/]/)
        .map((x) => x.replace(/ex-/gi, '').trim())
        .filter((x) => x.length > 2 && x.length < 28)
        .slice(0, 3),
      pitchDescription,
      sourceChannel: 'csv-import',
    });
  }
  return parsed;
}

export function LiveScoutView({
  candidates,
  isScouting,
  isScanning,
  lastScoutResult,
  onScoutTarget,
  onImportCsvCandidates,
  onRemoveCandidate,
  onResetCandidates,
  onOpenDossier,
  onGoToRadar,
}: LiveScoutViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [smartInput, setSmartInput] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [githubRepo, setGithubRepo] = useState('');
  const [sector, setSector] = useState('Vertical AI & Agentic');
  const [stage, setStage] = useState<SourcingStage>('Seed');
  const [geography, setGeography] = useState('US & India');
  const [founderSummary, setFounderSummary] = useState('');
  const [pitchDescription, setPitchDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedNote, setCopiedNote] = useState(false);

  const [csvText, setCsvText] = useState('');
  const parsedCsv = useMemo(() => parseSourcingCsv(csvText), [csvText]);
  const detectedTarget = useMemo(() => parseUniversalInput(smartInput, companyName), [smartInput, companyName]);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  function applyPreset(p: LiveScoutPayload) {
    setSmartInput(p.githubRepo || p.websiteUrl || p.companyName);
    setCompanyName(p.companyName);
    setWebsiteUrl(p.websiteUrl ?? '');
    setGithubRepo(p.githubRepo ?? '');
    setSector(p.sector ?? 'Vertical AI');
    setStage(p.stage ?? 'Seed');
    setGeography(p.geography ?? 'US & India');
    setFounderSummary(p.founderSummary ?? '');
    setPitchDescription(p.pitchDescription ?? '');
    setFormError(null);
  }

  async function handleScoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = smartInput.trim();
    const fallbackName = companyName.trim();
    if (!raw && !fallbackName && !websiteUrl.trim() && !githubRepo.trim()) {
      setFormError('Paste a website URL, owner/repo GitHub link, or startup name to scout.');
      return;
    }

    const parsed = parseUniversalInput(raw || fallbackName, fallbackName || undefined);
    const resolvedCompany = fallbackName || parsed.companyName;
    const resolvedWebsite = websiteUrl.trim() || parsed.websiteUrl;
    const resolvedGithub = githubRepo.trim() || parsed.githubRepo;

    if (!resolvedCompany) {
      setFormError('Could not infer company name — please enter a startup name or domain.');
      return;
    }

    setFormError(null);
    await onScoutTarget({
      companyName: resolvedCompany,
      websiteUrl: resolvedWebsite || undefined,
      githubRepo: resolvedGithub || undefined,
      sector: sector.trim() || undefined,
      stage,
      geography: geography.trim() || undefined,
      founderSummary: founderSummary.trim() || undefined,
      pitchDescription: pitchDescription.trim() || undefined,
    });
  }

  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function copyOutreachNote(note: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(note);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 1800);
    }
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Dual Workbench Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Live Single-Target Scout Form */}
        <div data-gsap-card className="xl:col-span-7 espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#2EC4B6]/15 text-[#2EC4B6] border border-[#2EC4B6]/30">
                <Zap className="h-3.5 w-3.5" />
                5-Second Universal Smart Scout
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5EFE6] mt-2">
                Single-Target Live Startup Scout
              </h2>
              <p className="text-xs text-[#B8ADA0] mt-0.5">
                Paste any URL, <code className="font-mono text-[#2EC4B6]">owner/repo</code>, or startup name — hits{' '}
                <code className="font-mono text-[#D4A373]">POST /api/scout</code> and ranks immediately.
              </p>
            </div>
          </div>

          <form onSubmit={handleScoutSubmit} className="space-y-3.5">
            {/* 1-Line Universal Smart Scout Input */}
            <div className="p-3.5 rounded-2xl bg-[#120F0D] border border-[#332B23] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-mono uppercase tracking-wider text-[#857A6D]">
                  Universal Smart Scout Input
                </label>
                {smartInput.trim() ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] border ${
                      detectedTarget.scoutMode === 'github'
                        ? 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35'
                        : detectedTarget.scoutMode === 'url'
                          ? 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/35'
                          : 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35'
                    }`}
                  >
                    {detectedTarget.scoutMode === 'github' && <Github className="h-3 w-3" />}
                    {detectedTarget.scoutMode === 'url' && <Globe className="h-3 w-3" />}
                    {detectedTarget.scoutMode === 'startup-name' && <Sparkles className="h-3 w-3" />}
                    {detectedTarget.scoutMode === 'github'
                      ? `GitHub · ${detectedTarget.githubRepo}`
                      : detectedTarget.scoutMode === 'url'
                        ? `Live URL · ${detectedTarget.companyName}`
                        : `Startup Name · ${detectedTarget.companyName}`}
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-[#857A6D]">
                    AUTO-DETECTS URL / GITHUB / NAME
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={smartInput}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSmartInput(nextVal);
                    if (formError) setFormError(null);
                    // Clear preset overrides when user types a fresh URL/repo directly
                    if (!showDetails) {
                      setCompanyName('');
                      setWebsiteUrl('');
                      setGithubRepo('');
                    }
                  }}
                  placeholder="Paste a website URL, owner/repo GitHub link, or startup name..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#1C1814] border border-[#2F2821] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                />
                <button
                  type="submit"
                  disabled={isScouting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] disabled:opacity-60 text-[#0E0C0A] font-semibold text-sm transition shrink-0"
                >
                  {isScouting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scouting...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Scout Now
                    </>
                  )}
                </button>
              </div>

              {/* 1-Click Live Examples */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-[#857A6D] mr-1">Try live:</span>
                {SCOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.data)}
                    className="px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-[11px] font-mono text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Collapsible Founder / Traction Details */}
            <div className="rounded-xl bg-[#13100E] border border-[#2A241E] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[#D4A373] hover:bg-[#1B1713] transition"
              >
                <span className="inline-flex items-center gap-2">
                  <span>Add Founder / Traction Details (Optional)</span>
                  {(founderSummary || pitchDescription || companyName) && (
                    <span className="px-1.5 py-0.5 rounded bg-[#2EC4B6]/15 text-[#2EC4B6] font-mono text-[10px]">
                      Enriched
                    </span>
                  )}
                </span>
                {showDetails ? (
                  <ChevronUp className="h-4 w-4 text-[#857A6D]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#857A6D]" />
                )}
              </button>

              {showDetails && (
                <div className="p-4 pt-2 border-t border-[#241E19] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Company Name Override
                      </label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={detectedTarget.companyName || 'Auto-inferred'}
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Website URL (Optional)
                      </label>
                      <input
                        type="text"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://linear.app"
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        GitHub Repo (owner/repo)
                      </label>
                      <input
                        type="text"
                        value={githubRepo}
                        onChange={(e) => setGithubRepo(e.target.value)}
                        placeholder="vercel/ai"
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Sector
                      </label>
                      <input
                        type="text"
                        value={sector}
                        onChange={(e) => setSector(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Stage
                      </label>
                      <select
                        value={stage}
                        onChange={(e) => setStage(e.target.value as SourcingStage)}
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                      >
                        <option value="Pre-Seed">Pre-Seed</option>
                        <option value="Seed">Seed</option>
                        <option value="Series A">Series A</option>
                        <option value="Series B">Series B</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Founders / Pedigree Notes
                      </label>
                      <input
                        type="text"
                        value={founderSummary}
                        onChange={(e) => setFounderSummary(e.target.value)}
                        placeholder="Ex-Stripe Staff Eng, IIT Bombay..."
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                        Geography
                      </label>
                      <input
                        type="text"
                        value={geography}
                        onChange={(e) => setGeography(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                      Traction / Pitch Notes (Enriched with live HTML &amp; GitHub signals)
                    </label>
                    <textarea
                      rows={2}
                      value={pitchDescription}
                      onChange={(e) => setPitchDescription(e.target.value)}
                      placeholder="Describe ARR, enterprise pilots, pricing signals, or technical differentiation..."
                      className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
                    />
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <div className="text-xs text-[#E63946] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                {formError}
              </div>
            )}
          </form>

          {/* Live Harvest Result Card */}
          {lastScoutResult && (
            <div className="mt-4 p-4 rounded-2xl bg-[#120F0D] border border-[#2EC4B6]/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#2EC4B6]" />
                  <h3 className="font-display text-sm font-bold text-[#F5EFE6]">
                    Live Scout Complete: {lastScoutResult.dossier.candidate.companyName}
                  </h3>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                  <span className="px-2 py-0.5 rounded bg-[#E07A5F]/15 text-[#E07A5F]">
                    FIT {lastScoutResult.dossier.thesisFitScore}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/15 text-[#2EC4B6]">
                    VEL {lastScoutResult.dossier.momentumVelocityScore}
                  </span>
                  <span className="text-[#857A6D]">
                    {lastScoutResult.harvest.latencyMs}ms
                  </span>
                </div>
              </div>

              {/* Harvested Telemetry */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#191512] border border-[#2A241E]">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[#2EC4B6] mb-1">
                    <Github className="h-3.5 w-3.5" />
                    GitHub Live Telemetry
                  </div>
                  {lastScoutResult.harvest.githubFetched ? (
                    <div className="space-y-1 font-mono text-[11px] text-[#F5EFE6]">
                      <div>Repo: {lastScoutResult.harvest.githubRepo}</div>
                      <div className="text-[#B8ADA0]">
                        ★ {lastScoutResult.harvest.githubStars?.toLocaleString() ?? 0} · Forks{' '}
                        {lastScoutResult.harvest.githubForks?.toLocaleString() ?? 0} ·{' '}
                        {lastScoutResult.harvest.githubLanguage ?? 'N/A'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[#857A6D]">No GitHub repo harvested for this target.</div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#191512] border border-[#2A241E]">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[#D4A373] mb-1">
                    <Globe className="h-3.5 w-3.5" />
                    Website Live Harvest
                  </div>
                  {lastScoutResult.harvest.websiteFetched ? (
                    <div className="space-y-1 text-[11px]">
                      <div className="text-[#F5EFE6] font-medium truncate">
                        {lastScoutResult.harvest.websiteTitle || lastScoutResult.harvest.websiteUrl}
                      </div>
                      <div className="text-[#857A6D] line-clamp-2">
                        {lastScoutResult.harvest.websiteMeta || lastScoutResult.harvest.note}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[#857A6D]">{lastScoutResult.harvest.note}</div>
                  )}
                </div>
              </div>

              {/* Immediate Warm-Intro Note Preview */}
              <div className="p-3 rounded-xl bg-[#191512] border border-[#2A241E] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-[#D4A373]">
                    Grounded Partner Cold Note ({lastScoutResult.dossier.warmIntro.bestPathType.replaceAll('_', ' ')})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyOutreachNote(lastScoutResult.dossier.warmIntro.partnerColdNote)
                    }
                    className="inline-flex items-center gap-1 text-[11px] text-[#B8ADA0] hover:text-[#F5EFE6]"
                  >
                    {copiedNote ? (
                      <>
                        <Check className="h-3 w-3 text-[#2EC4B6]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy Note
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-[#F5EFE6]/90 whitespace-pre-line leading-relaxed">
                  {lastScoutResult.dossier.warmIntro.partnerColdNote}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDossier(lastScoutResult.dossier)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E07A5F] text-[#0E0C0A] font-semibold text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Inspect Full Ranked Dossier
                </button>
                <button
                  type="button"
                  onClick={onGoToRadar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#211C17] border border-[#3A3128] text-xs text-[#F5EFE6]"
                >
                  Open Discovery Radar
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Batch Sourcing CSV Importer */}
        <div data-gsap-card className="xl:col-span-5 espresso-card rounded-2xl p-5 sm:p-6 flex flex-col space-y-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#D4A373]/15 text-[#D4A373] border border-[#D4A373]/30">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Batch Associate Deal Sheet
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5EFE6] mt-2">
              Batch Sourcing CSV Importer
            </h2>
            <p className="text-xs text-[#B8ADA0] mt-0.5">
              Columns:{' '}
              <code className="font-mono text-[#D4A373]">
                company,website,github,sector,stage,founders,pitch
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_CSV)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#D4A373] transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              1-Click Load Sample CSV
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs font-medium text-[#F5EFE6] transition"
            >
              <Upload className="h-3.5 w-3.5 text-[#2EC4B6]" />
              Upload .csv File
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </div>

          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows here or click '1-Click Load Sample CSV'..."
            className="w-full flex-1 px-3.5 py-2.5 rounded-xl bg-[#120F0D] border border-[#2A241E] text-xs font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#D4A373] leading-relaxed"
          />

          {/* Live Parsed Preview */}
          <div className="p-3 rounded-xl bg-[#13100E] border border-[#2A241E]">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-mono text-[#857A6D]">PARSED PREVIEW</span>
              <span className="font-mono font-semibold text-[#2EC4B6] tabular-nums">
                {parsedCsv.length} startup{parsedCsv.length === 1 ? '' : 's'} ready
              </span>
            </div>
            {parsedCsv.length === 0 ? (
              <p className="text-xs text-[#857A6D]">
                Include header row + at least 1 company row to preview.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                {parsedCsv.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[#1B1713]"
                  >
                    <span className="font-medium text-[#F5EFE6] truncate">
                      {row.companyName}
                    </span>
                    <span className="font-mono text-[10px] text-[#B8ADA0] shrink-0">
                      {row.sector} · {row.stage}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={parsedCsv.length === 0 || isScanning}
            onClick={() => void onImportCsvCandidates(parsedCsv)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] disabled:opacity-50 text-[#0E0C0A] font-semibold text-sm transition"
          >
            {isScanning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running 7-Node Discovery Scan...
              </>
            ) : (
              <>
                Import {parsedCsv.length > 0 ? `${parsedCsv.length} Startups` : 'CSV'} &amp; Run Discovery Scan
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Current Workspace Sourcing Pool */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
              Active Workspace Sourcing Universe ({candidates.length} Startups)
            </h3>
            <p className="text-xs text-[#857A6D]">
              Every target listed below is evaluated on each Discovery Radar scan
            </p>
          </div>
          <button
            type="button"
            onClick={onResetCandidates}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Starter Universe
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {candidates.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl bg-[#13100E] border border-[#2A241E] flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-[#F5EFE6] truncate">
                  {c.companyName}
                </div>
                <div className="text-[11px] text-[#B8ADA0] mt-0.5 truncate">
                  {c.sector} · {c.stage} · {c.geography}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded bg-[#211C17] font-mono text-[10px] text-[#D4A373]">
                    {c.sourceChannel}
                  </span>
                  {c.githubRepo && (
                    <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/12 font-mono text-[10px] text-[#2EC4B6]">
                      gh:{c.githubRepo}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveCandidate(c.id)}
                title={`Remove ${c.companyName}`}
                className="p-1.5 rounded-lg text-[#857A6D] hover:text-[#E63946] hover:bg-[#211C17] shrink-0 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
