// Project Ascension V3 — Normalized Relational Database Layer
// Supports:
//   1. PostgreSQL via pg.Pool when DATABASE_URL is configured (true production durability).
//   2. Normalized local SQLite (node:sqlite) for local dev/tests (NEVER a single-row JSONB app blob).
//   3. Honest configuration reporting: production without DATABASE_URL NEVER claims durable storage;
//      strict mode (ASCENSION_STRICT_DB=1) fails closed with DATABASE_NOT_CONFIGURED.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Pool } from 'pg';
import { APP_PLATFORM_CONFIG } from './appConfig';
import type {
  DatabasePoolStats,
  DatabaseRoundTripProbe,
  DatabaseStatus,
  StorageDurabilityMeta,
  WriteIntegrityMode,
} from './types';

export const SCHEMA_VERSION = '0002_ascension_v3_normalized';
export const V4_SCHEMA_VERSION = '0003_ascension_v4_intelligence';

export function getActiveSchemaVersion(): string {
  return V4_SCHEMA_VERSION;
}

function pgMigrationToSqliteDdl(pgSql: string): string {
  return pgSql
    .replace(/--[^\n]*/g, '')
    .replace(/\bTIMESTAMPTZ\b/gi, 'TEXT')
    .replace(/\bDEFAULT\s+NOW\(\)/gi, "DEFAULT (datetime('now'))")
    .replace(/\bBOOLEAN\b/gi, 'INTEGER')
    .replace(/\bDEFAULT\s+FALSE\b/gi, 'DEFAULT 0')
    .replace(/\bDEFAULT\s+TRUE\b/gi, 'DEFAULT 1')
    .replace(/\bNUMERIC\b/gi, 'REAL')
    .replace(/INSERT INTO ascension_schema_migrations\s*\(version\)\s*VALUES\s*\('([^']+)'\)\s*ON CONFLICT\s*\(version\)\s*DO NOTHING;/gi,
      "INSERT OR IGNORE INTO ascension_schema_migrations (version) VALUES ('$1');");
}

export interface SqlResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface RelationalDb {
  readonly kind: 'postgresql' | 'sqlite';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<SqlResult<T>>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: RelationalDb) => Promise<T>): Promise<T>;
}

