// Project Ascension V3 — Normalized Relational Server Store
// Replaces the legacy single-record JSONB blob, process-local state cache, and hardcoded demo passwords.

import crypto from 'node:crypto';
import { APP_PLATFORM_CONFIG } from './appConfig';
import {
  getActiveSchemaVersion,
  getDatabaseStatus,
  getDb,
  resetDbConnectionForTest,
  type RelationalDb,
} from './db';
import type {
  AgentRunRecord,
  AuditLogEntry,
  AuthSession,
  DatabaseStatus,
  DomainRecordRow,
  EntityEdge,
  EntityNode,
  EvidenceRecord,
  MemoryRecord,
  ModelGatewayMetrics,
  MonitorSchedule,
  MonitorSnapshot,
  NotificationItem,
  Organisation,
  OrgMembership,
  OrgRole,
  OutcomeRecord,
  PlatformState,
  PlatformUser,
  RequestPrincipal,
  WorkflowStepRecord,
} from './types';

export type StorageBackendMode = DatabaseStatus['engine'];

export function getStorageMode(): StorageBackendMode {
  return getDatabaseStatus().engine;
}

export function getDbStatusSummary(): DatabaseStatus {
  return getDatabaseStatus();
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const useSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return { hash: derived, salt: useSalt };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function parseJson<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

const ensuredOrgsByDb = new WeakMap<RelationalDb, Set<string>>();
const ensuredGuestDbHandles = new WeakSet<RelationalDb>();
const loadedKvBucketsByState = new WeakMap<PlatformState, Map<string, Map<string, string>>>();
const orgCacheEpochs = new Map<string, number>();

/**
 * Returns the monotonically increasing per-org cache epoch counter.
 * Incremented immediately whenever domain_records or platform state commits for an org,
 * allowing read-heavy aggregators (such as the Investment Intelligence Dashboard)
 * to invalidate cached snapshots instantaneously without cross-tenant coupling.
 */
export function getOrgCacheEpoch(orgId: string): number {
  return orgCacheEpochs.get(orgId) ?? 0;
}

export function bumpOrgCacheEpoch(orgId: string): void {
  const cleanOrgId = orgId.trim();
  if (!cleanOrgId) return;
  orgCacheEpochs.set(cleanOrgId, (orgCacheEpochs.get(cleanOrgId) ?? 0) + 1);
}

/**
 * Lightweight per-DB-handle org existence guard backed by WeakMap/WeakSet caching.
 * Prevents SQLite/PostgreSQL FOREIGN KEY constraint failures for isolated test or sandbox orgs
 * while avoiding redundant SELECT/INSERT round-trips after the first check per DB handle.
 */
export async function ensureOrgExists(db: RelationalDb, orgId: string): Promise<void> {
  const cleanOrgId = orgId.trim();
  if (!cleanOrgId) return;

  let seen = ensuredOrgsByDb.get(db);
  if (seen?.has(cleanOrgId)) return;

  const res = await db.query<{ id: string }>(
    'SELECT id FROM organisations WHERE id = $1 LIMIT 1',
    [cleanOrgId]
  );
  if (res.rows.length > 0) {
    if (!seen) {
      seen = new Set<string>();
      ensuredOrgsByDb.set(db, seen);
    }
    seen.add(cleanOrgId);
    return;
  }

  const cfg = APP_PLATFORM_CONFIG;
  const guestOrgId = `org_guest_${cfg.appSlug}`;
  const isGuest = cleanOrgId === guestOrgId;
  const now = new Date().toISOString();
  const safeBase =
    cleanOrgId
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'org';
  const slugSuffix = crypto.createHash('sha256').update(cleanOrgId).digest('hex').slice(0, 8);
  const slug = isGuest ? `${cfg.appSlug}-onboarding` : `${safeBase}-${slugSuffix}`;
  const name = isGuest ? `${cfg.appName} — Getting Started` : `Workspace (${cleanOrgId})`;
  const settingsJson = isGuest
    ? JSON.stringify({ uxDefaultLayer: 'executive', strictEvidenceMode: true, emptyWorkspace: true })
    : JSON.stringify({ autoProvisioned: true, emptyWorkspace: true });

  await db.query(
    `INSERT INTO organisations (id, slug, name, app_slug, retention_days, settings_json, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
     ON CONFLICT DO NOTHING`,
    [cleanOrgId, slug, name, cfg.appSlug, 365, settingsJson, now, now]
  );

  if (!seen) {
    seen = new Set<string>();
    ensuredOrgsByDb.set(db, seen);
  }
  seen.add(cleanOrgId);
  if (isGuest) {
    ensuredGuestDbHandles.add(db);
  }
}

async function ensureGuestOrgExists(db: RelationalDb): Promise<void> {
  if (ensuredGuestDbHandles.has(db)) return;
  const guestOrgId = `org_guest_${APP_PLATFORM_CONFIG.appSlug}`;
  await ensureOrgExists(db, guestOrgId);
  ensuredGuestDbHandles.add(db);
}

async function readNormalizedPlatformState(db: RelationalDb): Promise<PlatformState> {
  await ensureGuestOrgExists(db);

  const [
    orgsRes,
    usersRes,
    memRes,
    sessRes,
    runsRes,
    stepsRes,
    entRes,
    edgeRes,
    memoryRes,
    evRes,
    outRes,
    monRes,
    auditRes,
    notifRes,
    domRes,
    gwRes,
  ] = await Promise.all([
    db.query('SELECT * FROM organisations ORDER BY created_at ASC'),
    db.query('SELECT * FROM users ORDER BY created_at ASC'),
    db.query('SELECT * FROM memberships ORDER BY joined_at ASC'),
    db.query('SELECT * FROM sessions ORDER BY created_at DESC'),
    db.query('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 200'),
    db.query('SELECT * FROM agent_run_steps ORDER BY step_index ASC'),
    db.query('SELECT * FROM entities ORDER BY updated_at DESC'),
    db.query('SELECT * FROM entity_edges ORDER BY created_at DESC'),
    db.query('SELECT * FROM memory_items ORDER BY created_at DESC LIMIT 500'),
    db.query('SELECT * FROM evidence_ledger ORDER BY retrieved_at DESC LIMIT 500'),
    db.query('SELECT * FROM outcomes ORDER BY created_at DESC LIMIT 300'),
    db.query('SELECT * FROM monitors ORDER BY created_at DESC'),
    db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500'),
    db.query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 200'),
    db.query("SELECT * FROM domain_records WHERE record_type = 'kv_bucket' ORDER BY updated_at DESC"),
    db.query('SELECT * FROM gateway_metrics'),
  ]);

  const stepsByRun = new Map<string, WorkflowStepRecord[]>();
  for (const row of stepsRes.rows) {
    const runId = String(row.run_id);
    const step: WorkflowStepRecord = {
      stepId: String(row.step_id),
      handlerKey: String(row.handler_key),
      agentId: String(row.agent_id),
      name: String(row.name),
      status: String(row.status) as WorkflowStepRecord['status'],
      iteration: Number(row.iteration),
      dependsOn: parseJson<string[]>(row.depends_on_json, []),
      input: parseJson<Record<string, unknown>>(row.input_json, {}),
      output: row.output_json ? parseJson<Record<string, unknown>>(row.output_json, {}) : undefined,
      startedAt: row.started_at ? String(row.started_at) : undefined,
      completedAt: row.completed_at ? String(row.completed_at) : undefined,
      durationMs: Number(row.duration_ms ?? 0),
      summary: String(row.summary ?? ''),
      evidenceIds: parseJson<string[]>(row.evidence_ids_json, []),
      telemetry: parseJson(row.telemetry_json, {
        source: 'deterministic_local' as const,
        tokensInput: null,
        tokensOutput: null,
        costUsd: null,
        claimsProduced: 0,
        claimsSupported: 0,
        toolCallsExecuted: 0,
      }),
      error: row.error ? String(row.error) : undefined,
    };
    const arr = stepsByRun.get(runId) ?? [];
    arr.push(step);
    stepsByRun.set(runId, arr);
  }

  const organisations: Organisation[] = orgsRes.rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    appSlug: String(r.app_slug),
    retentionDays: Number(r.retention_days ?? 365),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    settings: parseJson(r.settings_json, {}),
  }));

  const users: PlatformUser[] = usersRes.rows.map((r) => ({
    id: String(r.id),
    email: String(r.email),
    displayName: String(r.display_name),
    passwordHash: String(r.password_hash),
    passwordSalt: String(r.password_salt),
    createdAt: String(r.created_at),
  }));

  const memberships: OrgMembership[] = memRes.rows.map((r) => ({
    orgId: String(r.org_id),
    userId: String(r.user_id),
    role: String(r.role) as OrgRole,
    restrictedRoomIds: parseJson(r.restricted_room_ids_json, []),
    invitedBy: r.invited_by ? String(r.invited_by) : undefined,
    joinedAt: String(r.joined_at),
  }));

  const sessions: AuthSession[] = sessRes.rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    orgId: String(r.org_id),
    tokenHash: String(r.token_hash),
    csrfToken: String(r.csrf_token),
    expiresAt: String(r.expires_at),
    createdAt: String(r.created_at),
  }));

  const runs: AgentRunRecord[] = runsRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    workflowType: String(r.workflow_type),
    loopType: String(r.loop_type) as AgentRunRecord['loopType'],
    trigger: String(r.trigger_type) as AgentRunRecord['trigger'],
    objective: String(r.objective),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    state: String(r.state) as AgentRunRecord['state'],
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : undefined,
    workflowVersion: String(r.workflow_version),
    modelVersion: String(r.model_version),
    promptVersion: String(r.prompt_version),
    inputRefs: parseJson(r.input_refs_json, {}),
    steps: stepsByRun.get(String(r.id)) ?? [],
    evidenceIds: parseJson(r.evidence_ids_json, []),
    outputs: parseJson(r.outputs_json, {}),
    validation: parseJson(r.validation_json, {
      passed: false,
      materialClaimsCount: 0,
      supportedClaimsCount: 0,
      unsupportedClaimsCount: 0,
      evidenceCoveragePct: 0,
      notes: [],
    }),
    budget: parseJson(r.budget_json, { maxIterations: 6, maxElapsedMs: 60_000, maxToolCalls: 20 }),
    resourceUsage: parseJson(r.resource_usage_json, {
      iterationsUsed: 0,
      toolCallsUsed: 0,
      elapsedMs: 0,
      telemetrySource: 'deterministic_local',
      tokensInput: null,
      tokensOutput: null,
      costUsd: null,
      tokensEstimated: null,
      costEstimatedUsd: null,
    }),
    approvalRequired: Boolean(r.approval_required),
    approvalReason: r.approval_reason ? String(r.approval_reason) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    approvedAt: r.approved_at ? String(r.approved_at) : undefined,
    retryCount: Number(r.retry_count ?? 0),
    maxRetries: Number(r.max_retries ?? 2),
    errorHistory: parseJson(r.error_history_json, []),
    followUpConditions: parseJson(r.follow_up_conditions_json, []),
    leaseOwner: r.lease_owner ? String(r.lease_owner) : null,
    leaseExpiresAt: r.lease_expires_at ? String(r.lease_expires_at) : null,
    checkpointStepIndex: Number(r.checkpoint_step_index ?? 0),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const entities: EntityNode[] = entRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    canonicalKey: String(r.canonical_key),
    entityType: String(r.entity_type),
    name: String(r.name),
    aliases: parseJson(r.aliases_json, []),
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    attributes: parseJson(r.attributes_json, {}),
    snapshots: parseJson(r.snapshots_json, []),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const edges: EntityEdge[] = edgeRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    fromEntityId: String(r.from_entity_id),
    toEntityId: String(r.to_entity_id),
    relation: String(r.relation),
    epistemicType: String(r.epistemic_type) as EntityEdge['epistemicType'],
    confidence: Number(r.confidence),
    evidenceIds: parseJson(r.evidence_ids_json, []),
    validFrom: String(r.valid_from),
    validUntil: r.valid_until ? String(r.valid_until) : undefined,
    createdAt: String(r.created_at),
  }));

  const memories: MemoryRecord[] = memoryRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    layer: String(r.layer) as MemoryRecord['layer'],
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    title: String(r.title),
    content: String(r.content),
    tags: parseJson(r.tags_json, []),
    sourceRef: String(r.source_ref),
    immutableOriginal: Boolean(r.immutable_original),
    supersededBy: r.superseded_by ? String(r.superseded_by) : undefined,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));

  const evidence: EvidenceRecord[] = evRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    claim: String(r.claim),
    classification: String(r.classification) as EvidenceRecord['classification'],
    sourceUrl: r.source_url ? String(r.source_url) : undefined,
    documentRef: String(r.document_ref),
    excerpt: String(r.excerpt),
    sourceType: String(r.source_type) as EvidenceRecord['sourceType'],
    sourceReliability: Number(r.source_reliability ?? 50),
    sectionRef: r.section_ref ? String(r.section_ref) : undefined,
    extractionMethod: String(r.extraction_method),
    evidenceVersion: Number(r.evidence_version ?? 1),
    publishedAt: r.published_at ? String(r.published_at) : undefined,
    retrievedAt: String(r.retrieved_at),
    citedEvidenceIds: parseJson(r.cited_evidence_ids_json, []),
    contradictsEvidenceIds: parseJson(r.contradicts_evidence_ids_json, []),
    reviewStatus: (r.review_status ? String(r.review_status) : 'unreviewed') as EvidenceRecord['reviewStatus'],
    contentHash: String(r.content_hash),
  }));

  const outcomes: OutcomeRecord[] = outRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    runId: r.run_id ? String(r.run_id) : undefined,
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    category: String(r.category),
    metricBasis: String(r.metric_basis) as OutcomeRecord['metricBasis'],
    recommendationAccepted:
      r.recommendation_accepted === null || r.recommendation_accepted === undefined
        ? undefined
        : Boolean(r.recommendation_accepted),
    reworkRequired: Boolean(r.rework_required),
    baselineMinutes: r.baseline_minutes !== null && r.baseline_minutes !== undefined ? Number(r.baseline_minutes) : undefined,
    actualMinutes: r.actual_minutes !== null && r.actual_minutes !== undefined ? Number(r.actual_minutes) : undefined,
    expectedOutcome: String(r.expected_outcome),
    actualOutcome: String(r.actual_outcome),
    userCorrection: r.user_correction ? String(r.user_correction) : undefined,
    suggestedImprovement: r.suggested_improvement ? String(r.suggested_improvement) : undefined,
    recordedBy: String(r.recorded_by),
    createdAt: String(r.created_at),
  }));

  const monitors: MonitorSchedule[] = monRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    sourceKey: String(r.source_key),
    label: String(r.label),
    targetUrl: r.target_url ? String(r.target_url) : undefined,
    sourceType: (r.source_type ? String(r.source_type) : 'webpage') as MonitorSchedule['sourceType'],
    cadenceMinutes: Number(r.cadence_minutes ?? 1440),
    cronExpression: String(r.cron_expression ?? '0 6 * * *'),
    enabled: Boolean(r.enabled),
    lastRunAt: r.last_run_at ? String(r.last_run_at) : undefined,
    lastStatus: String(r.last_status ?? 'idle') as MonitorSchedule['lastStatus'],
    lastHttpStatus: r.last_http_status !== null && r.last_http_status !== undefined ? Number(r.last_http_status) : undefined,
    lastError: r.last_error ? String(r.last_error) : undefined,
    lastContentHash: r.last_content_hash ? String(r.last_content_hash) : undefined,
    lastDeltaCount: Number(r.last_delta_count ?? 0),
    seenFingerprints: parseJson(r.seen_fingerprints_json, []),
    createdAt: String(r.created_at),
  }));

  const auditLogs: AuditLogEntry[] = auditRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    actorId: String(r.actor_id),
    actorRole: String(r.actor_role) as OrgRole,
    action: String(r.action),
    resourceType: String(r.resource_type),
    resourceId: r.resource_id ? String(r.resource_id) : undefined,
    details: parseJson(r.details_json, {}),
    createdAt: String(r.created_at),
  }));

  const notifications: NotificationItem[] = notifRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    severity: String(r.severity) as NotificationItem['severity'],
    title: String(r.title),
    body: String(r.body),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    runId: r.run_id ? String(r.run_id) : undefined,
    readAt: r.read_at ? String(r.read_at) : undefined,
    createdAt: String(r.created_at),
  }));

  const domainData: Record<string, Record<string, unknown>> = {};
  const loadedKvSnapshot = new Map<string, Map<string, string>>();
  for (const r of domRes.rows) {
    const orgId = String(r.org_id);
    const recType = String(r.record_type);
    if (recType !== 'kv_bucket') continue;
    const key = String(r.entity_key);
    const payload = parseJson<unknown>(r.payload_json, {});
    if (!domainData[orgId]) domainData[orgId] = {};
    domainData[orgId][key] = payload;
    let orgKv = loadedKvSnapshot.get(orgId);
    if (!orgKv) {
      orgKv = new Map<string, string>();
      loadedKvSnapshot.set(orgId, orgKv);
    }
    orgKv.set(key, JSON.stringify(payload ?? {}));
  }

  let totalCalls = 0;
  let cacheHits = 0;
  let fallbackCount = 0;
  let failureCount = 0;
  let totalLatencyMs = 0;
  const routes: Record<string, number> = {};
  for (const r of gwRes.rows) {
    const calls = Number(r.calls ?? 0);
    totalCalls += calls;
    cacheHits += Number(r.cache_hits ?? 0);
    fallbackCount += Number(r.fallbacks ?? 0);
    failureCount += Number(r.failures ?? 0);
    totalLatencyMs += Number(r.total_latency_ms ?? 0);
    routes[String(r.route_key)] = calls;
  }

  const gatewayMetrics: ModelGatewayMetrics = {
    totalCalls,
    cacheHits,
    fallbackCount,
    failureCount,
    avgLatencyMs: totalCalls > 0 ? Math.round(totalLatencyMs / totalCalls) : 0,
    routes,
  };

  const state: PlatformState = {
    schemaVersion: getActiveSchemaVersion(),
    appSlug: APP_PLATFORM_CONFIG.appSlug,
    organisations,
    users,
    memberships,
    sessions,
    runs,
    entities,
    edges,
    memories,
    evidence,
    outcomes,
    monitors,
    auditLogs,
    notifications,
    domainData,
    gatewayMetrics,
  };
  loadedKvBucketsByState.set(state, loadedKvSnapshot);
  return state;
}

