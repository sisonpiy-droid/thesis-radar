import {
  DEFAULT_MANDATE,
  DEFAULT_WEBHOOK_CONFIG,
  STARTER_CANDIDATES,
} from './radar/presets';
import type {
  LlmConfig,
  PipelineStatus,
  SourcingMandate,
  StartupCandidateInput,
  WebhookConfig,
  WebhookDeliveryLog,
} from './radar/types';

const KEYS = {
  hasWorked: 'thesisradar_v1_has_worked',
  mandate: 'thesisradar_v1_mandate',
  candidates: 'thesisradar_v1_candidates',
  pipelineStatuses: 'thesisradar_v1_pipeline_statuses',
  webhookConfig: 'thesisradar_v1_webhook_config',
  webhookLogs: 'thesisradar_v1_webhook_logs',
  llmSession: 'thesisradar_v1_llm_session',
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

export function loadMandate(): SourcingMandate {
  if (typeof window === 'undefined') return DEFAULT_MANDATE;
  const saved = readJson<Partial<SourcingMandate>>(window.localStorage, KEYS.mandate, {});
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

export function saveMandate(mandate: SourcingMandate): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.mandate, mandate);
}

export function loadCandidates(): StartupCandidateInput[] {
  if (typeof window === 'undefined') return STARTER_CANDIDATES;
  const saved = readJson<StartupCandidateInput[] | null>(window.localStorage, KEYS.candidates, null);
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

export function exportRadarWorkspace(params: {
  mandate: SourcingMandate;
  candidates: StartupCandidateInput[];
  pipelineStatuses: Record<string, PipelineStatus>;
  webhookConfig: WebhookConfig;
}): string {
  return JSON.stringify(
    {
      schema: 'thesis-radar-workspace-v1',
      exportedAt: new Date().toISOString(),
      ...params,
    },
    null,
    2
  );
}

export function importRadarWorkspace(rawJson: string): {
  ok: boolean;
  message: string;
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
    const mandate = parsed.mandate ? { ...DEFAULT_MANDATE, ...parsed.mandate } : undefined;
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
