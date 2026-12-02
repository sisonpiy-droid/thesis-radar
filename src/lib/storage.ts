import {
  DEFAULT_DIGEST_SCHEDULE,
  DEFAULT_FIRM_BRANDING,
  DEFAULT_MANDATE,
  DEFAULT_TEAM_ROSTER,
  DEFAULT_WEBHOOK_CONFIG,
  STARTER_CANDIDATES,
  createInitialWorkspaces,
} from './radar/presets';
import type {
  FirmBranding,
  FundWorkspace,
  LaunchChecklistProgress,
  LlmConfig,
  PipelineStatus,
  SourcingMandate,
  StartupCandidateInput,
  TeamMember,
  WebhookConfig,
  WebhookDeliveryLog,
  WeeklyDigestSchedule,
} from './radar/types';

const KEYS = {
  hasWorked: 'thesisradar_v1_has_worked',
  mandate: 'thesisradar_v1_mandate',
  candidates: 'thesisradar_v1_candidates',
  pipelineStatuses: 'thesisradar_v1_pipeline_statuses',
  webhookConfig: 'thesisradar_v1_webhook_config',
  webhookLogs: 'thesisradar_v1_webhook_logs',
  llmSession: 'thesisradar_v1_llm_session',
  // Multi-fund SaaS v2 keys
  workspaces: 'thesisradar_v2_workspaces',
  activeWorkspaceId: 'thesisradar_v2_active_workspace_id',
  teamRoster: 'thesisradar_v2_team_roster',
  digestSchedule: 'thesisradar_v2_digest_schedule',
  firmBranding: 'thesisradar_v2_firm_branding',
  checklist: 'thesisradar_v2_launch_checklist',
};

const DEFAULT_CHECKLIST: LaunchChecklistProgress = {
  configuredMandate: false,
  scoutedOrScanned: false,
  assignedOwner: false,
  movedDeal: false,
};

