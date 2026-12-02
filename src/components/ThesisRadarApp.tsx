'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Radar,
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
} from 'lucide-react';
import {
  DEFAULT_MANDATE,
  DEFAULT_WEBHOOK_CONFIG,
  STARTER_CANDIDATES,
} from '@/lib/radar/presets';
import {
  exportRadarWorkspace,
  importRadarWorkspace,
  loadCandidates,
  loadHasWorked,
  loadMandate,
  loadPipelineStatuses,
  loadSessionLlmConfig,
  loadWebhookConfig,
  loadWebhookLogs,
  resetAllRadarData,
  saveCandidates,
  saveHasWorked,
  saveMandate,
  savePipelineStatuses,
  saveSessionLlmConfig,
  saveWebhookConfig,
  saveWebhookLogs,
} from '@/lib/storage';
import type {
  DiscoveryRunResult,
  EvalReport,
  LlmConfig,
  PipelineStatus,
  RankedStartupDossier,
  SourcingMandate,
  StartupCandidateInput,
  WebhookConfig,
  WebhookDeliveryLog,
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

interface ThesisRadarAppProps {
  evalReport: EvalReport;
}

const NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'guide', label: 'Home', shortLabel: 'Home', icon: Compass },
  { id: 'radar', label: 'Discovery Radar', shortLabel: 'Radar', icon: Radar },
  { id: 'scout', label: 'Live Scout & CSV', shortLabel: 'Live Scout', icon: Globe },
  { id: 'pipeline', label: 'Pipeline CRM', shortLabel: 'Pipeline', icon: Kanban },
  { id: 'integrations', label: 'Integrations', shortLabel: 'Integrations', icon: Webhook },
  { id: 'evals', label: 'Research & Evals', shortLabel: 'Evals', icon: FlaskConical },
  { id: 'architecture', label: 'Architecture', shortLabel: 'Arch', icon: Cpu },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SlidersHorizontal },
];

