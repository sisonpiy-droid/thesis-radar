'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Menu,
  X,
  Loader2,
  ChevronDown,
  Check,
  Plus,
  Building2,
  Trash2,
  PanelLeftOpen,
  PanelLeftClose,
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
import { DemandGapsView } from './DemandGapsView';
import { LiveResearchWorkspaceView } from './LiveResearchWorkspaceView';
import { ThesisTrackerView } from './ThesisTrackerView';
import { SauceDeskView } from './sauce/SauceDeskView';
import { GlobalThesisSearch } from './sauce/GlobalThesisSearch';
import { ToysDecemberReport } from './sauce/ToysDecemberReport';
import { SauceBrandMark, SauceWorkspaceTransitionOverlay } from './sauce/SauceBrandMark';
import { IndustriesHubView } from './IndustriesHubView';
import { AppSidebar } from './shell/AppSidebar';
import { BreadcrumbTrail, Button, EmptyState, ThesisReaderSkeleton } from './ui/DesignPrimitives';
import { isReducedMotionPreferred, useAnimePanelReveal } from '@/lib/motion/animeMotion';
import { buildAppHref, buildBreadcrumbs, parseAppRoute, VIEW_ROUTE_META } from '@/lib/navigation/routes';
import {
  cacheSessionThesis,
  clearSessionThesisCache,
  getCachedSessionThesis,
  isDurableServerMode,
  mergeOrgThesesWithSessionCache,
  removeCachedSessionThesis,
  setSessionThesisCacheContext,
} from '@/lib/navigation/sessionThesisCache';
import { CompanyProfilesV4View } from './CompanyProfilesV4View';
import { ProviderCenterV4View } from './ProviderCenterV4View';
import { CommercialSignalRadarView } from './modules/CommercialSignalRadarView';
import { DealIntelligenceView } from './modules/DealIntelligenceView';
import { IcFinancialModellingView } from './modules/IcFinancialModellingView';
import { IcPackExportsView } from './modules/IcPackExportsView';
import { SecurityTrustCentreView } from './modules/SecurityTrustCentreView';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import {
  AscensionPlatformDock,
  type PlatformTheme,
} from './platform/AscensionPlatformDock';
import type { RequestPrincipal, UxLayer } from '@/lib/platform/types';

interface ThesisRadarAppProps {
  evalReport: EvalReport;
  initialDiscovery?: DiscoveryRunResult | null;
  referenceCaseSummary: ThesisSummaryCard;
}

const ARCHIVAL_COBALT_THEME: PlatformTheme = {
  mode: 'light',
  accentBg: 'bg-[#254EDB]',
  accentText: 'text-white',
  accentBorder: 'border-[#254EDB]',
  panelBg: 'bg-white/95',
  cardBg: 'bg-[#F5F2EB]',
  borderColor: 'border-[#E6E1D6]',
  primaryText: 'text-[#1C1B18]',
  mutedText: 'text-[#4F4C45]',
};

const SIDEBAR_STORAGE_KEY = 'thesisradar:sidebarCollapsed';
const ACTIVE_FIRM_STORAGE_KEY = 'thesisradar:activeFirm';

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

function SearchParamsObserver({ onChange }: { onChange: (qs: string) => void }) {
  const sp = useSearchParams();
  const str = sp ? sp.toString() : '';
  useEffect(() => {
    onChange(str);
  }, [str, onChange]);
  return null;
}