function readJson<T>(storage: Storage | undefined, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(storage: Storage | undefined, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeMandate(saved?: Partial<SourcingMandate> | null): SourcingMandate {
  if (!saved) return { ...DEFAULT_MANDATE };
  return {
    ...DEFAULT_MANDATE,
    ...saved,
    positiveKeywords: Array.isArray(saved.positiveKeywords)
      ? saved.positiveKeywords
      : DEFAULT_MANDATE.positiveKeywords,
    antiThesisExclusions: Array.isArray(saved.antiThesisExclusions)
      ? saved.antiThesisExclusions
      : DEFAULT_MANDATE.antiThesisExclusions,
  };
}

function normalizeWorkspace(ws: Partial<FundWorkspace>, idx: number): FundWorkspace {
  const mandate = normalizeMandate(ws.mandate);
  return {
    id: ws.id || `ws-custom-${idx + 1}`,
    name: ws.name?.trim() || `${mandate.fundName} (${mandate.stageFocus})`,
    badge: ws.badge?.trim() || `${mandate.geographyFocus} · ${mandate.stageFocus}`,
    createdAt: ws.createdAt || new Date().toISOString(),
    mandate,
    candidates:
      Array.isArray(ws.candidates) && ws.candidates.length > 0
        ? ws.candidates
        : STARTER_CANDIDATES.map((c) => ({ ...c })),
    pipelineStatuses:
      ws.pipelineStatuses && typeof ws.pipelineStatuses === 'object' ? ws.pipelineStatuses : {},
    dealOwners: ws.dealOwners && typeof ws.dealOwners === 'object' ? ws.dealOwners : {},
    dealNotes: ws.dealNotes && typeof ws.dealNotes === 'object' ? ws.dealNotes : {},
    webhookConfig: ws.webhookConfig
      ? { ...DEFAULT_WEBHOOK_CONFIG, ...ws.webhookConfig }
      : { ...DEFAULT_WEBHOOK_CONFIG },
    webhookLogs: Array.isArray(ws.webhookLogs) ? ws.webhookLogs.slice(0, 30) : [],
  };
}

export function loadHasWorked(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(KEYS.hasWorked) === 'true';
}

export function saveHasWorked(val: boolean): void {
  if (typeof window === 'undefined') return;
  if (val) {
    window.localStorage.setItem(KEYS.hasWorked, 'true');
  } else {
    window.localStorage.removeItem(KEYS.hasWorked);
  }
}

/* -------------------------------------------------------------------------- */
/* Multi-Fund Workspaces                                                      */
/* -------------------------------------------------------------------------- */

export function loadWorkspaces(): FundWorkspace[] {
  if (typeof window === 'undefined') return createInitialWorkspaces();
  const saved = readJson<FundWorkspace[] | null>(window.localStorage, KEYS.workspaces, null);
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.map((ws, i) => normalizeWorkspace(ws, i));
  }

  // Graceful migration from v1 single-workspace storage if user customized v1 data
  const initial = createInitialWorkspaces();
  const legacyMandate = readJson<Partial<SourcingMandate> | null>(
    window.localStorage,
    KEYS.mandate,
    null
  );
  const legacyCandidates = readJson<StartupCandidateInput[] | null>(
    window.localStorage,
    KEYS.candidates,
    null
  );
  const legacyStatuses = readJson<Record<string, PipelineStatus> | null>(
    window.localStorage,
    KEYS.pipelineStatuses,
    null
  );
  const legacyWebhook = readJson<Partial<WebhookConfig> | null>(
    window.localStorage,
    KEYS.webhookConfig,
    null
  );

  if (legacyMandate || legacyCandidates || legacyStatuses || legacyWebhook) {
    initial[0] = {
      ...initial[0],
      mandate: legacyMandate ? normalizeMandate(legacyMandate) : initial[0].mandate,
      candidates:
        Array.isArray(legacyCandidates) && legacyCandidates.length > 0
          ? legacyCandidates
          : initial[0].candidates,
      pipelineStatuses: legacyStatuses
        ? { ...initial[0].pipelineStatuses, ...legacyStatuses }
        : initial[0].pipelineStatuses,
      webhookConfig: legacyWebhook
        ? { ...DEFAULT_WEBHOOK_CONFIG, ...legacyWebhook }
        : initial[0].webhookConfig,
    };
  }

  return initial;
}

export function saveWorkspaces(workspaces: FundWorkspace[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = workspaces.map((ws) => ({
    ...ws,
    webhookLogs: ws.webhookLogs.slice(0, 30),
  }));
  writeJson(window.localStorage, KEYS.workspaces, trimmed);
}

export function loadActiveWorkspaceId(workspaces: FundWorkspace[]): string {
  if (typeof window === 'undefined') return workspaces[0]?.id ?? 'ws-copperline-ai';
  const saved = window.localStorage.getItem(KEYS.activeWorkspaceId);
  if (saved && workspaces.some((w) => w.id === saved)) {
    return saved;
  }
  return workspaces[0]?.id ?? 'ws-copperline-ai';
}

export function saveActiveWorkspaceId(id: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.activeWorkspaceId, id);
}

/* -------------------------------------------------------------------------- */
/* Firm Team Roster, Digest Schedule, White-Label Branding & Launch Checklist */
/* -------------------------------------------------------------------------- */

export function loadTeamRoster(): TeamMember[] {
  if (typeof window === 'undefined') return DEFAULT_TEAM_ROSTER;
  const saved = readJson<TeamMember[] | null>(window.localStorage, KEYS.teamRoster, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_TEAM_ROSTER;
}

export function saveTeamRoster(roster: TeamMember[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.teamRoster, roster);
}

export function loadDigestSchedule(): WeeklyDigestSchedule {
  if (typeof window === 'undefined') return DEFAULT_DIGEST_SCHEDULE;
  const saved = readJson<Partial<WeeklyDigestSchedule>>(
    window.localStorage,
    KEYS.digestSchedule,
    {}
  );
  return { ...DEFAULT_DIGEST_SCHEDULE, ...saved };
}

export function saveDigestSchedule(schedule: WeeklyDigestSchedule): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.digestSchedule, schedule);
}