function inferTargetFromQuickInput(raw: string, explicitName?: string): LiveScoutPayload {
  const trimmed = raw.trim();
  const isGithubShorthand =
    /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(trimmed) ||
    trimmed.toLowerCase().includes('github.com/');

  let githubRepo: string | undefined;
  let websiteUrl: string | undefined;
  let inferredName = explicitName?.trim() || '';

  if (isGithubShorthand) {
    const cleaned = trimmed
      .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');
    const parts = cleaned.split('/').filter(Boolean);
    githubRepo = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : cleaned;
    if (!inferredName) {
      inferredName = parts
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');
    }
  } else {
    websiteUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (!inferredName) {
      try {
        const host = new URL(websiteUrl).hostname.replace(/^www\./i, '');
        const base = host.split('.')[0] || host;
        inferredName = base.charAt(0).toUpperCase() + base.slice(1);
      } catch {
        inferredName = trimmed;
      }
    }
  }

  return {
    companyName: inferredName || 'Scouted Startup',
    websiteUrl,
    githubRepo,
    stage: 'Seed',
  };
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

export function ThesisRadarApp({ evalReport }: ThesisRadarAppProps) {
  // Default home view is 'guide' until user activates via real work
  const [activeView, setActiveView] = useState<ActiveView>('guide');
  const [mandate, setMandate] = useState<SourcingMandate>(DEFAULT_MANDATE);
  const [candidates, setCandidates] = useState<StartupCandidateInput[]>(STARTER_CANDIDATES);
  const [pipelineStatuses, setPipelineStatuses] = useState<Record<string, PipelineStatus>>({});
  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>(DEFAULT_WEBHOOK_CONFIG);
  const [webhookLogs, setWebhookLogs] = useState<WebhookDeliveryLog[]>([]);
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    provider: 'local',
    apiKey: '',
    model: '',
  });

  const [runResult, setRunResult] = useState<DiscoveryRunResult | null>(null);
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);
  const [lastScoutResult, setLastScoutResult] = useState<LiveScoutResponse | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isScouting, setIsScouting] = useState(false);
  const [isDispatchingWebhook, setIsDispatchingWebhook] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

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
    const savedMandate = loadMandate();
    const savedCandidates = loadCandidates();
    const savedStatuses = loadPipelineStatuses();
    const savedWhCfg = loadWebhookConfig();
    const savedWhLogs = loadWebhookLogs();
    const savedLlm = loadSessionLlmConfig();
    const hasWorked = loadHasWorked();

    setMandate(savedMandate);
    setCandidates(savedCandidates);
    setPipelineStatuses(savedStatuses);
    setWebhookConfig(savedWhCfg);
    setWebhookLogs(savedWhLogs);
    setLlmConfig(savedLlm);

    if (hasWorked) {
      setActiveView('radar');
    } else {
      setActiveView('guide');
    }

    // Hydrate live telemetry strip silently without activating onboarding
    void (async () => {
      setIsScanning(true);
      try {
        const res = await fetch('/api/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mandate: savedMandate,
            candidates: savedCandidates,
            pipelineStatuses: savedStatuses,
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
  }, []);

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

  const handleUpdateMandate = useCallback((next: SourcingMandate) => {
    setMandate(next);
    saveMandate(next);
  }, []);

  const handleApplyMandateAndScan = useCallback(
    async (next: SourcingMandate) => {
      setMandate(next);
      saveMandate(next);
      markWorked();
      await executeDiscoveryScan({ mandateOverride: next });
      setActiveView('radar');
    },
    [executeDiscoveryScan, markWorked]
  );

  const handleRunFullScanFromUser = useCallback(
    async (enableLiveHarvest = false) => {
      markWorked();
      await executeDiscoveryScan({ enableLiveHarvest });
      setActiveView('radar');
    },
    [executeDiscoveryScan, markWorked]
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

        // Add/replace candidate in workspace list & re-rank
        const nextCandidates = [
          scoutRes.candidate,
          ...candidates.filter(
            (c) =>
              c.id !== scoutRes.candidate.id &&
              c.companyName.toLowerCase() !== scoutRes.candidate.companyName.toLowerCase()
          ),
        ];
        setCandidates(nextCandidates);
        saveCandidates(nextCandidates);

        const updatedRun = await executeDiscoveryScan({
          candidatesOverride: nextCandidates,
          silent: true,
        });

        // Patch full live-scouted dossier telemetry onto matching dossier in runResult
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
    [mandate, llmConfig, candidates, markWorked, executeDiscoveryScan, showToast]
  );

  const handleQuickScout = useCallback(
    async ({ target, companyName }: { target: string; companyName?: string }) => {
      const payload = inferTargetFromQuickInput(target, companyName);
      await handleScoutTarget(payload, true);
    },
    [handleScoutTarget]
  );

  const handleImportCsvCandidates = useCallback(
    async (rows: StartupCandidateInput[]) => {
      if (!rows.length) return;
      const merged = [...rows, ...candidates];
      setCandidates(merged);
      saveCandidates(merged);
      markWorked();
      await executeDiscoveryScan({ candidatesOverride: merged });
      setActiveView('radar');
    },
    [candidates, markWorked, executeDiscoveryScan]
  );

  const handleRemoveCandidate = useCallback(
    (id: string) => {
      const next = candidates.filter((c) => c.id !== id);
      const safeNext = next.length > 0 ? next : STARTER_CANDIDATES;
      setCandidates(safeNext);
      saveCandidates(safeNext);
      void executeDiscoveryScan({ candidatesOverride: safeNext, silent: true });
    },
    [candidates, executeDiscoveryScan]
  );

  const handleResetCandidates = useCallback(() => {
    setCandidates(STARTER_CANDIDATES);
    saveCandidates(STARTER_CANDIDATES);
    void executeDiscoveryScan({ candidatesOverride: STARTER_CANDIDATES });
  }, [executeDiscoveryScan]);

  const handleUpdatePipelineStatus = useCallback(
    (dossierId: string, status: PipelineStatus) => {
      const next = { ...pipelineStatuses, [dossierId]: status };
      setPipelineStatuses(next);
      savePipelineStatuses(next);
      markWorked();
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
    [pipelineStatuses, markWorked, showToast]
  );

  const handleDownloadDigest = useCallback(() => {
    if (!runResult) return;
    const slug = mandate.fundName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `thesisradar-partner-digest-${slug}.html`,
      runResult.weeklyDigestHtml,
      'text/html;charset=utf-8'
    );
    showToast('Downloaded printable Weekly Partner Digest (HTML)');
  }, [runResult, mandate.fundName, showToast]);

  const handleExportCsv = useCallback(() => {
    if (!runResult) return;
    const slug = mandate.fundName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `thesisradar-affinity-crm-${slug}.csv`,
      runResult.affinityCrmCsv,
      'text/csv;charset=utf-8'
    );
    showToast('Exported Affinity CRM CSV');
  }, [runResult, mandate.fundName, showToast]);

  const handleCopySlackAlert = useCallback(() => {
    if (!runResult) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(runResult.slackAlertMarkdown);
      showToast('Copied Slack sourcing alert to clipboard');
    }
  }, [runResult, showToast]);

  const handleUpdateWebhookConfig = useCallback((cfg: WebhookConfig) => {
    setWebhookConfig(cfg);
    saveWebhookConfig(cfg);
  }, []);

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
        setWebhookLogs(nextLogs);
        saveWebhookLogs(nextLogs);
        showToast(logEntry.message, logEntry.ok ? 'ok' : 'err');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Webhook request failed.', 'err');
      } finally {
        setIsDispatchingWebhook(false);
      }
    },
    [webhookConfig, mandate, runResult, webhookLogs, showToast]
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
      mandate,
      candidates,
      pipelineStatuses,
      webhookConfig,
    });
    triggerFileDownload('thesisradar-workspace.json', json, 'application/json;charset=utf-8');
    showToast('Exported ThesisRadar workspace JSON');
  }, [mandate, candidates, pipelineStatuses, webhookConfig, showToast]);

  const handleImportWorkspace = useCallback(
    (rawJson: string) => {
      const res = importRadarWorkspace(rawJson);
      if (!res.ok) {
        showToast(res.message, 'err');
        return { ok: false, message: res.message };
      }
      const nextMandate = res.mandate ?? mandate;
      const nextCandidates = res.candidates ?? candidates;
      const nextStatuses = res.pipelineStatuses ?? pipelineStatuses;
      const nextWebhook = res.webhookConfig ?? webhookConfig;

      setMandate(nextMandate);
      saveMandate(nextMandate);
      setCandidates(nextCandidates);
      saveCandidates(nextCandidates);
      setPipelineStatuses(nextStatuses);
      savePipelineStatuses(nextStatuses);
      setWebhookConfig(nextWebhook);
      saveWebhookConfig(nextWebhook);

      void executeDiscoveryScan({
        mandateOverride: nextMandate,
        candidatesOverride: nextCandidates,
        statusesOverride: nextStatuses,
      });
      showToast(res.message);
      return { ok: true, message: res.message };
    },
    [mandate, candidates, pipelineStatuses, webhookConfig, executeDiscoveryScan, showToast]
  );

  const handleResetDefaults = useCallback(() => {
    resetAllRadarData();
    setMandate(DEFAULT_MANDATE);
    setCandidates(STARTER_CANDIDATES);
    setPipelineStatuses({});
    setWebhookConfig(DEFAULT_WEBHOOK_CONFIG);
    setWebhookLogs([]);
    setLlmConfig({ provider: 'local', apiKey: '', model: '' });
    setLastScoutResult(null);
    setActiveView('guide');
    void executeDiscoveryScan({
      mandateOverride: DEFAULT_MANDATE,
      candidatesOverride: STARTER_CANDIDATES,
      statusesOverride: {},
      llmOverride: { provider: 'local', apiKey: '', model: '' },
      silent: true,
    });
    showToast('Workspace reset to factory defaults');
  }, [executeDiscoveryScan, showToast]);

  const handleResetOnboarding = useCallback(() => {
    saveHasWorked(false);
    setActiveView('guide');
    showToast('Onboarding reset — Home Guide is active on next load');
  }, [showToast]);

  const tier1Count = runResult?.summary.tier1Count ?? 0;
  const hypeCount = runResult?.summary.hypeTrapsCaught ?? 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact Floating Top Command Pill Dock (NO Left Sidebar) */}
      <header className="sticky top-0 z-30 pt-3 px-3 sm:px-5 lg:px-8">
        <div className="max-w-[1440px] mx-auto space-y-2">
          {/* Row 1: Floating Command Pill Dock */}
          <div className="rounded-2xl bg-[#161310]/92 backdrop-blur-xl border border-[#2F2821] shadow-[0_12px_36px_rgba(0,0,0,0.48)] px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
            {/* Brand Identity */}
            <button
              type="button"
              onClick={() => setActiveView('guide')}
              className="flex items-center gap-2.5 shrink-0 group text-left"
            >
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#E07A5F] to-[#B8573E] flex items-center justify-center shadow-[0_0_16px_rgba(224,122,95,0.35)]">
                <Radar className="h-[18px] w-[18px] text-[#0E0C0A] stroke-[2.3]" />
              </div>
              <div className="leading-none">
                <div className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-[#F5EFE6] group-hover:text-[#E07A5F] transition">
                  ThesisRadar
                </div>
                <div className="text-[10px] font-mono text-[#857A6D] mt-0.5 hidden sm:block">
                  VC SOURCING TERMINAL
                </div>
              </div>
            </button>

            {/* Desktop Segmented Pill Nav */}
            <nav
              aria-label="Primary navigation"
              className="hidden xl:flex items-center gap-1 p-1 rounded-xl bg-[#100E0C] border border-[#26201B]"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                      active
                        ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold shadow-[0_2px_12px_rgba(224,122,95,0.3)]'
                        : 'text-[#B8ADA0] hover:text-[#F5EFE6] hover:bg-[#1E1915]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Compact Tablet Nav */}
            <nav
              aria-label="Compact navigation"
              className="hidden md:flex xl:hidden items-center gap-1 p-1 rounded-xl bg-[#100E0C] border border-[#26201B] overflow-x-auto"
            >
              {NAV_ITEMS.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition whitespace-nowrap ${
                      active
                        ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                        : 'text-[#B8ADA0] hover:text-[#F5EFE6] hover:bg-[#1E1915]'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls: Cmd+K + Mobile Drawer Trigger */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-xs text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                aria-label="Open command palette"
              >
                <Search className="h-3.5 w-3.5 text-[#E07A5F]" />
                <span className="hidden sm:inline">Quick Jump</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#120F0D] border border-[#2A241E] font-mono text-[10px] text-[#D4A373]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded-xl bg-[#211C17] border border-[#332B23] text-[#F5EFE6]"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Row 2: Live Sourcing Telemetry Strip */}
          <div className="rounded-xl bg-[#13100E]/92 backdrop-blur-md border border-[#26201B] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5EFE6]">
                <span className="h-2 w-2 rounded-full bg-[#2EC4B6]" />
                {mandate.fundName}
              </span>
              <span className="text-[#3A3128]">|</span>
              <span className="text-[#B8ADA0] truncate max-w-[240px] sm:max-w-[360px]">
                {mandate.mandateTitle}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#211C17] border border-[#2A241E] font-mono text-[10px] text-[#D4A373]">
                {mandate.stageFocus} · {mandate.geographyFocus}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {isScanning && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2EC4B6]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  SCANNING
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveView('radar')}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#E07A5F] hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                Tier-1 Gems: <strong>{tier1Count}</strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('radar')}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#E63946] hover:underline"
              >
                <ShieldAlert className="h-3 w-3" />
                Hype Filtered: <strong>{hypeCount}</strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-[11px] font-medium text-[#F5EFE6] transition"
              >
                <SlidersHorizontal className="h-3 w-3 text-[#D4A373]" />
                Customize Mandate
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 py-5 pb-12">
        {activeView === 'guide' && (
          <HowToUseView
            mandate={mandate}
            llmConfig={llmConfig}
            candidateCount={candidates.length}
            tier1Count={tier1Count}
            isScanning={isScanning}
            isScouting={isScouting}
            onQuickScout={handleQuickScout}
            onRunFullScan={() => handleRunFullScanFromUser(false)}
            onNavigate={setActiveView}
            onOpenPalette={() => setPaletteOpen(true)}
          />
        )}

        {activeView === 'radar' && (
          <DiscoveryRadarView
            runResult={runResult}
            mandate={mandate}
            pipelineStatuses={pipelineStatuses}
            selectedDossierId={selectedDossierId}
            isScanning={isScanning}
            onRunScan={handleRunFullScanFromUser}
            onSelectDossier={(d) => setSelectedDossierId(d.id)}
            onDownloadDigest={handleDownloadDigest}
            onExportCsv={handleExportCsv}
            onCopySlackAlert={handleCopySlackAlert}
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
            onUpdateStatus={handleUpdatePipelineStatus}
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
              setWebhookLogs([]);
              saveWebhookLogs([]);
            }}
            isDispatching={isDispatchingWebhook}
          />
        )}

        {activeView === 'evals' && <ResearchEvalsView evalReport={evalReport} />}

        {activeView === 'architecture' && <ArchitectureView />}

        {activeView === 'settings' && (
          <SettingsView
            mandate={mandate}
            llmConfig={llmConfig}
            onUpdateMandate={handleUpdateMandate}
            onApplyTemplateAndScan={handleApplyMandateAndScan}
            onUpdateLlmConfig={handleUpdateLlmConfig}
            onTestModel={handleTestModel}
            onExportWorkspace={handleExportWorkspace}
            onImportWorkspace={handleImportWorkspace}
            onResetDefaults={handleResetDefaults}
            onResetOnboarding={handleResetOnboarding}
          />
        )}
      </main>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-black/75 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] h-full bg-[#15120F] border-r border-[#2F2821] p-4 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#2A241E]">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-xl bg-[#E07A5F] flex items-center justify-center">
                    <Radar className="h-[18px] w-[18px] text-[#0E0C0A]" />
                  </div>
                  <span className="font-display font-bold text-[#F5EFE6]">ThesisRadar</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg bg-[#211C17] text-[#B8ADA0]"
                  aria-label="Close mobile menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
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
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                        active
                          ? 'bg-[#E07A5F] text-[#0E0C0A] font-semibold'
                          : 'text-[#B8ADA0] hover:bg-[#211C17] hover:text-[#F5EFE6]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#2A241E] text-xs text-[#857A6D] space-y-1">
              <div className="font-semibold text-[#F5EFE6]">{mandate.fundName}</div>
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
        runResult={runResult}
        onClose={() => setSelectedDossierId(null)}
        onUpdateStatus={handleUpdatePipelineStatus}
      />

      {/* Global Cmd+K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        dossiers={runResult?.rankedDossiers ?? []}
        onNavigate={setActiveView}
        onSelectDossier={(d) => setSelectedDossierId(d.id)}
        onRunScan={() => void handleRunFullScanFromUser(false)}
        onApplyMandate={(m) => void handleApplyMandateAndScan(m)}
        onDownloadDigest={handleDownloadDigest}
        onExportCsv={handleExportCsv}
      />

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium backdrop-blur-md ${
            toast.tone === 'ok'
              ? 'bg-[#171411]/95 border-[#2EC4B6]/50 text-[#F5EFE6]'
              : 'bg-[#1E1314]/95 border-[#E63946]/60 text-[#F5EFE6]'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full mr-2 ${
              toast.tone === 'ok' ? 'bg-[#2EC4B6]' : 'bg-[#E63946]'
            }`}
          />
          {toast.text}
        </div>
      )}
    </div>
  );
}