const SQLITE_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS ascension_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  app_slug TEXT NOT NULL,
  retention_days INTEGER NOT NULL DEFAULT 365,
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memberships (
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  restricted_room_ids_json TEXT NOT NULL DEFAULT '[]',
  invited_by TEXT,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (org_id, user_id)
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  workflow_type TEXT NOT NULL,
  loop_type TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  objective TEXT NOT NULL,
  entity_id TEXT,
  restricted_room_id TEXT,
  state TEXT NOT NULL,
  idempotency_key TEXT,
  workflow_version TEXT NOT NULL,
  model_version TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  input_refs_json TEXT NOT NULL DEFAULT '{}',
  evidence_ids_json TEXT NOT NULL DEFAULT '[]',
  outputs_json TEXT NOT NULL DEFAULT '{}',
  validation_json TEXT NOT NULL DEFAULT '{}',
  budget_json TEXT NOT NULL DEFAULT '{}',
  resource_usage_json TEXT NOT NULL DEFAULT '{}',
  approval_required INTEGER NOT NULL DEFAULT 0,
  approval_reason TEXT,
  approved_by TEXT,
  approved_at TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 2,
  error_history_json TEXT NOT NULL DEFAULT '[]',
  follow_up_conditions_json TEXT NOT NULL DEFAULT '[]',
  lease_owner TEXT,
  lease_expires_at TEXT,
  checkpoint_step_index INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, idempotency_key)
);
CREATE TABLE IF NOT EXISTS agent_run_steps (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  step_index INTEGER NOT NULL,
  step_id TEXT NOT NULL,
  handler_key TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  iteration INTEGER NOT NULL,
  depends_on_json TEXT NOT NULL DEFAULT '[]',
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT,
  started_at TEXT,
  completed_at TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  evidence_ids_json TEXT NOT NULL DEFAULT '[]',
  telemetry_json TEXT NOT NULL DEFAULT '{}',
  error TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (run_id, step_id)
);
CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  canonical_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  restricted_room_id TEXT,
  attributes_json TEXT NOT NULL DEFAULT '{}',
  snapshots_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, canonical_key)
);
CREATE TABLE IF NOT EXISTS entity_edges (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  from_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  to_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  relation TEXT NOT NULL,
  epistemic_type TEXT NOT NULL,
  confidence REAL NOT NULL,
  evidence_ids_json TEXT NOT NULL DEFAULT '[]',
  valid_from TEXT NOT NULL,
  valid_until TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memory_items (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  layer TEXT NOT NULL,
  entity_id TEXT,
  restricted_room_id TEXT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_ref TEXT NOT NULL,
  immutable_original INTEGER NOT NULL DEFAULT 1,
  superseded_by TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS evidence_ledger (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  entity_id TEXT,
  restricted_room_id TEXT,
  claim TEXT NOT NULL,
  classification TEXT NOT NULL,
  source_url TEXT,
  document_ref TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_reliability INTEGER NOT NULL DEFAULT 50,
  section_ref TEXT,
  extraction_method TEXT NOT NULL,
  evidence_version INTEGER NOT NULL DEFAULT 1,
  published_at TEXT,
  retrieved_at TEXT NOT NULL,
  cited_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
  contradicts_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
  review_status TEXT NOT NULL DEFAULT 'unreviewed',
  content_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outcomes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  run_id TEXT,
  entity_id TEXT,
  category TEXT NOT NULL,
  metric_basis TEXT NOT NULL,
  recommendation_accepted INTEGER,
  rework_required INTEGER NOT NULL DEFAULT 0,
  baseline_minutes REAL,
  actual_minutes REAL,
  expected_outcome TEXT NOT NULL,
  actual_outcome TEXT NOT NULL,
  user_correction TEXT,
  suggested_improvement TEXT,
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS monitors (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL,
  label TEXT NOT NULL,
  target_url TEXT,
  source_type TEXT NOT NULL DEFAULT 'webpage',
  cadence_minutes INTEGER NOT NULL DEFAULT 1440,
  cron_expression TEXT NOT NULL DEFAULT '0 6 * * *',
  enabled INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'idle',
  last_http_status INTEGER,
  last_error TEXT,
  last_content_hash TEXT,
  last_delta_count INTEGER NOT NULL DEFAULT 0,
  seen_fingerprints_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS monitor_snapshots (
  id TEXT PRIMARY KEY,
  monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  http_status INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  extracted_text TEXT NOT NULL DEFAULT '',
  diff_summary TEXT NOT NULL DEFAULT '',
  materiality_score INTEGER NOT NULL DEFAULT 0,
  fetched_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  entity_id TEXT,
  run_id TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  display_name TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  auth_type TEXT NOT NULL,
  encrypted_config TEXT,
  key_version TEXT NOT NULL DEFAULT 'v1',
  field_mapping_json TEXT NOT NULL DEFAULT '{}',
  webhook_secret_hash TEXT,
  last_verified_at TEXT,
  last_sync_at TEXT,
  last_error TEXT,
  sync_history_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, provider)
);
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  received_at TEXT NOT NULL,
  UNIQUE (org_id, provider, event_id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS domain_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  restricted_room_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, record_type, entity_key)
);
CREATE TABLE IF NOT EXISTS gateway_metrics (
  route_key TEXT PRIMARY KEY,
  calls INTEGER NOT NULL DEFAULT 0,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  fallbacks INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  total_latency_ms INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_org_state ON agent_runs(org_id, state);
CREATE INDEX IF NOT EXISTS idx_steps_run ON agent_run_steps(run_id, step_index);
CREATE INDEX IF NOT EXISTS idx_evidence_org ON evidence_ledger(org_id, entity_id);
CREATE INDEX IF NOT EXISTS idx_memory_org ON memory_items(org_id, layer);
CREATE INDEX IF NOT EXISTS idx_domain_lookup ON domain_records(org_id, record_type, entity_key);
CREATE INDEX IF NOT EXISTS idx_snapshots_mon ON monitor_snapshots(monitor_id, fetched_at);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_org ON notifications(org_id, created_at DESC);
INSERT OR IGNORE INTO ascension_schema_migrations (version) VALUES ('0002_ascension_v3_normalized');
`;

let activeDb: RelationalDb | null = null;
let activeDbPath = '';
let activePgUrl = '';
let activePgPool: Pool | null = null;
let pgInitPromise: Promise<RelationalDb> | null = null;
let sqliteInitPromise: Promise<RelationalDb> | null = null;
let lastPgError: string | null = null;
let lastPgErrorCode: string | null = null;
let lastPgErrorAt: string | null = null;
let lastPgConnectedAt: string | null = null;
let pgConsecutiveFailures = 0;
let pgAppliedMigrations: string[] = [];
let pgRetryAfterMs = 0;

let activePgSource: ResolvedPgConfig['source'] = 'none';
let activePgHost: string | null = null;

interface ResolvedPgConfig {
  url: string;
  source:
    | 'PRIMARY_DATABASE_URL'
    | 'PRIMARY_POSTGRES_URL'
    | 'PRIMARY_POSTGRES_URL_NON_POOLING'
    | 'DATABASE_URL'
    | 'POSTGRES_URL'
    | 'none';
  host: string | null;
}

function resolvePostgresCandidates(): ResolvedPgConfig[] {
  const candidates: Array<{
    source: Exclude<ResolvedPgConfig['source'], 'none'>;
    raw: string | undefined;
  }> = [
    { source: 'PRIMARY_DATABASE_URL', raw: process.env.PRIMARY_DATABASE_URL },
    // Prefer Supavisor transaction pooler (:6543) for Vercel serverless concurrency bursts,
    // with automatic failover to session pooler (:5432) and legacy URLs.
    { source: 'PRIMARY_POSTGRES_URL', raw: process.env.PRIMARY_POSTGRES_URL },
    { source: 'PRIMARY_POSTGRES_URL_NON_POOLING', raw: process.env.PRIMARY_POSTGRES_URL_NON_POOLING },
    { source: 'DATABASE_URL', raw: process.env.DATABASE_URL },
    { source: 'POSTGRES_URL', raw: process.env.POSTGRES_URL },
  ];
  const out: ResolvedPgConfig[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const trimmed = c.raw?.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    let host: string | null = null;
    try {
      host = new URL(trimmed).hostname;
    } catch {
      host = null;
    }
    out.push({ url: trimmed, source: c.source, host });
  }
  return out;
}

function resolvePostgresConnectionInfo(): ResolvedPgConfig {
  if (activeDb?.kind === 'postgresql' && activePgUrl) {
    return { url: activePgUrl, source: activePgSource, host: activePgHost };
  }
  return resolvePostgresCandidates()[0] ?? { url: '', source: 'none', host: null };
}

function getPoolStats(): DatabasePoolStats | null {
  if (!activePgPool) return null;
  return {
    totalCount: activePgPool.totalCount,
    idleCount: activePgPool.idleCount,
    waitingCount: activePgPool.waitingCount,
  };
}

function isPermanentPgError(err: unknown): boolean {
  const code = String((err as { code?: string } | null)?.code ?? '');
  const msg = String((err as { message?: string } | null)?.message ?? '');
  // 53000 = insufficient_resources (Neon quota exceeded), 28P01 = invalid_password, 3D000 = invalid_catalog_name
  if (code === '53000' || code === '28P01' || code === '28000' || code === '3D000') return true;
  if (/exceeded the quota|quota|password authentication failed|does not exist/i.test(msg)) return true;
  return false;
}

export function getDatabaseStatus(): DatabaseStatus {
  const activeSchemaVersion = getActiveSchemaVersion();
  const pgCfg = resolvePostgresConnectionInfo();
  const hasPg = Boolean(pgCfg.url);
  const poolStats = getPoolStats();
  const retryAfterIso = pgRetryAfterMs > Date.now() ? new Date(pgRetryAfterMs).toISOString() : null;

  if (hasPg && (activeDb?.kind === 'postgresql' || !lastPgError)) {
    const verifiedActive = activeDb?.kind === 'postgresql';
    return {
      engine: 'postgresql',
      databaseConfigured: true,
      durableProduction: true,
      schemaVersion: activeSchemaVersion,
      writeIntegrityMode: 'durable_postgresql',
      connectionSource: pgCfg.source,
      connectionHost: pgCfg.host,
      lastConnectedAt: lastPgConnectedAt,
      lastErrorCode: lastPgError ? lastPgErrorCode : null,
      lastErrorAt: lastPgError ? lastPgErrorAt : null,
      retryAfterIso: null,
      consecutiveFailures: lastPgError ? pgConsecutiveFailures : 0,
      appliedMigrations: pgAppliedMigrations.length > 0 ? [...pgAppliedMigrations] : [SCHEMA_VERSION, V4_SCHEMA_VERSION],
      poolStats,
      ...(verifiedActive
        ? {}
        : {
            warning:
              'PostgreSQL URL is configured; awaiting first verified query or live health probe (?probe=1).',
          }),
    };
  }
  if (hasPg && lastPgError) {
    return {
      engine: 'unconfigured-ephemeral-preview',
      databaseConfigured: false,
      durableProduction: false,
      schemaVersion: activeSchemaVersion,
      writeIntegrityMode: 'degraded_ephemeral_preview',
      connectionSource: pgCfg.source,
      connectionHost: pgCfg.host,
      lastConnectedAt: lastPgConnectedAt,
      lastErrorCode: lastPgErrorCode,
      lastErrorAt: lastPgErrorAt,
      retryAfterIso,
      consecutiveFailures: pgConsecutiveFailures,
      appliedMigrations: pgAppliedMigrations,
      poolStats: null,
      warning: `PostgreSQL connection error: ${lastPgError}`,
    };
  }
  const isVercel = Boolean(process.env.VERCEL);
  if (isVercel || process.env.NODE_ENV === 'production') {
    return {
      engine: 'unconfigured-ephemeral-preview',
      databaseConfigured: false,
      durableProduction: false,
      schemaVersion: activeSchemaVersion,
      writeIntegrityMode: 'degraded_ephemeral_preview',
      connectionSource: 'none',
      connectionHost: null,
      lastConnectedAt: null,
      lastErrorCode: null,
      lastErrorAt: null,
      retryAfterIso: null,
      consecutiveFailures: 0,
      appliedMigrations: [],
      poolStats: null,
      warning:
        'DATABASE_URL is not configured. Running in non-durable ephemeral SQLite preview mode. Provision PostgreSQL and set DATABASE_URL (or PRIMARY_DATABASE_URL) for durable multi-tenant production persistence.',
    };
  }
  return {
    engine: 'sqlite-local-dev',
    databaseConfigured: false,
    durableProduction: false,
    schemaVersion: activeSchemaVersion,
    writeIntegrityMode: 'local_sqlite_dev',
    connectionSource: 'none',
    connectionHost: null,
    lastConnectedAt: null,
    lastErrorCode: null,
    lastErrorAt: null,
    retryAfterIso: null,
    consecutiveFailures: 0,
    appliedMigrations: [SCHEMA_VERSION, V4_SCHEMA_VERSION],
    poolStats: null,
    warning: 'Using local normalized SQLite database for development/testing (set DATABASE_URL for PostgreSQL).',
  };
}

export function getStorageDurabilityMeta(): StorageDurabilityMeta {
  const st = getDatabaseStatus();
  const mode: WriteIntegrityMode =
    st.writeIntegrityMode ??
    (st.durableProduction
      ? 'durable_postgresql'
      : st.engine === 'sqlite-local-dev'
        ? 'local_sqlite_dev'
        : 'degraded_ephemeral_preview');
  return {
    durable: st.durableProduction,
    engine: st.engine,
    writeIntegrityMode: mode,
    ...(st.durableProduction ? {} : st.warning ? { warning: st.warning } : {}),
  };
}

function getSqlitePath(): string {
  const overrideDir = process.env.ASCENSION_DATA_DIR;
  const isVercel = Boolean(process.env.VERCEL);
  const baseDir = overrideDir
    ? overrideDir
    : isVercel
      ? path.join(os.tmpdir(), 'ascension-v3')
      : path.join(process.cwd(), '.ascension-data');
  fs.mkdirSync(baseDir, { recursive: true });
  return path.join(baseDir, `${APP_PLATFORM_CONFIG.appSlug}.v3.sqlite`);
}

function pgSqlToSqlite(sql: string): string {
  // Convert PostgreSQL $1, $2 positional placeholders (preserving index for repeated params) and ::jsonb casts to SQLite ?N syntax
  return sql
    .replace(/::jsonb/gi, '')
    .replace(/::timestamptz/gi, '')
    .replace(/NOW\(\)/gi, "datetime('now')")
    .replace(/\$(\d+)/g, '?$1');
}

function normalizeSqliteParams(params: unknown[] = []): Array<string | number | Uint8Array | null> {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string' || p instanceof Uint8Array) return p;
    return JSON.stringify(p);
  });
}

async function createSqliteAdapter(dbFilePath: string): Promise<RelationalDb> {
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(dbFilePath);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA synchronous = NORMAL;');
  sqlite.exec('PRAGMA busy_timeout = 5000;');
  sqlite.exec(SQLITE_SCHEMA_DDL);
  const v4SqlPath = path.join(process.cwd(), 'db', 'migrations', '0003_ascension_v4_intelligence.sql');
  if (fs.existsSync(v4SqlPath)) {
    sqlite.exec(pgMigrationToSqliteDdl(fs.readFileSync(v4SqlPath, 'utf-8')));
  }

  const baseQuery = async <T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<SqlResult<T>> => {
    const converted = pgSqlToSqlite(sql);
    const bound = normalizeSqliteParams(params);
    const trimmed = converted.trim().toUpperCase();
    const stmt = sqlite.prepare(converted);
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.includes('RETURNING')) {
      const rows = stmt.all(...bound) as T[];
      return { rows, rowCount: rows.length };
    }
    const res = stmt.run(...bound);
    return { rows: [], rowCount: Number(res.changes ?? 0) };
  };

  const baseExec = async (sql: string): Promise<void> => {
    sqlite.exec(pgSqlToSqlite(sql));
  };

  let txQueue: Promise<unknown> = Promise.resolve();
  const txAdapter: RelationalDb = {
    kind: 'sqlite',
    query: baseQuery,
    exec: baseExec,
    async transaction<T>(inner: (innerTx: RelationalDb) => Promise<T>): Promise<T> {
      return inner(txAdapter);
    },
  };

  const adapter: RelationalDb = {
    kind: 'sqlite',
    query: baseQuery,
    exec: baseExec,
    async transaction<T>(fn: (tx: RelationalDb) => Promise<T>): Promise<T> {
      const runTx = async (): Promise<T> => {
        sqlite.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(txAdapter);
          sqlite.exec('COMMIT;');
          return result;
        } catch (err) {
          try {
            sqlite.exec('ROLLBACK;');
          } catch {
            // Ignore rollback failure if already aborted
          }
          throw err;
        }
      };
      const next = txQueue.then(runTx, runTx);
      txQueue = next.catch(() => undefined);
      return next;
    },
  };

  return adapter;
}

function normalizePgRow<T>(row: T): T {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
    out[k] = v instanceof Date ? v.toISOString() : v;
  }
  return out as T;
}

/**
 * Sanitizes string parameters before sending to PostgreSQL:
 * 1. Strips raw NUL bytes (\u0000) which PostgreSQL UTF-8 rejects.
 * 2. Repairs raw lone UTF-16 surrogates (e.g. from JS .slice() splitting an emoji) via toWellFormed().
 * 3. Repairs JSON-escaped NULs (\u0000) and JSON-escaped lone surrogates (\ud800-\udfff without pair)
 *    which PostgreSQL jsonb strictly rejects with "invalid input syntax for type json".
 */
export function sanitizePgString(raw: string): string {
  let s = raw.includes('\u0000') ? raw.replace(/\u0000/g, '') : raw;
  if (typeof s.toWellFormed === 'function') {
    s = s.toWellFormed();
  }
  // Fast exit if there are no \uXXXX escape sequences at all
  if (!s.includes('\\u') && !s.includes('\\U')) return s;

  // Walk JSON \uXXXX escapes carefully, respecting even vs odd backslash runs
  let out = '';
  let i = 0;
  const len = s.length;
  const isHex4 = (idx: number): boolean => {
    if (idx + 4 > len) return false;
    for (let k = 0; k < 4; k++) {
      const c = s.charCodeAt(idx + k);
      const ok =
        (c >= 48 && c <= 57) ||
        (c >= 65 && c <= 70) ||
        (c >= 97 && c <= 102);
      if (!ok) return false;
    }
    return true;
  };

  while (i < len) {
    if (s.charCodeAt(i) === 92 /* '\\' */) {
      let slashEnd = i;
      while (slashEnd < len && s.charCodeAt(slashEnd) === 92) slashEnd++;
      const slashCount = slashEnd - i;

      if (slashCount % 2 === 1 && slashEnd < len && s.charCodeAt(slashEnd) === 117 /* 'u' */ && isHex4(slashEnd + 1)) {
        const hex = s.slice(slashEnd + 1, slashEnd + 5);
        const code = parseInt(hex, 16);
        const prefixSlashes = s.slice(i, slashEnd - 1);

        if (code === 0) {
          // Strip \u0000 (invalid in PostgreSQL jsonb) while keeping any preceding literal backslash pairs
          out += prefixSlashes;
          i = slashEnd + 5;
          continue;
        }
        if (code >= 0xd800 && code <= 0xdbff) {
          // High surrogate: valid ONLY if immediately followed by a \uDC00-\uDFFF low surrogate
          const nextPos = slashEnd + 5;
          if (
            nextPos + 6 <= len &&
            s.charCodeAt(nextPos) === 92 &&
            s.charCodeAt(nextPos + 1) === 117 &&
            isHex4(nextPos + 2)
          ) {
            const nextCode = parseInt(s.slice(nextPos + 2, nextPos + 6), 16);
            if (nextCode >= 0xdc00 && nextCode <= 0xdfff) {
              out += s.slice(i, nextPos + 6);
              i = nextPos + 6;
              continue;
            }
          }
          // Lone high surrogate -> replace with Unicode replacement character
          out += `${prefixSlashes}\\ufffd`;
          i = slashEnd + 5;
          continue;
        }
        if (code >= 0xdc00 && code <= 0xdfff) {
          // Unpaired low surrogate -> replace with Unicode replacement character
          out += `${prefixSlashes}\\ufffd`;
          i = slashEnd + 5;
          continue;
        }
      }
      out += s.slice(i, slashEnd);
      i = slashEnd;
    } else {
      const nextSlash = s.indexOf('\\', i);
      if (nextSlash === -1) {
        out += s.slice(i);
        break;
      }
      out += s.slice(i, nextSlash);
      i = nextSlash;
    }
  }
  return out;
}

function normalizePgParams(params: unknown[] = []): unknown[] {
  return params.map((p) => {
    if (p instanceof Date) return p.toISOString();
    if (typeof p === 'string') return sanitizePgString(p);
    return p;
  });
}

function preparePgPoolOptions(connectionString: string): {
  connectionString: string;
  ssl: undefined | { rejectUnauthorized: boolean };
} {
  let cleanUrl = connectionString;
  let hostname = '';
  let isSupabase = false;
  try {
    const u = new URL(connectionString);
    hostname = u.hostname.toLowerCase();
    isSupabase =
      hostname.endsWith('.supabase.com') ||
      hostname.endsWith('.supabase.co') ||
      hostname === 'supabase.com' ||
      hostname === 'supabase.co';
    if (isSupabase) {
      // Strip sslmode/supa params so pg v8 does not override our ssl.rejectUnauthorized setting on Supavisor pooler certs
      u.searchParams.delete('sslmode');
      u.searchParams.delete('supa');
      cleanUrl = u.toString();
    }
  } catch {
    // Keep original connectionString if URL parsing fails
  }
  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    (!hostname && (connectionString.includes('localhost') || connectionString.includes('127.0.0.1')));
  if (isLocal) {
    return { connectionString: cleanUrl, ssl: undefined };
  }
  const skipVerifyEnv = process.env.PG_TLS_INSECURE_SKIP_VERIFY?.trim();
  const rejectUnauthorized = isSupabase
    ? skipVerifyEnv === '0'
    : skipVerifyEnv !== '1';
  return {
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized },
  };
}

async function createPostgresAdapter(connectionString: string): Promise<RelationalDb> {
  const { Pool: PgPool } = await import('pg');
  const pgOpts = preparePgPoolOptions(connectionString);
  const isServerless = Boolean(process.env.VERCEL);
  const configuredMax = Number(process.env.PG_POOL_MAX || (isServerless ? 5 : 8));
  const pool = new PgPool({
    connectionString: pgOpts.connectionString,
    max: isServerless ? Math.min(5, Math.max(1, configuredMax)) : Math.max(1, configuredMax),
    idleTimeoutMillis: isServerless ? 5_000 : 20_000,
    connectionTimeoutMillis: 12_000,
    allowExitOnIdle: true,
    ssl: pgOpts.ssl,
  });

  // Prevent unhandled EventEmitter errors from crashing Node when idle pooled clients disconnect
  pool.on('error', (err) => {
    lastPgError = err instanceof Error ? err.message : 'PostgreSQL idle pool client error';
    lastPgErrorCode = String((err as { code?: string } | null)?.code ?? '') || null;
    lastPgErrorAt = new Date().toISOString();
    pgConsecutiveFailures += 1;
  });

  // Fast-path Neon/Postgres cold start: check already-applied migrations in a single query
  // so warm databases skip executing 790+ lines of DDL on every serverless Lambda invocation.
  const appliedVersions = new Set<string>();
  try {
    const res = await pool.query<{ version: string }>('SELECT version FROM ascension_schema_migrations');
    for (const row of res.rows) {
      if (row && typeof row.version === 'string') {
        appliedVersions.add(row.version);
      }
    }
  } catch (err) {
    // Only swallow undefined_table (42P01) on a brand-new database; rethrow connection/auth errors
    const pgCode = (err as { code?: string } | null)?.code;
    if (pgCode !== '42P01') {
      await pool.end().catch(() => {});
      throw err;
    }
  }

  // Apply only missing normalized V3 + V4 schemas in deterministic order
  const migrations: Array<{ version: string; file: string }> = [
    { version: SCHEMA_VERSION, file: '0002_ascension_v3_normalized.sql' },
    { version: V4_SCHEMA_VERSION, file: '0003_ascension_v4_intelligence.sql' },
  ];
  for (const mig of migrations) {
    if (appliedVersions.has(mig.version)) continue;
    const migrationPath = path.join(process.cwd(), 'db', 'migrations', mig.file);
    if (fs.existsSync(migrationPath)) {
      const ddl = fs.readFileSync(migrationPath, 'utf-8');
      await pool.query(ddl);
      appliedVersions.add(mig.version);
    }
  }
  pgAppliedMigrations = Array.from(appliedVersions).sort();
  lastPgConnectedAt = new Date().toISOString();
  pgConsecutiveFailures = 0;
  lastPgErrorCode = null;
  lastPgErrorAt = null;
  activePgPool = pool;

  const recordRuntimePgError = (err: unknown): never => {
    lastPgError = err instanceof Error ? err.message : 'PostgreSQL query error';
    lastPgErrorCode = String((err as { code?: string } | null)?.code ?? '') || null;
    lastPgErrorAt = new Date().toISOString();
    pgConsecutiveFailures += 1;
    throw err;
  };

  const adapter: RelationalDb = {
    kind: 'postgresql',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<SqlResult<T>> {
      try {
        const res = await pool.query(sql, normalizePgParams(params));
        lastPgConnectedAt = new Date().toISOString();
        lastPgError = null;
        lastPgErrorCode = null;
        lastPgErrorAt = null;
        pgConsecutiveFailures = 0;
        return { rows: (res.rows as T[]).map(normalizePgRow), rowCount: res.rowCount ?? res.rows.length };
      } catch (err) {
        return recordRuntimePgError(err);
      }
    },
    async exec(sql: string): Promise<void> {
      try {
        await pool.query(sql);
        lastPgConnectedAt = new Date().toISOString();
        lastPgError = null;
        lastPgErrorCode = null;
        lastPgErrorAt = null;
        pgConsecutiveFailures = 0;
      } catch (err) {
        recordRuntimePgError(err);
      }
    },
    async transaction<T>(fn: (tx: RelationalDb) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      const txAdapter: RelationalDb = {
        kind: 'postgresql',
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<SqlResult<R>> {
          const res = await client.query(sql, normalizePgParams(params));
          return { rows: (res.rows as R[]).map(normalizePgRow), rowCount: res.rowCount ?? res.rows.length };
        },
        async exec(sql: string): Promise<void> {
          await client.query(sql);
        },
        async transaction<R>(inner: (innerTx: RelationalDb) => Promise<R>): Promise<R> {
          return inner(txAdapter);
        },
      };
      try {
        await client.query('BEGIN');
        const out = await fn(txAdapter);
        await client.query('COMMIT');
        return out;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };

  return adapter;
}

async function connectPostgresWithFailover(
  candidates: ResolvedPgConfig[]
): Promise<{ adapter: RelationalDb; chosen: ResolvedPgConfig }> {
  let lastErr: unknown = null;
  for (const cand of candidates) {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const adapter = await createPostgresAdapter(cand.url);
        return { adapter, chosen: cand };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const failFast = isPermanentPgError(err) || /EMAXCONN|max client connections/i.test(msg);
        if (failFast || attempt === maxAttempts) {
          break;
        }
        await new Promise((r) => setTimeout(r, 300 * attempt));
      }
    }
  }
  throw lastErr;
}

export async function getDb(opts?: { forceRetry?: boolean }): Promise<RelationalDb> {
  const candidates = resolvePostgresCandidates();
  const primaryUrl = candidates[0]?.url ?? '';
  if (opts?.forceRetry) {
    pgRetryAfterMs = 0;
  }
  if (candidates.length > 0 && Date.now() >= pgRetryAfterMs) {
    if (activeDb && activeDb.kind === 'postgresql' && candidates.some((c) => c.url === activePgUrl)) {
      return activeDb;
    }
    if (pgInitPromise) {
      return pgInitPromise;
    }
    if (activePgPool && !candidates.some((c) => c.url === activePgUrl)) {
      await activePgPool.end().catch(() => undefined);
      activePgPool = null;
      activeDb = null;
    }
    lastPgError = null;
    const init = connectPostgresWithFailover(candidates)
      .then(({ adapter, chosen }) => {
        activeDb = adapter;
        activePgUrl = chosen.url;
        activePgSource = chosen.source;
        activePgHost = chosen.host;
        pgRetryAfterMs = 0;
        lastPgConnectedAt = new Date().toISOString();
        pgConsecutiveFailures = 0;
        lastPgErrorCode = null;
        lastPgErrorAt = null;
        return adapter;
      })
      .catch(async (err) => {
        lastPgError = err instanceof Error ? err.message : 'PostgreSQL connection failed';
        lastPgErrorCode = String((err as { code?: string } | null)?.code ?? '') || null;
        lastPgErrorAt = new Date().toISOString();
        pgConsecutiveFailures += 1;
        activePgUrl = '';
        activePgSource = 'none';
        activePgHost = null;
        // Back off 60s on quota/permanent errors, 15s on transient network errors
        pgRetryAfterMs = Date.now() + (isPermanentPgError(err) ? 60_000 : 15_000);
        // Fail closed when ASCENSION_STRICT_DB=1: NEVER fall back to ephemeral SQLite
        if (process.env.ASCENSION_STRICT_DB === '1') {
          throw err;
        }
        // Graceful runtime degradation when external Postgres hits quota/outage while keeping
        // /api/health and write durability telemetry strictly honest (durableProduction: false).
        const targetPath = getSqlitePath();
        const fallback = await createSqliteAdapter(targetPath);
        activeDb = fallback;
        activeDbPath = targetPath;
        return fallback;
      })
      .finally(() => {
        if (pgInitPromise === init) {
          pgInitPromise = null;
        }
      });
    pgInitPromise = init;
    return init;
  }

  // Fail closed when strict production DB mode is explicitly requested (whether unconfigured or PG unavailable in backoff)
  if (process.env.ASCENSION_STRICT_DB === '1') {
    if (!primaryUrl) {
      throw new Error(
        'DATABASE_NOT_CONFIGURED: PostgreSQL DATABASE_URL is required when ASCENSION_STRICT_DB=1.'
      );
    }
    throw new Error(
      `DATABASE_UNAVAILABLE: PostgreSQL connection failed while ASCENSION_STRICT_DB=1 (${lastPgError ?? 'retry backoff active'}).`
    );
  }

  const targetPath = getSqlitePath();
  if (activeDb && activeDb.kind === 'sqlite' && activeDbPath === targetPath) {
    return activeDb;
  }
  if (sqliteInitPromise && activeDbPath === targetPath) {
    return sqliteInitPromise;
  }
  activeDbPath = targetPath;
  const init = createSqliteAdapter(targetPath)
    .then((adapter) => {
      activeDb = adapter;
      return adapter;
    })
    .catch((err) => {
      activeDbPath = '';
      throw err;
    })
    .finally(() => {
      if (sqliteInitPromise === init) {
        sqliteInitPromise = null;
      }
    });
  sqliteInitPromise = init;
  return init;
}

/**
 * Executes a non-destructive live database round-trip verification:
 * checks connectivity, applied schema migrations, key table row counts,
 * and a transactional write/read/rollback test that leaves zero residual rows.
 */
export async function verifyDatabaseRoundTrip(opts?: {
  forceRetry?: boolean;
}): Promise<DatabaseRoundTripProbe> {
  const startedAt = Date.now();
  const checkedAt = new Date().toISOString();
  try {
    const db = await getDb({ forceRetry: opts?.forceRetry });
    const migRes = await db.query<{ version: string }>(
      'SELECT version FROM ascension_schema_migrations ORDER BY version ASC'
    );
    const appliedMigrations = migRes.rows.map((r) => r.version);

    let writeReadVerified = false;
    const probeKey = `__probe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      await db.transaction(async (tx) => {
        await tx.query(
          'INSERT INTO ascension_schema_migrations (version) VALUES ($1)',
          [probeKey]
        );
        const readBack = await tx.query<{ version: string }>(
          'SELECT version FROM ascension_schema_migrations WHERE version = $1',
          [probeKey]
        );
        writeReadVerified = readBack.rows.some((r) => r.version === probeKey);
        throw new Error('__PROBE_ROLLBACK__');
      });
    } catch (txErr) {
      if (!(txErr instanceof Error) || txErr.message !== '__PROBE_ROLLBACK__') {
        throw txErr;
      }
    }

    const coreTables = [
      'organisations',
      'users',
      'domain_records',
      'agent_runs',
      'evidence_ledger',
      'audit_logs',
    ];
    const tableCounts: Record<string, number> = {};
    for (const tbl of coreTables) {
      try {
        const cnt = await db.query<{ n: number | string }>(`SELECT COUNT(*) AS n FROM ${tbl}`);
        tableCounts[tbl] = Number(cnt.rows[0]?.n ?? 0);
      } catch {
        // Optional table
      }
    }

    if (db.kind === 'postgresql') {
      lastPgConnectedAt = checkedAt;
      lastPgError = null;
      lastPgErrorCode = null;
      lastPgErrorAt = null;
      pgConsecutiveFailures = 0;
      pgAppliedMigrations = appliedMigrations;
    }

    return {
      checkedAt,
      ok: db.kind === 'postgresql' ? writeReadVerified : writeReadVerified && !lastPgError,
      engine: db.kind,
      latencyMs: Math.max(1, Date.now() - startedAt),
      writeReadVerified,
      appliedMigrations,
      tableCounts,
      errorCode: lastPgErrorCode,
      error: db.kind === 'postgresql' ? null : lastPgError,
    };
  } catch (err) {
    return {
      checkedAt,
      ok: false,
      engine: activeDb?.kind ?? 'sqlite',
      latencyMs: Math.max(1, Date.now() - startedAt),
      writeReadVerified: false,
      appliedMigrations: pgAppliedMigrations,
      errorCode: String((err as { code?: string } | null)?.code ?? lastPgErrorCode ?? '') || null,
      error: err instanceof Error ? err.message : 'Database probe failed',
    };
  }
}

export const getRelationalDb = getDb;

export async function resetDbConnectionForTest(): Promise<void> {
  pgInitPromise = null;
  sqliteInitPromise = null;
  activePgSource = 'none';
  activePgHost = null;
  if (activePgPool) {
    await activePgPool.end().catch(() => undefined);
    activePgPool = null;
  }
  activeDb = null;
  activeDbPath = '';
  activePgUrl = '';
  lastPgError = null;
  lastPgErrorCode = null;
  lastPgErrorAt = null;
  lastPgConnectedAt = null;
  pgConsecutiveFailures = 0;
  pgAppliedMigrations = [];
  pgRetryAfterMs = 0;
}