export function ThesisRadarApp({
  evalReport,
  initialDiscovery = null,
  referenceCaseSummary,
}: ThesisRadarAppProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchStr, setSearchStr] = useState<string>('');
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qs = window.location.search.replace(/^\?/, '');
      if (qs) setSearchStr(qs);
    }
  }, [pathname]);

  // Canonical URL-driven navigation state (survives refresh, direct links & browser Back/Forward)
  const parsedRoute = useMemo(
    () => parseAppRoute(pathname || '/', searchStr ? new URLSearchParams(searchStr) : null),
    [pathname, searchStr]
  );
  const activeView: ActiveView = parsedRoute.view;
  const libraryMode: LibraryMode = parsedRoute.libraryMode;
  const urlThesisId = parsedRoute.thesisId;
  const urlReaderTab = parsedRoute.readerTab;
  const urlSauceIndustry = parsedRoute.sauceIndustry;
  const urlSauceTab = parsedRoute.sauceTab;

  const [showEarlierReference, setShowEarlierReference] = useState(false);

  const navigateTo = useCallback(
    (
      view: ActiveView,
      opts?: {
        libraryMode?: LibraryMode;
        thesisId?: string | null;
        tab?: string | null;
        industry?: string | null;
        companyId?: string | null;
        companyName?: string | null;
        dealId?: string | null;
        modelId?: string | null;
        packId?: string | null;
        replace?: boolean;
      }
    ) => {
      setHeaderFundMenuOpen(false);
      setWsDropdownOpen(false);
      const href = buildAppHref(view, {
        libraryMode: opts?.libraryMode,
        thesisId: opts?.thesisId,
        tab: opts?.tab,
        industry: opts?.industry,
        companyId: opts?.companyId,
        companyName: opts?.companyName,
        dealId: opts?.dealId,
        modelId: opts?.modelId,
        packId: opts?.packId,
      });
      if (opts?.replace) {
        router.replace(href);
      } else {
        router.push(href);
      }
    },
    [router]
  );

  const moduleLaunchContext = useMemo<CrossModuleLaunchContext>(
    () => ({
      companyId: parsedRoute.companyId,
      companyName: parsedRoute.companyName,
      thesisId: parsedRoute.thesisId,
      dealId: parsedRoute.dealId,
      modelId: parsedRoute.modelId,
      packId: parsedRoute.packId,
    }),
    [
      parsedRoute.companyId,
      parsedRoute.companyName,
      parsedRoute.dealId,
      parsedRoute.modelId,
      parsedRoute.packId,
      parsedRoute.thesisId,
    ]
  );

  // Back-compatible wrappers so every child view automatically updates real browser URL & History
  const setActiveView = useCallback(
    (view: ActiveView) => {
      navigateTo(view);
    },
    [navigateTo]
  );

  const setLibraryMode = useCallback(
    (mode: LibraryMode) => {
      navigateTo('library', { libraryMode: mode });
    },
    [navigateTo]
  );

  // V3 Autonomous Thesis OS state (live org theses + isolated Toys Reference Case)
  const [orgTheses, setOrgTheses] = useState<ThesisSummaryCard[]>([]);
  const [activeThesis, setActiveThesis] = useState<ThesisDocument | null>(null);
  const activeThesisIdRef = useRef<string | null>(null);
  activeThesisIdRef.current = activeThesis?.id ?? null;
  const [loadingThesis, setLoadingThesis] = useState(false);
  const [thesisLoadError, setThesisLoadError] = useState<string | null>(null);
  const [settledThesisId, setSettledThesisId] = useState<string | null>(null);
  const [thesisRetryNonce, setThesisRetryNonce] = useState(0);
  const [isCloningRef, setIsCloningRef] = useState(false);
  const [principal, setPrincipal] = useState<RequestPrincipal | null>(null);
  const [storageMode, setStorageMode] = useState<string | undefined>(undefined);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Institutional Shell & Sauce Ventures First-Class Workspace state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isSauceActive, setIsSauceActive] = useState(false);
  const [sauceTransitionOpen, setSauceTransitionOpen] = useState(false);
  const [headerFundMenuOpen, setHeaderFundMenuOpen] = useState(false);
  const headerFundMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1') {
        setSidebarCollapsed(true);
      }
      if (window.localStorage.getItem(ACTIVE_FIRM_STORAGE_KEY) === 'sauce') {
        setIsSauceActive(true);
      }
    } catch {
      /* storage blocked */
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Automatically align fund context when landing directly on /sauce (zero header/page contradiction)
  useEffect(() => {
    if (activeView === 'sauce' && !isSauceActive) {
      setIsSauceActive(true);
      try {
        window.localStorage.setItem(ACTIVE_FIRM_STORAGE_KEY, 'sauce');
      } catch {
        /* ignore */
      }
    }
  }, [activeView, isSauceActive]);

  // Hydrate Sauce.vc active workspace identity from backend once on mount + auth changes
  // (never re-fires on route navigation!)
  useEffect(() => {
    const syncSauceFirm = async () => {
      try {
        const j = await (await fetch('/api/sauce', { cache: 'no-store' })).json();
        if (j.workspace?.firm === 'sauce') {
          setIsSauceActive(true);
          try {
            window.localStorage.setItem(ACTIVE_FIRM_STORAGE_KEY, 'sauce');
          } catch {
            /* ignore */
          }
          const currentPath = pathnameRef.current;
          if (j.authenticated && (currentPath === '/' || currentPath === '/dashboard')) {
            router.replace('/sauce');
          }
        }
      } catch {
        /* stay on current state */
      }
    };
    void syncSauceFirm();
    window.addEventListener('thesisradar-auth-changed', syncSauceFirm);
    return () => window.removeEventListener('thesisradar-auth-changed', syncSauceFirm);
  }, [router]);

  const [dbHealthBanner, setDbHealthBanner] = useState<{
    durableProduction: boolean;
    engine: string;
    warning?: string;
    dismissed?: boolean;
  } | null>(null);
  const [activeControlRuns, setActiveControlRuns] = useState<
    Array<{ id: string; objective: string; state: string; updatedAt: string }>
  >([]);

  const syncRuntimeHealthAndOrg = useCallback(async () => {
    try {
      const [meRes, healthRes] = await Promise.all([
        fetch('/api/auth/me', { cache: 'no-store' }).catch(() => null),
        fetch('/api/health', { cache: 'no-store' }).catch(() => null),
      ]);
      const me = meRes?.ok ? await meRes.json().catch(() => null) : null;
      const health = healthRes?.ok ? await healthRes.json().catch(() => null) : null;
      const canReadRuns =
        Boolean(me?.principal?.authenticated) && me?.principal?.authMethod !== 'anonymous';
      const runsRes = canReadRuns
        ? await fetch('/api/control-plane/runs', { cache: 'no-store' }).catch(() => null)
        : null;
      const runs = runsRes?.ok ? await runsRes.json().catch(() => null) : null;

      if (me?.principal) {
        setPrincipal(me.principal as RequestPrincipal);
      }
      if (typeof me?.storageMode === 'string') {
        setStorageMode(me.storageMode);
      }

      const orgId = typeof me?.principal?.orgId === 'string' ? me.principal.orgId : undefined;
      const durable =
        typeof health?.durableProduction === 'boolean'
          ? health.durableProduction
          : typeof me?.databaseStatus?.durableProduction === 'boolean'
            ? me.databaseStatus.durableProduction
            : undefined;
      setSessionThesisCacheContext({ orgId, durableProduction: durable });

      const dbStatus = health?.databaseStatus ?? me?.databaseStatus;
      if (dbStatus) {
        setDbHealthBanner((prev) => ({
          durableProduction: Boolean(dbStatus.durableProduction),
          engine: String(dbStatus.engine || 'unknown'),
          warning: dbStatus.warning,
          dismissed: prev?.dismissed ?? false,
        }));
      }

      if (Array.isArray(runs?.runs)) {
        const now = Date.now();
        const active = (
          runs.runs as Array<{
            id: string;
            objective: string;
            state: string;
            updatedAt: string;
            leaseExpiresAt?: string | null;
          }>
        )
          .filter((r) => {
            if (r.state === 'running') {
              if (r.leaseExpiresAt) {
                const expMs = Date.parse(r.leaseExpiresAt);
                return Number.isFinite(expMs) && expMs > now;
              }
              const updatedMs = Date.parse(r.updatedAt);
              return Number.isFinite(updatedMs) && now - updatedMs < 90_000;
            }
            return r.state === 'queued' || r.state === 'awaiting_approval';
          })
          .slice(0, 3);
        setActiveControlRuns(active);
      }
    } catch {
      /* non-blocking */
    }
  }, []);

  const refreshOrgTheses = useCallback(async () => {
    try {
      const res = await fetch('/api/theses', { cache: 'no-store' });
      if (!res.ok) {
        setOrgTheses((prev) => mergeOrgThesesWithSessionCache(prev));
        return;
      }
      const data = await res.json();
      if (typeof data.orgId === 'string') {
        setSessionThesisCacheContext({ orgId: data.orgId });
      }
      const list = Array.isArray(data.orgTheses)
        ? data.orgTheses
        : Array.isArray(data.theses)
          ? data.theses
          : null;
      if (list) {
        setOrgTheses(mergeOrgThesesWithSessionCache(list as ThesisSummaryCard[], data.orgId));
      }
    } catch {
      setOrgTheses((prev) => mergeOrgThesesWithSessionCache(prev));
    }
  }, []);

  useEffect(() => {
    void syncRuntimeHealthAndOrg();
    const onAuthChanged = () => {
      clearSessionThesisCache();
      setActiveThesis(null);
      setSettledThesisId(null);
      setThesisLoadError(null);
      setThesisRetryNonce((n) => n + 1);
      void syncRuntimeHealthAndOrg();
      void refreshOrgTheses();
    };
    window.addEventListener('thesisradar-auth-changed', onAuthChanged);
    return () => window.removeEventListener('thesisradar-auth-changed', onAuthChanged);
  }, [syncRuntimeHealthAndOrg, refreshOrgTheses]);

  useEffect(() => {
    void refreshOrgTheses();
  }, [refreshOrgTheses]);

  const [toast, setToast] = useState<{ id: number; text: string; tone: 'ok' | 'err' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Automatically fetch thesis whenever /thesis/[id] is opened directly, refreshed, or revisited via Back/Forward
  useEffect(() => {
    if (activeView !== 'reader' || !urlThesisId) {
      setThesisLoadError(null);
      setLoadingThesis(false);
      setSettledThesisId(null);
      return;
    }
    if (activeThesisIdRef.current === urlThesisId && thesisRetryNonce === 0) {
      setThesisLoadError(null);
      setLoadingThesis(false);
      setSettledThesisId(urlThesisId);
      return;
    }

    // Instant hydration from session cache when available (prevents ephemeral serverless 404 stoppages & eliminates skeleton flash)
    const cachedDoc = getCachedSessionThesis(urlThesisId);
    if (cachedDoc) {
      setActiveThesis(cachedDoc);
      setThesisLoadError(null);
      setLoadingThesis(false);
      setSettledThesisId(urlThesisId);
    }

    let cancelled = false;
    const ctrl = new AbortController();
    const timeoutId = window.setTimeout(() => ctrl.abort(), 12000);
    if (!cachedDoc) {
      setThesisLoadError(null);
      setLoadingThesis(true);
    }
    void (async () => {
      try {
        const res = await fetch(`/api/theses/${encodeURIComponent(urlThesisId)}`, {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.thesis) {
          // Only fall back to session cache when running in degraded ephemeral preview mode (never hide server 404 in durable multi-user mode!)
          if (cachedDoc && !isDurableServerMode()) {
            setThesisLoadError(null);
            setSettledThesisId(urlThesisId);
            return;
          }
          if (res.status === 404) {
            removeCachedSessionThesis(urlThesisId);
          }
          const msg = data.error || `Thesis "${urlThesisId}" was not found in this workspace.`;
          setActiveThesis(null);
          setThesisLoadError(msg);
          setSettledThesisId(urlThesisId);
          setLoadingThesis(false);
          showToast(msg, 'err');
          return;
        }
        const loaded = data.thesis as ThesisDocument;
        cacheSessionThesis(loaded);
        setActiveThesis(loaded);
        setThesisLoadError(null);
        setSettledThesisId(urlThesisId);
      } catch (err) {
        if (!cancelled && !cachedDoc) {
          const isAbort = (err as { name?: string })?.name === 'AbortError';
          const msg = isAbort
            ? 'Loading this thesis timed out. Please retry or open Thesis Tracker.'
            : 'Network error loading thesis document.';
          setActiveThesis(null);
          setThesisLoadError(msg);
          setSettledThesisId(urlThesisId);
          showToast(isAbort ? 'Thesis request timed out.' : 'Network error loading thesis.', 'err');
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!cancelled) setLoadingThesis(false);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      ctrl.abort();
    };
  }, [activeView, urlThesisId, thesisRetryNonce, showToast]);

  const handleOpenThesis = useCallback(
    async (id: string, tab?: string | null) => {
      setThesisLoadError(null);
      if (activeView === 'reader' && urlThesisId === id) {
        setThesisRetryNonce((n) => n + 1);
      } else {
        setThesisRetryNonce(0);
      }
      navigateTo('reader', { thesisId: id, tab });
    },
    [activeView, navigateTo, urlThesisId]
  );

  const handleCrossModuleNavigate = useCallback(
    (
      target:
        | 'commercial-signals'
        | 'deal-intelligence'
        | 'financial-modelling'
        | 'ic-pack'
        | 'reader'
        | 'tracker'
        | 'security'
        | 'company-profiles'
        | 'library',
      ctx: CrossModuleLaunchContext & { tab?: string | null }
    ) => {
      if (target === 'reader' && ctx.thesisId) {
        void handleOpenThesis(ctx.thesisId, ctx.tab ?? null);
        return;
      }
      navigateTo(target, {
        thesisId: ctx.thesisId,
        companyId: ctx.companyId,
        companyName: ctx.companyName,
        dealId: ctx.dealId,
        modelId: ctx.modelId,
        packId: ctx.packId,
        tab: ctx.tab ?? null,
      });
    },
    [handleOpenThesis, navigateTo]
  );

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
        const cloned = data.thesis as ThesisDocument;
        cacheSessionThesis(cloned);
        setActiveThesis(cloned);
        setSettledThesisId(cloned.id);
        await refreshOrgTheses();
        navigateTo('reader', { thesisId: cloned.id });
        const durable = data.storageDurability?.durable === true;
        showToast(
          durable
            ? 'Cloned editable Toys thesis and saved to PostgreSQL workspace.'
            : 'Cloned editable Toys thesis in active session (durable PostgreSQL pending recovery).',
          'ok'
        );
      }
    } catch {
      showToast('Network error cloning reference thesis.', 'err');
    } finally {
      setIsCloningRef(false);
    }
  }, [navigateTo, refreshOrgTheses, showToast]);

  const handleDeleteThesis = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/theses/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok && res.status !== 404) {
          const data = await res.json().catch(() => ({}));
          showToast(data.error || 'Could not delete thesis.', 'err');
          return;
        }
        removeCachedSessionThesis(id);
        setOrgTheses((prev) => prev.filter((t) => t.id !== id));
        await refreshOrgTheses();
        if (activeThesis?.id === id) {
          setActiveThesis(null);
          navigateTo('library', { libraryMode: 'saved' });
        }
        showToast('Thesis deleted from workspace.', 'ok');
      } catch {
        showToast('Network error deleting thesis.', 'err');
      }
    },
    [activeThesis?.id, navigateTo, refreshOrgTheses, showToast]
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

  // New Workspace Modal form state
  const [newWsName, setNewWsName] = useState('');
  const [newWsTemplateId, setNewWsTemplateId] = useState<string>(MANDATE_TEMPLATES[2].id);
  const [newWsFundName, setNewWsFundName] = useState('');
  const [newWsStage, setNewWsStage] = useState<SourcingStage>('Seed');
  const [newWsGeo, setNewWsGeo] = useState('US & India');
  const [newWsCheck, setNewWsCheck] = useState('$1.5M – $4.0M');
  const [newWsThesis, setNewWsThesis] = useState('');

  const wsDropdownRef = useRef<HTMLDivElement>(null);
  const headerFundPopoverRef = useRef<HTMLDivElement>(null);
  const newWsCardRef = useRef<HTMLDivElement>(null);

  useAnimePanelReveal(headerFundPopoverRef, [headerFundMenuOpen], {
    y: 5,
    duration: 180,
    disabled: !headerFundMenuOpen,
  });

  useAnimePanelReveal(newWsCardRef, [newWsModalOpen], {
    y: 6,
    duration: 220,
    disabled: !newWsModalOpen,
  });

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
    void hasWorked;

    const currentWs =
      savedWorkspaces.find((w) => w.id === savedActiveId) ?? savedWorkspaces[0];

    // Only run silent mount scan if user customized workspaces away from default starter state
    const isDefaultInitial =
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

  // Close workspace dropdowns, header fund dropdown & New Workspace modal on outside click or Escape
  useEffect(() => {
    if (!wsDropdownOpen && !headerFundMenuOpen && !newWsModalOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      const targetNode = e.target as Node;
      const targetEl = e.target instanceof Element ? e.target : null;
      const insideWsSwitcher =
        (wsDropdownRef.current && wsDropdownRef.current.contains(targetNode)) ||
        Boolean(targetEl?.closest('[data-ws-dropdown-container="true"]'));
      if (wsDropdownOpen && !insideWsSwitcher) {
        setWsDropdownOpen(false);
      }
      if (headerFundMenuRef.current && !headerFundMenuRef.current.contains(targetNode)) {
        setHeaderFundMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWsDropdownOpen(false);
        setHeaderFundMenuOpen(false);
        setNewWsModalOpen(false);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [wsDropdownOpen, headerFundMenuOpen, newWsModalOpen]);

  const handleOpenCompare = useCallback(() => {
    navigateTo('library', { libraryMode: 'compare' });
  }, [navigateTo]);

  const handleThesisCreatedFromStream = useCallback(
    (doc: ThesisDocument) => {
      cacheSessionThesis(doc);
      setActiveThesis(doc);
      setSettledThesisId(doc.id);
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
      navigateTo('reader', { thesisId: doc.id });
      showToast(`Thesis ready — opened "${doc.title}"`);
    },
    [navigateTo, refreshOrgTheses, showToast]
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
    const reduced = isReducedMotionPreferred();
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [activeView, activeThesis?.id]);

  const handleActivateSauceWorkspace = useCallback(
    async (opts?: { industry?: string; silentTransition?: boolean }) => {
      setWsDropdownOpen(false);
      setHeaderFundMenuOpen(false);
      const alreadyActive = isSauceActive;
      setIsSauceActive(true);
      try {
        window.localStorage.setItem(ACTIVE_FIRM_STORAGE_KEY, 'sauce');
      } catch {
        /* ignore */
      }
      if (!alreadyActive && !opts?.silentTransition) {
        setSauceTransitionOpen(true);
      }

      // Align active workspace sourcing mandate with India Consumer Brands template (real configured template)
      const consumerMandate = MANDATE_TEMPLATES[0].mandate;
      updateActiveWorkspace((ws) => ({
        ...ws,
        mandate: {
          ...consumerMandate,
          fundName: 'Sauce.vc',
          mandateTitle: 'Sauce.vc India Consumer Brands Mandate',
        },
      }));

      // Persist firm profile to /api/sauce (Neon PostgreSQL)
      try {
        await fetch('/api/sauce', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'set_firm', firm: 'sauce' }),
        });
      } catch {
        /* local workspace state still active */
      }

      navigateTo('sauce', opts?.industry ? { industry: opts.industry } : undefined);
      showToast('Active fund environment switched to Sauce.vc · Consumer Brands (India)');
    },
    [isSauceActive, navigateTo, showToast, updateActiveWorkspace]
  );

  const handleSwitchWorkspace = useCallback(
    async (workspaceId: string) => {
      const target = workspaces.find((w) => w.id === workspaceId);
      if (!target) return;
      setIsSauceActive(false);
      try {
        window.localStorage.removeItem(ACTIVE_FIRM_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      void fetch('/api/sauce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_firm', firm: null }),
      }).catch(() => undefined);

      setActiveWorkspaceId(target.id);
      saveActiveWorkspaceId(target.id);
      setWsDropdownOpen(false);
      setHeaderFundMenuOpen(false);
      setSelectedDossierId(null);
      setLastScoutResult(null);
      updateChecklist({ configuredMandate: true });
      await executeDiscoveryScan({
        mandateOverride: target.mandate,
        candidatesOverride: target.candidates,
        statusesOverride: target.pipelineStatuses,
        silent: true,
      });
      if (activeView === 'sauce') {
        navigateTo('home');
      }
      showToast(`Switched workspace → ${target.name}`);
    },
    [workspaces, activeView, navigateTo, updateChecklist, executeDiscoveryScan, showToast]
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

  const breadcrumbs = useMemo(
    () =>
      buildBreadcrumbs({
        view: activeView,
        libraryMode,
        activeThesisTitle: activeThesis?.title ?? null,
        activeThesisIndustry: activeThesis?.industry ?? null,
        activeThesisId: activeThesis?.id ?? urlThesisId,
        readerTab: urlReaderTab,
        sauceIndustry: urlSauceIndustry || (activeView === 'sauce' ? "Kids' play and toys" : null),
        sauceTab: urlSauceTab,
        isSauceActive,
      }),
    [
      activeView,
      libraryMode,
      activeThesis?.title,
      activeThesis?.industry,
      activeThesis?.id,
      urlThesisId,
      urlReaderTab,
      urlSauceIndustry,
      urlSauceTab,
      isSauceActive,
    ]
  );

  const currentRouteMeta = VIEW_ROUTE_META[activeView] ?? VIEW_ROUTE_META.home;

  const handleReaderTabChange = useCallback(
    (nextTab: string) => {
      const targetId = activeThesis?.id ?? urlThesisId;
      if (!targetId) return;
      router.push(buildAppHref('reader', { thesisId: targetId, tab: nextTab }), { scroll: false });
    },
    [activeThesis?.id, urlThesisId, router]
  );

  const handleSauceStateChange = useCallback(
    (industry: string, tab: string) => {
      router.push(buildAppHref('sauce', { industry, tab }), { scroll: false });
    },
    [router]
  );

  return (
    <div className="min-h-screen flex bg-[#F5F2EB] text-[#1C1B18] overflow-x-clip">
      <Suspense fallback={null}>
        <SearchParamsObserver onChange={setSearchStr} />
      </Suspense>
      {/* Collapsible Institutional Left Navigation Shell + Mobile Drawer */}
      <AppSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activeView={activeView}
        libraryMode={libraryMode}
        isSauceActive={isSauceActive}
        orgThesesCount={orgTheses.length}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        wsDropdownOpen={wsDropdownOpen}
        onToggleWsDropdown={() => setWsDropdownOpen((o) => !o)}
        onActivateSauce={() => void handleActivateSauceWorkspace()}
        onSwitchWorkspace={(id) => void handleSwitchWorkspace(id)}
        onDeleteWorkspace={(id) => void handleDeleteWorkspace(id)}
        onOpenNewWorkspace={openNewWorkspaceCreator}
        onNavigate={(view, opts) => navigateTo(view, opts)}
        wsDropdownRef={wsDropdownRef}
      />

      {/* Main Institutional Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Serene 56px Sticky Top Bar: Breadcrumbs, Active Fund Identity, Cmd+K, Primary CTA */}
        <header className="sticky top-0 z-20 h-14 bg-[#F5F2EB]/85 backdrop-blur-md border-b border-[#E4DFD3]/90">
          <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            {/* Left: Mobile Trigger, Sidebar Toggle & Interactive Breadcrumb Trail */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white hover:bg-[#EFECE4] border border-[#E4DFD3] text-[#1C1B18] interactive-press shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="hidden lg:inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#7D786F] hover:text-[#1C1B18] hover:bg-[#EFECE4] interactive-press shrink-0"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <div className="h-4 w-px bg-[#E4DFD3] hidden lg:block shrink-0" aria-hidden="true" />

              <div className="min-w-0 flex items-center gap-2">
                <BreadcrumbTrail
                  items={breadcrumbs}
                  onNavigateHref={(href) => router.push(href)}
                />
                {isScanning && (
                  <span className="hidden xl:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#157363] px-2 py-0.5 rounded-full bg-[#157363]/[0.08] border border-[#157363]/20 shrink-0">
                    <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                    Scanning
                  </span>
                )}
              </div>
            </div>

            {/* Right: Active Fund Context Pill on compact screens (<lg; desktop uses authoritative sidebar switcher), Search & CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <div ref={headerFundMenuRef} className="relative hidden sm:block lg:hidden">
                <button
                  type="button"
                  data-testid="header-fund-switcher"
                  onClick={() => setHeaderFundMenuOpen((o) => !o)}
                  aria-expanded={headerFundMenuOpen}
                  aria-haspopup="listbox"
                  aria-label="Switch active fund workspace"
                  className={`inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border text-xs font-medium interactive-press ${
                    isSauceActive
                      ? 'bg-[#240B26] hover:bg-[#311034] border-[#3B153E] text-white'
                      : 'bg-white hover:bg-[#EFECE4] border-[#E4DFD3] hover:border-[#D5CFC2] text-[#1C1B18]'
                  }`}
                >
                  {isSauceActive ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] shrink-0" />
                      <SauceBrandMark tone="light" height={12} />
                    </>
                  ) : (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-[#157363] shrink-0" />
                      <span className="truncate max-w-[155px]">
                        {activeWorkspace.name === 'Primary Investment Workspace'
                          ? 'General VC Workspace'
                          : activeWorkspace.name}
                      </span>
                    </>
                  )}
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform duration-200 ${
                      headerFundMenuOpen ? 'rotate-180' : ''
                    } ${isSauceActive ? 'text-white/70' : 'text-[#7D786F]'}`}
                  />
                </button>

                {headerFundMenuOpen && (
                  <div
                    ref={headerFundPopoverRef}
                    role="listbox"
                    aria-label="Active fund organization"
                    className="absolute right-0 mt-1.5 w-72 max-w-[90vw] rounded-xl bg-white border border-[#E6E1D6] shadow-[0_18px_40px_-14px_rgba(28,27,24,0.18)] overflow-hidden z-50"
                  >
                    <div className="px-3 py-2 bg-[#F5F2EB] border-b border-[#E6E1D6] flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7D786F]">
                        Active Fund Context
                      </span>
                      <span className="font-mono text-[10px] text-[#7D786F]">
                        {currentRouteMeta.section}
                      </span>
                    </div>
                    <div className="p-1.5 space-y-1 max-h-64 overflow-y-auto">
                      <button
                        type="button"
                        role="option"
                        data-testid="fund-option-sauce"
                        aria-selected={isSauceActive}
                        onClick={() => void handleActivateSauceWorkspace()}
                        className={`w-full flex items-start justify-between gap-2 px-2.5 py-2.5 rounded-lg text-left transition-colors duration-150 border ${
                          isSauceActive
                            ? 'bg-[#240B26] text-white border-[#3B153E]'
                            : 'bg-[#F5F2EB] hover:bg-[#240B26]/[0.05] text-[#1C1B18] border-[#E6E1D6]'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <SauceBrandMark tone={isSauceActive ? 'light' : 'dark'} height={13} />
                            <span
                              className={`font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                isSauceActive
                                  ? 'bg-white/15 text-[#F97316]'
                                  : 'bg-[#2B0D2C]/10 text-[#2B0D2C]'
                              }`}
                            >
                              Sauce.vc
                            </span>
                          </div>
                          <div
                            className={`font-mono text-[10px] tabular-nums ${
                              isSauceActive ? 'text-white/75' : 'text-[#4F4C45]'
                            }`}
                          >
                            ₹4–5 cr cheque · &lt;₹100 cr cap · India Consumer
                          </div>
                        </div>
                        {isSauceActive && <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0 mt-0.5" />}
                      </button>

                      {workspaces.map((ws) => {
                        const active = !isSauceActive && ws.id === activeWorkspace.id;
                        return (
                          <div
                            key={ws.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors duration-150 ${
                              active
                                ? 'bg-[#254EDB]/[0.06] border-[#254EDB]/20'
                                : 'border-transparent hover:bg-[#EFECE4]/75'
                            }`}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => void handleSwitchWorkspace(ws.id)}
                              className="flex-1 min-w-0 text-left flex items-start gap-2"
                            >
                              <span className="mt-0.5 shrink-0">
                                {active ? (
                                  <Check className="h-3.5 w-3.5 text-[#254EDB]" />
                                ) : (
                                  <span className="block h-3.5 w-3.5 rounded-full border border-[#D5CFC2]" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[#1C1B18] truncate">
                                  {ws.name}
                                </div>
                                <div className="font-mono text-[10px] text-[#7D786F] truncate tabular-nums">
                                  {ws.mandate.stageFocus} · {ws.mandate.targetCheckRange}
                                </div>
                              </div>
                            </button>
                            {workspaces.length > 1 && !active && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteWorkspace(ws.id)}
                                title={`Delete ${ws.name}`}
                                className="p-1 rounded text-[#7D786F] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors shrink-0"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="p-2 border-t border-[#E6E1D6] bg-[#F5F2EB]">
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderFundMenuOpen(false);
                          openNewWorkspaceCreator();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-white hover:bg-[#1C1B18] text-[#1C1B18] hover:text-white border border-[#E6E1D6] hover:border-[#1C1B18] text-xs font-medium interactive-press"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Fund Workspace</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Command Palette Search Trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center justify-center gap-2 h-8 px-2.5 rounded-lg bg-white/95 hover:bg-white border border-[#E4DFD3] hover:border-[#D5CFC2] shadow-[0_1px_2px_rgba(28,27,24,0.03)] text-xs text-[#4F4C45] hover:text-[#1C1B18] interactive-press"
                aria-label="Open command palette (Cmd+K)"
              >
                <Search className="h-3.5 w-3.5 text-[#7D786F]" />
                <span className="hidden md:inline text-[#7D786F]">Search</span>
                <kbd className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EFECE4] border border-[#E4DFD3] text-[#4F4C45]">
                  ⌘K
                </kbd>
              </button>

              {/* Contextual Primary Action */}
              <button
                type="button"
                onClick={() => navigateTo('new-thesis')}
                className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-white text-xs font-medium shadow-[0_1px_3px_rgba(28,27,24,0.1)] interactive-press whitespace-nowrap ${
                  isSauceActive
                    ? 'bg-[#2B0D2C] hover:bg-[#3F1441]'
                    : 'bg-[#1C1B18] hover:bg-[#254EDB]'
                }`}
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.25]" />
                <span className="hidden sm:inline">New Thesis</span>
                <span className="sm:hidden">New</span>
              </button>
            </div>
          </div>
        </header>

        {/* Honest Storage Durability & In-Flight Research Job Continuity Strip */}
        {dbHealthBanner &&
          !dbHealthBanner.durableProduction &&
          dbHealthBanner.engine === 'unconfigured-ephemeral-preview' &&
          !dbHealthBanner.dismissed && (
            <div className="bg-[#FFFBEB] border-b border-[#F59E0B]/30 px-4 sm:px-6 lg:px-8 py-2">
              <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#D97706] shrink-0" />
                  <span className="font-medium">Ephemeral Preview Storage Active</span>
                  <span className="text-[#B45309] truncate">
                    — External PostgreSQL is unavailable ({dbHealthBanner.warning?.includes('quota') ? 'Neon quota exceeded' : 'unconfigured'}). New edits stay live in this session only until durable PostgreSQL is restored.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigateTo('settings')}
                    className="px-2.5 py-1 rounded-md bg-white border border-[#F59E0B]/40 text-[#92400E] hover:bg-[#FEF3C7] text-[11px] font-medium interactive-press"
                  >
                    Database Health
                  </button>
                  <button
                    type="button"
                    onClick={() => setDbHealthBanner((p) => (p ? { ...p, dismissed: true } : p))}
                    className="text-[#92400E]/70 hover:text-[#92400E] px-1 text-xs interactive-press"
                    aria-label="Dismiss storage notice"
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>
          )}

        {activeControlRuns.length > 0 && (
          <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 sm:px-6 lg:px-8 py-1.5">
            <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#1E3FB3]">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-[#254EDB] shrink-0" />
                <span className="font-medium">
                  Active Research Job{activeControlRuns.length > 1 ? `s (${activeControlRuns.length})` : ''}:
                </span>
                <span className="truncate">{activeControlRuns[0].objective}</span>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('research-workspace')}
                className="px-2.5 py-0.5 rounded-md bg-white border border-[#BFDBFE] text-[#254EDB] hover:bg-[#DBEAFE] text-[11px] font-medium interactive-press shrink-0"
              >
                Inspect Live Progress
              </button>
            </div>
          </div>
        )}

        {/* Main Content Canvas */}
        <main className="flex-1 min-w-0 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-8 pb-36">
          <div key={activeView} className="view-enter">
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
                orgId={principal?.orgId}
                orgTheses={orgTheses}
                referenceCase={referenceCaseSummary}
                isCloningRef={isCloningRef}
                isSauceActive={isSauceActive}
                onStartNewThesis={() => navigateTo('new-thesis')}
                onOpenThesis={(id) => void handleOpenThesis(id)}
                onCloneReference={() => void handleCloneReference()}
                onNavigateView={(v) => navigateTo(v as ActiveView)}
                onNavigateModule={handleCrossModuleNavigate}
                onThesisCreatedFromStream={handleThesisCreatedFromStream}
                onOpenCompare={handleOpenCompare}
                onOpenSauceDesk={(industry, tab) => navigateTo('sauce', { industry, tab })}
              />
            )}

            {activeView === 'industries' && (
              <IndustriesHubView
                orgTheses={orgTheses}
                referenceCase={referenceCaseSummary}
                isSauceActive={isSauceActive}
                onOpenThesis={(id) => void handleOpenThesis(id)}
                onOpenSauceIndustry={(industry) =>
                  void handleActivateSauceWorkspace({ industry, silentTransition: isSauceActive })
                }
                onStartNewThesis={() => navigateTo('new-thesis')}
              />
            )}

            {activeView === 'new-thesis' && (
              <NewThesisWizardView
                isSauceActive={isSauceActive}
                onThesisGenerated={(doc) => {
                  cacheSessionThesis(doc);
                  setActiveThesis(doc);
                  setSettledThesisId(doc.id);
                  void refreshOrgTheses();
                  navigateTo('reader', { thesisId: doc.id });
                }}
                onCancel={() => navigateTo('home')}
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
                onCreateNew={() => navigateTo('new-thesis')}
                initialMode={libraryMode}
                onModeChange={setLibraryMode}
              />
            )}

            {activeView === 'reader' && (
              thesisLoadError ? (
                <EmptyState
                  icon={Search}
                  title="Thesis Not Found"
                  description={thesisLoadError}
                  action={
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button variant="primary" className="interactive-press" onClick={() => navigateTo('tracker')}>
                        Open Thesis Tracker
                      </Button>
                      <Button variant="secondary" className="interactive-press" onClick={() => navigateTo('library', { libraryMode: 'saved' })}>
                        Open Research Library
                      </Button>
                      <Button variant="secondary" className="interactive-press" onClick={() => void handleOpenThesis(referenceCaseSummary.id)}>
                        Open Reference Benchmark
                      </Button>
                      <Button variant="ghost" className="interactive-press" onClick={() => setThesisRetryNonce((n) => n + 1)}>
                        Retry
                      </Button>
                    </div>
                  }
                />
              ) : loadingThesis || (urlThesisId && settledThesisId !== urlThesisId) ? (
                <ThesisReaderSkeleton />
              ) : activeThesis?.isReferenceCase && !showEarlierReference ? (
                <ToysDecemberReport
                  onBack={() => navigateTo('library', { libraryMode: 'saved' })}
                  onShowEarlier={() => setShowEarlierReference(true)}
                  onOpenDesk={(tab) => navigateTo('sauce', { industry: "Kids' play and toys", tab })}
                />
              ) : activeThesis ? (
                <ThesisReaderV3View
                  key={activeThesis.id}
                  thesis={activeThesis}
                  initialTab={urlReaderTab}
                  onTabChange={handleReaderTabChange}
                  onBack={() => navigateTo('library', { libraryMode: 'saved' })}
                  onOpenTracker={(id: string) => navigateTo('tracker', { thesisId: id })}
                  onThesisUpdated={(updated) => {
                    cacheSessionThesis(updated);
                    setActiveThesis(updated);
                    void refreshOrgTheses();
                  }}
                  onCloneReference={() => void handleCloneReference()}
                  isCloningRef={isCloningRef}
                  onOpenCrossModule={handleCrossModuleNavigate}
                />
              ) : urlThesisId ? (
                <EmptyState
                  icon={Search}
                  title="Thesis Not Found"
                  description={`Thesis "${urlThesisId}" was not found or is unavailable in this workspace.`}
                  action={
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button variant="primary" className="interactive-press" onClick={() => navigateTo('tracker')}>
                        Open Thesis Tracker
                      </Button>
                      <Button variant="secondary" className="interactive-press" onClick={() => navigateTo('library', { libraryMode: 'saved' })}>
                        Open Research Library
                      </Button>
                      <Button variant="ghost" className="interactive-press" onClick={() => setThesisRetryNonce((n) => n + 1)}>
                        Retry
                      </Button>
                    </div>
                  }
                />
              ) : (
                <ResearchLibraryView
                  orgTheses={orgTheses}
                  referenceCase={referenceCaseSummary}
                  isCloningRef={isCloningRef}
                  onOpenThesis={(id) => void handleOpenThesis(id)}
                  onCloneReference={() => void handleCloneReference()}
                  onDeleteThesis={(id) => void handleDeleteThesis(id)}
                  onCreateNew={() => navigateTo('new-thesis')}
                  initialMode={libraryMode}
                  onModeChange={setLibraryMode}
                />
              )
            )}

            {activeView === 'research-workspace' && <LiveResearchWorkspaceView />}

            {activeView === 'sauce' && (
              <SauceDeskView
                theses={orgTheses}
                initialIndustry={urlSauceIndustry}
                initialTab={urlSauceTab}
                onStateChange={handleSauceStateChange}
                onOpenThesis={(id) => void handleOpenThesis(id)}
                onThesesChanged={() => void refreshOrgTheses()}
              />
            )}

          {activeView === 'tracker' && (
            <ThesisTrackerView
              theses={orgTheses}
              referenceCase={referenceCaseSummary}
              isCloningRef={isCloningRef}
              initialThesisId={moduleLaunchContext.thesisId || parsedRoute.thesisId}
              onNavigateModule={handleCrossModuleNavigate}
              onOpenThesis={(id) => void handleOpenThesis(id)}
              onCreateNew={() => navigateTo('new-thesis')}
              onCloneReference={() => void handleCloneReference()}
              onOpenReference={() => void handleOpenThesis(referenceCaseSummary.id)}
            />
          )}

          {activeView === 'commercial-signals' && (
            <CommercialSignalRadarView
              launchContext={moduleLaunchContext}
              orgTheses={orgTheses}
              onNavigateModule={handleCrossModuleNavigate}
            />
          )}

          {activeView === 'deal-intelligence' && (
            <DealIntelligenceView
              launchContext={moduleLaunchContext}
              orgTheses={orgTheses}
              onNavigateModule={handleCrossModuleNavigate}
            />
          )}

          {activeView === 'financial-modelling' && (
            <IcFinancialModellingView
              launchContext={moduleLaunchContext}
              onNavigateModule={handleCrossModuleNavigate}
            />
          )}

          {activeView === 'ic-pack' && (
            <IcPackExportsView
              launchContext={moduleLaunchContext}
              orgTheses={orgTheses}
              onNavigateModule={handleCrossModuleNavigate}
            />
          )}

          {activeView === 'security' && <SecurityTrustCentreView />}

          {activeView === 'company-profiles' && (
            <CompanyProfilesV4View
              onOpenReferenceBenchmark={() => void handleOpenThesis(referenceCaseSummary.id, 'companies')}
              onOpenCrossModule={handleCrossModuleNavigate}
            />
          )}

          {activeView === 'fund-dna' && <FundDnaStudioView />}

          {activeView === 'demand-gaps' && <DemandGapsView />}

          {activeView === 'providers' && <ProviderCenterV4View />}

          {activeView === 'rubrics' && <RubricStudioView />}

          {activeView === 'backtest' && <BacktestLabView />}

          {activeView === 'sources' && <SourceConnectionCenterView />}

          {activeView === 'radar' && (
            <DiscoveryRadarView
              runResult={runResult}
              mandate={mandate}
              workspaceName={isSauceActive ? 'Sauce.vc Workspace' : activeWorkspace.name}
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
              onOpenReferenceBenchmark={() => void handleOpenThesis(referenceCaseSummary.id, 'companies')}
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
      </div>

      {/* Sauce.vc Institutional Workspace Transition Overlay */}
      <SauceWorkspaceTransitionOverlay
        visible={sauceTransitionOpen}
        onComplete={() => setSauceTransitionOpen(false)}
      />

      {/* "+ New Thesis Workspace" Modal */}
      {newWsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1B18]/35 backdrop-blur-sm sauce-overlay-enter"
          onClick={() => setNewWsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Create New Thesis Workspace"
        >
          <div
            ref={newWsCardRef}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_24px_60px_-18px_rgba(28,27,24,0.22)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E6E1D6] flex items-center justify-between bg-[#F5F2EB]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-[#254EDB]/10 border border-[#254EDB]/20 flex items-center justify-center text-[#254EDB]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#1C1B18]">
                    Create New Thesis Workspace
                  </h3>
                  <p className="text-[11px] text-[#7D786F]">
                    Isolated startup universe, pipeline CRM, deal owners &amp; notes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewWsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#EFECE4] text-[#4F4C45] hover:text-[#1C1B18] interactive-press"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateWorkspace(e)} className="p-5 space-y-3.5">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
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
                        className={`p-2.5 rounded-xl border text-left interactive-press ${
                          selected
                            ? 'bg-[#254EDB]/[0.06] border-[#254EDB] text-[#1C1B18]'
                            : 'bg-[#F5F2EB] border-[#E6E1D6] text-[#4F4C45] hover:border-[#D5CFC2]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">{tpl.label}</div>
                        <div className="text-[10px] font-mono text-[#254EDB] mt-1">{tpl.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                    Workspace Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="e.g. Early-Stage Consumer Workspace"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1C1B18] placeholder:text-[#8A847A] focus:outline-none focus:border-[#254EDB]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                    Fund Entity Name
                  </label>
                  <input
                    type="text"
                    value={newWsFundName}
                    onChange={(e) => setNewWsFundName(e.target.value)}
                    placeholder="e.g. Institutional Fund I"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                    Stage Focus
                  </label>
                  <select
                    value={newWsStage}
                    onChange={(e) => setNewWsStage(e.target.value as SourcingStage)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                  >
                    <option value="Pre-Seed">Pre-Seed</option>
                    <option value="Seed">Seed</option>
                    <option value="Series A">Series A</option>
                    <option value="Series B">Series B</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                    Geography
                  </label>
                  <input
                    type="text"
                    value={newWsGeo}
                    onChange={(e) => setNewWsGeo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                    Target Check
                  </label>
                  <input
                    type="text"
                    value={newWsCheck}
                    onChange={(e) => setNewWsCheck(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs font-mono text-[#1C1B18] focus:outline-none focus:border-[#254EDB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-[#7D786F] mb-1">
                  Core Thesis Statement
                </label>
                <textarea
                  rows={2}
                  value={newWsThesis}
                  onChange={(e) => setNewWsThesis(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-xs text-[#1C1B18] leading-relaxed focus:outline-none focus:border-[#254EDB]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6E1D6]">
                <button
                  type="button"
                  onClick={() => setNewWsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#EFECE4] hover:bg-[#E6E1D6] text-xs font-medium text-[#4F4C45] interactive-press"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#254EDB] hover:bg-[#1E3FB3] text-white font-semibold text-xs interactive-press"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Launch Fund Workspace
                </button>
              </div>
            </form>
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
        isSauceActive={isSauceActive}
        dossiers={runResult?.rankedDossiers ?? []}
        onSwitchWorkspace={(id) => void handleSwitchWorkspace(id)}
        onActivateSauce={() => void handleActivateSauceWorkspace()}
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
        principal={principal}
        storageMode={storageMode}
        onPrincipalChange={setPrincipal}
        activeEntityId={selectedDossier?.id}
        activeEntityName={selectedDossier?.candidate.companyName ?? activeWorkspace.name}
        activeView={activeView}
        contextSummary={`Workspace "${activeWorkspace.name}" · Mandate: ${mandate.mandateTitle} (${mandate.stageFocus}, ${mandate.geographyFocus}) · ${candidates.length} tracked startups · ${tier1Count} Tier-1 gems · ${hypeCount} hype traps filtered.`}
        uxLayer={uxLayer}
        onUxLayerChange={setUxLayer}
      />

      {/* Zero-CLS Floating Toast */}
      <GlobalThesisSearch onOpenDesk={(industry, tab) => navigateTo('sauce', { industry, tab })} />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 toast-enter shadow-[0_12px_32px_-12px_rgba(28,27,24,0.18),0_2px_6px_-2px_rgba(28,27,24,0.06)] border bg-white/95 backdrop-blur-md max-w-sm pl-3.5 pr-2.5 py-2.5 rounded-xl text-xs font-medium text-[#1C1B18] flex items-center gap-2.5 ${
            toast.tone === 'ok'
              ? 'border-[#E6E1D6] ring-1 ring-[#157363]/15'
              : 'border-[#BE123C]/30'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full shrink-0 ${
              toast.tone === 'ok' ? 'bg-[#157363]' : 'bg-[#BE123C]'
            }`}
          />
          <span className="leading-snug flex-1 min-w-0">{toast.text}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="inline-flex items-center justify-center h-6 w-6 rounded-md text-[#7D786F] hover:text-[#1C1B18] hover:bg-[#EFECE4] transition-colors shrink-0 interactive-press"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