export function loadFirmBranding(): FirmBranding {
  if (typeof window === 'undefined') return DEFAULT_FIRM_BRANDING;
  const saved = readJson<Partial<FirmBranding>>(window.localStorage, KEYS.firmBranding, {});
  return { ...DEFAULT_FIRM_BRANDING, ...saved };
}

export function saveFirmBranding(branding: FirmBranding): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.firmBranding, branding);
}

export function loadChecklistProgress(): LaunchChecklistProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_CHECKLIST };
  const saved = readJson<Partial<LaunchChecklistProgress>>(
    window.localStorage,
    KEYS.checklist,
    {}
  );
  return { ...DEFAULT_CHECKLIST, ...saved };
}

export function saveChecklistProgress(progress: LaunchChecklistProgress): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.checklist, progress);
}

/* -------------------------------------------------------------------------- */
/* Legacy Single-Workspace Accessors (Preserved for Compatibility)            */
/* -------------------------------------------------------------------------- */

export function loadMandate(): SourcingMandate {
  if (typeof window === 'undefined') return DEFAULT_MANDATE;
  const saved = readJson<Partial<SourcingMandate>>(window.localStorage, KEYS.mandate, {});
  return normalizeMandate(saved);
}

export function saveMandate(mandate: SourcingMandate): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.mandate, mandate);
}

export function loadCandidates(): StartupCandidateInput[] {
  if (typeof window === 'undefined') return STARTER_CANDIDATES;
  const saved = readJson<StartupCandidateInput[] | null>(
    window.localStorage,
    KEYS.candidates,
    null
  );
  return Array.isArray(saved) && saved.length > 0 ? saved : STARTER_CANDIDATES;
}

export function saveCandidates(list: StartupCandidateInput[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.candidates, list);
}

export function loadPipelineStatuses(): Record<string, PipelineStatus> {
  if (typeof window === 'undefined') return {};
  return readJson<Record<string, PipelineStatus>>(window.localStorage, KEYS.pipelineStatuses, {});
}

export function savePipelineStatuses(map: Record<string, PipelineStatus>): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.pipelineStatuses, map);
}

export function loadWebhookConfig(): WebhookConfig {
  if (typeof window === 'undefined') return DEFAULT_WEBHOOK_CONFIG;
  const saved = readJson<Partial<WebhookConfig>>(window.localStorage, KEYS.webhookConfig, {});
  return { ...DEFAULT_WEBHOOK_CONFIG, ...saved };
}

export function saveWebhookConfig(cfg: WebhookConfig): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.webhookConfig, cfg);
}

export function loadWebhookLogs(): WebhookDeliveryLog[] {
  if (typeof window === 'undefined') return [];
  const saved = readJson<WebhookDeliveryLog[]>(window.localStorage, KEYS.webhookLogs, []);
  return Array.isArray(saved) ? saved : [];
}

export function saveWebhookLogs(logs: WebhookDeliveryLog[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.webhookLogs, logs.slice(0, 30));
}

export function loadSessionLlmConfig(): LlmConfig {
  if (typeof window === 'undefined') return { provider: 'local', apiKey: '', model: '' };
  return readJson<LlmConfig>(window.sessionStorage, KEYS.llmSession, {
    provider: 'local',
    apiKey: '',
    model: '',
  });
}

export function saveSessionLlmConfig(cfg: LlmConfig): void {
  if (typeof window === 'undefined') return;
  if (cfg.provider === 'local') {
    window.sessionStorage.removeItem(KEYS.llmSession);
  } else {
    writeJson(window.sessionStorage, KEYS.llmSession, cfg);
  }
}

