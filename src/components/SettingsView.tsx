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
  BookOpen,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  ShieldAlert,
  Play,
  Users,
  CalendarClock,
  Palette,
  Building2,
  Trash2,
  Mail,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { MANDATE_TEMPLATES } from '@/lib/radar/presets';
import type {
  FirmBranding,
  FundWorkspace,
  LlmConfig,
  LlmProvider,
  SourcingMandate,
  SourcingStage,
  TeamMember,
  TeamRole,
  WeeklyDigestSchedule,
} from '@/lib/radar/types';

interface SettingsViewProps {
  workspaces: FundWorkspace[];
  activeWorkspace: FundWorkspace;
  mandate: SourcingMandate;
  teamRoster: TeamMember[];
  digestSchedule: WeeklyDigestSchedule;
  firmBranding: FirmBranding;
  llmConfig: LlmConfig;
  tier1Count: number;
  hypeCount: number;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenNewWorkspaceModal: () => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onUpdateWorkspaceMeta: (patch: { name?: string; badge?: string }) => void;
  onUpdateMandate: (next: SourcingMandate) => void;
  onApplyTemplateAndScan: (mandate: SourcingMandate) => Promise<void>;
  onUpdateTeamRoster: (next: TeamMember[]) => void;
  onUpdateDigestSchedule: (next: WeeklyDigestSchedule) => void;
  onUpdateFirmBranding: (next: FirmBranding) => void;
  onUpdateLlmConfig: (cfg: LlmConfig) => void;
  onTestModel: (cfg: LlmConfig) => Promise<{ ok: boolean; message: string; latencyMs?: number }>;
  onExportWorkspace: () => void;
  onImportWorkspace: (rawJson: string) => { ok: boolean; message: string };
  onResetDefaults: () => void;
  onResetOnboarding: () => void;
}

const STAGES: SourcingStage[] = ['Pre-Seed', 'Seed', 'Series A', 'Series B'];

const TEAM_ROLES: TeamRole[] = [
  'Managing Partner',
  'General Partner',
  'Principal',
  'Associate',
  'Scout',
];

const DIGEST_DAYS: WeeklyDigestSchedule['dayOfWeek'][] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
];

const DIGEST_TIMES = ['07:00 AM', '08:00 AM', '08:30 AM', '09:00 AM', '10:00 AM', '05:00 PM'];
const DIGEST_TIMEZONES = [
  'IST (UTC+5:30)',
  'PT (UTC-8)',
  'ET (UTC-5)',
  'GMT (UTC+0)',
  'SGT (UTC+8)',
];

function deriveInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  workspaces,
  activeWorkspace,
  mandate,
  teamRoster,
  digestSchedule,
  firmBranding,
  llmConfig,
  tier1Count,
  hypeCount,
  onSwitchWorkspace,
  onOpenNewWorkspaceModal,
  onDeleteWorkspace,
  onUpdateWorkspaceMeta,
  onUpdateMandate,
  onApplyTemplateAndScan,
  onUpdateTeamRoster,
  onUpdateDigestSchedule,
  onUpdateFirmBranding,
  onUpdateLlmConfig,
  onTestModel,
  onExportWorkspace,
  onImportWorkspace,
  onResetDefaults,
  onResetOnboarding,
}: SettingsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'mandate' | 'team' | 'models'>('mandate');
  const [newPosKeyword, setNewPosKeyword] = useState('');
  const [newAntiKeyword, setNewAntiKeyword] = useState('');
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingModel, setTestingModel] = useState(false);
  const [modelTestResult, setModelTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  // Team Roster Add Form State
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<TeamRole>('Associate');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberInitials, setMemberInitials] = useState('');
  const [teamError, setTeamError] = useState<string | null>(null);

  useEffect(() => animateStaggerEntrance(containerRef.current), [activeTab]);

  function handleAddTeamMember(e: React.FormEvent) {
    e.preventDefault();
    const name = memberName.trim();
    const email = memberEmail.trim();
    if (!name || !email) {
      setTeamError('Please enter both name and email for the team member.');
      return;
    }
    const initials = (memberInitials.trim() || deriveInitials(name)).slice(0, 3).toUpperCase();
    const newMember: TeamMember = {
      id: `tm-${Date.now().toString(36)}`,
      name,
      role: memberRole,
      initials,
      email,
    };
    onUpdateTeamRoster([...teamRoster, newMember]);
    setMemberName('');
    setMemberEmail('');
    setMemberInitials('');
    setMemberRole('Associate');
    setTeamError(null);
  }

  function handleUpdateMemberRole(id: string, role: TeamRole) {
    onUpdateTeamRoster(teamRoster.map((m) => (m.id === id ? { ...m, role } : m)));
  }

  function handleRemoveMember(id: string) {
    if (teamRoster.length <= 1) return;
    onUpdateTeamRoster(teamRoster.filter((m) => m.id !== id));
  }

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
              Settings, Fund Workspaces &amp; Team Control
            </h2>
            <p className="text-xs sm:text-sm text-[#B8ADA0] mt-1">
              Operate multiple isolated fund theses, manage your sourcing team roster, configure weekly Monday digests &amp; white-label firm branding.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-[#13100E] border border-[#2A241E] p-1 gap-1">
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
              Mandate &amp; Funds
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'team'
                  ? 'bg-[#D4A373] text-[#0E0C0A]'
                  : 'text-[#B8ADA0] hover:text-[#F5EFE6]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Team, Digest &amp; Branding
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
          {/* Multi-Fund Workspaces Overview */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F5EFE6] inline-flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#E07A5F]" />
                  Isolated Fund / Thesis Workspaces ({workspaces.length})
                </h3>
                <p className="text-xs text-[#857A6D] mt-0.5">
                  Each fund workspace maintains its own thesis keywords, startup universe, CRM pipeline, owners, notes &amp; webhooks
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewWorkspaceModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] text-[#0E0C0A] font-semibold text-xs transition"
              >
                <Plus className="h-3.5 w-3.5" />
                New Thesis Workspace
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {workspaces.map((ws) => {
                const isCurrent = ws.id === activeWorkspace.id;
                return (
                  <div
                    key={ws.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition ${
                      isCurrent
                        ? 'bg-[#231D18] border-[#E07A5F]'
                        : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#211C17] border border-[#2A241E] font-mono text-[10px] text-[#D4A373]">
                          {ws.badge}
                        </span>
                        <span className="font-mono text-[10px] text-[#857A6D]">
                          {ws.candidates.length} startups
                        </span>
                      </div>
                      <div className="font-display text-sm font-semibold text-[#F5EFE6] mt-2">
                        {ws.name}
                      </div>
                      <div className="text-[11px] text-[#B8ADA0] mt-0.5 truncate">
                        {ws.mandate.mandateTitle}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#241E19]">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#2EC4B6]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Active Workspace
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchWorkspace(ws.id)}
                          className="text-xs font-medium text-[#E07A5F] hover:text-[#F5EFE6] transition"
                        >
                          Switch to Workspace →
                        </button>
                      )}
                      {workspaces.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          title={`Delete ${ws.name}`}
                          className="p-1 rounded-lg text-[#857A6D] hover:text-[#E63946] hover:bg-[#1B1713] transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Workspace Display Label & Badge Editor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#2A241E]">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Active Workspace Label (Header Switcher Name)
                </label>
                <input
                  type="text"
                  value={activeWorkspace.name}
                  onChange={(e) => onUpdateWorkspaceMeta({ name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Workspace Scope Badge
                </label>
                <input
                  type="text"
                  value={activeWorkspace.badge}
                  onChange={(e) => onUpdateWorkspaceMeta({ badge: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs font-mono text-[#D4A373] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
            </div>
          </div>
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
                <BookOpen className="h-3.5 w-3.5" />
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
      ) : activeTab === 'team' ? (
        /* Team Roster, Weekly Digest Schedule & White-Label Firm Branding Tab */
        <div className="space-y-6">
          {/* 1. Firm Sourcing Team Roster */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A241E]">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F5EFE6] inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#D4A373]" />
                  Firm Sourcing Team Roster ({teamRoster.length} Members)
                </h3>
                <p className="text-xs text-[#857A6D] mt-0.5">
                  Every team member added here appears across Partner Owner dropdowns &amp; outreach note logs in all workspaces
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#D4A373]/15 border border-[#D4A373]/30 font-mono text-[10px] text-[#D4A373]">
                COLLABORATIVE DEAL DESK
              </span>
            </div>

            {/* Roster Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {teamRoster.map((member) => (
                <div
                  key={member.id}
                  className="p-3.5 rounded-xl bg-[#13100E] border border-[#2A241E] flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-9 w-9 rounded-xl bg-[#E07A5F]/15 border border-[#E07A5F]/35 flex items-center justify-center font-mono text-xs font-bold text-[#E07A5F] shrink-0">
                        {member.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F5EFE6] truncate">
                          {member.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#857A6D] truncate">
                          {member.email}
                        </div>
                      </div>
                    </div>
                    {teamRoster.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        title={`Remove ${member.name}`}
                        className="p-1 rounded-lg text-[#857A6D] hover:text-[#E63946] hover:bg-[#1E1915] transition shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#241E19]">
                    <span className="text-[10px] font-mono uppercase text-[#857A6D]">Role</span>
                    <select
                      value={member.role}
                      onChange={(e) =>
                        handleUpdateMemberRole(member.id, e.target.value as TeamRole)
                      }
                      aria-label={`Role for ${member.name}`}
                      className="px-2.5 py-1 rounded-lg bg-[#1D1814] border border-[#2A241E] text-xs text-[#D4A373] focus:outline-none focus:border-[#E07A5F]"
                    >
                      {TEAM_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Team Member Form */}
            <form
              onSubmit={handleAddTeamMember}
              className="p-4 rounded-xl bg-[#120F0D] border border-[#2F2821] space-y-3"
            >
              <div className="text-xs font-semibold text-[#F5EFE6]">
                Add Partner, Principal, Associate or Scout
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => {
                    setMemberName(e.target.value);
                    if (teamError) setTeamError(null);
                  }}
                  placeholder="Full Name (e.g. Ananya Rao)"
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#1C1814] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#D4A373]"
                />
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as TeamRole)}
                  aria-label="New member role"
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#1C1814] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#D4A373]"
                >
                  {TEAM_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => {
                    setMemberEmail(e.target.value);
                    if (teamError) setTeamError(null);
                  }}
                  placeholder="Email (ananya@firm.vc)"
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#1C1814] border border-[#2A241E] text-xs font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#D4A373]"
                />
                <input
                  type="text"
                  maxLength={3}
                  value={memberInitials}
                  onChange={(e) => setMemberInitials(e.target.value.toUpperCase())}
                  placeholder={memberName ? deriveInitials(memberName) : 'Init'}
                  className="lg:col-span-1 px-2.5 py-2 rounded-xl bg-[#1C1814] border border-[#2A241E] text-xs font-mono text-center text-[#D4A373] placeholder:text-[#857A6D] focus:outline-none focus:border-[#D4A373]"
                />
                <button
                  type="submit"
                  className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#D4A373] hover:bg-[#E0B386] text-[#0E0C0A] font-semibold text-xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Member
                </button>
              </div>
              {teamError && <p className="text-xs text-[#E63946]">{teamError}</p>}
            </form>
          </div>

          {/* 2. Weekly Digest Schedule Control + Auto-Format Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div
              data-gsap-card
              className="lg:col-span-7 espresso-card rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A241E]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#F5EFE6] inline-flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#2EC4B6]" />
                    Weekly Partner Digest Schedule
                  </h3>
                  <p className="text-xs text-[#857A6D] mt-0.5">
                    Configure automatic briefing cadence before weekly IC &amp; partner reviews
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateDigestSchedule({
                      ...digestSchedule,
                      enabled: !digestSchedule.enabled,
                    })
                  }
                  className={`px-3 py-1.5 rounded-full font-mono text-[11px] font-semibold border transition ${
                    digestSchedule.enabled
                      ? 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/40'
                      : 'bg-[#211C17] text-[#857A6D] border-[#332B23]'
                  }`}
                >
                  {digestSchedule.enabled ? '● SCHEDULE ACTIVE' : '○ PAUSED'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                    Delivery Day
                  </label>
                  <select
                    value={digestSchedule.dayOfWeek}
                    onChange={(e) =>
                      onUpdateDigestSchedule({
                        ...digestSchedule,
                        dayOfWeek: e.target.value as WeeklyDigestSchedule['dayOfWeek'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                  >
                    {DIGEST_DAYS.map((day) => (
                      <option key={day} value={day}>
                        Every {day}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                    Send Time
                  </label>
                  <select
                    value={digestSchedule.timeLocal}
                    onChange={(e) =>
                      onUpdateDigestSchedule({
                        ...digestSchedule,
                        timeLocal: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs font-mono text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                  >
                    {DIGEST_TIMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                    Timezone
                  </label>
                  <select
                    value={digestSchedule.timezone}
                    onChange={(e) =>
                      onUpdateDigestSchedule({
                        ...digestSchedule,
                        timezone: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs font-mono text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                  >
                    {DIGEST_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Partner Distribution List (Comma-Separated Emails)
                </label>
                <input
                  type="text"
                  value={digestSchedule.recipients}
                  onChange={(e) =>
                    onUpdateDigestSchedule({
                      ...digestSchedule,
                      recipients: e.target.value,
                    })
                  }
                  placeholder="partners@firm.vc, ic-desk@firm.vc"
                  className="w-full px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs font-mono text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#B8ADA0]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={digestSchedule.includeTier2}
                    onChange={(e) =>
                      onUpdateDigestSchedule({
                        ...digestSchedule,
                        includeTier2: e.target.checked,
                      })
                    }
                    className="accent-[#2EC4B6]"
                  />
                  Include Tier-2 Active Watchlist Table
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={digestSchedule.includeHypeAudit}
                    onChange={(e) =>
                      onUpdateDigestSchedule({
                        ...digestSchedule,
                        includeHypeAudit: e.target.checked,
                      })
                    }
                    className="accent-[#E07A5F]"
                  />
                  Include Skeptic Hype-Trap Audit Log
                </label>
              </div>
            </div>

            {/* Auto-Format Digest Preview Card */}
            <div
              data-gsap-card
              className="lg:col-span-5 espresso-card rounded-2xl p-5 flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#D4A373]">
                  <Mail className="h-3.5 w-3.5" />
                  Auto-Format Digest Preview
                </span>
                <span className="px-2 py-0.5 rounded bg-[#211C17] font-mono text-[10px] text-[#2EC4B6]">
                  {digestSchedule.dayOfWeek}s · {digestSchedule.timeLocal}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#110E0C] border border-[#2F2821] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#241E19]">
                  <div>
                    <div className="font-mono text-[10px] text-[#E07A5F] uppercase tracking-wider">
                      {firmBranding.firmDisplayName} · {firmBranding.accentBadge}
                    </div>
                    <div className="font-display text-sm font-bold text-[#F5EFE6] mt-0.5">
                      [{activeWorkspace.name}] Weekly Sourcing Briefing
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-[#857A6D] space-y-0.5">
                  <div>
                    To: <span className="text-[#B8ADA0]">{digestSchedule.recipients || '—'}</span>
                  </div>
                  <div>
                    Cadence:{' '}
                    <span className="text-[#2EC4B6]">
                      {digestSchedule.enabled
                        ? `${digestSchedule.dayOfWeek} at ${digestSchedule.timeLocal} (${digestSchedule.timezone})`
                        : 'Delivery Paused'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#B8ADA0] leading-relaxed italic border-l-2 border-[#D4A373] pl-2.5">
                  {firmBranding.digestHeaderNote}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-[#E07A5F]/15 text-[#E07A5F]">
                    {tier1Count} Tier-1 Meet Now
                  </span>
                  {digestSchedule.includeTier2 && (
                    <span className="px-2 py-0.5 rounded bg-[#D4A373]/15 text-[#D4A373]">
                      + Tier-2 Watchlist
                    </span>
                  )}
                  {digestSchedule.includeHypeAudit && (
                    <span className="px-2 py-0.5 rounded bg-[#E63946]/15 text-[#E63946]">
                      {hypeCount} Hype Traps Audited
                    </span>
                  )}
                </div>
                <div className="pt-2 border-t border-[#241E19] text-[10px] text-[#857A6D]">
                  {firmBranding.reportFooter}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Firm White-Label Branding */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A241E]">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F5EFE6] inline-flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[#E07A5F]" />
                  Firm White-Label Branding
                </h3>
                <p className="text-xs text-[#857A6D] mt-0.5">
                  Personalize the terminal header lockup, printed Monday Digests, and MeridianVC IC Handoff JSON packets
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 font-mono text-[10px] text-[#E07A5F]">
                LIVE SYNCED TO HEADER &amp; EXPORTS
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Firm Display Name
                </label>
                <input
                  type="text"
                  value={firmBranding.firmDisplayName}
                  onChange={(e) =>
                    onUpdateFirmBranding({
                      ...firmBranding,
                      firmDisplayName: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Terminal Subtitle / Tagline
                </label>
                <input
                  type="text"
                  value={firmBranding.tagline}
                  onChange={(e) =>
                    onUpdateFirmBranding({
                      ...firmBranding,
                      tagline: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Firm Status Badge
                </label>
                <input
                  type="text"
                  value={firmBranding.accentBadge}
                  onChange={(e) =>
                    onUpdateFirmBranding({
                      ...firmBranding,
                      accentBadge: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#D4A373] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Digest Header Note
                </label>
                <input
                  type="text"
                  value={firmBranding.digestHeaderNote}
                  onChange={(e) =>
                    onUpdateFirmBranding({
                      ...firmBranding,
                      digestHeaderNote: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  IC Report Confidentiality Footer
                </label>
                <input
                  type="text"
                  value={firmBranding.reportFooter}
                  onChange={(e) =>
                    onUpdateFirmBranding({
                      ...firmBranding,
                      reportFooter: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>
            </div>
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