async function persistNormalizedStateInTx(tx: RelationalDb, state: PlatformState): Promise<void> {
  const now = new Date().toISOString();

  for (const o of state.organisations) {
    await tx.query(
      `INSERT INTO organisations (id, slug, name, app_slug, retention_days, settings_json, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)
       ON CONFLICT (id) DO UPDATE SET
         slug=EXCLUDED.slug, name=EXCLUDED.name, retention_days=EXCLUDED.retention_days,
         settings_json=EXCLUDED.settings_json, updated_at=EXCLUDED.updated_at`,
      [o.id, o.slug, o.name, o.appSlug, o.retentionDays, JSON.stringify(o.settings ?? {}), o.createdAt, o.updatedAt || now]
    );
  }

  for (const u of state.users) {
    await tx.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET
         email=EXCLUDED.email, display_name=EXCLUDED.display_name,
         password_hash=EXCLUDED.password_hash, password_salt=EXCLUDED.password_salt`,
      [u.id, u.email, u.displayName, u.passwordHash, u.passwordSalt, u.createdAt]
    );
  }

  for (const m of state.memberships) {
    await tx.query(
      `INSERT INTO memberships (org_id, user_id, role, restricted_room_ids_json, invited_by, joined_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6)
       ON CONFLICT (org_id, user_id) DO UPDATE SET
         role=EXCLUDED.role, restricted_room_ids_json=EXCLUDED.restricted_room_ids_json`,
      [m.orgId, m.userId, m.role, JSON.stringify(m.restrictedRoomIds ?? []), m.invitedBy ?? null, m.joinedAt]
    );
  }

  // Never bulk-delete sessions missing from state.sessions (would wipe concurrent logins).
  // Targeted session removal uses deleteSessionByTokenHash().
  for (const s of state.sessions) {
    await tx.query(
      `INSERT INTO sessions (id, token_hash, user_id, org_id, csrf_token, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET
         org_id=EXCLUDED.org_id, expires_at=EXCLUDED.expires_at`,
      [s.id, s.tokenHash, s.userId, s.orgId, s.csrfToken || crypto.randomBytes(16).toString('hex'), s.expiresAt, s.createdAt]
    );
  }

  for (const r of state.runs) {
    await tx.query(
      `INSERT INTO agent_runs (
        id, org_id, workflow_type, loop_type, trigger_type, objective, entity_id, restricted_room_id,
        state, idempotency_key, workflow_version, model_version, prompt_version, input_refs_json,
        evidence_ids_json, outputs_json, validation_json, budget_json, resource_usage_json,
        approval_required, approval_reason, approved_by, approved_at, retry_count, max_retries,
        error_history_json, follow_up_conditions_json, lease_owner, lease_expires_at, checkpoint_step_index,
        created_by, created_at, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,
        $18::jsonb,$19::jsonb,$20,$21,$22,$23,$24,$25,$26::jsonb,$27::jsonb,$28,$29,$30,$31,$32,$33
      )
      ON CONFLICT (id) DO UPDATE SET
        state=EXCLUDED.state, evidence_ids_json=EXCLUDED.evidence_ids_json, outputs_json=EXCLUDED.outputs_json,
        validation_json=EXCLUDED.validation_json, resource_usage_json=EXCLUDED.resource_usage_json,
        approved_by=EXCLUDED.approved_by, approved_at=EXCLUDED.approved_at, retry_count=EXCLUDED.retry_count,
        error_history_json=EXCLUDED.error_history_json, lease_owner=EXCLUDED.lease_owner,
        lease_expires_at=EXCLUDED.lease_expires_at, checkpoint_step_index=EXCLUDED.checkpoint_step_index,
        updated_at=EXCLUDED.updated_at`,
      [
        r.id,
        r.orgId,
        r.workflowType,
        r.loopType,
        r.trigger,
        r.objective,
        r.entityId ?? null,
        r.restrictedRoomId ?? null,
        r.state,
        r.idempotencyKey ?? null,
        r.workflowVersion,
        r.modelVersion,
        r.promptVersion,
        JSON.stringify(r.inputRefs ?? {}),
        JSON.stringify(r.evidenceIds ?? []),
        JSON.stringify(r.outputs ?? {}),
        JSON.stringify(r.validation),
        JSON.stringify(r.budget),
        JSON.stringify(r.resourceUsage),
        r.approvalRequired,
        r.approvalReason ?? null,
        r.approvedBy ?? null,
        r.approvedAt ?? null,
        r.retryCount,
        r.maxRetries,
        JSON.stringify(r.errorHistory ?? []),
        JSON.stringify(r.followUpConditions ?? []),
        r.leaseOwner ?? null,
        r.leaseExpiresAt ?? null,
        r.checkpointStepIndex ?? 0,
        r.createdBy,
        r.createdAt,
        r.updatedAt || now,
      ]
    );

    for (let idx = 0; idx < r.steps.length; idx++) {
      const s = r.steps[idx];
      await tx.query(
        `INSERT INTO agent_run_steps (
          id, run_id, org_id, step_index, step_id, handler_key, agent_id, name, status, iteration,
          depends_on_json, input_json, output_json, started_at, completed_at, duration_ms,
          summary, evidence_ids_json, telemetry_json, error, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21
        )
        ON CONFLICT (run_id, step_id) DO UPDATE SET
          status=EXCLUDED.status, output_json=EXCLUDED.output_json, started_at=EXCLUDED.started_at,
          completed_at=EXCLUDED.completed_at, duration_ms=EXCLUDED.duration_ms, summary=EXCLUDED.summary,
          evidence_ids_json=EXCLUDED.evidence_ids_json, telemetry_json=EXCLUDED.telemetry_json,
          error=EXCLUDED.error, updated_at=EXCLUDED.updated_at`,
        [
          `${r.id}_${s.stepId}`,
          r.id,
          r.orgId,
          idx,
          s.stepId,
          s.handlerKey || 'core.retrieve_context',
          s.agentId,
          s.name,
          s.status,
          s.iteration,
          JSON.stringify(s.dependsOn ?? []),
          JSON.stringify(s.input ?? {}),
          s.output !== undefined ? JSON.stringify(s.output) : null,
          s.startedAt ?? null,
          s.completedAt ?? null,
          s.durationMs ?? 0,
          s.summary ?? '',
          JSON.stringify(s.evidenceIds ?? []),
          JSON.stringify(s.telemetry ?? {}),
          s.error ?? null,
          now,
        ]
      );
    }
  }

  for (const e of state.entities) {
    await tx.query(
      `INSERT INTO entities (id, org_id, canonical_key, entity_type, name, aliases_json, restricted_room_id, attributes_json, snapshots_json, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9::jsonb,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         name=EXCLUDED.name, aliases_json=EXCLUDED.aliases_json, attributes_json=EXCLUDED.attributes_json,
         snapshots_json=EXCLUDED.snapshots_json, updated_at=EXCLUDED.updated_at`,
      [
        e.id,
        e.orgId,
        e.canonicalKey,
        e.entityType,
        e.name,
        JSON.stringify(e.aliases ?? []),
        e.restrictedRoomId ?? null,
        JSON.stringify(e.attributes ?? {}),
        JSON.stringify(e.snapshots ?? []),
        e.createdAt,
        e.updatedAt || now,
      ]
    );
  }

  for (const ed of state.edges) {
    await tx.query(
      `INSERT INTO entity_edges (id, org_id, from_entity_id, to_entity_id, relation, epistemic_type, confidence, evidence_ids_json, valid_from, valid_until, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         confidence=EXCLUDED.confidence, evidence_ids_json=EXCLUDED.evidence_ids_json, valid_until=EXCLUDED.valid_until`,
      [
        ed.id,
        ed.orgId,
        ed.fromEntityId,
        ed.toEntityId,
        ed.relation,
        ed.epistemicType,
        ed.confidence,
        JSON.stringify(ed.evidenceIds ?? []),
        ed.validFrom,
        ed.validUntil ?? null,
        ed.createdAt,
      ]
    );
  }

  for (const m of state.memories) {
    await tx.query(
      `INSERT INTO memory_items (id, org_id, layer, entity_id, restricted_room_id, title, content, tags_json, source_ref, immutable_original, superseded_by, created_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13)
       ON CONFLICT (id) DO UPDATE SET superseded_by=EXCLUDED.superseded_by`,
      [
        m.id,
        m.orgId,
        m.layer,
        m.entityId ?? null,
        m.restrictedRoomId ?? null,
        m.title,
        m.content,
        JSON.stringify(m.tags ?? []),
        m.sourceRef,
        m.immutableOriginal,
        m.supersededBy ?? null,
        m.createdBy,
        m.createdAt,
      ]
    );
  }

  for (const ev of state.evidence) {
    await tx.query(
      `INSERT INTO evidence_ledger (
        id, org_id, entity_id, restricted_room_id, claim, classification, source_url, document_ref,
        excerpt, source_type, source_reliability, section_ref, extraction_method, evidence_version,
        published_at, retrieved_at, cited_evidence_ids_json, contradicts_evidence_ids_json, review_status, content_hash
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19,$20)
      ON CONFLICT (id) DO UPDATE SET
        classification=EXCLUDED.classification, contradicts_evidence_ids_json=EXCLUDED.contradicts_evidence_ids_json,
        review_status=EXCLUDED.review_status`,
      [
        ev.id,
        ev.orgId,
        ev.entityId ?? null,
        ev.restrictedRoomId ?? null,
        ev.claim,
        ev.classification,
        ev.sourceUrl ?? null,
        ev.documentRef,
        ev.excerpt,
        ev.sourceType,
        ev.sourceReliability,
        ev.sectionRef ?? null,
        ev.extractionMethod,
        ev.evidenceVersion,
        ev.publishedAt ?? null,
        ev.retrievedAt,
        JSON.stringify(ev.citedEvidenceIds ?? []),
        JSON.stringify(ev.contradictsEvidenceIds ?? []),
        ev.reviewStatus ?? 'unreviewed',
        ev.contentHash,
      ]
    );
  }

  for (const o of state.outcomes) {
    await tx.query(
      `INSERT INTO outcomes (
        id, org_id, run_id, entity_id, category, metric_basis, recommendation_accepted, rework_required,
        baseline_minutes, actual_minutes, expected_outcome, actual_outcome, user_correction,
        suggested_improvement, recorded_by, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      ON CONFLICT (id) DO UPDATE SET
        actual_outcome=EXCLUDED.actual_outcome, user_correction=EXCLUDED.user_correction`,
      [
        o.id,
        o.orgId,
        o.runId ?? null,
        o.entityId ?? null,
        o.category,
        o.metricBasis,
        o.recommendationAccepted ?? null,
        o.reworkRequired,
        o.baselineMinutes ?? null,
        o.actualMinutes ?? null,
        o.expectedOutcome,
        o.actualOutcome,
        o.userCorrection ?? null,
        o.suggestedImprovement ?? null,
        o.recordedBy,
        o.createdAt,
      ]
    );
  }

  for (const mon of state.monitors) {
    await tx.query(
      `INSERT INTO monitors (
        id, org_id, source_key, label, target_url, source_type, cadence_minutes, cron_expression,
        enabled, last_run_at, last_status, last_http_status, last_error, last_content_hash,
        last_delta_count, seen_fingerprints_json, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17)
      ON CONFLICT (id) DO UPDATE SET
        target_url=EXCLUDED.target_url, enabled=EXCLUDED.enabled, last_run_at=EXCLUDED.last_run_at,
        last_status=EXCLUDED.last_status, last_http_status=EXCLUDED.last_http_status, last_error=EXCLUDED.last_error,
        last_content_hash=EXCLUDED.last_content_hash, last_delta_count=EXCLUDED.last_delta_count,
        seen_fingerprints_json=EXCLUDED.seen_fingerprints_json`,
      [
        mon.id,
        mon.orgId,
        mon.sourceKey,
        mon.label,
        mon.targetUrl ?? null,
        mon.sourceType ?? 'webpage',
        mon.cadenceMinutes ?? 1440,
        mon.cronExpression ?? '0 6 * * *',
        mon.enabled,
        mon.lastRunAt ?? null,
        mon.lastStatus,
        mon.lastHttpStatus ?? null,
        mon.lastError ?? null,
        mon.lastContentHash ?? null,
        mon.lastDeltaCount ?? 0,
        JSON.stringify(mon.seenFingerprints ?? []),
        mon.createdAt,
      ]
    );
  }

  for (const n of state.notifications.slice(0, 200)) {
    await tx.query(
      `INSERT INTO notifications (id, org_id, severity, title, body, entity_id, run_id, read_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET read_at=EXCLUDED.read_at`,
      [n.id, n.orgId, n.severity, n.title, n.body, n.entityId ?? null, n.runId ?? null, n.readAt ?? null, n.createdAt]
    );
  }

  for (const a of state.auditLogs.slice(0, 250)) {
    await tx.query(
      `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
       ON CONFLICT (id) DO NOTHING`,
      [a.id, a.orgId, a.actorId, a.actorRole, a.action, a.resourceType, a.resourceId ?? null, JSON.stringify(a.details ?? {}), a.createdAt]
    );
  }

  // Guard: NEVER mirror normalized domain_records types back as record_type='kv_bucket' rows
  // (which previously duplicated normalized records and stripped restricted_room_id ACLs).
  const normalizedTypesRes = await tx.query<{ org_id: string; record_type: string }>(
    "SELECT DISTINCT org_id, record_type FROM domain_records WHERE record_type <> 'kv_bucket'"
  );
  const normalizedTypesByOrg = new Map<string, Set<string>>();
  for (const row of normalizedTypesRes.rows) {
    const oId = String(row.org_id);
    const rt = String(row.record_type);
    let set = normalizedTypesByOrg.get(oId);
    if (!set) {
      set = new Set<string>();
      normalizedTypesByOrg.set(oId, set);
    }
    set.add(rt);
  }
  const loadedKvByOrg = loadedKvBucketsByState.get(state);

  for (const [orgId, bag] of Object.entries(state.domainData)) {
    if (!bag || typeof bag !== 'object') continue;
    const normalizedTypes = normalizedTypesByOrg.get(orgId);
    const loadedKv = loadedKvByOrg?.get(orgId);
    for (const [key, val] of Object.entries(bag)) {
      if (key === 'kv_bucket' || normalizedTypes?.has(key)) continue;
      const serialized = JSON.stringify(val ?? {});
      if (loadedKv && loadedKv.get(key) === serialized) continue;
      await tx.query(
        `INSERT INTO domain_records (id, org_id, record_type, entity_key, version, payload_json, created_by, created_at, updated_at)
         VALUES ($1,$2,'kv_bucket',$3,1,$4::jsonb,'system',$5,$6)
         ON CONFLICT (org_id, record_type, entity_key) DO UPDATE SET
           payload_json=EXCLUDED.payload_json, version=domain_records.version + 1, updated_at=EXCLUDED.updated_at`,
        [`dom_${orgId}_${key}`, orgId, key, serialized, now, now]
      );
    }
  }

  for (const [routeKey, calls] of Object.entries(state.gatewayMetrics.routes ?? {})) {
    await tx.query(
      `INSERT INTO gateway_metrics (route_key, calls, cache_hits, fallbacks, failures, total_latency_ms, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (route_key) DO UPDATE SET
         calls=EXCLUDED.calls, cache_hits=EXCLUDED.cache_hits, fallbacks=EXCLUDED.fallbacks,
         failures=EXCLUDED.failures, total_latency_ms=EXCLUDED.total_latency_ms, updated_at=EXCLUDED.updated_at`,
      [
        routeKey,
        calls,
        state.gatewayMetrics.cacheHits,
        state.gatewayMetrics.fallbackCount,
        state.gatewayMetrics.failureCount,
        state.gatewayMetrics.avgLatencyMs * Math.max(1, calls),
        now,
      ]
    );
  }
}

export async function loadPlatformState(): Promise<PlatformState> {
  const db = await getDb();
  return readNormalizedPlatformState(db);
}

export async function mutatePlatformState<T>(
  mutator: (state: PlatformState) => T | Promise<T>
): Promise<T> {
  const db = await getDb();
  const touchedOrgIds = new Set<string>();
  const result = await db.transaction(async (tx) => {
    const state = await readNormalizedPlatformState(tx);
    const inner = await mutator(state);
    await persistNormalizedStateInTx(tx, state);
    for (const o of state.organisations) {
      if (o.id) touchedOrgIds.add(o.id);
    }
    for (const orgId of Object.keys(state.domainData ?? {})) {
      if (orgId) touchedOrgIds.add(orgId);
    }
    return inner;
  });
  for (const orgId of touchedOrgIds) {
    bumpOrgCacheEpoch(orgId);
  }
  return result;
}

function hydrateStepRow(row: Record<string, unknown>): WorkflowStepRecord {
  return {
    stepId: String(row.step_id),
    handlerKey: String(row.handler_key),
    agentId: String(row.agent_id),
    name: String(row.name),
    status: String(row.status) as WorkflowStepRecord['status'],
    iteration: Number(row.iteration),
    dependsOn: parseJson<string[]>(row.depends_on_json, []),
    input: parseJson<Record<string, unknown>>(row.input_json, {}),
    output: row.output_json ? parseJson<Record<string, unknown>>(row.output_json, {}) : undefined,
    startedAt: row.started_at ? String(row.started_at) : undefined,
    completedAt: row.completed_at ? String(row.completed_at) : undefined,
    durationMs: Number(row.duration_ms ?? 0),
    summary: String(row.summary ?? ''),
    evidenceIds: parseJson<string[]>(row.evidence_ids_json, []),
    telemetry: parseJson(row.telemetry_json, {
      source: 'deterministic_local' as const,
      tokensInput: null,
      tokensOutput: null,
      costUsd: null,
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 0,
    }),
    error: row.error ? String(row.error) : undefined,
  };
}

function hydrateRunRow(r: Record<string, unknown>, steps: WorkflowStepRecord[]): AgentRunRecord {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    workflowType: String(r.workflow_type),
    loopType: String(r.loop_type) as AgentRunRecord['loopType'],
    trigger: String(r.trigger_type) as AgentRunRecord['trigger'],
    objective: String(r.objective),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    state: String(r.state) as AgentRunRecord['state'],
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : undefined,
    workflowVersion: String(r.workflow_version),
    modelVersion: String(r.model_version),
    promptVersion: String(r.prompt_version),
    inputRefs: parseJson(r.input_refs_json, {}),
    steps,
    evidenceIds: parseJson(r.evidence_ids_json, []),
    outputs: parseJson(r.outputs_json, {}),
    validation: parseJson(r.validation_json, {
      passed: false,
      materialClaimsCount: 0,
      supportedClaimsCount: 0,
      unsupportedClaimsCount: 0,
      evidenceCoveragePct: 0,
      notes: [],
    }),
    budget: parseJson(r.budget_json, { maxIterations: 6, maxElapsedMs: 60_000, maxToolCalls: 20 }),
    resourceUsage: parseJson(r.resource_usage_json, {
      iterationsUsed: 0,
      toolCallsUsed: 0,
      elapsedMs: 0,
      telemetrySource: 'deterministic_local',
      tokensInput: null,
      tokensOutput: null,
      costUsd: null,
      tokensEstimated: null,
      costEstimatedUsd: null,
    }),
    approvalRequired: Boolean(r.approval_required),
    approvalReason: r.approval_reason ? String(r.approval_reason) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    approvedAt: r.approved_at ? String(r.approved_at) : undefined,
    retryCount: Number(r.retry_count ?? 0),
    maxRetries: Number(r.max_retries ?? 2),
    errorHistory: parseJson(r.error_history_json, []),
    followUpConditions: parseJson(r.follow_up_conditions_json, []),
    leaseOwner: r.lease_owner ? String(r.lease_owner) : null,
    leaseExpiresAt: r.lease_expires_at ? String(r.lease_expires_at) : null,
    checkpointStepIndex: Number(r.checkpoint_step_index ?? 0),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function loadSingleAgentRun(runId: string): Promise<AgentRunRecord | null> {
  const db = await getDb();
  const [runRes, stepsRes] = await Promise.all([
    db.query('SELECT * FROM agent_runs WHERE id = $1 LIMIT 1', [runId]),
    db.query('SELECT * FROM agent_run_steps WHERE run_id = $1 ORDER BY step_index ASC', [runId]),
  ]);
  if (runRes.rows.length === 0) return null;
  return hydrateRunRow(runRes.rows[0], stepsRes.rows.map(hydrateStepRow));
}

export async function findRunByIdempotencyKey(
  orgId: string,
  idempotencyKey: string
): Promise<AgentRunRecord | null> {
  const db = await getDb();
  const res = await db.query<{ id: string }>(
    'SELECT id FROM agent_runs WHERE org_id = $1 AND idempotency_key = $2 LIMIT 1',
    [orgId, idempotencyKey]
  );
  if (res.rows.length === 0) return null;
  return loadSingleAgentRun(String(res.rows[0].id));
}

export async function loadOrgMemoriesAndEvidence(
  orgId: string
): Promise<{ memories: MemoryRecord[]; evidence: EvidenceRecord[] }> {
  const db = await getDb();
  const [memoryRes, evRes] = await Promise.all([
    db.query('SELECT * FROM memory_items WHERE org_id = $1 ORDER BY created_at DESC LIMIT 300', [orgId]),
    db.query('SELECT * FROM evidence_ledger WHERE org_id = $1 ORDER BY retrieved_at DESC LIMIT 300', [orgId]),
  ]);
  const memories: MemoryRecord[] = memoryRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    layer: String(r.layer) as MemoryRecord['layer'],
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    title: String(r.title),
    content: String(r.content),
    tags: parseJson(r.tags_json, []),
    sourceRef: String(r.source_ref),
    immutableOriginal: Boolean(r.immutable_original),
    supersededBy: r.superseded_by ? String(r.superseded_by) : undefined,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));
  const evidence: EvidenceRecord[] = evRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    claim: String(r.claim),
    classification: String(r.classification) as EvidenceRecord['classification'],
    sourceUrl: r.source_url ? String(r.source_url) : undefined,
    documentRef: String(r.document_ref),
    excerpt: String(r.excerpt),
    sourceType: String(r.source_type) as EvidenceRecord['sourceType'],
    sourceReliability: Number(r.source_reliability ?? 50),
    sectionRef: r.section_ref ? String(r.section_ref) : undefined,
    extractionMethod: String(r.extraction_method),
    evidenceVersion: Number(r.evidence_version ?? 1),
    publishedAt: r.published_at ? String(r.published_at) : undefined,
    retrievedAt: String(r.retrieved_at),
    citedEvidenceIds: parseJson(r.cited_evidence_ids_json, []),
    contradictsEvidenceIds: parseJson(r.contradicts_evidence_ids_json, []),
    reviewStatus: (r.review_status ? String(r.review_status) : 'unreviewed') as EvidenceRecord['reviewStatus'],
    contentHash: String(r.content_hash),
  }));
  return { memories, evidence };
}

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof e.code === 'string' ? e.code.toUpperCase() : '';
  const msg = typeof e.message === 'string' ? e.message : String(err);

  // Never retry conflict, authorization, constraint, or validation errors
  if (
    /\b(?:VERSION_)?CONFLICT\b|FORBIDDEN:|UNAUTHORIZED:|VALIDATION|INVALID|SQLITE_CONSTRAINT|FOREIGN KEY|UNIQUE CONSTRAINT|CHECK CONSTRAINT|NOT NULL CONSTRAINT|SYNTAX ERROR/i.test(
      msg
    )
  ) {
    return false;
  }
  if (
    code.startsWith('22') ||
    code.startsWith('23') ||
    code.startsWith('28') ||
    code.startsWith('3D') ||
    code.startsWith('42')
  ) {
    return false;
  }

  // Retry transient network, pool, timeout, serialization/deadlock, or SQLite lock errors
  if (
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ENETUNREACH' ||
    code === 'EHOSTUNREACH' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    code === 'UND_ERR_SOCKET' ||
    code === '08000' ||
    code === '08001' ||
    code === '08003' ||
    code === '08004' ||
    code === '08006' ||
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03' ||
    code === '53300' ||
    code === '40001' ||
    code === '40P01' ||
    code === 'SQLITE_BUSY' ||
    code === 'SQLITE_LOCKED'
  ) {
    return true;
  }

  if (
    /connection terminated|connection closed|connection reset|connection error|connection ended|server closed the connection|timeout expired|connect timeout|socket hang up|econnreset|etimedout|epipe|broken pipe|terminating connection|too many clients|cannot connect now|pool.*timeout|database is locked|database table is locked|sqlite_busy/i.test(
      msg
    )
  ) {
    return true;
  }

  if (e.cause && e.cause !== err) {
    return isTransientDbError(e.cause);
  }
  return false;
}

async function withTransientDbRetry<T>(operation: () => Promise<T>, backoffMs = 250): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (!isTransientDbError(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
    return operation();
  }
}

const AGENT_RUN_UPSERT_SQL = `INSERT INTO agent_runs (
  id, org_id, workflow_type, loop_type, trigger_type, objective, entity_id, restricted_room_id,
  state, idempotency_key, workflow_version, model_version, prompt_version, input_refs_json,
  evidence_ids_json, outputs_json, validation_json, budget_json, resource_usage_json,
  approval_required, approval_reason, approved_by, approved_at, retry_count, max_retries,
  error_history_json, follow_up_conditions_json, lease_owner, lease_expires_at, checkpoint_step_index,
  created_by, created_at, updated_at
) VALUES (
  $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,
  $18::jsonb,$19::jsonb,$20,$21,$22,$23,$24,$25,$26::jsonb,$27::jsonb,$28,$29,$30,$31,$32,$33
)
ON CONFLICT (id) DO UPDATE SET
  state=EXCLUDED.state, evidence_ids_json=EXCLUDED.evidence_ids_json, outputs_json=EXCLUDED.outputs_json,
  validation_json=EXCLUDED.validation_json, resource_usage_json=EXCLUDED.resource_usage_json,
  approved_by=EXCLUDED.approved_by, approved_at=EXCLUDED.approved_at, retry_count=EXCLUDED.retry_count,
  error_history_json=EXCLUDED.error_history_json, lease_owner=EXCLUDED.lease_owner,
  lease_expires_at=EXCLUDED.lease_expires_at, checkpoint_step_index=EXCLUDED.checkpoint_step_index,
  updated_at=EXCLUDED.updated_at`;

function buildAgentRunUpsertParams(r: AgentRunRecord, now: string): unknown[] {
  return [
    r.id,
    r.orgId,
    r.workflowType,
    r.loopType,
    r.trigger,
    r.objective,
    r.entityId ?? null,
    r.restrictedRoomId ?? null,
    r.state,
    r.idempotencyKey ?? null,
    r.workflowVersion,
    r.modelVersion,
    r.promptVersion,
    JSON.stringify(r.inputRefs ?? {}),
    JSON.stringify(r.evidenceIds ?? []),
    JSON.stringify(r.outputs ?? {}),
    JSON.stringify(r.validation),
    JSON.stringify(r.budget),
    JSON.stringify(r.resourceUsage),
    r.approvalRequired,
    r.approvalReason ?? null,
    r.approvedBy ?? null,
    r.approvedAt ?? null,
    r.retryCount,
    r.maxRetries,
    JSON.stringify(r.errorHistory ?? []),
    JSON.stringify(r.followUpConditions ?? []),
    r.leaseOwner ?? null,
    r.leaseExpiresAt ?? null,
    r.checkpointStepIndex ?? 0,
    r.createdBy,
    r.createdAt,
    r.updatedAt || now,
  ];
}

function buildAgentRunStepsBatchQuery(
  r: AgentRunRecord,
  indices: number[],
  now: string
): { sql: string; params: unknown[] } {
  const tuples: string[] = [];
  const params: unknown[] = [];
  for (let rowIdx = 0; rowIdx < indices.length; rowIdx++) {
    const idx = indices[rowIdx];
    const s = r.steps[idx];
    const b = rowIdx * 21;
    tuples.push(
      `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11}::jsonb,$${b + 12}::jsonb,$${b + 13}::jsonb,$${b + 14},$${b + 15},$${b + 16},$${b + 17},$${b + 18}::jsonb,$${b + 19}::jsonb,$${b + 20},$${b + 21})`
    );
    params.push(
      `${r.id}_${s.stepId}`,
      r.id,
      r.orgId,
      idx,
      s.stepId,
      s.handlerKey || 'core.retrieve_context',
      s.agentId,
      s.name,
      s.status,
      s.iteration,
      JSON.stringify(s.dependsOn ?? []),
      JSON.stringify(s.input ?? {}),
      s.output !== undefined ? JSON.stringify(s.output) : null,
      s.startedAt ?? null,
      s.completedAt ?? null,
      s.durationMs ?? 0,
      s.summary ?? '',
      JSON.stringify(s.evidenceIds ?? []),
      JSON.stringify(s.telemetry ?? {}),
      s.error ?? null,
      now
    );
  }

  const sql = `INSERT INTO agent_run_steps (
    id, run_id, org_id, step_index, step_id, handler_key, agent_id, name, status, iteration,
    depends_on_json, input_json, output_json, started_at, completed_at, duration_ms,
    summary, evidence_ids_json, telemetry_json, error, updated_at
  ) VALUES ${tuples.join(',')}
  ON CONFLICT (run_id, step_id) DO UPDATE SET
    status=EXCLUDED.status, output_json=EXCLUDED.output_json, started_at=EXCLUDED.started_at,
    completed_at=EXCLUDED.completed_at, duration_ms=EXCLUDED.duration_ms, summary=EXCLUDED.summary,
    evidence_ids_json=EXCLUDED.evidence_ids_json, telemetry_json=EXCLUDED.telemetry_json,
    error=EXCLUDED.error, updated_at=EXCLUDED.updated_at`;

  return { sql, params };
}

export async function upsertSingleAgentRun(
  r: AgentRunRecord,
  onlyStepIndex?: number
): Promise<void> {
  await withTransientDbRetry(async () => {
    const db = await getDb();
    await ensureOrgExists(db, r.orgId);
    const now = new Date().toISOString();
    const runParams = buildAgentRunUpsertParams(r, now);

    const indices =
      onlyStepIndex === -1
        ? []
        : typeof onlyStepIndex === 'number' && onlyStepIndex >= 0 && onlyStepIndex < r.steps.length
          ? [onlyStepIndex]
          : r.steps.map((_, idx) => idx);

    // Fast path for intermediate step progress checkpoints while the run is actively executing:
    // agent_runs + agent_run_steps rows already exist, so issue both upserts concurrently via Promise.all
    // on db.query without incurring BEGIN/COMMIT transaction round-trips.
    const isIntermediateCheckpoint =
      typeof onlyStepIndex === 'number' &&
      onlyStepIndex >= 0 &&
      onlyStepIndex < r.steps.length &&
      r.state === 'running';

    if (isIntermediateCheckpoint) {
      const stepBatch = buildAgentRunStepsBatchQuery(r, [onlyStepIndex], now);
      await Promise.all([
        db.query(AGENT_RUN_UPSERT_SQL, runParams),
        db.query(stepBatch.sql, stepBatch.params),
      ]);
      return;
    }

    // Full ACID transaction for initial run creation, final completion, approval gates, and failure states,
    // using a single multi-row INSERT ... VALUES (...), (...) ON CONFLICT statement for all steps.
    const STEP_CHUNK_SIZE = 40; // 40 * 21 = 840 params (safe for both PostgreSQL & SQLite)
    await db.transaction(async (tx) => {
      await tx.query(AGENT_RUN_UPSERT_SQL, runParams);
      for (let i = 0; i < indices.length; i += STEP_CHUNK_SIZE) {
        const chunk = indices.slice(i, i + STEP_CHUNK_SIZE);
        const stepBatch = buildAgentRunStepsBatchQuery(r, chunk, now);
        await tx.query(stepBatch.sql, stepBatch.params);
      }
    });
  });
}

export async function insertEvidenceRowsBatch(rows: EvidenceRecord[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await getDb();
  const orgIds = Array.from(new Set(rows.map((r) => r.orgId)));
  for (const orgId of orgIds) {
    await ensureOrgExists(db, orgId);
  }
  const CHUNK_SIZE = 40; // 40 * 20 = 800 params (safe for both PostgreSQL & SQLite)
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);
      const values: unknown[] = [];
      const tuples: string[] = [];
      for (let r = 0; r < chunk.length; r++) {
        const ev = chunk[r];
        const b = r * 20;
        tuples.push(
          `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},$${b + 12},$${b + 13},$${b + 14},$${b + 15},$${b + 16},$${b + 17}::jsonb,$${b + 18}::jsonb,$${b + 19},$${b + 20})`
        );
        values.push(
          ev.id,
          ev.orgId,
          ev.entityId ?? null,
          ev.restrictedRoomId ?? null,
          ev.claim,
          ev.classification,
          ev.sourceUrl ?? null,
          ev.documentRef,
          ev.excerpt,
          ev.sourceType,
          ev.sourceReliability,
          ev.sectionRef ?? null,
          ev.extractionMethod,
          ev.evidenceVersion,
          ev.publishedAt ?? null,
          ev.retrievedAt,
          JSON.stringify(ev.citedEvidenceIds ?? []),
          JSON.stringify(ev.contradictsEvidenceIds ?? []),
          ev.reviewStatus ?? 'unreviewed',
          ev.contentHash
        );
      }
      await tx.query(
        `INSERT INTO evidence_ledger (
          id, org_id, entity_id, restricted_room_id, claim, classification, source_url, document_ref,
          excerpt, source_type, source_reliability, section_ref, extraction_method, evidence_version,
          published_at, retrieved_at, cited_evidence_ids_json, contradicts_evidence_ids_json, review_status, content_hash
        ) VALUES ${tuples.join(',')}
        ON CONFLICT (id) DO UPDATE SET
          classification=EXCLUDED.classification,
          contradicts_evidence_ids_json=EXCLUDED.contradicts_evidence_ids_json,
          review_status=EXCLUDED.review_status`,
        values
      );
    }
  });
}

export async function insertSingleEvidenceRow(ev: EvidenceRecord): Promise<void> {
  const db = await getDb();
  await ensureOrgExists(db, ev.orgId);
  await db.query(
    `INSERT INTO evidence_ledger (
      id, org_id, entity_id, restricted_room_id, claim, classification, source_url, document_ref,
      excerpt, source_type, source_reliability, section_ref, extraction_method, evidence_version,
      published_at, retrieved_at, cited_evidence_ids_json, contradicts_evidence_ids_json, review_status, content_hash
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19,$20)
    ON CONFLICT (id) DO UPDATE SET
      classification=EXCLUDED.classification, contradicts_evidence_ids_json=EXCLUDED.contradicts_evidence_ids_json,
      review_status=EXCLUDED.review_status`,
    [
      ev.id, ev.orgId, ev.entityId ?? null, ev.restrictedRoomId ?? null, ev.claim, ev.classification,
      ev.sourceUrl ?? null, ev.documentRef, ev.excerpt, ev.sourceType, ev.sourceReliability,
      ev.sectionRef ?? null, ev.extractionMethod, ev.evidenceVersion, ev.publishedAt ?? null,
      ev.retrievedAt, JSON.stringify(ev.citedEvidenceIds ?? []), JSON.stringify(ev.contradictsEvidenceIds ?? []),
      ev.reviewStatus ?? 'unreviewed', ev.contentHash,
    ]
  );
}

export async function insertSingleMemoryRow(m: MemoryRecord): Promise<void> {
  const db = await getDb();
  await ensureOrgExists(db, m.orgId);
  await db.query(
    `INSERT INTO memory_items (id, org_id, layer, entity_id, restricted_room_id, title, content, tags_json, source_ref, immutable_original, superseded_by, created_by, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13)
     ON CONFLICT (id) DO UPDATE SET superseded_by=EXCLUDED.superseded_by`,
    [
      m.id, m.orgId, m.layer, m.entityId ?? null, m.restrictedRoomId ?? null, m.title, m.content,
      JSON.stringify(m.tags ?? []), m.sourceRef, m.immutableOriginal, m.supersededBy ?? null,
      m.createdBy, m.createdAt,
    ]
  );
}

export async function insertSingleAuditLogRow(
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): Promise<void> {
  const db = await getDb();
  await ensureOrgExists(db, entry.orgId);
  const id = `aud_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();
  await db.query(
    `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
     ON CONFLICT (id) DO NOTHING`,
    [id, entry.orgId, entry.actorId, entry.actorRole, entry.action, entry.resourceType, entry.resourceId ?? null, JSON.stringify(entry.details ?? {}), createdAt]
  );
}

/* -------------------------------------------------------------------------- */
/* Targeted Session, Org Directory & Audit SQL Helpers (O(1) Point Queries)   */
/* -------------------------------------------------------------------------- */

export async function upsertSessionRow(session: AuthSession): Promise<void> {
  const db = await getDb();
  await db.query(
    `INSERT INTO sessions (id, token_hash, user_id, org_id, csrf_token, expires_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (id) DO UPDATE SET
       org_id=EXCLUDED.org_id, expires_at=EXCLUDED.expires_at`,
    [
      session.id,
      session.tokenHash,
      session.userId,
      session.orgId,
      session.csrfToken || crypto.randomBytes(16).toString('hex'),
      session.expiresAt,
      session.createdAt,
    ]
  );
}

export async function deleteSessionByTokenHash(
  tokenHash: string
): Promise<{ id: string; userId: string; orgId: string } | null> {
  const db = await getDb();
  const existing = await db.query<{ id: string; user_id: string; org_id: string }>(
    'SELECT id, user_id, org_id FROM sessions WHERE token_hash = $1 LIMIT 1',
    [tokenHash]
  );
  if (existing.rows.length === 0) return null;
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  const row = existing.rows[0];
  return {
    id: String(row.id),
    userId: String(row.user_id),
    orgId: String(row.org_id),
  };
}

export async function updateSessionOrgId(tokenHash: string, orgId: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.query(
    'UPDATE sessions SET org_id = $1 WHERE token_hash = $2',
    [orgId, tokenHash]
  );
  return res.rowCount > 0;
}

export interface OrgMemberView {
  userId: string;
  email: string;
  displayName: string;
  role: OrgRole;
  restrictedRoomIds: string[];
  joinedAt: string;
}

export async function listOrgMembers(orgId: string): Promise<OrgMemberView[]> {
  const db = await getDb();
  const res = await db.query<Record<string, unknown>>(
    `SELECT m.user_id, m.role, m.restricted_room_ids_json, m.joined_at, u.email, u.display_name
     FROM memberships m
     LEFT JOIN users u ON u.id = m.user_id
     WHERE m.org_id = $1
     ORDER BY m.joined_at ASC`,
    [orgId]
  );
  return res.rows.map((r) => ({
    userId: String(r.user_id),
    email: r.email ? String(r.email) : 'unknown',
    displayName: r.display_name ? String(r.display_name) : 'Member',
    role: String(r.role) as OrgRole,
    restrictedRoomIds: parseJson<string[]>(r.restricted_room_ids_json, []),
    joinedAt: String(r.joined_at),
  }));
}

export async function listOrgAuditLogs(orgId: string, limit = 60): Promise<AuditLogEntry[]> {
  const db = await getDb();
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const res = await db.query<Record<string, unknown>>(
    `SELECT id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at
     FROM audit_logs
     WHERE org_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [orgId, safeLimit]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    actorId: String(r.actor_id),
    actorRole: String(r.actor_role) as OrgRole,
    action: String(r.action),
    resourceType: String(r.resource_type),
    resourceId: r.resource_id ? String(r.resource_id) : undefined,
    details: parseJson<Record<string, unknown>>(r.details_json, {}),
    createdAt: String(r.created_at),
  }));
}

export async function listAuditLogsForResource(
  orgId: string,
  resourceType: string,
  resourceId: string,
  limit = 50
): Promise<AuditLogEntry[]> {
  const db = await getDb();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await db.query<Record<string, unknown>>(
    `SELECT id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at
     FROM audit_logs
     WHERE org_id = $1 AND resource_type = $2 AND resource_id = $3
     ORDER BY created_at DESC
     LIMIT $4`,
    [orgId, resourceType, resourceId, safeLimit]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    actorId: String(r.actor_id),
    actorRole: String(r.actor_role) as OrgRole,
    action: String(r.action),
    resourceType: String(r.resource_type),
    resourceId: r.resource_id ? String(r.resource_id) : undefined,
    details: parseJson<Record<string, unknown>>(r.details_json, {}),
    createdAt: String(r.created_at),
  }));
}

export async function getOrganisationById(orgId: string): Promise<Organisation | null> {
  const db = await getDb();
  const res = await db.query<Record<string, unknown>>(
    'SELECT * FROM organisations WHERE id = $1 LIMIT 1',
    [orgId]
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    appSlug: String(r.app_slug),
    retentionDays: Number(r.retention_days ?? 365),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    settings: parseJson<Record<string, unknown>>(r.settings_json, {}),
  };
}

export async function getGatewayMetricsSummary(): Promise<ModelGatewayMetrics> {
  const db = await getDb();
  const gwRes = await db.query<Record<string, unknown>>('SELECT * FROM gateway_metrics');
  let totalCalls = 0;
  let cacheHits = 0;
  let fallbackCount = 0;
  let failureCount = 0;
  let totalLatencyMs = 0;
  const routes: Record<string, number> = {};
  for (const r of gwRes.rows) {
    const calls = Number(r.calls ?? 0);
    totalCalls += calls;
    cacheHits += Number(r.cache_hits ?? 0);
    fallbackCount += Number(r.fallbacks ?? 0);
    failureCount += Number(r.failures ?? 0);
    totalLatencyMs += Number(r.total_latency_ms ?? 0);
    routes[String(r.route_key)] = calls;
  }
  return {
    totalCalls,
    cacheHits,
    fallbackCount,
    failureCount,
    avgLatencyMs: totalCalls > 0 ? Math.round(totalLatencyMs / totalCalls) : 0,
    routes,
  };
}

export async function listOrgExportSnapshot(orgId: string): Promise<{
  runs: AgentRunRecord[];
  entities: EntityNode[];
  memories: MemoryRecord[];
  evidence: EvidenceRecord[];
  outcomes: OutcomeRecord[];
}> {
  const db = await getDb();
  const [runsRes, stepsRes, entRes, memoryRes, evRes, outRes] = await Promise.all([
    db.query<Record<string, unknown>>(
      'SELECT * FROM agent_runs WHERE org_id = $1 ORDER BY created_at DESC LIMIT 200',
      [orgId]
    ),
    db.query<Record<string, unknown>>(
      'SELECT * FROM agent_run_steps WHERE org_id = $1 ORDER BY step_index ASC',
      [orgId]
    ),
    db.query<Record<string, unknown>>(
      'SELECT * FROM entities WHERE org_id = $1 ORDER BY updated_at DESC',
      [orgId]
    ),
    db.query<Record<string, unknown>>(
      'SELECT * FROM memory_items WHERE org_id = $1 ORDER BY created_at DESC LIMIT 500',
      [orgId]
    ),
    db.query<Record<string, unknown>>(
      'SELECT * FROM evidence_ledger WHERE org_id = $1 ORDER BY retrieved_at DESC LIMIT 500',
      [orgId]
    ),
    db.query<Record<string, unknown>>(
      'SELECT * FROM outcomes WHERE org_id = $1 ORDER BY created_at DESC LIMIT 300',
      [orgId]
    ),
  ]);

  const stepsByRun = new Map<string, WorkflowStepRecord[]>();
  for (const row of stepsRes.rows) {
    const runId = String(row.run_id);
    const arr = stepsByRun.get(runId) ?? [];
    arr.push(hydrateStepRow(row));
    stepsByRun.set(runId, arr);
  }

  const runs: AgentRunRecord[] = runsRes.rows.map((r) =>
    hydrateRunRow(r, stepsByRun.get(String(r.id)) ?? [])
  );

  const entities: EntityNode[] = entRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    canonicalKey: String(r.canonical_key),
    entityType: String(r.entity_type),
    name: String(r.name),
    aliases: parseJson(r.aliases_json, []),
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    attributes: parseJson(r.attributes_json, {}),
    snapshots: parseJson(r.snapshots_json, []),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const memories: MemoryRecord[] = memoryRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    layer: String(r.layer) as MemoryRecord['layer'],
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    title: String(r.title),
    content: String(r.content),
    tags: parseJson(r.tags_json, []),
    sourceRef: String(r.source_ref),
    immutableOriginal: Boolean(r.immutable_original),
    supersededBy: r.superseded_by ? String(r.superseded_by) : undefined,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));

  const evidence: EvidenceRecord[] = evRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    claim: String(r.claim),
    classification: String(r.classification) as EvidenceRecord['classification'],
    sourceUrl: r.source_url ? String(r.source_url) : undefined,
    documentRef: String(r.document_ref),
    excerpt: String(r.excerpt),
    sourceType: String(r.source_type) as EvidenceRecord['sourceType'],
    sourceReliability: Number(r.source_reliability ?? 50),
    sectionRef: r.section_ref ? String(r.section_ref) : undefined,
    extractionMethod: String(r.extraction_method),
    evidenceVersion: Number(r.evidence_version ?? 1),
    publishedAt: r.published_at ? String(r.published_at) : undefined,
    retrievedAt: String(r.retrieved_at),
    citedEvidenceIds: parseJson(r.cited_evidence_ids_json, []),
    contradictsEvidenceIds: parseJson(r.contradicts_evidence_ids_json, []),
    reviewStatus: (r.review_status ? String(r.review_status) : 'unreviewed') as EvidenceRecord['reviewStatus'],
    contentHash: String(r.content_hash),
  }));

  const outcomes: OutcomeRecord[] = outRes.rows.map((r) => ({
    id: String(r.id),
    orgId: String(r.org_id),
    runId: r.run_id ? String(r.run_id) : undefined,
    entityId: r.entity_id ? String(r.entity_id) : undefined,
    category: String(r.category),
    metricBasis: String(r.metric_basis) as OutcomeRecord['metricBasis'],
    recommendationAccepted:
      r.recommendation_accepted === null || r.recommendation_accepted === undefined
        ? undefined
        : Boolean(r.recommendation_accepted),
    reworkRequired: Boolean(r.rework_required),
    baselineMinutes:
      r.baseline_minutes !== null && r.baseline_minutes !== undefined
        ? Number(r.baseline_minutes)
        : undefined,
    actualMinutes:
      r.actual_minutes !== null && r.actual_minutes !== undefined
        ? Number(r.actual_minutes)
        : undefined,
    expectedOutcome: String(r.expected_outcome),
    actualOutcome: String(r.actual_outcome),
    userCorrection: r.user_correction ? String(r.user_correction) : undefined,
    suggestedImprovement: r.suggested_improvement ? String(r.suggested_improvement) : undefined,
    recordedBy: String(r.recorded_by),
    createdAt: String(r.created_at),
  }));

  return { runs, entities, memories, evidence, outcomes };
}

export async function listDomainRecords<T = Record<string, unknown>>(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  recordType: string
): Promise<Array<DomainRecordRow<T>>> {
  const db = await getDb();
  const res = await db.query(
    'SELECT * FROM domain_records WHERE org_id = $1 AND record_type = $2 ORDER BY updated_at DESC',
    [principal.orgId, recordType]
  );
  return res.rows
    .map((r) => ({
      id: String(r.id),
      orgId: String(r.org_id),
      recordType: String(r.record_type),
      entityKey: String(r.entity_key),
      restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
      version: Number(r.version ?? 1),
      payload: parseJson<T>(r.payload_json, {} as T),
      createdBy: String(r.created_by),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }))
    .filter((row) => canPrincipalAccessRecord(principal, row));
}

export async function listDomainRecordsBatch(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  recordTypes: string[]
): Promise<Record<string, DomainRecordRow[]>> {
  const result: Record<string, DomainRecordRow[]> = {};
  const uniqueTypes: string[] = [];
  for (const rt of recordTypes) {
    const clean = rt.trim();
    if (!clean) continue;
    if (!(clean in result)) {
      result[clean] = [];
      uniqueTypes.push(clean);
    }
  }
  if (uniqueTypes.length === 0) {
    return result;
  }

  const db = await getDb();
  const placeholders = uniqueTypes.map((_, idx) => `$${idx + 2}`).join(', ');
  const res = await db.query<Record<string, unknown>>(
    `SELECT id, org_id, record_type, entity_key, payload_json, version, restricted_room_id, created_by, created_at, updated_at
     FROM domain_records
     WHERE org_id = $1 AND record_type IN (${placeholders})
     ORDER BY updated_at DESC`,
    [principal.orgId, ...uniqueTypes]
  );

  for (const r of res.rows) {
    const row: DomainRecordRow = {
      id: String(r.id),
      orgId: String(r.org_id),
      recordType: String(r.record_type),
      entityKey: String(r.entity_key),
      restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
      version: Number(r.version ?? 1),
      payload: parseJson<Record<string, unknown>>(r.payload_json, {}),
      createdBy: String(r.created_by ?? ''),
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at),
    };
    if (!canPrincipalAccessRecord(principal, row)) continue;
    const bucket = result[row.recordType];
    if (bucket) {
      bucket.push(row);
    }
  }

  return result;
}

export async function getDomainRecord<T = Record<string, unknown>>(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  recordType: string,
  entityKey: string
): Promise<DomainRecordRow<T> | null> {
  const db = await getDb();
  const res = await db.query(
    'SELECT * FROM domain_records WHERE org_id = $1 AND record_type = $2 AND entity_key = $3',
    [principal.orgId, recordType, entityKey]
  );
  const r = res.rows[0];
  if (!r) return null;
  const row: DomainRecordRow<T> = {
    id: String(r.id),
    orgId: String(r.org_id),
    recordType: String(r.record_type),
    entityKey: String(r.entity_key),
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    version: Number(r.version ?? 1),
    payload: parseJson<T>(r.payload_json, {} as T),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
  return canPrincipalAccessRecord(principal, row) ? row : null;
}

export async function upsertDomainRecord<T = Record<string, unknown>>(
  principal: Pick<RequestPrincipal, 'orgId' | 'userId' | 'role' | 'restrictedRoomIds'>,
  recordType: string,
  entityKey: string,
  payload: T,
  restrictedRoomId?: string,
  opts?: { expectedVersion?: number; preserveVersion?: boolean }
): Promise<DomainRecordRow<T>> {
  const savedRecord = await withTransientDbRetry(async () => {
    const db = await getDb();
    await ensureOrgExists(db, principal.orgId);

    return db.transaction(async (tx) => {
      // Pre-write ACL + optimistic concurrency verification inside atomic transaction
      const preRes = await tx.query<Record<string, unknown>>(
        `SELECT id, restricted_room_id, version FROM domain_records
         WHERE org_id = $1 AND record_type = $2 AND entity_key = $3 LIMIT 1`,
        [principal.orgId, recordType, entityKey]
      );
      const existingRow = preRes.rows[0];
      let effectiveRoomId: string | null = restrictedRoomId ?? null;

      if (existingRow) {
        const existingRoom = existingRow.restricted_room_id
          ? String(existingRow.restricted_room_id)
          : undefined;
        if (
          !canPrincipalAccessRecord(principal, {
            orgId: principal.orgId,
            restrictedRoomId: existingRoom,
          })
        ) {
          throw new Error('FORBIDDEN: Access denied to restricted room record.');
        }
        // Preserve existing restricted room ACL when caller omits restrictedRoomId
        if (restrictedRoomId === undefined && existingRoom) {
          effectiveRoomId = existingRoom;
        }
      }

      // Enforce ACL on target effectiveRoomId BEFORE writing (blocks unauthorized orphan inserts or room re-tagging)
      if (
        effectiveRoomId &&
        !canPrincipalAccessRecord(principal, {
          orgId: principal.orgId,
          restrictedRoomId: effectiveRoomId,
        })
      ) {
        throw new Error('FORBIDDEN: Access denied to target restricted room.');
      }

      const now = new Date().toISOString();
      const serializedPayload = JSON.stringify(payload);
      const hasExpectedVersion =
        typeof opts?.expectedVersion === 'number' && Number.isFinite(opts.expectedVersion);

      if (existingRow) {
        const currentVersion = Number(existingRow.version ?? 1);
        if (hasExpectedVersion && currentVersion !== opts!.expectedVersion) {
          throw new Error(
            `VERSION_CONFLICT: Record was updated by another session (expected v${opts!.expectedVersion}, current v${currentVersion}). Reload latest version before saving.`
          );
        }

        const nextVersionExpr = opts?.preserveVersion ? 'version' : 'version + 1';
        if (hasExpectedVersion) {
          const expectedVer = opts!.expectedVersion!;
          const updateRes = await tx.query(
            `UPDATE domain_records
             SET restricted_room_id = $1,
                 payload_json = $2::jsonb,
                 version = ${nextVersionExpr},
                 updated_at = $3
             WHERE org_id = $4 AND record_type = $5 AND entity_key = $6 AND version = $7`,
            [
              effectiveRoomId,
              serializedPayload,
              now,
              principal.orgId,
              recordType,
              entityKey,
              expectedVer,
            ]
          );
          if (updateRes.rowCount === 0) {
            throw new Error(
              `VERSION_CONFLICT: Record was updated concurrently by another session (expected v${expectedVer}). Reload latest version before saving.`
            );
          }
        } else {
          await tx.query(
            `UPDATE domain_records
             SET restricted_room_id = $1,
                 payload_json = $2::jsonb,
                 version = ${nextVersionExpr},
                 updated_at = $3
             WHERE org_id = $4 AND record_type = $5 AND entity_key = $6`,
            [effectiveRoomId, serializedPayload, now, principal.orgId, recordType, entityKey]
          );
        }
      } else {
        if (hasExpectedVersion && opts!.expectedVersion! > 0) {
          throw new Error(
            `VERSION_CONFLICT: Record does not exist at expected v${opts!.expectedVersion}. Reload before saving.`
          );
        }
        const id = `rec_${crypto.randomBytes(6).toString('hex')}`;
        await tx.query(
          `INSERT INTO domain_records (id, org_id, record_type, entity_key, restricted_room_id, version, payload_json, created_by, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,1,$6::jsonb,$7,$8,$9)`,
          [
            id,
            principal.orgId,
            recordType,
            entityKey,
            effectiveRoomId,
            serializedPayload,
            principal.userId,
            now,
            now,
          ]
        );
      }

      const postRes = await tx.query<Record<string, unknown>>(
        'SELECT * FROM domain_records WHERE org_id = $1 AND record_type = $2 AND entity_key = $3 LIMIT 1',
        [principal.orgId, recordType, entityKey]
      );
      const r = postRes.rows[0];
      if (!r) throw new Error('Domain record saved but missing after write.');
      const saved: DomainRecordRow<T> = {
        id: String(r.id),
        orgId: String(r.org_id),
        recordType: String(r.record_type),
        entityKey: String(r.entity_key),
        restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
        version: Number(r.version ?? 1),
        payload: parseJson<T>(r.payload_json, {} as T),
        createdBy: String(r.created_by),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
      if (!canPrincipalAccessRecord(principal, saved)) {
        throw new Error('FORBIDDEN: Domain record saved but inaccessible to caller.');
      }
      return saved;
    });
  });
  bumpOrgCacheEpoch(principal.orgId);
  return savedRecord;
}

export async function deleteDomainRecord(
  principal: Pick<RequestPrincipal, 'orgId'> &
    Partial<Pick<RequestPrincipal, 'role' | 'restrictedRoomIds'>>,
  recordType: string,
  entityKey: string
): Promise<boolean> {
  const db = await getDb();
  const deleted = await db.transaction(async (tx) => {
    const existing = await tx.query<Record<string, unknown>>(
      'SELECT restricted_room_id FROM domain_records WHERE org_id = $1 AND record_type = $2 AND entity_key = $3 LIMIT 1',
      [principal.orgId, recordType, entityKey]
    );
    if (existing.rows.length === 0) return false;
    const room = existing.rows[0].restricted_room_id
      ? String(existing.rows[0].restricted_room_id)
      : undefined;
    if (
      room &&
      !canPrincipalAccessRecord(
        {
          orgId: principal.orgId,
          role: principal.role ?? 'viewer',
          restrictedRoomIds: principal.restrictedRoomIds ?? [],
        },
        { orgId: principal.orgId, restrictedRoomId: room }
      )
    ) {
      throw new Error('FORBIDDEN: Access denied to delete restricted room record.');
    }
    const res = await tx.query(
      'DELETE FROM domain_records WHERE org_id = $1 AND record_type = $2 AND entity_key = $3',
      [principal.orgId, recordType, entityKey]
    );
    return res.rowCount > 0;
  });
  if (deleted) {
    bumpOrgCacheEpoch(principal.orgId);
  }
  return deleted;
}

export async function recordMonitorSnapshotRow(snap: MonitorSnapshot): Promise<void> {
  const db = await getDb();
  await db.query(
    `INSERT INTO monitor_snapshots (id, monitor_id, org_id, url, content_hash, http_status, title, extracted_text, diff_summary, materiality_score, fetched_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      snap.id,
      snap.monitorId,
      snap.orgId,
      snap.url,
      snap.contentHash,
      snap.httpStatus,
      snap.title,
      snap.extractedText,
      snap.diffSummary,
      snap.materialityScore,
      snap.fetchedAt,
    ]
  );
}

export async function listMonitorSnapshots(
  orgId: string,
  monitorId?: string,
  limit = 25
): Promise<MonitorSnapshot[]> {
  const db = await getDb();
  const res = monitorId
    ? await db.query(
        'SELECT * FROM monitor_snapshots WHERE org_id = $1 AND monitor_id = $2 ORDER BY fetched_at DESC LIMIT $3',
        [orgId, monitorId, limit]
      )
    : await db.query(
        'SELECT * FROM monitor_snapshots WHERE org_id = $1 ORDER BY fetched_at DESC LIMIT $2',
        [orgId, limit]
      );
  return res.rows.map((r) => ({
    id: String(r.id),
    monitorId: String(r.monitor_id),
    orgId: String(r.org_id),
    url: String(r.url),
    contentHash: String(r.content_hash),
    httpStatus: Number(r.http_status),
    title: String(r.title ?? ''),
    extractedText: String(r.extracted_text ?? ''),
    diffSummary: String(r.diff_summary ?? ''),
    materialityScore: Number(r.materiality_score ?? 0),
    fetchedAt: String(r.fetched_at),
  }));
}

export async function resetPlatformStoreCacheForTests(): Promise<void> {
  for (const [orgId, epoch] of orgCacheEpochs.entries()) {
    orgCacheEpochs.set(orgId, epoch + 1);
  }
  await resetDbConnectionForTest();
}

export function appendAuditLog(
  state: PlatformState,
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): AuditLogEntry {
  const record: AuditLogEntry = {
    ...entry,
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(record);
  if (state.auditLogs.length > 2000) {
    state.auditLogs = state.auditLogs.slice(0, 2000);
  }
  return record;
}

export function canPrincipalAccessRecord(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  record: { orgId: string; restrictedRoomId?: string }
): boolean {
  if (record.orgId !== principal.orgId) return false;
  if (!record.restrictedRoomId) return true;
  if (principal.role === 'admin') return true;
  return principal.restrictedRoomIds.includes(record.restrictedRoomId);
}

export function hasRoleAtLeast(role: OrgRole, minimum: OrgRole): boolean {
  const rank: Record<OrgRole, number> = {
    viewer: 1,
    analyst: 2,
    partner: 3,
    admin: 4,
  };
  return rank[role] >= rank[minimum];
}
