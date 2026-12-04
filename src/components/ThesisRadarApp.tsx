'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Radar,
  Scale,
  Globe,
  Kanban,
  Webhook,
  FlaskConical,
  Cpu,
  SlidersHorizontal,
  Search,
  Menu,
  X,
  Sparkles,
  ShieldAlert,
  Loader2,
  ChevronDown,
  Check,
  Plus,
  Building2,
  Trash2,
  Home,
  Library,
  ListChecks,
  Compass,
  History,
  Plug,
  Activity,
  Dna,
  ServerCog,
} from 'lucide-react';
import {
  DEFAULT_DIGEST_SCHEDULE,
  DEFAULT_FIRM_BRANDING,
  DEFAULT_MANDATE,
  DEFAULT_TEAM_ROSTER,
  DEFAULT_WEBHOOK_CONFIG,
  MANDATE_TEMPLATES,
  SAFFRON_CONSUMER_CANDIDATES,
  STARTER_CANDIDATES,
  createInitialWorkspaces,
} from '@/lib/radar/presets';
import { buildMeridianIcHandoffPacket } from '@/lib/radar/exporter';
import { parseUniversalInput } from '@/lib/radar/smartInput';
import {
  exportRadarWorkspace,
  importRadarWorkspace,
  loadActiveWorkspaceId,
  loadChecklistProgress,
  loadDigestSchedule,
  loadFirmBranding,
  loadHasWorked,
  loadSessionLlmConfig,
  loadTeamRoster,
  loadWorkspaces,
  resetAllRadarData,
  saveActiveWorkspaceId,
  saveChecklistProgress,
  saveDigestSchedule,
  saveFirmBranding,
  saveHasWorked,
  saveSessionLlmConfig,
  saveTeamRoster,
  saveWorkspaces,
} from '@/lib/storage';
import type {
  DiscoveryRunResult,
  EvalReport,
  FirmBranding,
  FundWorkspace,
  LaunchChecklistProgress,
  LlmConfig,
  OutreachNote,
  OutreachNoteKind,
  PipelineStatus,
  RankedStartupDossier,
  SourcingMandate,
  SourcingStage,
  StartupCandidateInput,
  TeamMember,
  WebhookConfig,
  WebhookDeliveryLog,
  WeeklyDigestSchedule,
} from '@/lib/radar/types';
import { CommandPalette, type ActiveView } from './CommandPalette';
import { HowToUseView } from './HowToUseView';
import { DiscoveryRadarView, DossierSlideOver } from './DiscoveryRadarView';
import {
  LiveScoutView,
  type LiveScoutPayload,
  type LiveScoutResponse,
} from './LiveScoutView';
import { PipelineCrmView } from './PipelineCrmView';
import { IntegrationsView } from './IntegrationsView';
import { ResearchEvalsView } from './ResearchEvalsView';
import { ArchitectureView } from './ArchitectureView';
import { SettingsView } from './SettingsView';
import { AscensionSourcingStudio } from './AscensionSourcingStudio';
import { HomeWorkspaceView, type ThesisSummaryCard } from './HomeWorkspaceView';
import { NewThesisWizardView } from './NewThesisWizardView';
import { ResearchLibraryView } from './ResearchLibraryView';
import { ThesisReaderV3View } from './ThesisReaderV3View';
import { RubricStudioView } from './RubricStudioView';
import { BacktestLabView } from './BacktestLabView';
import { SourceConnectionCenterView } from './SourceConnectionCenterView';
import { FundDnaStudioView } from './FundDnaStudioView';
import { LiveResearchWorkspaceView } from './LiveResearchWorkspaceView';
import { ThesisTrackerView } from './ThesisTrackerView';
import { SauceDeskView } from './sauce/SauceDeskView';
import { CompanyProfilesV4View } from './CompanyProfilesV4View';
import { ProviderCenterV4View } from './ProviderCenterV4View';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import {
  AscensionPlatformDock,
  type PlatformTheme,
} from './platform/AscensionPlatformDock';
import type { UxLayer } from '@/lib/platform/types';

interface ThesisRadarAppProps {
  evalReport: EvalReport;
  initialDiscovery?: DiscoveryRunResult | null;
  referenceCaseSummary: ThesisSummaryCard;
}

const ESPRESSO_COPPER_THEME: PlatformTheme = {
  mode: 'dark',
  accentBg: 'bg-[#D93A0F]',
  accentText: 'text-[#E4EAE7]',
  accentBorder: 'border-[#D93A0F]',
  panelBg: 'bg-[#FBFAF6]/95',
  cardBg: 'bg-[#DFE6E2]',
  borderColor: 'border-[#B3C6BC]',
  primaryText: 'text-[#14171A]',
  mutedText: 'text-[#3F4542]',
};

type NavGroupId = 'research' | 'opportunities' | 'intelligence' | 'administration';

