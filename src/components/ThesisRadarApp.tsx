'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  BookOpen,
  Scale,
  Webhook,
  FlaskConical,
  Cpu,
  SlidersHorizontal,
  Search,
  Menu,
  X,
  Loader2,
  ChevronDown,
  ChevronRight,
  Check,
  Plus,
  Building2,
  Trash2,
  Home,
  Library,
  ListChecks,
  Compass,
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
import { ResearchLibraryView, type LibraryMode } from './ResearchLibraryView';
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

const ARCHIVAL_COBALT_THEME: PlatformTheme = {
  mode: 'light',
  accentBg: 'bg-[#1D4ED8]',
  accentText: 'text-white',
  accentBorder: 'border-[#1D4ED8]',
  panelBg: 'bg-white/95',
  cardBg: 'bg-[#F8FAFC]',
  borderColor: 'border-[#E2E8F0]',
  primaryText: 'text-[#0F172A]',
  mutedText: 'text-[#334155]',
};

type PrimaryNavId = 'research' | 'library' | 'startups' | 'fund-dna';

interface WorkflowBreadcrumbStep {
  id: 'mandate' | 'research' | 'startups' | 'diligence' | 'ic';
  num: string;
  label: string;
}

const WORKFLOW_STEPS: WorkflowBreadcrumbStep[] = [
  { id: 'mandate', num: '01', label: 'Fund DNA' },
  { id: 'research', num: '02', label: 'Research' },
  { id: 'startups', num: '03', label: 'Startups' },
  { id: 'diligence', num: '04', label: 'Reader' },
  { id: 'ic', num: '05', label: 'Compare' },
];

function getActiveWorkflowStepId(
  view: ActiveView,
  libraryMode: LibraryMode
): WorkflowBreadcrumbStep['id'] | null {
  if (view === 'fund-dna' || view === 'rubrics' || view === 'backtest') return 'mandate';
  if (view === 'home' || view === 'new-thesis' || view === 'research-workspace') return 'research';
  if (view === 'company-profiles' || view === 'radar' || view === 'scout' || view === 'pipeline') {
    return 'startups';
  }
  if (view === 'reader' || view === 'tracker') return 'diligence';
  if (view === 'library') return libraryMode === 'compare' ? 'ic' : 'diligence';
  return null;
}

function getCompactWorkspaceLabel(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed === 'Primary Investment Workspace') {
    return 'Workspace';
  }
  return trimmed;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const MORE_MENU_ITEMS: Array<{
  id: ActiveView;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'sauce', label: 'Sauce Desk', description: 'Fund-framed industry thesis desk', icon: Compass },
  { id: 'research-workspace', label: 'Live Research', description: 'Dynamic plans, runs & evidence graph', icon: Activity },
  { id: 'tracker', label: 'Thesis Tracker', description: 'Falsification gates & catalyst monitor', icon: ListChecks },
  { id: 'providers', label: 'Providers & Sources', description: 'AI, search & VC provider readiness', icon: ServerCog },
  { id: 'sources', label: 'Source Probe', description: 'Live adapters vs private registries', icon: Plug },
  { id: 'integrations', label: 'Webhooks & CRM', description: 'Slack, Affinity & Airtable alerts', icon: Webhook },
  { id: 'evals', label: 'AI Trust & Evals', description: 'Ablations & hype-filter audit suite', icon: FlaskConical },
  { id: 'architecture', label: 'Architecture', description: '7-node pipeline schematic', icon: Cpu },
  { id: 'settings', label: 'Settings & Team', description: 'Mandate, team roster & BYOK AI', icon: SlidersHorizontal },
  { id: 'guide', label: 'How to Use', description: 'Launch checklist & workflow guide', icon: BookOpen },
];