/* -------------------------------------------------------------------------- */
/* Multi-Fund Workspace Export & Import                                       */
/* -------------------------------------------------------------------------- */

export function exportRadarWorkspace(params: {
  workspaces: FundWorkspace[];
  activeWorkspaceId: string;
  teamRoster: TeamMember[];
  digestSchedule: WeeklyDigestSchedule;
  firmBranding: FirmBranding;
}): string {
  const active =
    params.workspaces.find((w) => w.id === params.activeWorkspaceId) ?? params.workspaces[0];
  return JSON.stringify(
    {
      schema: 'thesis-radar-workspace-v2',
      exportedAt: new Date().toISOString(),
      activeWorkspaceId: params.activeWorkspaceId,
      workspaces: params.workspaces,
      teamRoster: params.teamRoster,
      digestSchedule: params.digestSchedule,
      firmBranding: params.firmBranding,
      mandate: active?.mandate,
      candidates: active?.candidates,
      pipelineStatuses: active?.pipelineStatuses,
      webhookConfig: active?.webhookConfig,
    },
    null,
    2
  );
}

export function importRadarWorkspace(rawJson: string): {
  ok: boolean;
  message: string;
  workspaces?: FundWorkspace[];
  activeWorkspaceId?: string;
  teamRoster?: TeamMember[];
  digestSchedule?: WeeklyDigestSchedule;
  firmBranding?: FirmBranding;
  mandate?: SourcingMandate;
  candidates?: StartupCandidateInput[];
  pipelineStatuses?: Record<string, PipelineStatus>;
  webhookConfig?: WebhookConfig;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, message: 'Invalid JSON workspace bundle.' };
    }

    if (Array.isArray(parsed.workspaces) && parsed.workspaces.length > 0) {
      const workspaces = parsed.workspaces.map((ws: Partial<FundWorkspace>, i: number) =>
        normalizeWorkspace(ws, i)
      );
      const activeWorkspaceId =
        typeof parsed.activeWorkspaceId === 'string' &&
        workspaces.some((w: FundWorkspace) => w.id === parsed.activeWorkspaceId)
          ? parsed.activeWorkspaceId
          : workspaces[0].id;

      return {
        ok: true,
        message: `Imported ${workspaces.length} fund workspace${workspaces.length === 1 ? '' : 's'}, team roster & firm branding.`,
        workspaces,
        activeWorkspaceId,
        teamRoster:
          Array.isArray(parsed.teamRoster) && parsed.teamRoster.length > 0
            ? parsed.teamRoster
            : undefined,
        digestSchedule: parsed.digestSchedule
          ? { ...DEFAULT_DIGEST_SCHEDULE, ...parsed.digestSchedule }
          : undefined,
        firmBranding: parsed.firmBranding
          ? { ...DEFAULT_FIRM_BRANDING, ...parsed.firmBranding }
          : undefined,
      };
    }

    const mandate = parsed.mandate ? normalizeMandate(parsed.mandate) : undefined;
    const candidates = Array.isArray(parsed.candidates) ? parsed.candidates : undefined;
    const pipelineStatuses =
      parsed.pipelineStatuses && typeof parsed.pipelineStatuses === 'object'
        ? parsed.pipelineStatuses
        : undefined;
    const webhookConfig = parsed.webhookConfig
      ? { ...DEFAULT_WEBHOOK_CONFIG, ...parsed.webhookConfig }
      : undefined;

    if (!mandate && !candidates && !webhookConfig) {
      return { ok: false, message: 'No ThesisRadar configuration keys found.' };
    }

    return {
      ok: true,
      message: 'Imported ThesisRadar mandate, sourcing list, and pipeline state.',
      mandate,
      candidates,
      pipelineStatuses,
      webhookConfig,
    };
  } catch {
    return { ok: false, message: 'Could not parse JSON configuration.' };
  }
}

export function resetAllRadarData(): void {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  window.sessionStorage.removeItem(KEYS.llmSession);
}