const NAV_GROUPS: Array<{
  id: NavGroupId;
  label: string;
  defaultView: ActiveView;
  items: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    id: 'research',
    label: 'Research',
    defaultView: 'home',
    items: [
      { id: 'sauce', label: 'Sauce Desk', icon: Compass },
      { id: 'home', label: 'Home Workspace', icon: Home },
      { id: 'new-thesis', label: 'New Thesis', icon: Sparkles },
      { id: 'library', label: 'Thesis Library', icon: Library },
      { id: 'research-workspace', label: 'Live Research', icon: Activity },
      { id: 'tracker', label: 'Thesis Tracker', icon: ListChecks },
    ],
  },
  {
    id: 'opportunities',
    label: 'Opportunities',
    defaultView: 'company-profiles',
    items: [
      { id: 'company-profiles', label: 'Company Profiles', icon: Building2 },
      { id: 'radar', label: 'Discovery Radar', icon: Radar },
      { id: 'scout', label: 'Live Scout & CSV', icon: Globe },
      { id: 'pipeline', label: 'Deal Pipeline', icon: Kanban },
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    defaultView: 'fund-dna',
    items: [
      { id: 'fund-dna', label: 'Fund DNA (23-Param)', icon: Dna },
      { id: 'rubrics', label: 'Rubric Studio', icon: Scale },
      { id: 'backtest', label: 'Backtest Lab', icon: History },
      { id: 'evals', label: 'AI Trust & Evals', icon: FlaskConical },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    defaultView: 'providers',
    items: [
      { id: 'providers', label: 'Providers Center', icon: ServerCog },
      { id: 'sources', label: 'Source Probe', icon: Plug },
      { id: 'integrations', label: 'Webhooks & CRM', icon: Webhook },
      { id: 'settings', label: 'Settings & Team', icon: SlidersHorizontal },
    ],
  },
];

function getNavGroupForView(view: ActiveView): NavGroupId {
  if (view === 'reader') return 'research';
  if (view === 'studio') return 'intelligence';
  if (view === 'architecture' || view === 'guide') return 'administration';
  const match = NAV_GROUPS.find((g) => g.items.some((item) => item.id === view));
  return match?.id ?? 'research';
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const DEFAULT_CHECKLIST: LaunchChecklistProgress = {
  configuredMandate: false,
  scoutedOrScanned: false,
  assignedOwner: false,
  movedDeal: false,
};

export function ThesisRadarApp({
  evalReport,
  initialDiscovery = null,
  referenceCaseSummary,
}: ThesisRadarAppProps) {
  // Default landing view is institutional V3 Home Workspace
  const [activeView, setActiveView] = useState<ActiveView>('home');

  // V3 Autonomous Thesis OS state (live org theses + isolated Toys Reference Case)
  const [orgTheses, setOrgTheses] = useState<ThesisSummaryCard[]>([]);
  const [activeThesis, setActiveThesis] = useState<ThesisDocument | null>(null);
  const [loadingThesis, setLoadingThesis] = useState(false);
  const [isCloningRef, setIsCloningRef] = useState(false);

  // Sauce.vc organisations land on the Sauce Desk after signing in.
  useEffect(() => {
    const openSauceIfFirm = async () => {
      try {
        const j = await (await fetch('/api/sauce', { cache: 'no-store' })).json();
        if (j.authenticated && j.workspace?.firm === 'sauce') setActiveView('sauce');
      } catch {
        /* stay on the current view */
      }
    };
    void openSauceIfFirm();
    window.addEventListener('thesisradar-auth-changed', openSauceIfFirm);
    return () => window.removeEventListener('thesisradar-auth-changed', openSauceIfFirm);
  }, []);

  const refreshOrgTheses = useCallback(async () => {
    try {
      const res = await fetch('/api/theses', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.orgTheses)
        ? data.orgTheses
        : Array.isArray(data.theses)
          ? data.theses
          : null;
      if (list) {
        setOrgTheses(list as ThesisSummaryCard[]);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void refreshOrgTheses();
  }, [refreshOrgTheses]);

  const handleOpenThesis = useCallback(async (id: string) => {
    setLoadingThesis(true);
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.thesis) {
        setActiveThesis(data.thesis as ThesisDocument);
        setActiveView('reader');
      }
    } finally {
      setLoadingThesis(false);
    }
  }, []);

  const handleCloneReference = useCallback(async () => {
    setIsCloningRef(true);
    try {
      const res = await fetch('/api/theses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clone_reference' }),
      });
      const data = await res.json();
      if (res.ok && data.thesis) {
        await refreshOrgTheses();
        setActiveThesis(data.thesis as ThesisDocument);
        setActiveView('reader');
      }
    } finally {
      setIsCloningRef(false);
    }
  }, [refreshOrgTheses]);

  const handleDeleteThesis = useCallback(
    async (id: string) => {
      await fetch(`/api/theses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshOrgTheses();
      if (activeThesis?.id === id) {
        setActiveThesis(null);
        setActiveView('library');
      }
    },
    [activeThesis?.id, refreshOrgTheses]
  );

  // Multi-Fund isolated workspaces + firm-level SaaS settings
  const [workspaces, setWorkspaces] = useState<FundWorkspace[]>(() => createInitialWorkspaces());
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('ws-primary-workspace');
  const [teamRoster, setTeamRoster] = useState<TeamMember[]>(DEFAULT_TEAM_ROSTER);
  const [digestSchedule, setDigestSchedule] = useState<WeeklyDigestSchedule>(
    DEFAULT_DIGEST_SCHEDULE
  );
  const [firmBranding, setFirmBranding] = useState<FirmBranding>(DEFAULT_FIRM_BRANDING);
  const [checklist, setChecklist] = useState<LaunchChecklistProgress>(DEFAULT_CHECKLIST);

  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    provider: 'local',
    apiKey: '',
    model: '',
  });

  const [runResult, setRunResult] = useState<DiscoveryRunResult | null>(initialDiscovery);
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);
  const [lastScoutResult, setLastScoutResult] = useState<LiveScoutResponse | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isScouting, setIsScouting] = useState(false);
  const [isDispatchingWebhook, setIsDispatchingWebhook] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [uxLayer, setUxLayer] = useState<UxLayer>('executive');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // New Workspace Modal form state
  const [newWsName, setNewWsName] = useState('');
  const [newWsTemplateId, setNewWsTemplateId] = useState<string>(MANDATE_TEMPLATES[2].id);
  const [newWsFundName, setNewWsFundName] = useState('');
  const [newWsStage, setNewWsStage] = useState<SourcingStage>('Seed');
  const [newWsGeo, setNewWsGeo] = useState('US & India');
  const [newWsCheck, setNewWsCheck] = useState('$1.5M – $4.0M');
  const [newWsThesis, setNewWsThesis] = useState('');

  const wsDropdownRef = useRef<HTMLDivElement>(null);

  const activeWorkspace = useMemo<FundWorkspace>(() => {
    return (
      workspaces.find((w) => w.id === activeWorkspaceId) ??
      workspaces[0] ??
      createInitialWorkspaces()[0]
    );
  }, [workspaces, activeWorkspaceId]);

  const mandate = activeWorkspace.mandate;
  const candidates = activeWorkspace.candidates;
  const pipelineStatuses = activeWorkspace.pipelineStatuses;
  const dealOwners = activeWorkspace.dealOwners;
  const dealNotes = activeWorkspace.dealNotes;
  const webhookConfig = activeWorkspace.webhookConfig;
  const webhookLogs = activeWorkspace.webhookLogs;

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const updateChecklist = useCallback((patch: Partial<LaunchChecklistProgress>) => {
    setChecklist((prev) => {
      const next = { ...prev, ...patch };
      saveChecklistProgress(next);
      return next;
    });
  }, []);

  const updateActiveWorkspace = useCallback(
    (updater: (ws: FundWorkspace) => FundWorkspace) => {
      setWorkspaces((prev) => {
        const next = prev.map((ws) => (ws.id === activeWorkspace.id ? updater(ws) : ws));
        saveWorkspaces(next);
        return next;
      });
    },
    [activeWorkspace.id]
  );

  const executeDiscoveryScan = useCallback(
    async (opts?: {
      mandateOverride?: SourcingMandate;
      candidatesOverride?: StartupCandidateInput[];
      statusesOverride?: Record<string, PipelineStatus>;
      llmOverride?: LlmConfig;
      enableLiveHarvest?: boolean;
      silent?: boolean;
    }): Promise<DiscoveryRunResult | null> => {
      setIsScanning(true);
      try {
        const res = await fetch('/api/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mandate: opts?.mandateOverride ?? mandate,
            candidates: opts?.candidatesOverride ?? candidates,
            pipelineStatuses: opts?.statusesOverride ?? pipelineStatuses,
            enableLiveHarvest: Boolean(opts?.enableLiveHarvest),
            llmConfig: opts?.llmOverride ?? llmConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || data?.details || 'Discovery scan failed.');
        }
        const typed = data as DiscoveryRunResult;
        setRunResult(typed);
        if (!opts?.silent) {
          showToast(
            `Scan complete: ${typed.summary.tier1Count} Tier-1 gems · ${typed.summary.hypeTrapsCaught} hype traps filtered`
          );
        }
        return typed;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Discovery scan error';
        if (!opts?.silent) showToast(msg, 'err');
        return null;
      } finally {
        setIsScanning(false);
      }
    },
    [mandate, candidates, pipelineStatuses, llmConfig, showToast]
  );

  // Hydrate persisted state & run initial silent scan (does NOT set hasWorked)
  useEffect(() => {
    const savedWorkspaces = loadWorkspaces();
    const savedActiveId = loadActiveWorkspaceId(savedWorkspaces);
    const savedRoster = loadTeamRoster();
    const savedDigest = loadDigestSchedule();
    const savedBranding = loadFirmBranding();
    const savedChecklist = loadChecklistProgress();
    const savedLlm = loadSessionLlmConfig();
    const hasWorked = loadHasWorked();

    setWorkspaces(savedWorkspaces);
    setActiveWorkspaceId(savedActiveId);
    setTeamRoster(savedRoster);
    setDigestSchedule(savedDigest);
    setFirmBranding(savedBranding);
    setChecklist(savedChecklist);
    setLlmConfig(savedLlm);

    if (hasWorked) {
      setActiveView('home');
    } else {
      setActiveView('home');
    }

    const currentWs =
      savedWorkspaces.find((w) => w.id === savedActiveId) ?? savedWorkspaces[0];

    // Only run silent mount scan if user customized workspaces away from SSR default
    const isDefaultInitial =
      Boolean(initialDiscovery) &&
      currentWs.id === 'ws-primary-workspace' &&
      currentWs.candidates.length === STARTER_CANDIDATES.length &&
      currentWs.mandate.mandateTitle === DEFAULT_MANDATE.mandateTitle;

    if (!isDefaultInitial) {
      void (async () => {
        setIsScanning(true);
        try {
          const res = await fetch('/api/discover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mandate: currentWs.mandate,
              candidates: currentWs.candidates,
              pipelineStatuses: currentWs.pipelineStatuses,
              enableLiveHarvest: false,
              llmConfig: savedLlm,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as DiscoveryRunResult;
            setRunResult(data);
          }
        } catch {
          // Silent initial hydrate fallback
        } finally {
          setIsScanning(false);
        }
      })();
    }
  }, []);

  // Close workspace dropdown on outside click or Escape
  useEffect(() => {
    if (!wsDropdownOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (wsDropdownRef.current && !wsDropdownRef.current.contains(e.target as Node)) {
        setWsDropdownOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWsDropdownOpen(false);
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [wsDropdownOpen]);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selectedDossier = useMemo<RankedStartupDossier | null>(() => {
    if (!selectedDossierId) return null;
    const fromRun = runResult?.rankedDossiers.find((d) => d.id === selectedDossierId);
    if (fromRun) return fromRun;
    if (lastScoutResult?.dossier.id === selectedDossierId) return lastScoutResult.dossier;
    return null;
  }, [selectedDossierId, runResult, lastScoutResult]);

  // Handlers
  const markWorked = useCallback(() => {
    saveHasWorked(true);
  }, []);

  const handleSwitchWorkspace = useCallback(
    async (workspaceId: string) => {
      const target = workspaces.find((w) => w.id === workspaceId);
      if (!target) return;
      setActiveWorkspaceId(target.id);
      saveActiveWorkspaceId(target.id);
      setWsDropdownOpen(false);
      setSelectedDossierId(null);
      setLastScoutResult(null);
      updateChecklist({ configuredMandate: true });
      await executeDiscoveryScan({
        mandateOverride: target.mandate,
        candidatesOverride: target.candidates,
        statusesOverride: target.pipelineStatuses,
        silent: true,
      });
      showToast(`Switched workspace → ${target.name}`);
    },
    [workspaces, updateChecklist, executeDiscoveryScan, showToast]
  );

  const openNewWorkspaceCreator = useCallback(() => {
    const tpl = MANDATE_TEMPLATES[2];
    setNewWsName('');
    setNewWsTemplateId(tpl.id);
    setNewWsFundName(tpl.mandate.fundName);
    setNewWsStage(tpl.mandate.stageFocus);
    setNewWsGeo(tpl.mandate.geographyFocus);
    setNewWsCheck(tpl.mandate.targetCheckRange);
    setNewWsThesis(tpl.mandate.thesisStatement);
    setWsDropdownOpen(false);
    setNewWsModalOpen(true);
  }, []);

  const handleCreateWorkspace = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const tpl = MANDATE_TEMPLATES.find((t) => t.id === newWsTemplateId) ?? MANDATE_TEMPLATES[0];
      const wsName = newWsName.trim() || `${newWsFundName.trim() || tpl.mandate.fundName} (${newWsStage})`;
      const fundName = newWsFundName.trim() || tpl.mandate.fundName;

      const createdMandate: SourcingMandate = {
        ...tpl.mandate,
        fundName,
        mandateTitle: wsName,
        stageFocus: newWsStage,
        geographyFocus: newWsGeo.trim() || tpl.mandate.geographyFocus,
        targetCheckRange: newWsCheck.trim() || tpl.mandate.targetCheckRange,
        thesisStatement: newWsThesis.trim() || tpl.mandate.thesisStatement,
      };

      const seedCandidates =
        tpl.id === 'india-consumer-repeat'
          ? SAFFRON_CONSUMER_CANDIDATES.map((c) => ({ ...c }))
          : STARTER_CANDIDATES.map((c) => ({ ...c }));

      const newWs: FundWorkspace = {
        id: `ws-${Date.now().toString(36)}`,
        name: wsName,
        badge: `${createdMandate.geographyFocus} · ${createdMandate.stageFocus}`,
        createdAt: new Date().toISOString(),
        mandate: createdMandate,
        candidates: seedCandidates,
        pipelineStatuses: {},
        dealOwners: {},
        dealNotes: {},
        webhookConfig: {
          ...DEFAULT_WEBHOOK_CONFIG,
          label: `${fundName} Sourcing Desk`,
        },
        webhookLogs: [],
      };

      const nextWorkspaces = [...workspaces, newWs];
      setWorkspaces(nextWorkspaces);
      saveWorkspaces(nextWorkspaces);
      setActiveWorkspaceId(newWs.id);
      saveActiveWorkspaceId(newWs.id);
      setNewWsModalOpen(false);
      setSelectedDossierId(null);
      markWorked();
      updateChecklist({ configuredMandate: true });

      await executeDiscoveryScan({
        mandateOverride: newWs.mandate,
        candidatesOverride: newWs.candidates,
        statusesOverride: {},
        silent: true,
      });
      setActiveView('radar');
      showToast(`Created isolated workspace: ${newWs.name}`);
    },
    [
      newWsTemplateId,
      newWsName,
      newWsFundName,
      newWsStage,
      newWsGeo,
      newWsCheck,
      newWsThesis,
      workspaces,
      markWorked,
      updateChecklist,
      executeDiscoveryScan,
      showToast,
    ]
  );

  const handleDeleteWorkspace = useCallback(
    async (workspaceId: string) => {
      if (workspaces.length <= 1) {
        showToast('At least one fund workspace must remain active.', 'err');
        return;
      }
      const next = workspaces.filter((w) => w.id !== workspaceId);
      setWorkspaces(next);
      saveWorkspaces(next);
      if (activeWorkspace.id === workspaceId) {
        const fallback = next[0];
        setActiveWorkspaceId(fallback.id);
        saveActiveWorkspaceId(fallback.id);
        setSelectedDossierId(null);
        await executeDiscoveryScan({
          mandateOverride: fallback.mandate,
          candidatesOverride: fallback.candidates,
          statusesOverride: fallback.pipelineStatuses,
          silent: true,
        });
      }
      showToast('Removed fund workspace');
    },
    [workspaces, activeWorkspace.id, executeDiscoveryScan, showToast]
  );

  const handleUpdateWorkspaceMeta = useCallback(
    (patch: { name?: string; badge?: string }) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        name: patch.name !== undefined ? patch.name : ws.name,
        badge: patch.badge !== undefined ? patch.badge : ws.badge,
      }));
      updateChecklist({ configuredMandate: true });
    },
    [updateActiveWorkspace, updateChecklist]
  );

  const handleUpdateMandate = useCallback(
    (next: SourcingMandate) => {
      updateActiveWorkspace((ws) => ({ ...ws, mandate: next }));
      updateChecklist({ configuredMandate: true });
    },
    [updateActiveWorkspace, updateChecklist]
  );

  const handleApplyMandateAndScan = useCallback(
    async (next: SourcingMandate) => {
      updateActiveWorkspace((ws) => ({ ...ws, mandate: next }));
      markWorked();
      updateChecklist({ configuredMandate: true, scoutedOrScanned: true });
      await executeDiscoveryScan({ mandateOverride: next });
      setActiveView('radar');
    },
    [updateActiveWorkspace, markWorked, updateChecklist, executeDiscoveryScan]
  );

  const handleRunFullScanFromUser = useCallback(
    async (enableLiveHarvest = false) => {
      markWorked();
      updateChecklist({ scoutedOrScanned: true });
      await executeDiscoveryScan({ enableLiveHarvest });
      setActiveView('radar');
    },
    [executeDiscoveryScan, markWorked, updateChecklist]
  );

  const handleScoutTarget = useCallback(
    async (payload: LiveScoutPayload, openImmediately = false): Promise<LiveScoutResponse | null> => {
      setIsScouting(true);
      try {
        const res = await fetch('/api/scout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            mandate,
            llmConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || data?.details || 'Live scout failed.');
        }

        const scoutRes = data as LiveScoutResponse;
        setLastScoutResult(scoutRes);
        markWorked();
        updateChecklist({ scoutedOrScanned: true });

        // Add/replace candidate in active workspace list & re-rank
        const nextCandidates = [
          scoutRes.candidate,
          ...candidates.filter(
            (c) =>
              c.id !== scoutRes.candidate.id &&
              c.companyName.toLowerCase() !== scoutRes.candidate.companyName.toLowerCase()
          ),
        ];
        updateActiveWorkspace((ws) => ({ ...ws, candidates: nextCandidates }));

        const updatedRun = await executeDiscoveryScan({
          candidatesOverride: nextCandidates,
          silent: true,
        });

        if (updatedRun) {
          const patched: DiscoveryRunResult = {
            ...updatedRun,
            rankedDossiers: updatedRun.rankedDossiers.map((d) =>
              d.id === scoutRes.candidate.id
                ? {
                    ...scoutRes.dossier,
                    liveHarvest: scoutRes.harvest,
                    pipelineStatus: d.pipelineStatus,
                  }
                : d
            ),
          };
          setRunResult(patched);
        }

        showToast(
          `Scouted ${scoutRes.candidate.companyName} · Fit ${scoutRes.dossier.thesisFitScore} · Vel ${scoutRes.dossier.momentumVelocityScore}`
        );

        if (openImmediately) {
          setActiveView('radar');
          setSelectedDossierId(scoutRes.dossier.id);
        }

        return scoutRes;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Live scout failed.';
        showToast(msg, 'err');
        return null;
      } finally {
        setIsScouting(false);
      }
    },
    [
      mandate,
      llmConfig,
      candidates,
      markWorked,
      updateChecklist,
      updateActiveWorkspace,
      executeDiscoveryScan,
      showToast,
    ]
  );

  // Universal Smart Sourcing Bar handler (auto-detects URL, GitHub repo, or Natural-Language Thesis Query)
  const handleUniversalSmartSubmit = useCallback(
    async (rawInput: string) => {
      const parsed = parseUniversalInput(rawInput);

      if (parsed.sourcingMode === 'github' || parsed.sourcingMode === 'url') {
        await handleScoutTarget(
          {
            companyName: parsed.companyName,
            websiteUrl: parsed.websiteUrl,
            githubRepo: parsed.githubRepo,
            stage: mandate.stageFocus,
            geography: mandate.geographyFocus,
          },
          true
        );
        return;
      }

      // Natural-language thesis query: extract signal keywords, enrich mandate & run Discovery Radar
      const extracted = parsed.extractedKeywords;
      const mergedKeywords = Array.from(
        new Set([...extracted, ...mandate.positiveKeywords])
      ).slice(0, 22);

      const queryMandate: SourcingMandate = {
        ...mandate,
        thesisStatement: `${parsed.raw} — ${mandate.thesisStatement}`.slice(0, 420),
        positiveKeywords: mergedKeywords.length > 0 ? mergedKeywords : mandate.positiveKeywords,
      };

      updateActiveWorkspace((ws) => ({ ...ws, mandate: queryMandate }));
      markWorked();
      updateChecklist({ configuredMandate: true, scoutedOrScanned: true });
      await executeDiscoveryScan({ mandateOverride: queryMandate, silent: true });
      setActiveView('radar');
      showToast(
        `Thesis query applied (${extracted.length} vector${extracted.length === 1 ? '' : 's'}) — Radar re-ranked`
      );
    },
    [
      mandate,
      handleScoutTarget,
      updateActiveWorkspace,
      markWorked,
      updateChecklist,
      executeDiscoveryScan,
      showToast,
    ]
  );

  const handleImportCsvCandidates = useCallback(
    async (rows: StartupCandidateInput[]) => {
      if (!rows.length) return;
      const merged = [...rows, ...candidates];
      updateActiveWorkspace((ws) => ({ ...ws, candidates: merged }));
      markWorked();
      updateChecklist({ scoutedOrScanned: true });
      await executeDiscoveryScan({ candidatesOverride: merged });
      setActiveView('radar');
    },
    [candidates, updateActiveWorkspace, markWorked, updateChecklist, executeDiscoveryScan]
  );

  const handleRemoveCandidate = useCallback(
    (id: string) => {
      const next = candidates.filter((c) => c.id !== id);
      const safeNext = next.length > 0 ? next : STARTER_CANDIDATES;
      updateActiveWorkspace((ws) => ({ ...ws, candidates: safeNext }));
      void executeDiscoveryScan({ candidatesOverride: safeNext, silent: true });
    },
    [candidates, updateActiveWorkspace, executeDiscoveryScan]
  );

  const handleResetCandidates = useCallback(() => {
    const seed = STARTER_CANDIDATES.map((c) => ({ ...c }));
    updateActiveWorkspace((ws) => ({ ...ws, candidates: seed }));
    void executeDiscoveryScan({ candidatesOverride: seed });
  }, [updateActiveWorkspace, executeDiscoveryScan]);

  const handleUpdatePipelineStatus = useCallback(
    (dossierId: string, status: PipelineStatus) => {
      const next = { ...pipelineStatuses, [dossierId]: status };
      updateActiveWorkspace((ws) => ({ ...ws, pipelineStatuses: next }));
      markWorked();
      updateChecklist({ movedDeal: true });
      setRunResult((prev) =>
        prev
          ? {
              ...prev,
              rankedDossiers: prev.rankedDossiers.map((d) =>
                d.id === dossierId ? { ...d, pipelineStatus: status } : d
              ),
            }
          : prev
      );
      showToast(`Pipeline status updated to ${status.replaceAll('_', ' ')}`);
    },
    [pipelineStatuses, updateActiveWorkspace, markWorked, updateChecklist, showToast]
  );

  const handleAssignOwner = useCallback(
    (dossierId: string, memberId: string) => {
      const nextOwners = { ...dealOwners };
      if (!memberId) {
        delete nextOwners[dossierId];
      } else {
        nextOwners[dossierId] = memberId;
      }
      updateActiveWorkspace((ws) => ({ ...ws, dealOwners: nextOwners }));
      if (memberId) {
        markWorked();
        updateChecklist({ assignedOwner: true });
        const member = teamRoster.find((m) => m.id === memberId);
        showToast(`Assigned owner: ${member ? member.name : 'Partner'}`);
      } else {
        showToast('Cleared deal owner');
      }
    },
    [dealOwners, updateActiveWorkspace, markWorked, updateChecklist, teamRoster, showToast]
  );

  const handleAddNote = useCallback(
    (
      dossierId: string,
      payload: { authorId: string; kind: OutreachNoteKind; text: string }
    ) => {
      const author =
        teamRoster.find((m) => m.id === payload.authorId) ??
        teamRoster[0] ?? {
          id: 'tm-default',
          name: mandate.partnerName,
          initials: 'VC',
          role: 'General Partner',
          email: '',
        };
      const newNote: OutreachNote = {
        id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        authorId: author.id,
        authorName: author.name,
        authorInitials: author.initials,
        timestamp: new Date().toISOString(),
        kind: payload.kind,
        text: payload.text,
      };
      const existing = dealNotes[dossierId] ?? [];
      updateActiveWorkspace((ws) => ({
        ...ws,
        dealNotes: {
          ...ws.dealNotes,
          [dossierId]: [newNote, ...existing],
        },
      }));
      markWorked();
      showToast(`Logged ${payload.kind.replace('-', ' ')} note by ${author.initials}`);
    },
    [dealNotes, teamRoster, mandate.partnerName, updateActiveWorkspace, markWorked, showToast]
  );

  const handleDeleteNote = useCallback(
    (dossierId: string, noteId: string) => {
      const existing = dealNotes[dossierId] ?? [];
      updateActiveWorkspace((ws) => ({
        ...ws,
        dealNotes: {
          ...ws.dealNotes,
          [dossierId]: existing.filter((n) => n.id !== noteId),
        },
      }));
      showToast('Removed outreach note');
    },
    [dealNotes, updateActiveWorkspace, showToast]
  );

  const handleExportIcHandoff = useCallback(
    (dossier: RankedStartupDossier) => {
      const effectiveStatus = pipelineStatuses[dossier.id] ?? dossier.pipelineStatus;
      const ownerId = dealOwners[dossier.id];
      const partnerOwner = ownerId ? teamRoster.find((m) => m.id === ownerId) ?? null : null;
      const notes = dealNotes[dossier.id] ?? [];

      const packet = buildMeridianIcHandoffPacket({
        dossier,
        pipelineStatus: effectiveStatus,
        mandate,
        workspaceId: activeWorkspace.id,
        workspaceName: activeWorkspace.name,
        partnerOwner,
        notes,
        firmBranding,
      });

      const slug = dossier.candidate.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

      triggerFileDownload(
        `meridian-vc-ic-handoff-${slug || dossier.id}.json`,
        JSON.stringify(packet, null, 2),
        'application/json;charset=utf-8'
      );
      showToast(`Exported MeridianVC IC Handoff JSON for ${dossier.candidate.companyName}`);
    },
    [
      pipelineStatuses,
      dealOwners,
      teamRoster,
      dealNotes,
      mandate,
      activeWorkspace.id,
      activeWorkspace.name,
      firmBranding,
      showToast,
    ]
  );

  const handleDownloadDigest = useCallback(() => {
    if (!runResult) return;
    const slug = activeWorkspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `thesisradar-partner-digest-${slug}.html`,
      runResult.weeklyDigestHtml,
      'text/html;charset=utf-8'
    );
    showToast('Downloaded printable Weekly Partner Digest (HTML)');
  }, [runResult, activeWorkspace.name, showToast]);

  const handleExportCsv = useCallback(() => {
    if (!runResult) return;
    const slug = activeWorkspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `thesisradar-affinity-crm-${slug}.csv`,
      runResult.affinityCrmCsv,
      'text/csv;charset=utf-8'
    );
    showToast('Exported Affinity CRM CSV');
  }, [runResult, activeWorkspace.name, showToast]);

  const handleCopySlackAlert = useCallback(() => {
    if (!runResult) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(runResult.slackAlertMarkdown);
      showToast('Copied Slack sourcing alert to clipboard');
    }
  }, [runResult, showToast]);

  const handleUpdateWebhookConfig = useCallback(
    (cfg: WebhookConfig) => {
      updateActiveWorkspace((ws) => ({ ...ws, webhookConfig: cfg }));
    },
    [updateActiveWorkspace]
  );

  const handleDispatchWebhook = useCallback(
    async (dryRun: boolean) => {
      setIsDispatchingWebhook(true);
      try {
        const res = await fetch('/api/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: webhookConfig.url,
            format: webhookConfig.format,
            dryRun,
            config: webhookConfig,
            mandate,
            dossiers: runResult?.rankedDossiers ?? [],
            summary: runResult?.summary,
            runId: runResult?.runId,
          }),
        });
        const data = await res.json();
        const logEntry: WebhookDeliveryLog = data.deliveryLog ?? {
          id: `wh-${Date.now()}`,
          timestamp: new Date().toISOString(),
          url: webhookConfig.url,
          format: webhookConfig.format,
          dryRun,
          ok: Boolean(data.ok),
          httpStatus: data.httpStatus ?? res.status,
          message: data.message || (res.ok ? 'Dispatched' : 'Webhook error'),
        };
        const nextLogs = [logEntry, ...webhookLogs].slice(0, 30);
        updateActiveWorkspace((ws) => ({ ...ws, webhookLogs: nextLogs }));
        showToast(logEntry.message, logEntry.ok ? 'ok' : 'err');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Webhook request failed.', 'err');
      } finally {
        setIsDispatchingWebhook(false);
      }
    },
    [webhookConfig, mandate, runResult, webhookLogs, updateActiveWorkspace, showToast]
  );

  const handleUpdateTeamRoster = useCallback(
    (next: TeamMember[]) => {
      setTeamRoster(next);
      saveTeamRoster(next);
      updateChecklist({ configuredMandate: true });
      showToast(`Firm roster updated (${next.length} members)`);
    },
    [updateChecklist, showToast]
  );

  const handleUpdateDigestSchedule = useCallback(
    (next: WeeklyDigestSchedule) => {
      setDigestSchedule(next);
      saveDigestSchedule(next);
      updateChecklist({ configuredMandate: true });
    },
    [updateChecklist]
  );

  const handleUpdateFirmBranding = useCallback(
    (next: FirmBranding) => {
      setFirmBranding(next);
      saveFirmBranding(next);
      updateChecklist({ configuredMandate: true });
    },
    [updateChecklist]
  );

  const handleUpdateLlmConfig = useCallback((cfg: LlmConfig) => {
    setLlmConfig(cfg);
    saveSessionLlmConfig(cfg);
  }, []);

  const handleTestModel = useCallback(async (cfg: LlmConfig) => {
    try {
      const res = await fetch('/api/test-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llmConfig: cfg }),
      });
      const data = await res.json();
      return {
        ok: Boolean(data.ok),
        message: data.message || (res.ok ? 'Connection verified.' : 'Connection failed.'),
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error calling /api/test-model.',
      };
    }
  }, []);

  const handleExportWorkspace = useCallback(() => {
    const json = exportRadarWorkspace({
      workspaces,
      activeWorkspaceId: activeWorkspace.id,
      teamRoster,
      digestSchedule,
      firmBranding,
    });
    triggerFileDownload(
      'thesisradar-multifund-workspace.json',
      json,
      'application/json;charset=utf-8'
    );
    showToast('Exported Multi-Fund ThesisRadar workspace JSON');
  }, [workspaces, activeWorkspace.id, teamRoster, digestSchedule, firmBranding, showToast]);

  const handleImportWorkspace = useCallback(
    (rawJson: string) => {
      const res = importRadarWorkspace(rawJson);
      if (!res.ok) {
        showToast(res.message, 'err');
        return { ok: false, message: res.message };
      }

      if (res.workspaces && res.workspaces.length > 0) {
        const nextId = res.activeWorkspaceId ?? res.workspaces[0].id;
        setWorkspaces(res.workspaces);
        saveWorkspaces(res.workspaces);
        setActiveWorkspaceId(nextId);
        saveActiveWorkspaceId(nextId);

        if (res.teamRoster) {
          setTeamRoster(res.teamRoster);
          saveTeamRoster(res.teamRoster);
        }
        if (res.digestSchedule) {
          setDigestSchedule(res.digestSchedule);
          saveDigestSchedule(res.digestSchedule);
        }
        if (res.firmBranding) {
          setFirmBranding(res.firmBranding);
          saveFirmBranding(res.firmBranding);
        }

        const activeWs =
          res.workspaces.find((w) => w.id === nextId) ?? res.workspaces[0];
        void executeDiscoveryScan({
          mandateOverride: activeWs.mandate,
          candidatesOverride: activeWs.candidates,
          statusesOverride: activeWs.pipelineStatuses,
        });
        showToast(res.message);
        return { ok: true, message: res.message };
      }

      // v1 single-workspace fallback import into active workspace
      const nextMandate = res.mandate ?? mandate;
      const nextCandidates = res.candidates ?? candidates;
      const nextStatuses = res.pipelineStatuses ?? pipelineStatuses;
      const nextWebhook = res.webhookConfig ?? webhookConfig;

      updateActiveWorkspace((ws) => ({
        ...ws,
        mandate: nextMandate,
        candidates: nextCandidates,
        pipelineStatuses: nextStatuses,
        webhookConfig: nextWebhook,
      }));

      void executeDiscoveryScan({
        mandateOverride: nextMandate,
        candidatesOverride: nextCandidates,
        statusesOverride: nextStatuses,
      });
      showToast(res.message);
      return { ok: true, message: res.message };
    },
    [
      mandate,
      candidates,
      pipelineStatuses,
      webhookConfig,
      updateActiveWorkspace,
      executeDiscoveryScan,
      showToast,
    ]
  );

  const handleResetDefaults = useCallback(() => {
    resetAllRadarData();
    const freshWorkspaces = createInitialWorkspaces();
    setWorkspaces(freshWorkspaces);
    setActiveWorkspaceId(freshWorkspaces[0].id);
    setTeamRoster(DEFAULT_TEAM_ROSTER);
    setDigestSchedule(DEFAULT_DIGEST_SCHEDULE);
    setFirmBranding(DEFAULT_FIRM_BRANDING);
    setChecklist(DEFAULT_CHECKLIST);
    setLlmConfig({ provider: 'local', apiKey: '', model: '' });
    setLastScoutResult(null);
    setSelectedDossierId(null);
    setActiveView('home');
    void executeDiscoveryScan({
      mandateOverride: freshWorkspaces[0].mandate,
      candidatesOverride: freshWorkspaces[0].candidates,
      statusesOverride: freshWorkspaces[0].pipelineStatuses,
      llmOverride: { provider: 'local', apiKey: '', model: '' },
      silent: true,
    });
    showToast('All workspaces & firm settings reset to factory defaults');
  }, [executeDiscoveryScan, showToast]);

  const handleResetOnboarding = useCallback(() => {
    saveHasWorked(false);
    setChecklist(DEFAULT_CHECKLIST);
    saveChecklistProgress(DEFAULT_CHECKLIST);
    setActiveView('home');
    showToast('Onboarding reset — How to Use & 3-Step Checklist active');
  }, [showToast]);

  const tier1Count = runResult?.summary.tier1Count ?? 0;
  const hypeCount = runResult?.summary.hypeTrapsCaught ?? 0;

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Compact Floating Top Command Pill Dock (NO Left Sidebar) */}
      <header className="md:sticky md:top-0 lg:static z-30 px-3 sm:px-5 lg:px-8 bg-[#E4EAE7] border-b border-[#14171A]">
        <div className="max-w-[1440px] mx-auto">
          {/* Row 1: Floating Command Pill Dock */}
          <div className="py-3 flex items-center justify-between gap-4">
            {/* Brand Identity (White-Label Synced) */}
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="flex items-center gap-2.5 shrink-0 group text-left lg:hidden"
            >
              <div className="h-7 w-7 bg-[#14171A] flex items-center justify-center">
                <span className="block h-2.5 w-2.5 bg-[#D93A0F]" />
              </div>
              <div className="leading-none">
                <div className="font-display text-[15px] font-semibold tracking-tight text-[#14171A] group-hover:text-[#D93A0F] transition flex items-center gap-1.5">
                  <span>ThesisRadar</span>
                </div>
                <div className="text-[10px] font-mono text-[#626A66] mt-0.5 hidden sm:block max-w-[150px] truncate">
                  {firmBranding.firmDisplayName.toUpperCase()}
                </div>
              </div>
            </button>

            {/* Desktop 4-Group Institutional Navigation (Section 17) */}
            <nav
              aria-label="Primary navigation groups"
              className="hidden md:flex lg:hidden items-stretch gap-6 self-stretch"
            >
              {NAV_GROUPS.map((group) => {
                const activeGroupId = getNavGroupForView(activeView);
                const isGroupActive = activeGroupId === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-current={isGroupActive ? 'page' : undefined}
                    onClick={() => {
                      if (!isGroupActive) {
                        setActiveView(group.defaultView);
                      }
                    }}
                    className={`text-[13px] font-medium transition whitespace-nowrap border-b-2 -mb-3 pb-3 pt-1 ${
                      isGroupActive
                        ? 'border-[#D93A0F] text-[#14171A]'
                        : 'border-transparent text-[#626A66] hover:text-[#14171A]'
                    }`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls: Cmd+K + Mobile Drawer Trigger */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 border border-[#14171A]/30 hover:border-[#14171A] text-xs text-[#3F4542] hover:text-[#14171A] transition"
                aria-label="Open command palette"
              >
                <Search className="h-3.5 w-3.5 text-[#D93A0F]" />
                <span className="hidden sm:inline">Quick Jump</span>
                <kbd className="font-mono text-[10px] text-[#626A66]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded-xl bg-[#DFE6E2] border border-[#B3C6BC] text-[#14171A]"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Row 2: Contextual Group Sub-Nav + Workspace Switcher */}
          <div className="border-t border-[#BECEC6] py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {/* Contextual sub-tabs for active Section 17 group */}
              <div className="hidden md:flex lg:hidden items-center gap-1">
                {(NAV_GROUPS.find((g) => g.id === getNavGroupForView(activeView)) ?? NAV_GROUPS[0]).items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => setActiveView(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition whitespace-nowrap ${
                        isActive
                          ? 'border border-transparent bg-[#14171A] text-[#E4EAE7] font-semibold'
                          : 'border border-transparent text-[#3F4542] hover:text-[#14171A] hover:bg-[#D7E1DC]'
                      }`}
                    >
                      <Icon className={`h-3 w-3 ${isActive ? 'text-[#E4EAE7]' : 'text-[#626A66]'}`} />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-[#A5B9AF] hidden lg:inline">|</span>

              {/* Crisp Multi-Fund Workspace Switcher Dropdown */}
              <div ref={wsDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setWsDropdownOpen((o) => !o)}
                  aria-expanded={wsDropdownOpen}
                  aria-haspopup="listbox"
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#D7E1DC] border border-[#A5B9AF] text-xs font-semibold text-[#14171A] transition"
                >
                  <span className="h-2 w-2 rounded-full bg-[#17694A] shrink-0" />
                  <span className="truncate max-w-[200px] sm:max-w-[260px]">
                    {activeWorkspace.name}
                  </span>
                  <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#ECF1EE] border border-[#BECEC6] font-mono text-[9.5px] text-[#8A5A12]">
                    {activeWorkspace.badge}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#8A5A12] transition-transform ${
                      wsDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {wsDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="Switch fund workspace"
                    className="absolute left-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-[#FBFAF6] border border-[#A5B9AF] border-[#14171A] overflow-hidden z-50"
                  >
                    <div className="px-3.5 py-2.5 border-b border-[#D7E1DC] flex items-center justify-between bg-[#ECF1EE]">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#626A66] inline-flex items-center gap-1.5">
                        <Building2 className="h-3 w-3 text-[#D93A0F]" />
                        Fund &amp; Thesis Workspaces ({workspaces.length})
                      </span>
                      <span className="text-[10px] font-mono text-[#8A5A12]">
                        {firmBranding.accentBadge}
                      </span>
                    </div>

                    <div className="p-1.5 max-h-64 overflow-y-auto space-y-1">
                      {workspaces.map((ws) => {
                        const isActive = ws.id === activeWorkspace.id;
                        return (
                          <div
                            key={ws.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl transition ${
                              isActive
                                ? 'bg-[#D7E1DC] border border-[#D93A0F]/45'
                                : 'border border-transparent hover:bg-[#D7E1DC]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => void handleSwitchWorkspace(ws.id)}
                              className="flex-1 min-w-0 text-left flex items-start gap-2"
                            >
                              <span className="mt-0.5 shrink-0">
                                {isActive ? (
                                  <Check className="h-3.5 w-3.5 text-[#17694A]" />
                                ) : (
                                  <span className="block h-3.5 w-3.5 rounded-full border border-[#A5B9AF]" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#14171A] truncate">
                                  {ws.name}
                                </div>
                                <div className="text-[10px] font-mono text-[#626A66] truncate">
                                  {ws.badge} · {ws.candidates.length} startups ·{' '}
                                  {ws.mandate.targetCheckRange}
                                </div>
                              </div>
                            </button>
                            {workspaces.length > 1 && !isActive && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteWorkspace(ws.id)}
                                title={`Delete ${ws.name}`}
                                className="p-1 rounded-lg text-[#626A66] hover:text-[#B3122A] hover:bg-[#FBFAF6] shrink-0"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-2 border-t border-[#D7E1DC] bg-[#ECF1EE]">
                      <button
                        type="button"
                        onClick={openNewWorkspaceCreator}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#D93A0F]/15 hover:bg-[#D93A0F] border border-[#D93A0F]/40 text-[#D93A0F] hover:text-[#E4EAE7] font-semibold text-xs transition"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        + New Thesis Workspace
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <span className="text-[#A5B9AF] hidden md:inline">|</span>
              <span className="text-[#3F4542] truncate max-w-[220px] lg:max-w-[320px] hidden md:inline">
                {mandate.mandateTitle}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {isScanning && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#17694A]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  SCANNING
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveView('radar')}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#D93A0F] hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                Tier-1 Gems: <strong>{tier1Count}</strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('radar')}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#B3122A] hover:underline"
              >
                <ShieldAlert className="h-3 w-3" />
                Hype Filtered: <strong>{hypeCount}</strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-[11px] font-medium text-[#14171A] transition"
              >
                <SlidersHorizontal className="h-3 w-3 text-[#8A5A12]" />
                Settings &amp; Team
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <div className="flex-1 w-full lg:flex lg:items-start">
        <aside
          aria-label="Workspace navigation"
          className="hidden lg:flex flex-col sticky top-0 self-start h-screen w-[244px] shrink-0 overflow-y-auto bg-[#14171A] text-[#E6E9F2]"
        >
          <button
            type="button"
            onClick={() => setActiveView('guide')}
            className="flex items-center gap-3 px-5 py-5 text-left"
          >
            <span className="h-7 w-7 bg-[#F2F4F8] flex items-center justify-center"><span className="block h-2.5 w-2.5 bg-[#D93A0F]" /></span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold tracking-tight text-white">ThesisRadar</span>
              <span className="block truncate text-[12px] text-[#9AA7A0]">{firmBranding.firmDisplayName}</span>
            </span>
          </button>
          <nav className="flex-1 px-3 pb-4">
            {NAV_GROUPS.map((group) => {
              const groupOn = getNavGroupForView(activeView) === group.id;
              return (
                <div key={group.id} className="mt-5 first:mt-1">
                  <p className={`px-2 pb-1.5 text-[13px] font-semibold ${groupOn ? 'text-white' : 'text-[#9AA7A0]'}`}>{group.label}</p>
                  <ul>
                    {group.items.map((item) => {
                      const on = activeView === item.id && true;
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            aria-current={on ? 'page' : undefined}
                            onClick={() => setActiveView(item.id)}
                            className={`group flex w-full items-center gap-2.5 px-2 py-1.5 text-left text-[13px] transition-colors ${on ? 'bg-white/12 text-white' : 'text-[#C3CAE0] hover:bg-white/6 hover:text-white'}`}
                          >
                            <Icon className={`h-4 w-4 shrink-0 ${on ? 'text-white' : 'text-[#9AA7A0]'}`} />
                            <span className="truncate">{item.label}</span>
                            
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>
          <div className="px-3 pb-5">
            <button
              type="button"
              aria-current={activeView === 'guide' ? 'page' : undefined}
              onClick={() => setActiveView('guide')}
              className={`w-full px-2 py-2 text-left text-[13px] border-t border-white/15 transition-colors ${activeView === 'guide' ? 'text-white' : 'text-[#C3CAE0] hover:text-white'}`}
            >
              How to use
            </button>
          </div>
        </aside>
      <main className="flex-1 min-w-0 w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-10 pt-5 pb-24">
        {activeView === 'guide' && (
          <HowToUseView
            workspace={activeWorkspace}
            workspacesCount={workspaces.length}
            firmBranding={firmBranding}
            teamCount={teamRoster.length}
            digestSchedule={digestSchedule}
            checklist={checklist}
            llmConfig={llmConfig}
            candidateCount={candidates.length}
            tier1Count={tier1Count}
            isScanning={isScanning}
            isScouting={isScouting}
            onUniversalSmartSubmit={handleUniversalSmartSubmit}
            onRunFullScan={() => handleRunFullScanFromUser(false)}
            onOpenNewWorkspaceModal={openNewWorkspaceCreator}
            onNavigate={setActiveView}
            onOpenPalette={() => setPaletteOpen(true)}
          />
        )}

        {activeView === 'home' && (
          <HomeWorkspaceView
            orgTheses={orgTheses}
            referenceCase={referenceCaseSummary}
            isCloningRef={isCloningRef}
            onStartNewThesis={() => setActiveView('new-thesis')}
            onOpenThesis={(id) => void handleOpenThesis(id)}
            onCloneReference={() => void handleCloneReference()}
            onNavigateView={(v) => setActiveView(v as ActiveView)}
          />
        )}

        {activeView === 'new-thesis' && (
          <NewThesisWizardView
            onThesisGenerated={(doc) => {
              setActiveThesis(doc);
              void refreshOrgTheses();
              setActiveView('reader');
            }}
            onCancel={() => setActiveView('home')}
          />
        )}

        {activeView === 'library' && (
          <ResearchLibraryView
            orgTheses={orgTheses}
            referenceCase={referenceCaseSummary}
            isCloningRef={isCloningRef}
            onOpenThesis={(id) => void handleOpenThesis(id)}
            onCloneReference={() => void handleCloneReference()}
            onDeleteThesis={(id) => void handleDeleteThesis(id)}
            onCreateNew={() => setActiveView('new-thesis')}
          />
        )}

        {activeView === 'reader' && (
          loadingThesis ? (
            <div className="espresso-card rounded-2xl p-10 text-center text-xs text-[#3F4542]">
              <Loader2 className="h-5 w-5 animate-spin text-[#D93A0F] mx-auto mb-2" />
              Loading full 25-section thesis document...
            </div>
          ) : activeThesis ? (
            <ThesisReaderV3View
              thesis={activeThesis}
              onBack={() => setActiveView('library')}
              onThesisUpdated={(updated) => {
                setActiveThesis(updated);
                void refreshOrgTheses();
              }}
              onCloneReference={() => void handleCloneReference()}
              isCloningRef={isCloningRef}
            />
          ) : (
            <ResearchLibraryView
              orgTheses={orgTheses}
              referenceCase={referenceCaseSummary}
              isCloningRef={isCloningRef}
              onOpenThesis={(id) => void handleOpenThesis(id)}
              onCloneReference={() => void handleCloneReference()}
              onDeleteThesis={(id) => void handleDeleteThesis(id)}
              onCreateNew={() => setActiveView('new-thesis')}
            />
          )
        )}

        {activeView === 'research-workspace' && <LiveResearchWorkspaceView />}

        {activeView === 'sauce' && (
          <SauceDeskView
            theses={orgTheses}
            onOpenThesis={(id) => void handleOpenThesis(id)}
            onThesesChanged={() => void refreshOrgTheses()}
          />
        )}

        {activeView === 'tracker' && (
          <ThesisTrackerView
            theses={orgTheses}
            onOpenThesis={(id) => void handleOpenThesis(id)}
          />
        )}

        {activeView === 'company-profiles' && <CompanyProfilesV4View />}

        {activeView === 'fund-dna' && <FundDnaStudioView />}

        {activeView === 'providers' && <ProviderCenterV4View />}

        {activeView === 'rubrics' && <RubricStudioView />}

        {activeView === 'backtest' && <BacktestLabView />}

        {activeView === 'sources' && <SourceConnectionCenterView />}

        {activeView === 'radar' && (
          <DiscoveryRadarView
            runResult={runResult}
            mandate={mandate}
            workspaceName={activeWorkspace.name}
            pipelineStatuses={pipelineStatuses}
            dealOwners={dealOwners}
            dealNotes={dealNotes}
            teamRoster={teamRoster}
            selectedDossierId={selectedDossierId}
            isScanning={isScanning}
            onRunScan={handleRunFullScanFromUser}
            onSelectDossier={(d) => setSelectedDossierId(d.id)}
            onDownloadDigest={handleDownloadDigest}
            onExportCsv={handleExportCsv}
            onCopySlackAlert={handleCopySlackAlert}
          />
        )}

        {activeView === 'studio' && (
          <AscensionSourcingStudio
            mandate={mandate}
            dossiers={runResult?.rankedDossiers ?? []}
            candidates={candidates}
            uxLayer={uxLayer}
            onAddCandidatesToWorkspace={(rows) => void handleImportCsvCandidates(rows)}
            onSelectDossier={(d) => setSelectedDossierId(d.id)}
            onShowToast={showToast}
          />
        )}

        {activeView === 'scout' && (
          <LiveScoutView
            candidates={candidates}
            isScouting={isScouting}
            isScanning={isScanning}
            lastScoutResult={lastScoutResult}
            onScoutTarget={(payload) => handleScoutTarget(payload, false)}
            onImportCsvCandidates={handleImportCsvCandidates}
            onRemoveCandidate={handleRemoveCandidate}
            onResetCandidates={handleResetCandidates}
            onOpenDossier={(d) => {
              setSelectedDossierId(d.id);
            }}
            onGoToRadar={() => setActiveView('radar')}
          />
        )}

        {activeView === 'pipeline' && (
          <PipelineCrmView
            dossiers={runResult?.rankedDossiers ?? []}
            pipelineStatuses={pipelineStatuses}
            dealOwners={dealOwners}
            dealNotes={dealNotes}
            teamRoster={teamRoster}
            onUpdateStatus={handleUpdatePipelineStatus}
            onAssignOwner={handleAssignOwner}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onExportIcHandoff={handleExportIcHandoff}
            onSelectDossier={(d) => setSelectedDossierId(d.id)}
            onExportCsv={handleExportCsv}
          />
        )}

        {activeView === 'integrations' && (
          <IntegrationsView
            webhookConfig={webhookConfig}
            webhookLogs={webhookLogs}
            runResult={runResult}
            onChangeConfig={handleUpdateWebhookConfig}
            onDispatch={handleDispatchWebhook}
            onClearLogs={() => {
              updateActiveWorkspace((ws) => ({ ...ws, webhookLogs: [] }));
            }}
            isDispatching={isDispatchingWebhook}
          />
        )}

        {activeView === 'evals' && <ResearchEvalsView evalReport={evalReport} />}

        {activeView === 'architecture' && <ArchitectureView />}

        {activeView === 'settings' && (
          <SettingsView
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            mandate={mandate}
            teamRoster={teamRoster}
            digestSchedule={digestSchedule}
            firmBranding={firmBranding}
            llmConfig={llmConfig}
            tier1Count={tier1Count}
            hypeCount={hypeCount}
            onSwitchWorkspace={(id) => void handleSwitchWorkspace(id)}
            onOpenNewWorkspaceModal={openNewWorkspaceCreator}
            onDeleteWorkspace={(id) => void handleDeleteWorkspace(id)}
            onUpdateWorkspaceMeta={handleUpdateWorkspaceMeta}
            onUpdateMandate={handleUpdateMandate}
            onApplyTemplateAndScan={handleApplyMandateAndScan}
            onUpdateTeamRoster={handleUpdateTeamRoster}
            onUpdateDigestSchedule={handleUpdateDigestSchedule}
            onUpdateFirmBranding={handleUpdateFirmBranding}
            onUpdateLlmConfig={handleUpdateLlmConfig}
            onTestModel={handleTestModel}
            onExportWorkspace={handleExportWorkspace}
            onImportWorkspace={handleImportWorkspace}
            onResetDefaults={handleResetDefaults}
            onResetOnboarding={handleResetOnboarding}
          />
        )}
      </main>
      </div>

      {/* "+ New Thesis Workspace" Modal */}
      {newWsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setNewWsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Create New Thesis Workspace"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#FBFAF6] border border-[#A5B9AF] shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#BECEC6] flex items-center justify-between bg-[#ECF1EE]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-[#D93A0F]/15 border border-[#D93A0F]/40 flex items-center justify-center text-[#D93A0F]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#14171A]">
                    Create New Thesis Workspace
                  </h3>
                  <p className="text-[11px] text-[#626A66]">
                    Isolated startup universe, pipeline CRM, deal owners &amp; notes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewWsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#DFE6E2] text-[#3F4542] hover:text-[#14171A]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateWorkspace(e)} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Starting Thesis Template
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MANDATE_TEMPLATES.map((tpl) => {
                    const selected = newWsTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setNewWsTemplateId(tpl.id);
                          setNewWsFundName(tpl.mandate.fundName);
                          setNewWsStage(tpl.mandate.stageFocus);
                          setNewWsGeo(tpl.mandate.geographyFocus);
                          setNewWsCheck(tpl.mandate.targetCheckRange);
                          setNewWsThesis(tpl.mandate.thesisStatement);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          selected
                            ? 'bg-[#D7E1DC] border-[#D93A0F] text-[#14171A]'
                            : 'bg-[#F6F4EE] border-[#BECEC6] text-[#3F4542] hover:border-[#A5B9AF]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{tpl.label}</div>
                        <div className="text-[9.5px] font-mono text-[#8A5A12] mt-1">{tpl.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Workspace Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="e.g. Early-Stage Consumer Workspace"
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Fund Entity Name
                  </label>
                  <input
                    type="text"
                    value={newWsFundName}
                    onChange={(e) => setNewWsFundName(e.target.value)}
                    placeholder="e.g. Institutional Fund I"
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Stage Focus
                  </label>
                  <select
                    value={newWsStage}
                    onChange={(e) => setNewWsStage(e.target.value as SourcingStage)}
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  >
                    <option value="Pre-Seed">Pre-Seed</option>
                    <option value="Seed">Seed</option>
                    <option value="Series A">Series A</option>
                    <option value="Series B">Series B</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Geography
                  </label>
                  <input
                    type="text"
                    value={newWsGeo}
                    onChange={(e) => setNewWsGeo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                    Target Check
                  </label>
                  <input
                    type="text"
                    value={newWsCheck}
                    onChange={(e) => setNewWsCheck(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs font-mono text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                  Core Thesis Statement
                </label>
                <textarea
                  rows={2}
                  value={newWsThesis}
                  onChange={(e) => setNewWsThesis(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] leading-relaxed focus:outline-none focus:border-[#D93A0F]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#BECEC6]">
                <button
                  type="button"
                  onClick={() => setNewWsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] text-xs text-[#3F4542]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Launch Fund Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-black/75 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] h-full bg-[#0F1512] border-r border-[#C6D4CD] p-4 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#BECEC6]">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-xl bg-[#D93A0F] flex items-center justify-center">
                    <Radar className="h-[18px] w-[18px] text-[#E4EAE7]" />
                  </div>
                  <span className="font-display font-bold text-[#14171A]">ThesisRadar</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg bg-[#DFE6E2] text-[#3F4542]"
                  aria-label="Close mobile menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-4 overflow-y-auto max-h-[75vh] pr-1">
                {NAV_GROUPS.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <div className="px-3 text-[10px] font-mono uppercase tracking-wider text-[#626A66]">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveView(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                            active
                              ? 'bg-[#D93A0F] text-[#E4EAE7] font-semibold'
                              : 'text-[#3F4542] hover:bg-[#DFE6E2] hover:text-[#14171A]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#BECEC6] text-xs text-[#626A66] space-y-1">
              <div className="font-semibold text-[#14171A]">{activeWorkspace.name}</div>
              <div>
                {mandate.stageFocus} · {mandate.geographyFocus}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Dossier Slide-Over Drawer */}
      <DossierSlideOver
        dossier={selectedDossier}
        pipelineStatus={
          selectedDossier
            ? pipelineStatuses[selectedDossier.id] ?? selectedDossier.pipelineStatus
            : 'DISCOVERED'
        }
        ownerId={selectedDossier ? dealOwners[selectedDossier.id] : undefined}
        notes={selectedDossier ? dealNotes[selectedDossier.id] ?? [] : []}
        teamRoster={teamRoster}
        runResult={runResult}
        onClose={() => setSelectedDossierId(null)}
        onUpdateStatus={handleUpdatePipelineStatus}
        onAssignOwner={handleAssignOwner}
        onAddNote={handleAddNote}
        onDeleteNote={handleDeleteNote}
        onExportIcHandoff={handleExportIcHandoff}
      />

      {/* Global Cmd+K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.id}
        dossiers={runResult?.rankedDossiers ?? []}
        onSwitchWorkspace={(id) => void handleSwitchWorkspace(id)}
        onOpenNewWorkspaceModal={openNewWorkspaceCreator}
        onNavigate={setActiveView}
        onSelectDossier={(d) => setSelectedDossierId(d.id)}
        onRunScan={() => void handleRunFullScanFromUser(false)}
        onApplyMandate={(m) => void handleApplyMandateAndScan(m)}
        onDownloadDigest={handleDownloadDigest}
        onExportCsv={handleExportCsv}
      />

      {/* Project Ascension — Persistent Autonomous Platform Dock */}
      <AscensionPlatformDock
        appName="ThesisRadar"
        theme={ESPRESSO_COPPER_THEME}
        activeEntityId={selectedDossier?.id}
        activeEntityName={selectedDossier?.candidate.companyName ?? activeWorkspace.name}
        activeView={activeView}
        contextSummary={`Workspace "${activeWorkspace.name}" · Mandate: ${mandate.mandateTitle} (${mandate.stageFocus}, ${mandate.geographyFocus}) · ${candidates.length} tracked startups · ${tier1Count} Tier-1 gems · ${hypeCount} hype traps filtered.`}
        uxLayer={uxLayer}
        onUxLayerChange={setUxLayer}
      />

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium backdrop-blur-md ${
            toast.tone === 'ok'
              ? 'bg-[#FBFAF6]/95 border-[#17694A]/50 text-[#14171A]'
              : 'bg-[#F6E4E4]/95 border-[#B3122A]/60 text-[#14171A]'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full mr-2 ${
              toast.tone === 'ok' ? 'bg-[#17694A]' : 'bg-[#B3122A]'
            }`}
          />
          {toast.text}
        </div>
      )}
    </div>
  );
}