function getPrimaryNavGroup(view: ActiveView): PrimaryNavId | 'more' {
  if (view === 'home' || view === 'new-thesis') return 'research';
  if (view === 'library' || view === 'reader' || view === 'research-workspace' || view === 'tracker') return 'library';
  if (view === 'company-profiles' || view === 'radar' || view === 'scout' || view === 'pipeline') return 'startups';
  if (view === 'fund-dna' || view === 'rubrics' || view === 'backtest' || view === 'studio') return 'fund-dna';
  return 'more';
}

function RadarApertureEmblem() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0.5" y="0.5" width="27" height="27" rx="7.5" fill="#1D4ED8" stroke="#1E40AF" />
      <circle cx="14" cy="14" r="8.25" stroke="white" strokeOpacity="0.32" strokeWidth="1.25" />
      <circle cx="14" cy="14" r="4.5" stroke="white" strokeOpacity="0.72" strokeWidth="1.25" />
      <path d="M14 14L19.6 8.4" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="14" cy="14" r="1.8" fill="white" />
    </svg>
  );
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
  // Default landing view is Flagship Research Command Home
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [libraryMode, setLibraryMode] = useState<LibraryMode>('saved');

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

  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const handleOpenThesis = useCallback(async (id: string) => {
    setLoadingThesis(true);
    try {
      const res = await fetch(`/api/theses/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not open thesis.', 'err');
        return;
      }
      if (data.thesis) {
        setActiveThesis(data.thesis as ThesisDocument);
        setActiveView('reader');
      }
    } catch {
      showToast('Network error loading thesis.', 'err');
    } finally {
      setLoadingThesis(false);
    }
  }, [showToast]);

  const handleCloneReference = useCallback(async () => {
    setIsCloningRef(true);
    try {
      const res = await fetch('/api/theses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clone_reference' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not clone reference thesis.', 'err');
        return;
      }
      if (data.thesis) {
        await refreshOrgTheses();
        setActiveThesis(data.thesis as ThesisDocument);
        setActiveView('reader');
        showToast('Cloned editable Toys reference thesis into workspace.', 'ok');
      }
    } catch {
      showToast('Network error cloning reference thesis.', 'err');
    } finally {
      setIsCloningRef(false);
    }
  }, [refreshOrgTheses, showToast]);

  const handleDeleteThesis = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/theses/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          showToast(data.error || 'Could not delete thesis.', 'err');
          return;
        }
        await refreshOrgTheses();
        if (activeThesis?.id === id) {
          setActiveThesis(null);
          setActiveView('library');
        }
        showToast('Thesis deleted from workspace.', 'ok');
      } catch {
        showToast('Network error deleting thesis.', 'err');
      }
    },
    [activeThesis?.id, refreshOrgTheses, showToast]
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
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);

  // New Workspace Modal form state
  const [newWsName, setNewWsName] = useState('');
  const [newWsTemplateId, setNewWsTemplateId] = useState<string>(MANDATE_TEMPLATES[2].id);
  const [newWsFundName, setNewWsFundName] = useState('');
  const [newWsStage, setNewWsStage] = useState<SourcingStage>('Seed');
  const [newWsGeo, setNewWsGeo] = useState('US & India');
  const [newWsCheck, setNewWsCheck] = useState('$1.5M – $4.0M');
  const [newWsThesis, setNewWsThesis] = useState('');

  const wsDropdownRef = useRef<HTMLDivElement>(null);
  const moreDropdownRef = useRef<HTMLDivElement>(null);
  const viewContainerRef = useRef<HTMLDivElement>(null);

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

  // Close workspace & more dropdowns on outside click or Escape
  useEffect(() => {
    if (!wsDropdownOpen && !moreMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (wsDropdownRef.current && !wsDropdownRef.current.contains(e.target as Node)) {
        setWsDropdownOpen(false);
      }
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWsDropdownOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [wsDropdownOpen, moreMenuOpen]);

  const handleOpenCompare = useCallback(() => {
    setLibraryMode('compare');
    setActiveView('library');
    setMoreMenuOpen(false);
  }, []);

  const handleThesisCreatedFromStream = useCallback(
    (doc: ThesisDocument) => {
      setActiveThesis(doc);
      const summary: ThesisSummaryCard = {
        id: doc.id,
        slug: doc.slug,
        title: doc.title,
        subtitle: doc.subtitle,
        preparedDate: doc.preparedDate,
        version: doc.version,
        provenance: doc.provenance,
        provenanceDisclaimer: doc.provenanceDisclaimer,
        isReferenceCase: doc.isReferenceCase,
        readOnlyReference: doc.readOnlyReference,
        industry: doc.industry,
        geography: doc.geography,
        researchMode: doc.researchMode,
        investabilityVerdict: doc.investabilityVerdict,
        convictionLevel: doc.executiveSummary.convictionLevel,
        companiesCount: doc.companies.length,
        somBaseRevenue: doc.marketSizing.scenarios[1]?.somBrandNetRevenue ?? 0,
        expectedMoic: doc.ventureReturns.expectedMoic,
        currencySymbol: doc.rubric.fundParameters.currencySymbol,
        unitLabel: doc.rubric.fundParameters.unitLabel,
        mandateFitScore: doc.v5MandateAlignment?.overallFitScore,
        mandateAlignmentVerdict: doc.v5MandateAlignment?.alignmentVerdict,
        updatedAt: doc.updatedAt,
      };
      setOrgTheses((prev) => [summary, ...prev.filter((x) => x.id !== doc.id)]);
      void refreshOrgTheses();
      setActiveView('reader');
      showToast(`Thesis ready — opened "${doc.title}"`);
    },
    [refreshOrgTheses, showToast]
  );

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = prefersReducedMotion();
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    if (!reduced && viewContainerRef.current) {
      gsap.fromTo(
        viewContainerRef.current,
        { opacity: 0.92, y: 4 },
        {
          opacity: 1,
          y: 0,
          duration: 0.2,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }
  }, [activeView, activeThesis?.id]);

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
  const primaryGroup = getPrimaryNavGroup(activeView);
  const activeWorkflowStepId = getActiveWorkflowStepId(activeView, libraryMode);
  const compactWorkspaceLabel = getCompactWorkspaceLabel(activeWorkspace.name);

  const handleWorkflowStepClick = useCallback(
    (stepId: WorkflowBreadcrumbStep['id']) => {
      if (stepId === 'mandate') {
        setActiveView('fund-dna');
      } else if (stepId === 'research') {
        setActiveView('home');
      } else if (stepId === 'startups') {
        setActiveView('company-profiles');
      } else if (stepId === 'diligence') {
        if (activeThesis) {
          setActiveView('reader');
        } else {
          const targetId = orgTheses[0]?.id ?? referenceCaseSummary.id;
          void handleOpenThesis(targetId);
        }
      } else if (stepId === 'ic') {
        handleOpenCompare();
      }
    },
    [activeThesis, orgTheses, referenceCaseSummary.id, handleOpenThesis, handleOpenCompare]
  );

  const subNavItems = useMemo<
    Array<{ id: string; label: string; active: boolean; onClick: () => void }>
  >(() => {
    if (primaryGroup === 'library') {
      return [
        {
          id: 'sub-saved',
          label: 'Saved Theses',
          active: activeView === 'library' && libraryMode === 'saved',
          onClick: () => {
            setLibraryMode('saved');
            setActiveView('library');
          },
        },
        {
          id: 'sub-compare',
          label: 'Compare',
          active: activeView === 'library' && libraryMode === 'compare',
          onClick: () => {
            setLibraryMode('compare');
            setActiveView('library');
          },
        },
        {
          id: 'sub-live',
          label: 'Live Research',
          active: activeView === 'research-workspace',
          onClick: () => setActiveView('research-workspace'),
        },
        {
          id: 'sub-tracker',
          label: 'Tracker',
          active: activeView === 'tracker',
          onClick: () => setActiveView('tracker'),
        },
      ];
    }
    if (primaryGroup === 'startups') {
      return [
        {
          id: 'sub-profiles',
          label: 'Company Profiles',
          active: activeView === 'company-profiles',
          onClick: () => setActiveView('company-profiles'),
        },
        {
          id: 'sub-radar',
          label: 'Discovery Radar',
          active: activeView === 'radar',
          onClick: () => setActiveView('radar'),
        },
        {
          id: 'sub-scout',
          label: 'Live Scout',
          active: activeView === 'scout',
          onClick: () => setActiveView('scout'),
        },
        {
          id: 'sub-pipeline',
          label: 'Pipeline CRM',
          active: activeView === 'pipeline',
          onClick: () => setActiveView('pipeline'),
        },
      ];
    }
    if (primaryGroup === 'fund-dna') {
      return [
        {
          id: 'sub-dna',
          label: 'Fund DNA (23-Param)',
          active: activeView === 'fund-dna',
          onClick: () => setActiveView('fund-dna'),
        },
        {
          id: 'sub-rubrics',
          label: 'Rubric Studio',
          active: activeView === 'rubrics',
          onClick: () => setActiveView('rubrics'),
        },
        {
          id: 'sub-backtest',
          label: 'Backtest Lab',
          active: activeView === 'backtest',
          onClick: () => setActiveView('backtest'),
        },
      ];
    }
    return [];
  }, [primaryGroup, activeView, libraryMode]);

  const showSecondaryStrip = subNavItems.length > 0 || activeView !== 'home';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111318] overflow-x-clip">
      {/* Single Calm 56px Sticky Institutional Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#FAF9F6]/90 backdrop-blur-xl border-b border-[#E7E5E0]/85">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Cobalt Radar Aperture Emblem + Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="flex items-center gap-2.5 shrink-0 group text-left min-h-[44px] sm:min-h-0"
          >
            <RadarApertureEmblem />
            <span className="font-display text-[15px] font-semibold tracking-tight text-[#0F172A] group-hover:text-[#1D4ED8] transition">
              ThesisRadar
            </span>
          </button>

          {/* Center: 4 Calm Primary Navigation Tabs + Structured More Menu */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            <button
              type="button"
              aria-current={primaryGroup === 'research' ? 'page' : undefined}
              onClick={() => setActiveView('home')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                primaryGroup === 'research'
                  ? 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] font-semibold'
                  : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              Research
            </button>

            <button
              type="button"
              aria-current={primaryGroup === 'library' ? 'page' : undefined}
              onClick={() => {
                setLibraryMode('saved');
                setActiveView('library');
              }}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                primaryGroup === 'library'
                  ? 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] font-semibold'
                  : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              Library
            </button>

            <button
              type="button"
              aria-current={primaryGroup === 'startups' ? 'page' : undefined}
              onClick={() => setActiveView('company-profiles')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                primaryGroup === 'startups'
                  ? 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] font-semibold'
                  : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              Startups
            </button>

            <button
              type="button"
              aria-current={primaryGroup === 'fund-dna' ? 'page' : undefined}
              onClick={() => setActiveView('fund-dna')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                primaryGroup === 'fund-dna'
                  ? 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] font-semibold'
                  : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              Fund DNA
            </button>

            {/* Structured More Popover */}
            <div ref={moreDropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                onClick={() => setMoreMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                  primaryGroup === 'more' || moreMenuOpen
                    ? 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] font-semibold'
                    : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                }`}
              >
                <span>More</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="Additional platform tools"
                  className="absolute left-1/2 -translate-x-1/2 mt-2 w-[480px] max-w-[92vw] rounded-xl bg-white border border-[#E2E8F0] shadow-lg p-2 grid grid-cols-2 gap-1 z-50 view-enter"
                >
                  {MORE_MENU_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveView(item.id);
                          setMoreMenuOpen(false);
                        }}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg text-left transition ${
                          active
                            ? 'bg-[#1D4ED8]/[0.07] border border-[#1D4ED8]/25'
                            : 'border border-transparent hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 h-7 w-7 rounded-md flex items-center justify-center shrink-0 border ${
                            active
                              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                              : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-[#0F172A] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-[#64748B] truncate mt-0.5">
                            {item.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Compact Workspace Badge, Tactile Cmd+K, Cobalt + New Thesis CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Compact Multi-Fund Workspace Switcher (Never Truncates Default Label) */}
            <div ref={wsDropdownRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setWsDropdownOpen((o) => !o)}
                aria-expanded={wsDropdownOpen}
                aria-haspopup="listbox"
                title={`Active workspace: ${activeWorkspace.name}`}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#0F172A] transition"
              >
                <span className="h-2 w-2 rounded-full bg-[#0F766E] shrink-0" />
                <span className="truncate max-w-[140px] xl:max-w-[190px]">
                  {compactWorkspaceLabel}
                </span>
                <ChevronDown
                  className={`h-3 w-3 text-[#64748B] shrink-0 transition-transform ${
                    wsDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {wsDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Switch fund workspace"
                  className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white border border-[#E2E8F0] shadow-lg overflow-hidden z-50 view-enter"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748B] inline-flex items-center gap-1.5">
                      <Building2 className="h-3 w-3 text-[#1D4ED8]" />
                      Fund Workspaces ({workspaces.length})
                    </span>
                    <span className="text-[10px] font-mono text-[#1D4ED8]">
                      {firmBranding.accentBadge}
                    </span>
                  </div>

                  <div className="p-1.5 max-h-64 overflow-y-auto space-y-1">
                    {workspaces.map((ws) => {
                      const isActive = ws.id === activeWorkspace.id;
                      return (
                        <div
                          key={ws.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg transition ${
                            isActive
                              ? 'bg-[#1D4ED8]/[0.06] border border-[#1D4ED8]/30'
                              : 'border border-transparent hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void handleSwitchWorkspace(ws.id)}
                            className="flex-1 min-w-0 text-left flex items-start gap-2"
                          >
                            <span className="mt-0.5 shrink-0">
                              {isActive ? (
                                <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                              ) : (
                                <span className="block h-3.5 w-3.5 rounded-full border border-[#CBD5E1]" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#0F172A] truncate">
                                {ws.name}
                              </div>
                              <div className="text-[10px] font-mono text-[#64748B] truncate tabular-nums">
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
                              className="p-1 rounded-md text-[#64748B] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 shrink-0 transition"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-2 border-t border-[#E2E8F0] bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={openNewWorkspaceCreator}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8]/[0.08] hover:bg-[#1D4ED8] border border-[#1D4ED8]/25 text-[#1D4ED8] hover:text-white font-semibold text-xs transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New Thesis Workspace
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Tactile Cmd+K Shortcut Pill (>= 44px touch target on mobile) */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 px-2.5 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs text-[#334155] hover:text-[#0F172A] transition"
              aria-label="Open command palette (Cmd+K)"
            >
              <Search className="h-3.5 w-3.5 text-[#64748B]" />
              <kbd className="hidden sm:inline font-mono text-[11px] text-[#475569]">⌘K</kbd>
            </button>

            {/* Primary Institutional Cobalt CTA (>= 44px touch target on mobile) */}
            <button
              type="button"
              onClick={() => setActiveView('new-thesis')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span className="hidden sm:inline">New Thesis</span>
              <span className="sm:hidden">New</span>
            </button>

            {/* Mobile Menu Trigger (>= 44px touch target) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Slim Secondary Hairline Sub-Navigation & VC Workflow Breadcrumb Strip */}
      {showSecondaryStrip && (
        <div className="bg-white border-b border-[#E2E8F0]">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 min-h-[42px] py-1 flex items-center justify-between gap-4">
            {/* Left: Contextual Sub-Navigation Tabs OR Back-to-Terminal Breadcrumb */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
              {subNavItems.length > 0 ? (
                subNavItems.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    aria-current={sub.active ? 'page' : undefined}
                    onClick={sub.onClick}
                    className={`min-h-[36px] sm:min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium transition whitespace-nowrap ${
                      sub.active
                        ? 'bg-[#F1F5F9] text-[#1D4ED8] font-semibold'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveView('home')}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[28px] px-2 py-1 rounded-md text-xs font-medium text-[#475569] hover:text-[#1D4ED8] transition whitespace-nowrap"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>Research Terminal</span>
                </button>
              )}
            </div>

            {/* Right: 5-Stage Institutional VC Workflow Breadcrumb (Desktop) */}
            <div className="flex items-center gap-3 shrink-0">
              <nav
                aria-label="VC workflow progression"
                className="hidden lg:flex items-center gap-1 font-mono text-[11px]"
              >
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isCurrent = activeWorkflowStepId === step.id;
                  return (
                    <React.Fragment key={step.id}>
                      <button
                        type="button"
                        onClick={() => handleWorkflowStepClick(step.id)}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition ${
                          isCurrent
                            ? 'text-[#1D4ED8] font-semibold bg-[#1D4ED8]/[0.07]'
                            : 'text-[#64748B] hover:text-[#0F172A]'
                        }`}
                      >
                        <span className="opacity-75 tabular-nums">{step.num}</span>
                        <span>{step.label}</span>
                      </button>
                      {idx < WORKFLOW_STEPS.length - 1 && (
                        <ChevronRight className="h-3 w-3 text-[#CBD5E1]" aria-hidden="true" />
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>

              {isScanning && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#0F766E] shrink-0">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Scanning</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Canvas (Asymmetric Institutional Desk Width) */}
      <main className="flex-1 min-w-0 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24">
        <div ref={viewContainerRef} key={activeView} className="view-enter">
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
              onThesisCreatedFromStream={handleThesisCreatedFromStream}
              onOpenCompare={handleOpenCompare}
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
              initialMode={libraryMode}
              onModeChange={setLibraryMode}
            />
          )}

          {activeView === 'reader' && (
            loadingThesis ? (
              <div className="espresso-card rounded-2xl p-10 text-center text-xs text-[#475569]">
                <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8] mx-auto mb-2" />
                Loading full 25-section thesis document...
              </div>
            ) : activeThesis ? (
              <ThesisReaderV3View
                thesis={activeThesis}
                onBack={() => {
                  setLibraryMode('saved');
                  setActiveView('library');
                }}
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
                initialMode={libraryMode}
                onModeChange={setLibraryMode}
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
        </div>
      </main>

      {/* "+ New Thesis Workspace" Modal */}
      {newWsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-sm"
          onClick={() => setNewWsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Create New Thesis Workspace"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden view-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 flex items-center justify-center text-[#1D4ED8]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Create New Thesis Workspace
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Isolated startup universe, pipeline CRM, deal owners &amp; notes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewWsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#F3F4F6] text-[#475569] hover:text-[#0F172A]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateWorkspace(e)} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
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
                            ? 'bg-[#1D4ED8]/[0.06] border-[#1D4ED8] text-[#0F172A]'
                            : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#475569] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{tpl.label}</div>
                        <div className="text-[10px] font-mono text-[#1D4ED8] mt-1">{tpl.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                    Workspace Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="e.g. Early-Stage Consumer Workspace"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                    Fund Entity Name
                  </label>
                  <input
                    type="text"
                    value={newWsFundName}
                    onChange={(e) => setNewWsFundName(e.target.value)}
                    placeholder="e.g. Institutional Fund I"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                    Stage Focus
                  </label>
                  <select
                    value={newWsStage}
                    onChange={(e) => setNewWsStage(e.target.value as SourcingStage)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="Pre-Seed">Pre-Seed</option>
                    <option value="Seed">Seed</option>
                    <option value="Series A">Series A</option>
                    <option value="Series B">Series B</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                    Geography
                  </label>
                  <input
                    type="text"
                    value={newWsGeo}
                    onChange={(e) => setNewWsGeo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                    Target Check
                  </label>
                  <input
                    type="text"
                    value={newWsCheck}
                    onChange={(e) => setNewWsCheck(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#64748B] mb-1">
                  Core Thesis Statement
                </label>
                <textarea
                  rows={2}
                  value={newWsThesis}
                  onChange={(e) => setNewWsThesis(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#0F172A] leading-relaxed focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setNewWsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-xs font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Launch Fund Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Navigation Drawer (Archival White, >= 44px Touch Targets) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-[#0F172A]/40 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[84vw] h-full bg-white border-r border-[#E2E8F0] p-4 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 flex-1 flex flex-col">
              <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2.5">
                  <RadarApertureEmblem />
                  <span className="font-display font-semibold text-[#0F172A]">ThesisRadar</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]"
                  aria-label="Close mobile menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-4 overflow-y-auto flex-1 pr-1">
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
                    Primary
                  </div>
                  {(
                    [
                      { id: 'home', label: 'Research Terminal', icon: Home, mode: 'saved' as const },
                      { id: 'library', label: 'Library', icon: Library, mode: 'saved' as const },
                      { id: 'library', label: 'Compare Side-by-Side', icon: Scale, mode: 'compare' as const },
                      { id: 'company-profiles', label: 'Startups', icon: Building2, mode: 'saved' as const },
                      { id: 'fund-dna', label: 'Fund DNA', icon: Dna, mode: 'saved' as const },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.id === 'library'
                        ? activeView === 'library' && libraryMode === item.mode
                        : activeView === item.id;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          if (item.id === 'library') setLibraryMode(item.mode);
                          setActiveView(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                          active
                            ? 'bg-[#1D4ED8] text-white font-semibold'
                            : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
                  <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
                    More Tools
                  </div>
                  {MORE_MENU_ITEMS.map((item) => {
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
                        className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                          active
                            ? 'bg-[#1D4ED8] text-white font-semibold'
                            : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 mt-2 border-t border-[#E2E8F0] text-xs text-[#64748B] space-y-2">
              <div>
                <div className="font-semibold text-[#0F172A] truncate">{activeWorkspace.name}</div>
                <div className="font-mono text-[11px] truncate">
                  {mandate.stageFocus} · {mandate.geographyFocus}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openNewWorkspaceCreator();
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#0F172A] transition"
              >
                <Plus className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>New Fund Workspace</span>
              </button>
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
        onOpenCompare={handleOpenCompare}
        onSelectDossier={(d) => setSelectedDossierId(d.id)}
        onRunScan={() => void handleRunFullScanFromUser(false)}
        onApplyMandate={(m) => void handleApplyMandateAndScan(m)}
        onDownloadDigest={handleDownloadDigest}
        onExportCsv={handleExportCsv}
      />

      {/* Project Ascension — Quiet Collapsed Assistant Dock */}
      <AscensionPlatformDock
        appName="ThesisRadar"
        theme={ARCHIVAL_COBALT_THEME}
        defaultCollapsed={true}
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
          className={`fixed bottom-16 right-4 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-lg text-xs font-medium bg-white/95 backdrop-blur-md ${
            toast.tone === 'ok'
              ? 'border-[#0F766E]/35 text-[#0F172A]'
              : 'border-[#B91C1C]/40 text-[#0F172A]'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full mr-2 ${
              toast.tone === 'ok' ? 'bg-[#0F766E]' : 'bg-[#B91C1C]'
            }`}
          />
          {toast.text}
        </div>
      )}
    </div>
  );
}
