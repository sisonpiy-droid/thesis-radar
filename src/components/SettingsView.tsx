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
import { DatabaseAndTeamAdminPanel } from './DatabaseAndTeamAdminPanel';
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
      {/* Live Production PostgreSQL Health & Multi-User Organisation Governance */}
      <DatabaseAndTeamAdminPanel />

      {/* Header + Tabs */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] mb-1">
              Local Workspace Preferences (Browser-Scoped Sourcing Studio)
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14171A] tracking-tight">
              Settings, Fund Workspaces &amp; Team Control
            </h2>
            <p className="text-xs sm:text-sm text-[#3F4542] mt-1">
              Operate multiple isolated fund theses, manage your sourcing team roster, configure weekly Monday digests &amp; white-label firm branding.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-[#ECF1EE] border border-[#BECEC6] p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('mandate')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'mandate'
                  ? 'bg-[#D93A0F] text-[#E4EAE7]'
                  : 'text-[#3F4542] hover:text-[#14171A]'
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
                  ? 'bg-[#8A5A12] text-[#E4EAE7]'
                  : 'text-[#3F4542] hover:text-[#14171A]'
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
                  ? 'bg-[#17694A] text-[#E4EAE7]'
                  : 'text-[#3F4542] hover:text-[#14171A]'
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
                <h3 className="font-display text-base font-semibold text-[#14171A] inline-flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#D93A0F]" />
                  Isolated Fund / Thesis Workspaces ({workspaces.length})
                </h3>
                <p className="text-xs text-[#626A66] mt-0.5">
                  Each fund workspace maintains its own thesis keywords, startup universe, CRM pipeline, owners, notes &amp; webhooks
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewWorkspaceModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#17694A] hover:bg-[#125A3E] text-[#E4EAE7] font-semibold text-xs transition"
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
                        ? 'bg-[#D7E1DC] border-[#D93A0F]'
                        : 'bg-[#ECF1EE] border-[#BECEC6] hover:border-[#9EB2A8]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#DFE6E2] border border-[#BECEC6] font-mono text-[10px] text-[#8A5A12]">
                          {ws.badge}
                        </span>
                        <span className="font-mono text-[10px] text-[#626A66]">
                          {ws.candidates.length} startups
                        </span>
                      </div>
                      <div className="font-display text-sm font-semibold text-[#14171A] mt-2">
                        {ws.name}
                      </div>
                      <div className="text-[11px] text-[#3F4542] mt-0.5 truncate">
                        {ws.mandate.mandateTitle}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DBE3DF]">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#17694A]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Active Workspace
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchWorkspace(ws.id)}
                          className="text-xs font-medium text-[#D93A0F] hover:text-[#14171A] transition"
                        >
                          Switch to Workspace →
                        </button>
                      )}
                      {workspaces.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          title={`Delete ${ws.name}`}
                          className="p-1 rounded-lg text-[#626A66] hover:text-[#B3122A] hover:bg-[#E3EAE6] transition"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#BECEC6]">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Active Workspace Label (Header Switcher Name)
                </label>
                <input
                  type="text"
                  value={activeWorkspace.name}
                  onChange={(e) => onUpdateWorkspaceMeta({ name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Workspace Scope Badge
                </label>
                <input
                  type="text"
                  value={activeWorkspace.badge}
                  onChange={(e) => onUpdateWorkspaceMeta({ badge: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs font-mono text-[#8A5A12] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
            </div>
          </div>
          {/* 3 One-Click Starter VC Mandates */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#14171A]">
                  One-Click Starter VC Mandates
                </h3>
                <p className="text-xs text-[#626A66]">
                  Instantly load a complete fund thesis, keyword vectors &amp; anti-thesis guards, then re-scan
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#8A5A12]">3 PRESET TEMPLATES</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MANDATE_TEMPLATES.map((tpl) => {
                const isActive = mandate.mandateTitle === tpl.mandate.mandateTitle;
                return (
                  <div
                    key={tpl.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between transition ${
                      isActive
                        ? 'bg-[#D7E1DC] border-[#D93A0F]'
                        : 'bg-[#ECF1EE] border-[#BECEC6] hover:border-[#9EB2A8]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 rounded bg-[#8A5A12]/15 text-[#8A5A12] font-mono text-[10px]">
                          {tpl.badge}
                        </span>
                        <span className="font-mono text-[10px] text-[#626A66]">
                          {tpl.mandate.targetCheckRange}
                        </span>
                      </div>
                      <h4 className="font-display text-sm font-semibold text-[#14171A]">
                        {tpl.label}
                      </h4>
                      <p className="text-xs text-[#626A66] mt-1">{tpl.mandate.fundName}</p>
                      <p className="text-xs text-[#3F4542] mt-2 line-clamp-3 leading-relaxed">
                        {tpl.mandate.thesisStatement}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onApplyTemplateAndScan(tpl.mandate)}
                      className={`mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                        isActive
                          ? 'bg-[#D93A0F] text-[#E4EAE7]'
                          : 'bg-[#DFE6E2] hover:bg-[#D93A0F] text-[#14171A] hover:text-[#E4EAE7] border border-[#A5B9AF]'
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
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#BECEC6]">
              <h3 className="font-display text-base font-semibold text-[#14171A]">
                Fund Identity &amp; Investment Thesis
              </h3>
              <button
                type="button"
                onClick={() => void onApplyTemplateAndScan(mandate)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Apply Changes &amp; Re-Scan Radar
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Fund Name
                </label>
                <input
                  type="text"
                  value={mandate.fundName}
                  onChange={(e) => onUpdateMandate({ ...mandate, fundName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Partner / Desk Name
                </label>
                <input
                  type="text"
                  value={mandate.partnerName}
                  onChange={(e) => onUpdateMandate({ ...mandate, partnerName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Target Check Range
                </label>
                <input
                  type="text"
                  value={mandate.targetCheckRange}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, targetCheckRange: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm font-mono text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-1">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Mandate Title
                </label>
                <input
                  type="text"
                  value={mandate.mandateTitle}
                  onChange={(e) => onUpdateMandate({ ...mandate, mandateTitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Stage Focus
                </label>
                <select
                  value={mandate.stageFocus}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, stageFocus: e.target.value as SourcingStage })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Geography Focus
                </label>
                <input
                  type="text"
                  value={mandate.geographyFocus}
                  onChange={(e) =>
                    onUpdateMandate({ ...mandate, geographyFocus: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                Core Thesis Statement
              </label>
              <textarea
                rows={3}
                value={mandate.thesisStatement}
                onChange={(e) =>
                  onUpdateMandate({ ...mandate, thesisStatement: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] leading-relaxed focus:outline-none focus:border-[#D93A0F]"
              />
            </div>

            {/* Keyword Tag Editors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
              {/* Positive Signal Keywords */}
              <div className="p-4 rounded-xl bg-[#ECF1EE] border border-[#BECEC6] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#17694A]">
                    Positive Signal Keywords ({mandate.positiveKeywords.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#626A66]">BOOSTS THESIS FIT</span>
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
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#E1E8E4] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#17694A]"
                  />
                  <button
                    type="button"
                    onClick={addPositiveKeyword}
                    className="px-3 py-1.5 rounded-lg bg-[#17694A]/15 hover:bg-[#17694A] text-[#17694A] hover:text-[#E4EAE7] text-xs font-semibold transition inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mandate.positiveKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#17694A]/12 border border-[#17694A]/30 text-xs font-mono text-[#17694A]"
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() => removePositiveKeyword(kw)}
                        className="hover:text-[#14171A]"
                        aria-label={`Remove positive keyword ${kw}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Hard Anti-Thesis Exclusions */}
              <div className="p-4 rounded-xl bg-[#ECF1EE] border border-[#BECEC6] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#B3122A] inline-flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Hard Anti-Thesis Exclusions ({mandate.antiThesisExclusions.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#626A66]">AUTO-DEMOTES</span>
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
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#E1E8E4] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#B3122A]"
                  />
                  <button
                    type="button"
                    onClick={addAntiKeyword}
                    className="px-3 py-1.5 rounded-lg bg-[#B3122A]/15 hover:bg-[#B3122A] text-[#B3122A] hover:text-[#14171A] text-xs font-semibold transition inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mandate.antiThesisExclusions.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#B3122A]/12 border border-[#B3122A]/35 text-xs font-mono text-[#B3122A]"
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() => removeAntiKeyword(kw)}
                        className="hover:text-[#14171A]"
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
              <div className="p-4 rounded-xl bg-[#ECF1EE] border border-[#BECEC6]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[#14171A]">Min Thesis Fit Threshold</span>
                  <span className="font-mono font-bold text-[#D93A0F] tabular-nums">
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
                  className="w-full accent-[#D93A0F]"
                />
                <p className="text-[11px] text-[#626A66] mt-1">
                  Controls the horizontal split on the Thesis × Velocity Matrix and Tier-1 eligibility.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#ECF1EE] border border-[#BECEC6]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-[#14171A]">Min Momentum Velocity Threshold</span>
                  <span className="font-mono font-bold text-[#17694A] tabular-nums">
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
                  className="w-full accent-[#17694A]"
                />
                <p className="text-[11px] text-[#626A66] mt-1">
                  Controls the vertical split distinguishing Pre-Consensus Gems from Breakout Meet-Nows.
                </p>
              </div>
            </div>
          </div>

          {/* Data Portability & Onboarding Reset */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5">
            <h3 className="font-display text-base font-semibold text-[#14171A] mb-1">
              Workspace JSON Backup &amp; Reset Controls
            </h3>
            <p className="text-xs text-[#626A66] mb-4">
              Export your complete mandate, custom startups, pipeline stages, and webhook configuration to share across partners.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] transition"
              >
                <Download className="h-3.5 w-3.5 text-[#8A5A12]" />
                Export Workspace JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] transition"
              >
                <Upload className="h-3.5 w-3.5 text-[#17694A]" />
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
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#BECEC6] text-xs font-medium text-[#8A5A12] transition"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Reset Onboarding
              </button>

              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#B3122A]/12 hover:bg-[#B3122A]/25 border border-[#B3122A]/35 text-xs font-medium text-[#B3122A] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>

            {importStatus && (
              <div
                className={`mt-3 px-3.5 py-2 rounded-xl text-xs flex items-center gap-2 ${
                  importStatus.ok
                    ? 'bg-[#17694A]/12 text-[#17694A] border border-[#17694A]/30'
                    : 'bg-[#B3122A]/12 text-[#B3122A] border border-[#B3122A]/30'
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
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#BECEC6]">
              <div>
                <h3 className="font-display text-base font-semibold text-[#14171A] inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#8A5A12]" />
                  Firm Sourcing Team Roster ({teamRoster.length} Members)
                </h3>
                <p className="text-xs text-[#626A66] mt-0.5">
                  Every team member added here appears across Partner Owner dropdowns &amp; outreach note logs in all workspaces
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#8A5A12]/15 border border-[#8A5A12]/30 font-mono text-[10px] text-[#8A5A12]">
                COLLABORATIVE DEAL DESK
              </span>
            </div>

            {/* Roster Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {teamRoster.map((member) => (
                <div
                  key={member.id}
                  className="p-3.5 rounded-xl bg-[#ECF1EE] border border-[#BECEC6] flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-9 w-9 rounded-xl bg-[#D93A0F]/15 border border-[#D93A0F]/35 flex items-center justify-center font-mono text-xs font-bold text-[#D93A0F] shrink-0">
                        {member.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#14171A] truncate">
                          {member.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#626A66] truncate">
                          {member.email}
                        </div>
                      </div>
                    </div>
                    {teamRoster.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        title={`Remove ${member.name}`}
                        className="p-1 rounded-lg text-[#626A66] hover:text-[#B3122A] hover:bg-[#DFE6E2] transition shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DBE3DF]">
                    <span className="text-[10px] font-mono uppercase text-[#626A66]">Role</span>
                    <select
                      value={member.role}
                      onChange={(e) =>
                        handleUpdateMemberRole(member.id, e.target.value as TeamRole)
                      }
                      aria-label={`Role for ${member.name}`}
                      className="px-2.5 py-1 rounded-lg bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#8A5A12] focus:outline-none focus:border-[#D93A0F]"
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
              className="p-4 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] space-y-3"
            >
              <div className="text-xs font-semibold text-[#14171A]">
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
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#E1E8E4] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#8A5A12]"
                />
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as TeamRole)}
                  aria-label="New member role"
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#E1E8E4] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#8A5A12]"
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
                  className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#E1E8E4] border border-[#BECEC6] text-xs font-mono text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#8A5A12]"
                />
                <input
                  type="text"
                  maxLength={3}
                  value={memberInitials}
                  onChange={(e) => setMemberInitials(e.target.value.toUpperCase())}
                  placeholder={memberName ? deriveInitials(memberName) : 'Init'}
                  className="lg:col-span-1 px-2.5 py-2 rounded-xl bg-[#E1E8E4] border border-[#BECEC6] text-xs font-mono text-center text-[#8A5A12] placeholder:text-[#626A66] focus:outline-none focus:border-[#8A5A12]"
                />
                <button
                  type="submit"
                  className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#8A5A12] hover:bg-[#E0B386] text-[#E4EAE7] font-semibold text-xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Member
                </button>
              </div>
              {teamError && <p className="text-xs text-[#B3122A]">{teamError}</p>}
            </form>
          </div>

          {/* 2. Weekly Digest Schedule Control + Auto-Format Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div
              data-gsap-card
              className="lg:col-span-7 espresso-card rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#BECEC6]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#14171A] inline-flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#17694A]" />
                    Weekly Partner Digest Schedule
                  </h3>
                  <p className="text-xs text-[#626A66] mt-0.5">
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
                      ? 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/40'
                      : 'bg-[#DFE6E2] text-[#626A66] border-[#B3C6BC]'
                  }`}
                >
                  {digestSchedule.enabled ? '● SCHEDULE ACTIVE' : '○ PAUSED'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#17694A]"
                  >
                    {DIGEST_DAYS.map((day) => (
                      <option key={day} value={day}>
                        Every {day}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs font-mono text-[#14171A] focus:outline-none focus:border-[#17694A]"
                  >
                    {DIGEST_TIMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs font-mono text-[#14171A] focus:outline-none focus:border-[#17694A]"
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
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs font-mono text-[#14171A] focus:outline-none focus:border-[#17694A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#3F4542]">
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
                    className="accent-[#17694A]"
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
                    className="accent-[#D93A0F]"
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
                <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#8A5A12]">
                  <Mail className="h-3.5 w-3.5" />
                  Auto-Format Digest Preview
                </span>
                <span className="px-2 py-0.5 rounded bg-[#DFE6E2] font-mono text-[10px] text-[#17694A]">
                  {digestSchedule.dayOfWeek}s · {digestSchedule.timeLocal}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#EAEFEC] border border-[#C6D4CD] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DBE3DF]">
                  <div>
                    <div className="font-mono text-[10px] text-[#D93A0F] uppercase tracking-wider">
                      {firmBranding.firmDisplayName} · {firmBranding.accentBadge}
                    </div>
                    <div className="font-display text-sm font-bold text-[#14171A] mt-0.5">
                      [{activeWorkspace.name}] Weekly Sourcing Briefing
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-[#626A66] space-y-0.5">
                  <div>
                    To: <span className="text-[#3F4542]">{digestSchedule.recipients || '—'}</span>
                  </div>
                  <div>
                    Cadence:{' '}
                    <span className="text-[#17694A]">
                      {digestSchedule.enabled
                        ? `${digestSchedule.dayOfWeek} at ${digestSchedule.timeLocal} (${digestSchedule.timezone})`
                        : 'Delivery Paused'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#3F4542] leading-relaxed italic border-l-2 border-[#8A5A12] pl-2.5">
                  {firmBranding.digestHeaderNote}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-[#D93A0F]/15 text-[#D93A0F]">
                    {tier1Count} Tier-1 Meet Now
                  </span>
                  {digestSchedule.includeTier2 && (
                    <span className="px-2 py-0.5 rounded bg-[#8A5A12]/15 text-[#8A5A12]">
                      + Tier-2 Watchlist
                    </span>
                  )}
                  {digestSchedule.includeHypeAudit && (
                    <span className="px-2 py-0.5 rounded bg-[#B3122A]/15 text-[#B3122A]">
                      {hypeCount} Hype Traps Audited
                    </span>
                  )}
                </div>
                <div className="pt-2 border-t border-[#DBE3DF] text-[10px] text-[#626A66]">
                  {firmBranding.reportFooter}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Firm White-Label Branding */}
          <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#BECEC6]">
              <div>
                <h3 className="font-display text-base font-semibold text-[#14171A] inline-flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[#D93A0F]" />
                  Firm White-Label Branding
                </h3>
                <p className="text-xs text-[#626A66] mt-0.5">
                  Personalize the terminal header lockup, printed Monday Digests, and MeridianVC IC Handoff JSON packets
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#D93A0F]/15 border border-[#D93A0F]/35 font-mono text-[10px] text-[#D93A0F]">
                LIVE SYNCED TO HEADER &amp; EXPORTS
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm font-mono text-[#8A5A12] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                  className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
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
              <h3 className="font-display text-base font-semibold text-[#14171A]">
                Select Signal &amp; Outreach Reasoning Engine
              </h3>
              <p className="text-xs text-[#3F4542] mt-1">
                API keys are stored strictly in browser <code className="font-mono text-[#8A5A12]">sessionStorage</code> (wiped when this tab closes) and sent only for direct live requests.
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
                        ? 'bg-[#D7E1DC] border-[#17694A]'
                        : 'bg-[#ECF1EE] border-[#BECEC6] hover:border-[#9EB2A8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-display text-sm font-semibold text-[#14171A]">
                        {p.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                          p.id === 'local'
                            ? 'bg-[#17694A]/15 text-[#17694A]'
                            : 'bg-[#8A5A12]/15 text-[#8A5A12]'
                        }`}
                      >
                        {p.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[#3F4542] leading-relaxed">{p.desc}</p>
                  </button>
                );
              })}
            </div>

            {llmConfig.provider !== 'local' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#BECEC6]">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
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
                    className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm font-mono text-[#14171A] focus:outline-none focus:border-[#17694A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Model ID (Optional Override)
                  </label>
                  <input
                    type="text"
                    value={llmConfig.model ?? ''}
                    onChange={(e) =>
                      onUpdateLlmConfig({ ...llmConfig, model: e.target.value })
                    }
                    placeholder="Default model for selected provider"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm font-mono text-[#14171A] focus:outline-none focus:border-[#17694A]"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testingModel}
                onClick={() => void handleTestModel()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17694A] hover:bg-[#125A3E] disabled:opacity-60 text-[#E4EAE7] font-semibold text-xs transition"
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
                      ? 'bg-[#17694A]/15 text-[#17694A] border border-[#17694A]/35'
                      : 'bg-[#B3122A]/15 text-[#B3122A] border border-[#B3122A]/35'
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
