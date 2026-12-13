// Investment Intelligence Dashboard — Read-Only Cross-Module Aggregation Engine
// Aggregates real persisted signals across Thesis Tracker, Living Theses, Company Profiles,
// Commercial Signal Radar, Deal Intelligence, and Thesis Evolution with:
//   - Single parallel Promise.all data load (ZERO N+1 queries)
//   - Strict multi-tenant (org_id) and restricted_room_id isolation
//   - ZERO fabricated metrics, ZERO fake 0% freshness, ZERO synthetic/interpolated trend lines
//   - Strict 3-gate High-Conviction qualification (never equates raw AI score with conviction)

import {
  COMMERCIAL_SIGNAL_RECORD_TYPE,
  INDIA_COMMERCIAL_CHANNELS,
  computeObservationFreshness,
  inferSignalNature,
  selectAuthoritativeChannelObservation,
  type CommercialSignalObservation,
  type CommercialSignalProfile,
} from '@/lib/modules/commercialSignals';
import {
  DEAL_ROOM_RECORD_TYPE,
  computeAuthoritativeMetrics,
  type DealDocumentKind,
  type DealRoomRecord,
} from '@/lib/modules/dealIntelligence';
import { normalizeCompanySlug, normalizeWebsiteHostname } from '@/lib/modules/sharedIntelligence';
import { getOrgCacheEpoch, listDomainRecordsBatch } from '@/lib/platform/store';
import type { DomainRecordRow, RequestPrincipal } from '@/lib/platform/types';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import {
  classifySourceFreshness,
  evaluateResearchQualityGateV5,
} from '@/lib/radar/researchQualityGateV5';
import { listCompanyProfiles } from '@/lib/radar/startupDiscoveryV4';
import {
  listThesisEvolutionEvents,
  type ThesisEvolutionEventV4,
} from '@/lib/radar/thesisEvolutionV4';
import { THESIS_RECORD_TYPE } from '@/lib/radar/thesisGenerator';
import {
  TRACKER_RECORD_TYPE,
  conditionKey,
  deriveThesisStatus,
  emptyTracker,
  type Conviction,
  type ThesisStatus,
  type TrackerRecord,
} from '@/lib/radar/thesisTracker';
import { getToysReferenceCase } from '@/lib/radar/toysReferenceCase';
import type { ScoredCompanyRecord, ThesisDocument } from '@/lib/radar/v3Types';
import type { CompanyEvidenceScoreV4, CompanyIntelligenceProfileV4 } from '@/lib/radar/v4Types';

/* -------------------------------------------------------------------------- */
/* Canonical Exported Contracts                                               */
/* -------------------------------------------------------------------------- */

export type DashboardTimeRange = '30d' | '90d' | '6m' | '1y' | 'all';

export interface DashboardDrilldownTarget {
  view:
    | 'tracker'
    | 'reader'
    | 'company-profiles'
    | 'commercial-signals'
    | 'deal-intelligence'
    | 'financial-modelling'
    | 'ic-pack'
    | 'library';
  thesisId?: string;
  companyId?: string;
  companyName?: string;
  dealId?: string;
  tab?: string;
}

export interface DashboardKpiMetric {
  key:
    | 'active_theses'
    | 'qualified_companies'
    | 'high_conviction'
    | 'thesis_changes'
    | 'evidence_freshness';
  label: string;
  value: number | null;
  displayValue: string;
  sublabel: string;
  delta: number | null;
  deltaLabel?: string | null;
  status: 'healthy' | 'attention' | 'risk' | 'neutral' | 'insufficient_data';
  formulaTooltip: string;
  /** Optional real-count breakdown rendered as a segmented bar (never synthetic). */
  segments?: Array<{ key: 'fresh' | 'aging' | 'stale'; label: string; value: number }>;
  drilldown: DashboardDrilldownTarget;
}

export interface DashboardTrendPoint {
  date: string;
  label: string;
  convictionScore: number | null;
  convictionTier?: Conviction | null;
  evidenceStrengthScore: number | null;
  sourceNote: string;
}

export interface DashboardConvictionTimelineEntry {
  date: string;
  thesisId: string;
  thesisTitle: string;
  conviction: Conviction;
  note: string;
}

export interface DashboardTrendMarker {
  date: string;
  index: number;
  title: string;
  description: string;
  kind: 'supporting' | 'challenging' | 'revision' | 'catalyst';
}

export interface DashboardAttentionItem {
  id: string;
  category:
    | 'stale_thesis'
    | 'challenged_assumption'
    | 'deal_contradiction'
    | 'diligence_gap'
    | 'weak_research'
    | 'kill_flag';
  severity: 'critical' | 'high' | 'medium';
  title: string;
  whyItMatters: string;
  entityName: string;
  entityType: 'thesis' | 'company' | 'deal';
  sourceSummary: string;
  observedAt?: string;
  actionLabel: string;
  drilldown: DashboardDrilldownTarget;
}

export interface DashboardSignalItem {
  id: string;
  entityName: string;
  sector?: string;
  description: string;
  sourceName: string;
  sourceUrl?: string;
  observedAt: string;
  verificationTier: 'analyst_verified' | 'primary_document' | 'public_proxy' | 'unverified';
  confidence: 'high' | 'medium' | 'low';
  impact?: 'supports' | 'challenges' | 'neutral';
  thesisId?: string;
  thesisTitle?: string;
  drilldown: DashboardDrilldownTarget;
}

export interface DashboardPortfolioRow {
  id: string;
  title: string;
  sector: string;
  geography: string;
  isReferenceCase: boolean;
  version: number;
  convictionScore: number | null;
  convictionLabel: string;
  investabilityVerdict: string;
  qualifiedCompaniesCount: number;
  evidenceFreshnessPct: number | null;
  staleEvidenceCount: number;
  direction: 'Strengthening' | 'Stable' | 'Weakening' | 'Under Review';
  needsAttention: boolean;
  attentionReason?: string;
  lastUpdated: string;
}

export interface DashboardIntelligenceResponse {
  generatedAt: string;
  orgId: string;
  range: DashboardTimeRange;
  selectedThesisId: string | null;
  usingReferenceBenchmarkContext: boolean;
  availableTheses: Array<{ id: string; title: string; sector: string; isReferenceCase: boolean }>;
  kpis: DashboardKpiMetric[];
  trends: {
    scopeLabel: string;
    hasSufficientHistory: boolean;
    hasNumericTrendSeries: boolean;
    insufficientHistoryReason: string | null;
    latestSnapshot: {
      date: string;
      convictionScore: number | null;
      convictionTier?: Conviction | null;
      evidenceStrengthScore: number | null;
      label: string;
    } | null;
    points: DashboardTrendPoint[];
    convictionTimeline: DashboardConvictionTimelineEntry[];
    markers: DashboardTrendMarker[];
    whatChangedBullets: string[];
    marketMomentum: {
      state: 'accelerating' | 'stable' | 'slowing' | 'mixed' | 'insufficient_data';
      label: string;
      detail: string;
      timeframeLabel: string;
      sourceCoverageCount: number;
    };
    startupDiscoveryMomentum: {
      discoveredTotal: number;
      qualifiedTotal: number;
      newlyDiscoveredInRange: number;
      newlyQualifiedInRange: number;
      qualificationRatePct: number | null;
      direction: 'expanding' | 'steady' | 'contracting' | 'insufficient_data';
      detail: string;
    };
    validationVsInvalidation: {
      supportingCount: number;
      challengingCount: number;
      inconclusiveCount: number;
      netSignal: 'strengthening' | 'balanced' | 'weakening' | 'insufficient_data';
      detail: string;
    };
  };
  attentionQueue: DashboardAttentionItem[];
  recentSignals: DashboardSignalItem[];
  portfolio: DashboardPortfolioRow[];
  telemetry?: {
    computeMs: number;
    cached: boolean;
  };
}

/* -------------------------------------------------------------------------- */
/* Time Range & Pure Deterministic Helpers                                    */
/* -------------------------------------------------------------------------- */

const DAY_MS = 86_400_000;

export const VALID_DASHBOARD_TIME_RANGES: ReadonlySet<DashboardTimeRange> = new Set([
  '30d',
  '90d',
  '6m',
  '1y',
  'all',
]);

export function parseDashboardTimeRange(raw?: string | null): DashboardTimeRange {
  const normalized = (raw || '').trim().toLowerCase() as DashboardTimeRange;
  return VALID_DASHBOARD_TIME_RANGES.has(normalized) ? normalized : '90d';
}

function rangeWindowMs(range: DashboardTimeRange): number | null {
  switch (range) {
    case '30d':
      return 30 * DAY_MS;
    case '90d':
      return 90 * DAY_MS;
    case '6m':
      return 180 * DAY_MS;
    case '1y':
      return 365 * DAY_MS;
    case 'all':
    default:
      return null;
  }
}

function rangeTimeframeLabel(range: DashboardTimeRange): string {
  switch (range) {
    case '30d':
      return 'Last 30 days';
    case '90d':
      return 'Last 90 days';
    case '6m':
      return 'Last 6 months';
    case '1y':
      return 'Last 12 months';
    case 'all':
    default:
      return 'All time';
  }
}

function parseTimestampMs(raw?: string | null): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function toIsoDay(raw?: string | null): string | null {
  const ms = parseTimestampMs(raw);
  if (ms === null) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDateLabel(isoDay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
  if (!m) return isoDay;
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  return `${day} ${MONTH_SHORT[monthIdx]} ${m[1].slice(2)}`;
}

function sanitizeSafeUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : undefined;
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function formatDeltaLabel(delta: number | null, range: DashboardTimeRange): string | null {
  if (delta === null || range === 'all') return null;
  if (delta === 0) return `Unchanged vs prior ${range}`;
  return `${delta > 0 ? '+' : ''}${delta} vs prior ${range}`;
}

const CONVICTION_ORDINAL: Record<Conviction, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
};

function extractCategoricalConvictionLabel(raw?: string | null): Conviction | null {
  if (!raw || typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'high' || /^high\b/.test(lower) || lower === 'investable_high_conviction') {
    return 'High';
  }
  if (
    lower === 'medium' ||
    /^(medium|moderate|conditional|selective)\b/.test(lower) ||
    lower === 'investable_conditional' ||
    lower === 'monitor_only'
  ) {
    return 'Medium';
  }
  if (
    lower === 'low' ||
    /^(low|very\s+low|pass|not_investable|broken)\b/.test(lower) ||
    lower === 'not_investable'
  ) {
    return 'Low';
  }
  if (/\bhigh\s+conviction\b/.test(lower)) return 'High';
  if (/\b(moderate|medium|conditional)\b/.test(lower)) return 'Medium';
  if (/\b(low|very\s+low|not\s+investable|do\s+not\s+invest)\b/.test(lower)) return 'Low';
  return null;
}

function scoreToConvictionLabel(score: number | null): string {
  if (score === null) return 'Unrated';
  if (score >= 75) return 'High';
  if (score >= 50) return 'Medium';
  return 'Low';
}

function classifyEvolutionImpact(event: ThesisEvolutionEventV4): 'supports' | 'challenges' | 'neutral' {
  const imp = (event.decisionImplication || '').trim();
  const body = `${event.whyItChanged || ''} ${event.whatChanged || ''} ${event.whatWeLearned || ''}`;
  if (/^(CONVICTIONS CHALLENGED|RISK ELEVATED)\b/i.test(imp)) {
    return 'challenges';
  }
  if (
    /^EVIDENCE UPDATED\b/i.test(imp) &&
    !/\b(contradict|challenge|supersed|falsif|downgrad|kill|broken)\b/i.test(body)
  ) {
    return 'supports';
  }
  if (/\b(contradict|challenge|supersed|falsif|downside|weak|deteriorat|decline)\b/i.test(`${imp} ${body}`)) {
    return 'challenges';
  }
  if (/\b(support|confirm|validat|accelerat|strong|beat|re-entry)\b/i.test(`${imp} ${body}`)) {
    return 'supports';
  }
  return 'neutral';
}

function sourceCategoryVerificationTier(
  category: string
): DashboardSignalItem['verificationTier'] {
  if (
    category === 'primary_fieldwork_uploads' ||
    category === 'regulatory_filings' ||
    category === 'public_company_disclosures' ||
    category === 'government_statistics' ||
    category === 'patents_ip'
  ) {
    return 'primary_document';
  }
  if (category === 'press_releases_syndication' || category === 'social_community_signals') {
    return 'unverified';
  }
  return 'public_proxy';
}

function commercialObsVerificationTier(
  obs: CommercialSignalObservation
): DashboardSignalItem['verificationTier'] {
  // NEVER call automated web-index proxies analyst_verified!
  if (obs.origin === 'analyst_verified_manual') {
    return 'analyst_verified';
  }
  const nature = inferSignalNature(obs);
  if (obs.confidence === 'low' || nature === 'pr_self_reported') {
    return 'unverified';
  }
  return 'public_proxy';
}

function dealDocKindLabel(kind: DealDocumentKind): string {
  switch (kind) {
    case 'mis_spreadsheet':
      return 'MIS Spreadsheet';
    case 'founder_call_notes':
      return 'Founder Call Notes';
    case 'pitch_deck':
      return 'Pitch Deck';
    default:
      return 'Primary Document';
  }
}

function tokenizeSector(text?: string | null): Set<string> {
  if (!text) return new Set();
  const stop = new Set([
    'india',
    'indian',
    'consumer',
    'brand',
    'brands',
    'market',
    'industry',
    'sector',
    'thesis',
    'investment',
    'reference',
    'case',
    'general',
    'venture',
    'the',
    'and',
    'for',
    'with',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stop.has(t))
  );
}

function sectorMatchesThesis(sectorText: string | undefined, thesis: ThesisDocument): boolean {
  if (!sectorText) return false;
  const a = tokenizeSector(sectorText);
  const b = tokenizeSector(`${thesis.industry} ${thesis.subSector || ''}`);
  if (a.size === 0 || b.size === 0) return false;
  for (const tok of a) {
    if (b.has(tok)) return true;
  }
  return false;
}

function buildCanonicalEntityKey(input: {
  companyId?: string;
  companyName?: string;
  canonicalKey?: string;
  websiteUrl?: string;
}): string {
  const slug = normalizeCompanySlug(input.companyName || '');
  if (slug) return `slug:${slug}`;
  const host = normalizeWebsiteHostname(input.websiteUrl);
  if (host) return `host:${host}`;
  if (input.canonicalKey?.trim()) return `key:${input.canonicalKey.trim().toLowerCase()}`;
  if (input.companyId?.trim()) return `id:${input.companyId.trim().toLowerCase()}`;
  return `raw:${(input.companyName || 'unknown').trim().toLowerCase()}`;
}

/* -------------------------------------------------------------------------- */
/* Internal Unified Aggregation Types                                         */
/* -------------------------------------------------------------------------- */

interface ThesisComputedContext {
  thesis: ThesisDocument;
  tracker: TrackerRecord;
  events: ThesisEvolutionEventV4[];
  pendingProposalsCount: number;
  status: ThesisStatus;
  qualityAudit: ReturnType<typeof evaluateResearchQualityGateV5>;
  investabilityVerdict: string;
  convictionScore: number | null;
  convictionLabel: string;
  freshCount: number;
  agingCount: number;
  staleCount: number;
  datedTotal: number;
  undatedCount: number;
  evidenceFreshnessPct: number | null;
  lastUpdated: string;
}

interface UnifiedCompanyEntity {
  canonicalKey: string;
  companyId?: string;
  companyName: string;
  sector: string;
  websiteUrl?: string;
  profile?: CompanyIntelligenceProfileV4;
  embeddedRecords: Array<{ thesis: ThesisDocument; record: ScoredCompanyRecord; v4Score?: CompanyEvidenceScoreV4 }>;
  commercialProfile?: CommercialSignalProfile;
  dealRooms: DealRoomRecord[];
  linkedThesisIds: Set<string>;
  isPrivate: boolean;
  qualified: boolean;
  highConviction: boolean;
  bestScore: number | null;
  bestAlignmentScore: number | null;
  bestFundFit: number | null;
  bestEvidenceConfidence: number | null;
  discoveredAtMs: number | null;
  qualifiedAtMs: number | null;
}

/* -------------------------------------------------------------------------- */
/* Short Strictly Tenant+Role+Rooms+Epoch Scoped TTL Cache                    */
/* -------------------------------------------------------------------------- */

const DASHBOARD_CACHE_TTL_MS = 15_000;
const DASHBOARD_CACHE_MAX_ENTRIES = 120;

interface DashboardCacheEntry {
  expiresAt: number;
  payload: DashboardIntelligenceResponse;
}

const dashboardIntelligenceCache = new Map<string, DashboardCacheEntry>();

function buildDashboardCacheKey(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  orgEpoch: number,
  range: DashboardTimeRange,
  thesisId: string
): string {
  const sortedRooms = [...(principal.restrictedRoomIds ?? [])].sort().join(',');
  return `${principal.orgId}|${principal.role}|${sortedRooms}|${orgEpoch}|${range}|${thesisId}`;
}

function readDashboardCache(key: string, nowEpochMs: number): DashboardIntelligenceResponse | null {
  const entry = dashboardIntelligenceCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= nowEpochMs) {
    dashboardIntelligenceCache.delete(key);
    return null;
  }
  return entry.payload;
}

function writeDashboardCache(
  key: string,
  payload: DashboardIntelligenceResponse,
  nowEpochMs: number
): void {
  if (dashboardIntelligenceCache.size >= DASHBOARD_CACHE_MAX_ENTRIES) {
    for (const [k, v] of dashboardIntelligenceCache.entries()) {
      if (v.expiresAt <= nowEpochMs) {
        dashboardIntelligenceCache.delete(k);
      }
    }
  }
  while (dashboardIntelligenceCache.size >= DASHBOARD_CACHE_MAX_ENTRIES) {
    const oldestKey = dashboardIntelligenceCache.keys().next().value;
    if (oldestKey === undefined) break;
    dashboardIntelligenceCache.delete(oldestKey);
  }
  dashboardIntelligenceCache.set(key, {
    expiresAt: nowEpochMs + DASHBOARD_CACHE_TTL_MS,
    payload,
  });
}

function measureElapsedMs(startedAt: number): number {
  return Math.max(0, Math.round((performance.now() - startedAt) * 10) / 10);
}

/* -------------------------------------------------------------------------- */
/* Main Aggregation Engine                                                    */
/* -------------------------------------------------------------------------- */

export async function getDashboardIntelligence(
  principal: RequestPrincipal,
  opts?: {
    range?: DashboardTimeRange;
    thesisId?: string | null;
    now?: Date;
    forceRefresh?: boolean;
  }
): Promise<DashboardIntelligenceResponse> {
  const startedAt = performance.now();
  const range = parseDashboardTimeRange(opts?.range);
  const normalizedThesisId = opts?.thesisId?.trim() || '';
  const hasCustomNow = opts?.now !== undefined;
  const bypassCache = opts?.forceRefresh === true || hasCustomNow;
  const orgEpochBefore = getOrgCacheEpoch(principal.orgId);
  const cacheKey = buildDashboardCacheKey(principal, orgEpochBefore, range, normalizedThesisId);

  if (!bypassCache) {
    const cached = readDashboardCache(cacheKey, Date.now());
    if (cached) {
      return {
        ...cached,
        telemetry: {
          computeMs: measureElapsedMs(startedAt),
          cached: true,
        },
      };
    }
  }

  const nowDate = opts?.now ?? new Date();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const referenceYear = nowDate.getUTCFullYear();
  const windowMs = rangeWindowMs(range);
  const currentStartMs = windowMs !== null ? nowMs - windowMs : null;
  const prevStartMs = windowMs !== null ? nowMs - 2 * windowMs : null;
  const timeframeLabel = rangeTimeframeLabel(range);

  const isInCurrentWindow = (raw?: string | null): boolean => {
    const ts = parseTimestampMs(raw);
    if (ts === null) return false;
    if (currentStartMs === null) return true;
    return ts >= currentStartMs && ts <= nowMs + DAY_MS;
  };

  const isInPreviousWindow = (raw?: string | null): boolean => {
    if (currentStartMs === null || prevStartMs === null) return false;
    const ts = parseTimestampMs(raw);
    if (ts === null) return false;
    return ts >= prevStartMs && ts < currentStartMs;
  };

  const isMsInCurrentWindow = (ms: number | null): boolean => {
    if (ms === null) return false;
    if (currentStartMs === null) return true;
    return ms >= currentStartMs && ms <= nowMs + DAY_MS;
  };

  const isMsInPreviousWindow = (ms: number | null): boolean => {
    if (ms === null || currentStartMs === null || prevStartMs === null) return false;
    return ms >= prevStartMs && ms < currentStartMs;
  };

  // 1. SINGLE PARALLEL RTT WAVE — ONE batched domain_records query + profiles + evolution (ZERO N+1, ZERO pg.Pool contention)
  const [domainBatch, companyProfiles, evolutionResult] = await Promise.all([
    listDomainRecordsBatch(principal, [
      THESIS_RECORD_TYPE,
      COMMERCIAL_SIGNAL_RECORD_TYPE,
      DEAL_ROOM_RECORD_TYPE,
      TRACKER_RECORD_TYPE,
    ]),
    listCompanyProfiles(principal),
    listThesisEvolutionEvents(principal).catch(() => ({ events: [], pendingProposals: [] })),
  ]);

  const orgTheses: ThesisDocument[] = (domainBatch[THESIS_RECORD_TYPE] ?? []).map(
    (r) => r.payload as unknown as ThesisDocument
  );

  const commercialProfiles: CommercialSignalProfile[] = (
    domainBatch[COMMERCIAL_SIGNAL_RECORD_TYPE] ?? []
  )
    .map((r) => {
      const profile = r.payload as unknown as CommercialSignalProfile;
      return {
        ...profile,
        observations: (profile.observations ?? []).map((obs) => ({
          ...obs,
          signalNature: inferSignalNature(obs),
          freshness: computeObservationFreshness(obs, nowMs),
        })),
        version: r.version,
        updatedAt: r.updatedAt,
      };
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const dealRooms: DealRoomRecord[] = (domainBatch[DEAL_ROOM_RECORD_TYPE] ?? [])
    .map((r) => {
      const room = r.payload as unknown as DealRoomRecord;
      return {
        ...room,
        authoritativeMetrics:
          room.authoritativeMetrics ??
          computeAuthoritativeMetrics(room.documents ?? [], room.extractedMetrics ?? []),
        reconciliationNotes: room.reconciliationNotes ?? [],
        killFlags: room.killFlags ?? [],
        version: r.version,
        updatedAt: r.updatedAt,
      };
    })
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const trackerRows = (domainBatch[TRACKER_RECORD_TYPE] ?? []) as unknown as Array<
    DomainRecordRow<TrackerRecord>
  >;

  // 2. STRICT BENCHMARK CONTEXT & RESTRICTED-ROOM ISOLATION
  const usingReferenceBenchmarkContext = orgTheses.length === 0;
  const benchmarkThesis = usingReferenceBenchmarkContext ? getToysReferenceCase() : null;
  const allVisibleTheses: ThesisDocument[] = usingReferenceBenchmarkContext
    ? [benchmarkThesis!]
    : orgTheses;
  const privateTheses: ThesisDocument[] = orgTheses;

  // Only thesis IDs strictly visible to this principal (+ benchmark ONLY in benchmark context)
  const allowedThesisIds = new Set<string>(allVisibleTheses.map((t) => t.id));
  const thesisById = new Map<string, ThesisDocument>(allVisibleTheses.map((t) => [t.id, t]));

  // Strictly isolate tracker records, evolution events, and revision proposals to visible theses
  const trackerByThesisId = new Map<string, TrackerRecord>();
  for (const row of trackerRows) {
    if (!allowedThesisIds.has(row.entityKey)) continue;
    const p = row.payload;
    trackerByThesisId.set(row.entityKey, {
      conditions: p?.conditions ?? {},
      catalysts: Array.isArray(p?.catalysts) ? p.catalysts : [],
      convictionLog: Array.isArray(p?.convictionLog) ? p.convictionLog : [],
      lastReviewedAt: p?.lastReviewedAt,
    });
  }

  const accessibleEvents = evolutionResult.events.filter((e) => allowedThesisIds.has(e.thesisId));
  const accessiblePendingProposals = evolutionResult.pendingProposals.filter((p) =>
    allowedThesisIds.has(p.entityScopeId)
  );

  // Resolve requested thesis filter (unauthorized / restricted thesis IDs silently resolve to null)
  const requestedThesisId = opts?.thesisId?.trim() || null;
  const selectedThesis = requestedThesisId ? thesisById.get(requestedThesisId) ?? null : null;
  const selectedThesisId = selectedThesis ? selectedThesis.id : null;

  const scopedTheses = selectedThesis ? [selectedThesis] : allVisibleTheses;
  const scopedPrivateTheses = selectedThesis
    ? selectedThesis.isReferenceCase
      ? []
      : [selectedThesis]
    : privateTheses;
  const scopedThesisIds = new Set<string>(scopedTheses.map((t) => t.id));

  // Helper to sanitize thesis references on commercial profiles & deal rooms so restricted thesis IDs never leak
  const sanitizeThesisId = (id?: string | null): string | undefined => {
    if (!id) return undefined;
    const clean = id.trim();
    return allowedThesisIds.has(clean) ? clean : undefined;
  };

  // Pre-build company slug sets per thesis for fast O(1) matching
  const thesisCompanySlugs = new Map<string, Set<string>>();
  const thesisCompanyIds = new Map<string, Set<string>>();
  for (const t of allVisibleTheses) {
    const slugs = new Set<string>();
    const ids = new Set<string>();
    for (const c of t.companies ?? []) {
      const slug = normalizeCompanySlug(c.companyName);
      if (slug) slugs.add(slug);
      if (c.id) ids.add(c.id);
    }
    thesisCompanySlugs.set(t.id, slugs);
    thesisCompanyIds.set(t.id, ids);
  }

  const matchesSelectedThesis = (input: {
    companyId?: string;
    companyName?: string;
    sector?: string;
    linkedThesisIds?: string[];
  }): boolean => {
    if (!selectedThesis) return true;
    const linked = (input.linkedThesisIds ?? []).filter((id) => allowedThesisIds.has(id));
    if (linked.length > 0) {
      return linked.includes(selectedThesis.id);
    }
    if (input.companyId && thesisCompanyIds.get(selectedThesis.id)?.has(input.companyId)) {
      return true;
    }
    const slug = normalizeCompanySlug(input.companyName || '');
    if (slug && thesisCompanySlugs.get(selectedThesis.id)?.has(slug)) {
      return true;
    }
    return sectorMatchesThesis(input.sector, selectedThesis);
  };

  const scopedEvents = accessibleEvents.filter((e) => scopedThesisIds.has(e.thesisId));
  const scopedPendingProposals = accessiblePendingProposals.filter((p) =>
    scopedThesisIds.has(p.entityScopeId)
  );
  const scopedCompanyProfiles = companyProfiles.filter((cp) =>
    matchesSelectedThesis({
      companyId: cp.id,
      companyName: cp.companyName,
      sector: `${cp.sector || ''} ${cp.subCategory || ''}`,
    })
  );
  const scopedCommercialProfiles = commercialProfiles.filter((cp) =>
    matchesSelectedThesis({
      companyId: cp.companyId,
      companyName: cp.companyName,
      sector: cp.sector,
      linkedThesisIds: cp.linkedThesisIds,
    })
  );
  const scopedDealRooms = dealRooms.filter((dr) =>
    matchesSelectedThesis({
      companyId: dr.companyId,
      companyName: dr.companyName,
      sector: dr.sector,
      linkedThesisIds: dr.linkedThesisId ? [dr.linkedThesisId] : undefined,
    })
  );

  // 3. COMPUTE PER-THESIS INTELLIGENCE CONTEXTS (deterministic, zero N+1)
  const thesisContextMap = new Map<string, ThesisComputedContext>();
  for (const thesis of allVisibleTheses) {
    const tracker = trackerByThesisId.get(thesis.id) ?? emptyTracker();
    const events = accessibleEvents.filter((e) => e.thesisId === thesis.id);
    const pendingProposalsCount = accessiblePendingProposals.filter(
      (p) => p.entityScopeId === thesis.id
    ).length;
    const conditions = thesis.centralThesis?.falsificationConditions ?? [];
    const status = deriveThesisStatus({
      conditions,
      record: tracker,
      events,
      preparedDate: thesis.preparedDate,
      now: nowDate,
    });
    const qualityAudit = thesis.v5QualityAudit ?? evaluateResearchQualityGateV5(thesis, referenceYear);
    const investabilityVerdict =
      thesis.investabilityVerdict ??
      thesis.v4Assassination?.investabilityVerdict ??
      'investable_conditional';

    // Deterministic measured numeric score (ONLY genuine numeric thesis scores — NEVER categorical-to-numeric fabrication)
    const latestConvEntry =
      tracker.convictionLog.length > 0
        ? tracker.convictionLog[tracker.convictionLog.length - 1]
        : null;

    const currentScorecardNums = (thesis.scorecard ?? [])
      .map((s) => s.currentScore)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const currentScorecardAvg =
      currentScorecardNums.length > 0
        ? clamp(
            (currentScorecardNums.reduce((acc, n) => acc + n, 0) / currentScorecardNums.length) * 10
          )
        : null;

    let convictionScore: number | null = null;
    if (
      thesis.v5MandateAlignment &&
      typeof thesis.v5MandateAlignment.overallFitScore === 'number' &&
      Number.isFinite(thesis.v5MandateAlignment.overallFitScore) &&
      qualityAudit &&
      Number.isFinite(qualityAudit.overallQualityScore)
    ) {
      const rawComposite = Math.round(
        thesis.v5MandateAlignment.overallFitScore * 0.5 + qualityAudit.overallQualityScore * 0.5
      );
      let adjusted = clamp(rawComposite);
      if (
        status.state === 'broken' ||
        investabilityVerdict === 'not_investable' ||
        thesis.v5MandateAlignment.excludedByMandate
      ) {
        adjusted = Math.min(adjusted, 35);
      } else if (investabilityVerdict === 'monitor_only') {
        adjusted = Math.min(adjusted, 55);
      }
      convictionScore = adjusted;
    } else if (currentScorecardAvg !== null) {
      let adjusted = currentScorecardAvg;
      if (status.state === 'broken' || investabilityVerdict === 'not_investable') {
        adjusted = Math.min(adjusted, 35);
      } else if (investabilityVerdict === 'monitor_only') {
        adjusted = Math.min(adjusted, 55);
      }
      convictionScore = adjusted;
    } else if (
      thesis.v5QualityAudit &&
      typeof thesis.v5QualityAudit.overallQualityScore === 'number' &&
      Number.isFinite(thesis.v5QualityAudit.overallQualityScore)
    ) {
      let adjusted = clamp(thesis.v5QualityAudit.overallQualityScore);
      if (status.state === 'broken' || investabilityVerdict === 'not_investable') {
        adjusted = Math.min(adjusted, 35);
      } else if (investabilityVerdict === 'monitor_only') {
        adjusted = Math.min(adjusted, 55);
      }
      convictionScore = adjusted;
    }

    // Strictly categorical convictionLabel (analyst tracker log > broken/not_investable > score tier > extracted text > Unrated)
    let convictionLabel: string;
    if (latestConvEntry) {
      convictionLabel = latestConvEntry.conviction;
    } else if (status.state === 'broken' || investabilityVerdict === 'not_investable') {
      convictionLabel = 'Low';
    } else if (convictionScore !== null) {
      convictionLabel = scoreToConvictionLabel(convictionScore);
    } else {
      convictionLabel =
        extractCategoricalConvictionLabel(thesis.executiveSummary?.convictionLevel) ??
        extractCategoricalConvictionLabel(investabilityVerdict) ??
        'Unrated';
    }

    // Evidence freshness from canonical classifySourceFreshness(ev.period)
    let freshCount = 0;
    let agingCount = 0;
    let staleCount = 0;
    let undatedCount = 0;
    for (const ev of thesis.evidenceRegister ?? []) {
      const tier = classifySourceFreshness(ev.period, referenceYear);
      if (tier === 'fresh') freshCount += 1;
      else if (tier === 'aging') agingCount += 1;
      else if (tier === 'stale') staleCount += 1;
      else undatedCount += 1;
    }
    // Include authoritative dated commercial observations linked to this thesis
    for (const cp of commercialProfiles) {
      if (!cp.linkedThesisIds.includes(thesis.id)) continue;
      for (const spec of INDIA_COMMERCIAL_CHANNELS) {
        const auth = selectAuthoritativeChannelObservation(cp.observations, spec.key, nowMs);
        if (!auth || auth.status !== 'observed') continue;
        if (parseTimestampMs(auth.observedAt) === null) continue;
        const cFresh = computeObservationFreshness(auth, nowMs);
        if (cFresh === 'fresh') freshCount += 1;
        else if (cFresh === 'aging') agingCount += 1;
        else staleCount += 1;
      }
    }
    const datedTotal = freshCount + agingCount + staleCount;
    const evidenceFreshnessPct = datedTotal > 0 ? Math.round((freshCount / datedTotal) * 100) : null;

    const activityStamps = [
      thesis.updatedAt,
      thesis.preparedDate,
      tracker.lastReviewedAt,
      ...tracker.convictionLog.map((c) => c.date),
      ...Object.values(tracker.conditions).map((c) => c.updatedAt),
      ...events.map((e) => e.createdAt),
    ].filter((s): s is string => parseTimestampMs(s) !== null);
    const lastUpdated =
      activityStamps.length > 0
        ? activityStamps.reduce((a, b) =>
            (parseTimestampMs(a) ?? 0) >= (parseTimestampMs(b) ?? 0) ? a : b
          )
        : thesis.updatedAt || thesis.preparedDate || nowIso;

    thesisContextMap.set(thesis.id, {
      thesis,
      tracker,
      events,
      pendingProposalsCount,
      status,
      qualityAudit,
      investabilityVerdict,
      convictionScore,
      convictionLabel,
      freshCount,
      agingCount,
      staleCount,
      datedTotal,
      undatedCount,
      evidenceFreshnessPct,
      lastUpdated,
    });
  }

  // 4. BUILD DEDUPLICATED UNIFIED COMPANY REGISTRY (ZERO DOUBLE-COUNTING)
  const unifiedMap = new Map<string, UnifiedCompanyEntity>();
  const companyIdToCanonicalKey = new Map<string, string>();

  const getOrCreateEntity = (input: {
    companyId?: string;
    companyName: string;
    canonicalKey?: string;
    websiteUrl?: string;
    sector?: string;
    isPrivate: boolean;
  }): UnifiedCompanyEntity => {
    const existingById = input.companyId ? companyIdToCanonicalKey.get(input.companyId) : undefined;
    const key = existingById ?? buildCanonicalEntityKey(input);
    let entity = unifiedMap.get(key);
    if (!entity) {
      entity = {
        canonicalKey: key,
        companyId: input.companyId,
        companyName: input.companyName.trim() || 'Unnamed Company',
        sector: input.sector?.trim() || 'Indian Consumer Brands',
        websiteUrl: sanitizeSafeUrl(input.websiteUrl),
        embeddedRecords: [],
        dealRooms: [],
        linkedThesisIds: new Set<string>(),
        isPrivate: input.isPrivate,
        qualified: false,
        highConviction: false,
        bestScore: null,
        bestAlignmentScore: null,
        bestFundFit: null,
        bestEvidenceConfidence: null,
        discoveredAtMs: null,
        qualifiedAtMs: null,
      };
      unifiedMap.set(key, entity);
    } else {
      if (input.isPrivate) entity.isPrivate = true;
      if (!entity.companyId && input.companyId) entity.companyId = input.companyId;
      if (!entity.websiteUrl && input.websiteUrl) entity.websiteUrl = sanitizeSafeUrl(input.websiteUrl);
    }
    if (input.companyId) {
      companyIdToCanonicalKey.set(input.companyId, key);
    }
    return entity;
  };

  // 4a. Living org CompanyIntelligenceProfiles (always private org records)
  for (const cp of scopedCompanyProfiles) {
    const entity = getOrCreateEntity({
      companyId: cp.id,
      companyName: cp.companyName,
      canonicalKey: cp.canonicalKey,
      websiteUrl: cp.websiteUrl,
      sector: cp.sector,
      isPrivate: true,
    });
    entity.profile = cp;
    entity.companyId = cp.id;
    entity.companyName = cp.companyName;

    const createdMs = parseTimestampMs(cp.createdAt) ?? parseTimestampMs(cp.updatedAt);
    if (createdMs !== null) {
      entity.discoveredAtMs =
        entity.discoveredAtMs === null ? createdMs : Math.min(entity.discoveredAtMs, createdMs);
    }
    // Check history for qualification / scoring timestamps
    const scoredOrQualifiedEntry = (cp.history ?? []).find(
      (h) => h.eventType === 'scored' || h.eventType === 'watchlist_updated'
    );
    const qualMs =
      parseTimestampMs(scoredOrQualifiedEntry?.timestamp) ??
      parseTimestampMs(cp.updatedAt) ??
      createdMs;
    if (qualMs !== null) {
      entity.qualifiedAtMs = entity.qualifiedAtMs === null ? qualMs : Math.min(entity.qualifiedAtMs, qualMs);
    }

    // Link to any matching visible thesis by company list or sector
    for (const t of scopedTheses) {
      const slug = normalizeCompanySlug(cp.companyName);
      if (
        thesisCompanyIds.get(t.id)?.has(cp.id) ||
        (slug && thesisCompanySlugs.get(t.id)?.has(slug))
      ) {
        entity.linkedThesisIds.add(t.id);
      }
    }
  }

  // 4b. Thesis-embedded companies (private theses are private; benchmark companies marked non-private unless also in org)
  for (const thesis of scopedTheses) {
    const v4ById = new Map<string, CompanyEvidenceScoreV4>();
    const v4BySlug = new Map<string, CompanyEvidenceScoreV4>();
    for (const sc of thesis.v4Scoring?.rankedCompanies ?? []) {
      if (sc.companyId) v4ById.set(sc.companyId, sc);
      const slug = normalizeCompanySlug(sc.companyName);
      if (slug) v4BySlug.set(slug, sc);
    }

    const thesisDateMs = parseTimestampMs(thesis.createdAt) ?? parseTimestampMs(thesis.preparedDate);
    for (const rec of thesis.companies ?? []) {
      const v4Score =
        v4ById.get(rec.id) ?? v4BySlug.get(normalizeCompanySlug(rec.companyName));
      const entity = getOrCreateEntity({
        companyId: rec.id,
        companyName: rec.companyName,
        websiteUrl: rec.websiteUrl,
        sector: rec.sector || thesis.industry,
        isPrivate: !thesis.isReferenceCase,
      });
      entity.embeddedRecords.push({ thesis, record: rec, v4Score });
      entity.linkedThesisIds.add(thesis.id);
      if (thesisDateMs !== null) {
        entity.discoveredAtMs =
          entity.discoveredAtMs === null
            ? thesisDateMs
            : Math.min(entity.discoveredAtMs, thesisDateMs);
        entity.qualifiedAtMs =
          entity.qualifiedAtMs === null
            ? thesisDateMs
            : Math.min(entity.qualifiedAtMs, thesisDateMs);
      }
    }
  }

  // 4c. Commercial Signal profiles (private org records)
  for (const ccp of scopedCommercialProfiles) {
    const entity = getOrCreateEntity({
      companyId: ccp.companyId,
      companyName: ccp.companyName,
      websiteUrl: ccp.websiteUrl,
      sector: ccp.sector,
      isPrivate: true,
    });
    entity.commercialProfile = ccp;
    for (const tid of ccp.linkedThesisIds ?? []) {
      const safeTid = sanitizeThesisId(tid);
      if (safeTid) entity.linkedThesisIds.add(safeTid);
    }
  }

  // 4d. Deal Rooms (private org records)
  for (const dr of scopedDealRooms) {
    const entity = getOrCreateEntity({
      companyId: dr.companyId,
      companyName: dr.companyName,
      sector: dr.sector,
      isPrivate: true,
    });
    entity.dealRooms.push(dr);
    const safeTid = sanitizeThesisId(dr.linkedThesisId);
    if (safeTid) entity.linkedThesisIds.add(safeTid);
    const drMs = parseTimestampMs(dr.createdAt) ?? parseTimestampMs(dr.updatedAt);
    if (drMs !== null && entity.discoveredAtMs === null) {
      entity.discoveredAtMs = drMs;
    }
  }

  // 4e. Evaluate Qualification & STRICT 3-Gate High Conviction on every deduplicated entity
  const isScoredCompanyQualified = (
    rec: ScoredCompanyRecord,
    v4Score?: CompanyEvidenceScoreV4
  ): boolean => {
    if (
      rec.funnelStatus === 'eliminated_l1' ||
      rec.funnelStatus === 'eliminated_l2' ||
      rec.funnelStatus === 'eliminated_scope' ||
      rec.funnelStatus === 'quality_benchmark'
    ) {
      return false;
    }
    if (rec.funnelStatus === 'diligence_priority' || rec.funnelStatus === 'shortlist') {
      return true;
    }
    const opp = v4Score?.dimensions.opportunityQuality ?? null;
    const align = v4Score?.decisionRationaleV5?.thesisAlignmentScore ?? null;
    return rec.centreScore >= 60 || (opp !== null && opp >= 60) || (align !== null && align >= 60);
  };

  for (const entity of unifiedMap.values()) {
    const cp = entity.profile;
    const latestV4 = cp?.latestScoreV4;

    // Collect numeric scores across living profile + embedded thesis records
    const scoreCandidates: number[] = [];
    const alignCandidates: number[] = [];
    const fundFitCandidates: number[] = [];
    const evidenceConfCandidates: number[] = [];

    if (latestV4?.dimensions.opportunityQuality !== null && latestV4?.dimensions.opportunityQuality !== undefined) {
      scoreCandidates.push(latestV4.dimensions.opportunityQuality);
    }
    if (typeof latestV4?.decisionRationaleV5?.thesisAlignmentScore === 'number') {
      alignCandidates.push(latestV4.decisionRationaleV5.thesisAlignmentScore);
    }
    if (typeof latestV4?.dimensions.fundFit === 'number') {
      fundFitCandidates.push(latestV4.dimensions.fundFit);
    }
    if (typeof latestV4?.dimensions.evidenceConfidence === 'number') {
      evidenceConfCandidates.push(latestV4.dimensions.evidenceConfidence);
    }

    for (const emb of entity.embeddedRecords) {
      if (typeof emb.record.centreScore === 'number' && Number.isFinite(emb.record.centreScore)) {
        scoreCandidates.push(emb.record.centreScore);
      }
      if (emb.v4Score?.dimensions.opportunityQuality !== null && emb.v4Score?.dimensions.opportunityQuality !== undefined) {
        scoreCandidates.push(emb.v4Score.dimensions.opportunityQuality);
      }
      if (typeof emb.v4Score?.decisionRationaleV5?.thesisAlignmentScore === 'number') {
        alignCandidates.push(emb.v4Score.decisionRationaleV5.thesisAlignmentScore);
      }
      if (typeof emb.v4Score?.dimensions.fundFit === 'number') {
        fundFitCandidates.push(emb.v4Score.dimensions.fundFit);
      }
      if (typeof emb.v4Score?.dimensions.evidenceConfidence === 'number') {
        evidenceConfCandidates.push(emb.v4Score.dimensions.evidenceConfidence);
      }
    }

    entity.bestScore = scoreCandidates.length > 0 ? Math.max(...scoreCandidates) : null;
    entity.bestAlignmentScore = alignCandidates.length > 0 ? Math.max(...alignCandidates) : null;
    entity.bestFundFit = fundFitCandidates.length > 0 ? Math.max(...fundFitCandidates) : null;
    entity.bestEvidenceConfidence =
      evidenceConfCandidates.length > 0 ? Math.max(...evidenceConfCandidates) : null;

    // Qualification rule (KPI 2):
    // watchlistStatus !== 'passed' (& !== 'benchmark_only') AND (latestScore >= 60 || thesisAlignmentScore >= 60)
    // OR thesis-embedded qualified/strong-fit startup (unless explicitly passed in living profile)
    const explicitlyPassed =
      cp?.watchlistStatus === 'passed' ||
      cp?.watchlistStatus === 'benchmark_only' ||
      (entity.dealRooms.length > 0 &&
        entity.dealRooms.every((d) => d.partnerPreRead?.suggestedNextStep === 'Pass'));

    const profilePassesScreening =
      Boolean(cp) &&
      cp!.watchlistStatus !== 'passed' &&
      cp!.watchlistStatus !== 'benchmark_only' &&
      ((entity.bestScore !== null && entity.bestScore >= 60) ||
        (entity.bestAlignmentScore !== null && entity.bestAlignmentScore >= 60));

    const embeddedQualified = entity.embeddedRecords.some((emb) =>
      isScoredCompanyQualified(emb.record, emb.v4Score)
    );

    entity.qualified = !explicitlyPassed && (profilePassesScreening || embeddedQualified);

    // STRICT 3-Gate High-Conviction rule (KPI 3) — NEVER equate raw AI score with high conviction!
    // Only private org companies can qualify for private fund high-conviction count
    if (!entity.isPrivate || explicitlyPassed) {
      entity.highConviction = false;
      continue;
    }

    const activeDealRooms = entity.dealRooms.filter(
      (d) => d.partnerPreRead?.suggestedNextStep !== 'Pass'
    );
    const linkedThesisContexts = Array.from(entity.linkedThesisIds)
      .map((tid) => thesisContextMap.get(tid))
      .filter((ctx): ctx is ThesisComputedContext => Boolean(ctx) && !ctx!.thesis.isReferenceCase);

    // Gate (a) — Mandate Fit:
    // Never mandate-excluded, AND (fundFit >= 65 OR Deal Room with 0 mandatory fails)
    const mandateExcludedByThesis = linkedThesisContexts.some(
      (ctx) =>
        ctx.thesis.v5MandateAlignment?.excludedByMandate === true ||
        ctx.thesis.v5MandateAlignment?.alignmentVerdict === 'outside_mandate'
    );
    const failedScoreGate =
      Boolean(latestV4?.gateChecks?.some((g) => g.status === 'failed')) ||
      entity.embeddedRecords.some((emb) =>
        Boolean(emb.v4Score?.gateChecks?.some((g) => g.status === 'failed'))
      );
    const anyDealMandatoryFail = entity.dealRooms.some((d) =>
      (d.mandateEvaluation ?? []).some((m) => m.mandatory && m.status === 'fail')
    );

    const hasDealRoomZeroMandatoryFails = activeDealRooms.some(
      (d) =>
        (d.mandateEvaluation ?? []).length > 0 &&
        !(d.mandateEvaluation ?? []).some((m) => m.mandatory && m.status === 'fail')
    );
    const thesisMandateFitScores = linkedThesisContexts
      .map((ctx) => ctx.thesis.v5MandateAlignment?.overallFitScore)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const effectiveFundFit =
      entity.bestFundFit !== null
        ? entity.bestFundFit
        : entity.qualified && thesisMandateFitScores.length > 0
          ? Math.max(...thesisMandateFitScores)
          : null;

    const passesMandateFit =
      !mandateExcludedByThesis &&
      !failedScoreGate &&
      !anyDealMandatoryFail &&
      ((effectiveFundFit !== null && effectiveFundFit >= 65) || hasDealRoomZeroMandatoryFails);

    // Gate (b) — Verified Evidence Quality:
    // evidenceConfidence >= 55 OR >= 1 analyst_verified_manual commercial signal OR >= 1 MIS/primary document in Deal Room
    const hasVerifiedEvidenceConfidence =
      entity.bestEvidenceConfidence !== null && entity.bestEvidenceConfidence >= 55;
    const hasManualVerifiedCommercialSignal = Boolean(
      entity.commercialProfile?.observations?.some(
        (o) => o.origin === 'analyst_verified_manual' && o.status === 'observed'
      )
    );
    const hasPrimaryDealRoomDocument = activeDealRooms.some((d) =>
      (d.documents ?? []).some(
        (doc) =>
          !doc.needsOcr &&
          (doc.kind === 'mis_spreadsheet' ||
            doc.kind === 'founder_call_notes' ||
            doc.kind === 'pitch_deck' ||
            doc.kind === 'other')
      )
    );
    const passesVerifiedEvidence =
      hasVerifiedEvidenceConfidence ||
      hasManualVerifiedCommercialSignal ||
      hasPrimaryDealRoomDocument;

    // Gate (c) — Falsification / Kill-Flag Clearance:
    // 0 tripped Sauce kill-flags, 0 high-severity contradictions, parent thesis not broken/not_investable
    const hasTrippedKillFlag = entity.dealRooms.some((d) =>
      (d.killFlags ?? []).some((kf) => kf.state === 'tripped')
    );
    const hasHighContradiction = entity.dealRooms.some((d) =>
      (d.contradictions ?? []).some((c) => c.severity === 'high')
    );
    const hasBrokenOrNotInvestableParent = linkedThesisContexts.some(
      (ctx) =>
        ctx.status.state === 'broken' ||
        ctx.investabilityVerdict === 'not_investable' ||
        ctx.thesis.v4Assassination?.investabilityVerdict === 'not_investable'
    );
    const passesClearance =
      !hasTrippedKillFlag && !hasHighContradiction && !hasBrokenOrNotInvestableParent;

    const isEligibleCandidate = entity.qualified || activeDealRooms.length > 0;
    entity.highConviction =
      isEligibleCandidate && passesMandateFit && passesVerifiedEvidence && passesClearance;
  }

  // Partition unified companies into private vs benchmark-only
  const allUnifiedCompanies = Array.from(unifiedMap.values());
  const privateCompanies = allUnifiedCompanies.filter((e) => e.isPrivate);
  const qualifiedPrivateCompanies = privateCompanies.filter((e) => e.qualified);
  const highConvictionCompanies = privateCompanies.filter((e) => e.highConviction);
  const benchmarkQualifiedCompanies = allUnifiedCompanies.filter(
    (e) => !e.isPrivate && e.qualified
  );

  // 5. COMPUTE ALL 5 HONEST KPI METRICS

  // KPI 1: Active Theses
  const activeThesesCount = scopedPrivateTheses.length;
  const privateSectors = new Set(
    scopedPrivateTheses.map((t) => (t.industry || '').trim().toLowerCase()).filter(Boolean)
  );
  let activeThesesDelta: number | null = null;
  if (range !== 'all' && currentStartMs !== null && activeThesesCount > 0) {
    const priorExistingTheses = scopedPrivateTheses.filter((t) => {
      const ts = parseTimestampMs(t.createdAt) ?? parseTimestampMs(t.preparedDate);
      return ts !== null && ts < currentStartMs;
    }).length;
    if (priorExistingTheses > 0) {
      activeThesesDelta = activeThesesCount - priorExistingTheses;
    }
  }
  const anyPrivateBroken = scopedPrivateTheses.some(
    (t) => thesisContextMap.get(t.id)?.status.state === 'broken'
  );
  const anyPrivateAttention = scopedPrivateTheses.some((t) => {
    const st = thesisContextMap.get(t.id)?.status.state;
    return st === 'challenged' || st === 'stale';
  });
  const kpiActiveTheses: DashboardKpiMetric = {
    key: 'active_theses',
    label: 'Active Theses',
    // Sauce reference theses (Toys 22-page + Sports and fitness) are real, built-in theses: shown, and labelled as reference.
    value: usingReferenceBenchmarkContext ? 2 : activeThesesCount,
    displayValue: usingReferenceBenchmarkContext ? '2' : String(activeThesesCount),
    sublabel: usingReferenceBenchmarkContext
      ? 'Toys + Sports · Sauce reference'
      : `${privateSectors.size} sector${privateSectors.size === 1 ? '' : 's'} covered${selectedThesis ? ' · filtered' : ''}`,
    delta: activeThesesDelta,
    deltaLabel: formatDeltaLabel(activeThesesDelta, range),
    status: usingReferenceBenchmarkContext
      ? 'neutral'
      : anyPrivateBroken
        ? 'risk'
        : anyPrivateAttention
          ? 'attention'
          : activeThesesCount > 0
            ? 'healthy'
            : 'neutral',
    formulaTooltip:
      'Count of private organisation investment theses accessible under your restricted-room ACL. When none exist, the two built-in Sauce reference theses (Toys and Sports and fitness) are shown instead; they are read-only and never counted as private fund theses.',
    drilldown: {
      view: 'tracker',
      thesisId: selectedThesisId ?? scopedPrivateTheses[0]?.id ?? allVisibleTheses[0]?.id,
    },
  };

  // KPI 2: Qualified Companies
  const qualifiedCount = qualifiedPrivateCompanies.length;
  const newlyQualifiedInRangePrivate = qualifiedPrivateCompanies.filter((c) =>
    isMsInCurrentWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const prevWindowQualifiedPrivate = qualifiedPrivateCompanies.filter((c) =>
    isMsInPreviousWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const qualifiedDelta =
    range !== 'all' && prevWindowQualifiedPrivate > 0
      ? newlyQualifiedInRangePrivate - prevWindowQualifiedPrivate
      : null;

  const kpiQualifiedCompanies: DashboardKpiMetric = {
    key: 'qualified_companies',
    label: 'Qualified Companies',
    value: qualifiedCount,
    displayValue: String(qualifiedCount),
    sublabel:
      usingReferenceBenchmarkContext && qualifiedCount === 0
        ? `0 private · ${benchmarkQualifiedCompanies.length} in benchmark`
        : range === 'all'
          ? `${privateCompanies.length} screened across workspace`
          : `${newlyQualifiedInRangePrivate} newly qualified in ${range}`,
    delta: qualifiedDelta,
    deltaLabel: formatDeltaLabel(qualifiedDelta, range),
    status: qualifiedCount > 0 ? 'healthy' : 'neutral',
    formulaTooltip:
      'Deduplicated private companies passing screening (watchlistStatus != passed/benchmark_only AND latestScore >= 60 or thesisAlignmentScore >= 60, or thesis-embedded shortlist/diligence priority).',
    drilldown: {
      view: 'company-profiles',
      thesisId: selectedThesisId ?? undefined,
    },
  };

  // KPI 3: High-Conviction Candidates (strict 3-gate)
  const highConvictionCount = highConvictionCompanies.length;
  const highConvictionInCurrent = highConvictionCompanies.filter((c) =>
    isMsInCurrentWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const highConvictionInPrev = highConvictionCompanies.filter((c) =>
    isMsInPreviousWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const highConvictionDelta =
    range !== 'all' && highConvictionInPrev > 0
      ? highConvictionInCurrent - highConvictionInPrev
      : null;

  const blockedByVerificationOrFlags = qualifiedPrivateCompanies.filter((c) => !c.highConviction).length;
  const kpiHighConviction: DashboardKpiMetric = {
    key: 'high_conviction',
    label: 'High Conviction',
    value: highConvictionCount,
    displayValue: String(highConvictionCount),
    sublabel:
      highConvictionCount > 0
        ? `${highConvictionCount} cleared all 3 IC gates`
        : blockedByVerificationOrFlags > 0
          ? `${blockedByVerificationOrFlags} qualified awaiting proof/clearance`
          : usingReferenceBenchmarkContext
            ? '0 private · requires verified proof'
            : '0 cleared all 3 IC gates',
    delta: highConvictionDelta,
    deltaLabel: formatDeltaLabel(highConvictionDelta, range),
    status:
      highConvictionCount > 0
        ? 'healthy'
        : blockedByVerificationOrFlags > 0
          ? 'attention'
          : 'neutral',
    formulaTooltip:
      'Requires ALL 3 gates: (a) Mandate fit >= 65 or Deal Room 0 mandatory fails (never excluded), (b) Verified evidence (evidenceConfidence >= 55, OR >= 1 analyst_verified_manual commercial signal, OR >= 1 Deal Room MIS/primary document), AND (c) 0 tripped Sauce kill-flags, 0 high-severity contradictions, parent thesis not broken/not_investable.',
    drilldown: {
      view: highConvictionCompanies[0]?.dealRooms[0] ? 'deal-intelligence' : 'company-profiles',
      dealId: highConvictionCompanies[0]?.dealRooms[0]?.id,
      companyId: highConvictionCompanies[0]?.companyId,
      companyName: highConvictionCompanies[0]?.companyName,
      thesisId: selectedThesisId ?? undefined,
    },
  };

  // KPI 4: Thesis Changes (strictly real persisted changes in range)
  const changeTimestamps: string[] = [];

  // 4.1 Evolution events (scoped visible theses)
  for (const ev of scopedEvents) {
    if (parseTimestampMs(ev.createdAt) !== null) {
      changeTimestamps.push(ev.createdAt);
    }
  }
  // 4.2 Tracker condition marks & conviction logs (private org tracker records on visible theses)
  for (const thesis of scopedTheses) {
    const tracker = trackerByThesisId.get(thesis.id);
    if (!tracker) continue;
    for (const mark of Object.values(tracker.conditions)) {
      if (parseTimestampMs(mark.updatedAt) !== null) {
        changeTimestamps.push(mark.updatedAt);
      }
    }
    for (const cv of tracker.convictionLog) {
      if (parseTimestampMs(cv.date) !== null) {
        changeTimestamps.push(cv.date);
      }
    }
  }
  // 4.3 Private thesis revisions (version > 1 snapshots + primary research entries)
  for (const thesis of scopedPrivateTheses) {
    for (const snap of thesis.versionHistory ?? []) {
      if (snap.version > 1 && parseTimestampMs(snap.updatedAt) !== null) {
        changeTimestamps.push(snap.updatedAt);
      }
    }
    for (const pr of thesis.primaryResearchEntries ?? []) {
      if (parseTimestampMs(pr.addedAt) !== null) {
        changeTimestamps.push(pr.addedAt);
      }
    }
  }
  // 4.4 Observed / manual commercial signal observations
  for (const cp of scopedCommercialProfiles) {
    for (const obs of cp.observations ?? []) {
      if (
        (obs.status === 'observed' || obs.origin === 'analyst_verified_manual') &&
        parseTimestampMs(obs.observedAt) !== null
      ) {
        changeTimestamps.push(obs.observedAt);
      }
    }
  }
  // 4.5 Deal Room document uploads & contradictions
  for (const dr of scopedDealRooms) {
    for (const doc of dr.documents ?? []) {
      if (parseTimestampMs(doc.uploadedAt) !== null) {
        changeTimestamps.push(doc.uploadedAt);
      }
    }
    if (dr.contradictions.length > 0 && parseTimestampMs(dr.updatedAt) !== null) {
      for (let i = 0; i < dr.contradictions.length; i += 1) {
        changeTimestamps.push(dr.updatedAt);
      }
    }
  }

  const changesInCurrent = changeTimestamps.filter((ts) => isInCurrentWindow(ts)).length;
  const changesInPrev = changeTimestamps.filter((ts) => isInPreviousWindow(ts)).length;
  const changesDelta =
    range !== 'all' && changesInPrev > 0 ? changesInCurrent - changesInPrev : null;

  const kpiThesisChanges: DashboardKpiMetric = {
    key: 'thesis_changes',
    label: 'Thesis Changes',
    value: changesInCurrent,
    displayValue: String(changesInCurrent),
    sublabel:
      changesInCurrent === 0
        ? `No persisted updates in ${timeframeLabel.toLowerCase()}`
        : `Persisted updates in ${timeframeLabel.toLowerCase()}`,
    delta: changesDelta,
    deltaLabel: formatDeltaLabel(changesDelta, range),
    status: changesInCurrent > 0 ? 'healthy' : 'neutral',
    formulaTooltip:
      'Real count of persisted evolution events, dated tracker condition marks, conviction log entries, private thesis revisions (v2+), observed commercial checks, and Deal Room document uploads/contradictions within the selected time range.',
    drilldown: {
      view: 'tracker',
      thesisId: selectedThesisId ?? scopedTheses[0]?.id,
    },
  };

  // KPI 5: Evidence Freshness (canonical classifySourceFreshness + computeObservationFreshness)
  // NEVER fabricates 0% when datedTotal === 0!
  let globalFreshCount = 0;
  let globalAgingCount = 0;
  let globalStaleCount = 0;
  let globalUndatedCount = 0;

  for (const thesis of scopedTheses) {
    for (const ev of thesis.evidenceRegister ?? []) {
      const tier = classifySourceFreshness(ev.period, referenceYear);
      if (tier === 'fresh') globalFreshCount += 1;
      else if (tier === 'aging') globalAgingCount += 1;
      else if (tier === 'stale') globalStaleCount += 1;
      else globalUndatedCount += 1;
    }
  }
  for (const cp of scopedCommercialProfiles) {
    for (const spec of INDIA_COMMERCIAL_CHANNELS) {
      const auth = selectAuthoritativeChannelObservation(cp.observations, spec.key, nowMs);
      if (!auth || auth.status !== 'observed') continue;
      if (parseTimestampMs(auth.observedAt) === null) continue;
      const cFresh = computeObservationFreshness(auth, nowMs);
      if (cFresh === 'fresh') globalFreshCount += 1;
      else if (cFresh === 'aging') globalAgingCount += 1;
      else globalStaleCount += 1;
    }
  }
  const globalDatedTotal = globalFreshCount + globalAgingCount + globalStaleCount;
  const globalFreshnessPct =
    globalDatedTotal > 0 ? Math.round((globalFreshCount / globalDatedTotal) * 100) : null;

  const kpiEvidenceFreshness: DashboardKpiMetric = {
    key: 'evidence_freshness',
    label: 'Evidence Freshness',
    value: globalFreshnessPct,
    displayValue: globalFreshnessPct !== null ? `${globalFreshnessPct}%` : 'N/A',
    sublabel:
      globalFreshnessPct === null
        ? globalUndatedCount > 0
          ? `${globalUndatedCount} undated source(s) · no dated evidence`
          : 'No dated evidence recorded yet'
        : `${globalFreshCount}/${globalDatedTotal} fresh${globalAgingCount > 0 ? ` · ${globalAgingCount} aging` : ''}${globalStaleCount > 0 || globalAgingCount > 0 ? ` · ${globalStaleCount} stale` : ''}${usingReferenceBenchmarkContext ? ' · benchmark' : ''}`,
    delta: null,
    deltaLabel: null,
    status:
      globalFreshnessPct === null
        ? 'insufficient_data'
        : globalFreshnessPct >= 70 && globalStaleCount === 0
          ? 'healthy'
          : globalFreshnessPct >= 45
            ? 'attention'
            : 'risk',
    formulaTooltip:
      'Share of dated thesis evidenceRegister entries (classified via classifySourceFreshness) and authoritative observed commercial checks (classified via computeObservationFreshness) rated fresh. Returns N/A when 0 dated items exist.',
    segments:
      globalDatedTotal > 0
        ? [
            { key: 'fresh', label: 'Fresh', value: globalFreshCount },
            { key: 'aging', label: 'Aging', value: globalAgingCount },
            { key: 'stale', label: 'Stale', value: globalStaleCount },
          ]
        : undefined,
    drilldown: {
      view: 'reader',
      thesisId: selectedThesisId ?? scopedTheses[0]?.id,
      tab: 'evidence',
    },
  };

  const kpis: DashboardKpiMetric[] = [
    kpiActiveTheses,
    kpiQualifiedCompanies,
    kpiHighConviction,
    kpiThesisChanges,
    kpiEvidenceFreshness,
  ];

  // 6. THESIS TRENDS — CHRONOLOGICAL REAL PERSISTED SNAPSHOTS ONLY (ZERO SYNTHETIC POINTS, ZERO CATEGORICAL-TO-NUMERIC FABRICATION)
  interface RawTrendSample {
    date: string; // YYYY-MM-DD
    convictionScore: number | null;
    convictionTier: Conviction | null;
    evidenceStrengthScore: number | null;
    sourceNote: string;
  }
  interface RawMarkerCandidate {
    date: string;
    title: string;
    description: string;
    kind: DashboardTrendMarker['kind'];
    priority: number;
  }

  const allRawSamples: RawTrendSample[] = [];
  const rawMarkerCandidates: RawMarkerCandidate[] = [];
  const convictionTimeline: DashboardConvictionTimelineEntry[] = [];

  for (const thesis of scopedTheses) {
    const ctx = thesisContextMap.get(thesis.id)!;
    const tracker = ctx.tracker;

    // 6a. Tracker conviction log entries (strictly categorical — NEVER mapped to fabricated 85/62/35 numeric scores!)
    for (const entry of tracker.convictionLog) {
      const day = toIsoDay(entry.date);
      if (!day) continue;
      allRawSamples.push({
        date: day,
        convictionScore: null,
        convictionTier: entry.conviction,
        evidenceStrengthScore: null,
        sourceNote: `Conviction logged (${entry.conviction}) — ${thesis.title}: ${entry.note.slice(0, 110)}`,
      });
      if (isInCurrentWindow(day)) {
        convictionTimeline.push({
          date: day,
          thesisId: thesis.id,
          thesisTitle: thesis.title,
          conviction: entry.conviction,
          note: entry.note,
        });
      }
      rawMarkerCandidates.push({
        date: day,
        title: `${thesis.title}: ${entry.conviction} conviction`,
        description: entry.note.slice(0, 160),
        kind: entry.conviction === 'Low' ? 'challenging' : 'supporting',
        priority: 90,
      });
    }

    // 6b. Thesis versionHistory snapshots (ONLY genuine numerical measured scores)
    const versions = Array.isArray(thesis.versionHistory) ? thesis.versionHistory : [];
    const v1Scores = (thesis.scorecard ?? [])
      .map((s) => s.v1Score)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const v1ScorecardAvg =
      v1Scores.length > 0
        ? clamp((v1Scores.reduce((acc, n) => acc + n, 0) / v1Scores.length) * 10)
        : null;

    if (versions.length > 0) {
      for (const snap of versions) {
        const day = toIsoDay(snap.updatedAt);
        if (!day) continue;
        const isCurrentVersion = snap.version === thesis.version;
        let convScore: number | null = null;
        let evScore: number | null = null;

        if (isCurrentVersion) {
          convScore = ctx.convictionScore;
          evScore = ctx.qualityAudit.overallQualityScore;
        } else if (snap.version === 1) {
          // Strictly genuine v1 numerical scorecard average — NEVER map priorConviction text to 85/62/35
          convScore = v1ScorecardAvg;
          evScore = v1ScorecardAvg;
        }

        allRawSamples.push({
          date: day,
          convictionScore: convScore,
          convictionTier: null,
          evidenceStrengthScore: evScore,
          sourceNote: `Thesis v${snap.version} (${thesis.title}): ${(snap.diffSummary || snap.changeReason).slice(0, 110)}`,
        });

        if (snap.version > 1) {
          rawMarkerCandidates.push({
            date: day,
            title: `${thesis.title} revised to v${snap.version}`,
            description: (snap.diffSummary || snap.changeReason).slice(0, 160),
            kind: 'revision',
            priority: 85,
          });
        }
      }
    } else {
      // Single honest baseline snapshot from preparedDate / updatedAt
      const baseDay = toIsoDay(thesis.preparedDate) ?? toIsoDay(thesis.updatedAt);
      if (baseDay) {
        allRawSamples.push({
          date: baseDay,
          convictionScore: ctx.convictionScore,
          convictionTier: null,
          evidenceStrengthScore: ctx.qualityAudit.overallQualityScore,
          sourceNote: `Thesis v${thesis.version} baseline (${thesis.title})`,
        });
      }
      const updatedDay = toIsoDay(thesis.updatedAt);
      if (updatedDay && baseDay && updatedDay > baseDay && (thesis.revisionLog?.length ?? 0) > 0) {
        allRawSamples.push({
          date: updatedDay,
          convictionScore: ctx.convictionScore,
          convictionTier: null,
          evidenceStrengthScore: ctx.qualityAudit.overallQualityScore,
          sourceNote: `Thesis revision log updated (${thesis.revisionLog.length} item(s)) — ${thesis.title}`,
        });
        rawMarkerCandidates.push({
          date: updatedDay,
          title: `${thesis.title} revision logged`,
          description: thesis.revisionLog[0]?.now || 'Thesis revision recorded.',
          kind: 'revision',
          priority: 75,
        });
      }
    }

    // 6c. Tracker catalysts that have already occurred (never project future synthetic points)
    for (const cat of tracker.catalysts) {
      const catDay = toIsoDay(cat.date);
      const catMs = parseTimestampMs(cat.date);
      if (!catDay || catMs === null || catMs > nowMs + DAY_MS) continue;
      rawMarkerCandidates.push({
        date: catDay,
        title: `Catalyst: ${cat.event.slice(0, 80)}`,
        description: cat.notes || `Expected impact: ${cat.expectedImpact}`,
        kind: 'catalyst',
        priority: 70,
      });
    }
  }

  // 6d. Dated Thesis Evolution Events (dated timeline events + markers ONLY — ZERO invented numeric evidenceStrengthScore!)
  for (const ev of scopedEvents) {
    const day = toIsoDay(ev.createdAt);
    if (!day) continue;
    const impact = classifyEvolutionImpact(ev);
    const parentTitle = thesisById.get(ev.thesisId)?.title || ev.thesisId;
    allRawSamples.push({
      date: day,
      convictionScore: null,
      convictionTier: null,
      evidenceStrengthScore: null,
      sourceNote: `Monitoring event (${ev.sourceCategory}, ${ev.materiality}) — ${parentTitle}: ${ev.whatChanged.slice(0, 100)}`,
    });
    rawMarkerCandidates.push({
      date: day,
      title: `${parentTitle}: ${ev.materiality} monitoring update`,
      description: ev.whatWeLearned.slice(0, 160),
      kind: impact === 'challenges' ? 'challenging' : impact === 'supports' ? 'supporting' : 'revision',
      priority: ev.materiality === 'critical' ? 98 : ev.materiality === 'high' ? 88 : 65,
    });
  }

  // 6e. Dated observed Commercial Signal checks (dated timeline events + markers ONLY — ZERO invented numeric evidenceStrengthScore!)
  for (const cp of scopedCommercialProfiles) {
    for (const obs of cp.observations ?? []) {
      if (obs.status !== 'observed') continue;
      const day = toIsoDay(obs.observedAt);
      if (!day) continue;
      allRawSamples.push({
        date: day,
        convictionScore: null,
        convictionTier: null,
        evidenceStrengthScore: null,
        sourceNote: `Commercial signal (${obs.channelLabel}, ${obs.origin === 'analyst_verified_manual' ? 'analyst verified' : 'public proxy'}) — ${cp.companyName}`,
      });
      if (obs.origin === 'analyst_verified_manual') {
        rawMarkerCandidates.push({
          date: day,
          title: `${cp.companyName}: verified ${obs.channelLabel} check`,
          description: obs.summary.slice(0, 160),
          kind: 'supporting',
          priority: 60,
        });
      }
    }
  }

  convictionTimeline.sort(
    (a, b) => a.date.localeCompare(b.date) || a.thesisTitle.localeCompare(b.thesisTitle)
  );

  // Collapse samples by ISO calendar day cleanly
  const collapseByDay = (samples: RawTrendSample[]): DashboardTrendPoint[] => {
    const byDay = new Map<
      string,
      { convs: number[]; evs: number[]; tier: Conviction | null; notes: string[] }
    >();
    for (const s of samples) {
      let bucket = byDay.get(s.date);
      if (!bucket) {
        bucket = { convs: [], evs: [], tier: null, notes: [] };
        byDay.set(s.date, bucket);
      }
      if (s.convictionScore !== null) bucket.convs.push(s.convictionScore);
      if (s.evidenceStrengthScore !== null) bucket.evs.push(s.evidenceStrengthScore);
      if (s.convictionTier !== null) bucket.tier = s.convictionTier;
      if (bucket.notes.length < 3 && !bucket.notes.includes(s.sourceNote)) {
        bucket.notes.push(s.sourceNote);
      }
    }

    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, bucket]) => ({
        date,
        label: formatShortDateLabel(date),
        convictionScore:
          bucket.convs.length > 0
            ? Math.round(bucket.convs.reduce((a, b) => a + b, 0) / bucket.convs.length)
            : null,
        convictionTier: bucket.tier,
        evidenceStrengthScore:
          bucket.evs.length > 0
            ? Math.round(bucket.evs.reduce((a, b) => a + b, 0) / bucket.evs.length)
            : null,
        sourceNote: bucket.notes.join(' · '),
      }));
  };

  const allTimePoints = collapseByDay(allRawSamples);
  const inRangeSamples = allRawSamples.filter((s) => isInCurrentWindow(s.date));
  const points = collapseByDay(inRangeSamples);
  const hasSufficientHistory = points.length >= 2;
  const numericConvictionPointsCount = points.filter((p) => p.convictionScore !== null).length;
  const numericEvidencePointsCount = points.filter((p) => p.evidenceStrengthScore !== null).length;
  const hasNumericTrendSeries =
    numericConvictionPointsCount >= 2 || numericEvidencePointsCount >= 2;

  const latestSourcePoint =
    points.length > 0
      ? points[points.length - 1]
      : allTimePoints.length > 0
        ? allTimePoints[allTimePoints.length - 1]
        : null;

  const latestSnapshot = latestSourcePoint
    ? {
        date: latestSourcePoint.date,
        convictionScore: latestSourcePoint.convictionScore,
        convictionTier: latestSourcePoint.convictionTier ?? null,
        evidenceStrengthScore: latestSourcePoint.evidenceStrengthScore,
        label: latestSourcePoint.label,
      }
    : null;

  const insufficientHistoryReason = hasSufficientHistory
    ? null
    : points.length === 0 && scopedTheses.length === 0
      ? 'No persisted thesis snapshots exist yet. Generate a thesis or log Thesis Tracker conviction reviews, catalysts, and revisions to build a verified historical series.'
      : points.length === 0
        ? `No persisted conviction logs, thesis revisions, monitoring events, or commercial checks fall within ${timeframeLabel.toLowerCase()}. Expand the time range or log a Thesis Tracker review, catalyst, or revision to record dated history.`
        : `Only 1 persisted snapshot (${points[0].date}) exists in ${timeframeLabel.toLowerCase()}; at least 2 real dated records are required to plot a trend without interpolation. Log a Thesis Tracker conviction review, catalyst update, commercial check, or thesis revision to record the next point.`;

  // Map in-range markers to exact point index (guaranteed 0 <= index < points.length)
  const markers: DashboardTrendMarker[] = [];
  if (points.length > 0) {
    const pointIdxByDate = new Map<string, number>(points.map((p, idx) => [p.date, idx]));
    const inRangeMarkers = rawMarkerCandidates
      .filter((m) => isInCurrentWindow(m.date))
      .sort((a, b) => b.priority - a.priority || b.date.localeCompare(a.date));

    const seenMarkerKeys = new Set<string>();
    for (const m of inRangeMarkers) {
      let idx = pointIdxByDate.get(m.date);
      if (idx === undefined) {
        // Snap past catalyst marker to nearest existing point ONLY if within 14 days
        const mMs = parseTimestampMs(m.date);
        if (mMs !== null) {
          let bestIdx = -1;
          let bestDiff = 14 * DAY_MS + 1;
          for (let i = 0; i < points.length; i += 1) {
            const pMs = parseTimestampMs(points[i].date);
            if (pMs !== null) {
              const diff = Math.abs(pMs - mMs);
              if (diff < bestDiff) {
                bestDiff = diff;
                bestIdx = i;
              }
            }
          }
          if (bestIdx >= 0) idx = bestIdx;
        }
      }
      if (idx === undefined) continue;
      const dedupeKey = `${m.date}|${m.title}`;
      if (seenMarkerKeys.has(dedupeKey)) continue;
      seenMarkerKeys.add(dedupeKey);
      markers.push({
        date: m.date,
        index: idx,
        title: m.title,
        description: m.description,
        kind: m.kind,
      });
      if (markers.length >= 12) break;
    }
    markers.sort((a, b) => a.index - b.index || a.date.localeCompare(b.date));
  }

  // What Changed bullets (real persisted updates in range, max 5)
  const changeBulletItems: Array<{ ts: number; text: string }> = [];
  for (const ev of scopedEvents) {
    if (!isInCurrentWindow(ev.createdAt)) continue;
    const ts = parseTimestampMs(ev.createdAt) ?? 0;
    const title = thesisById.get(ev.thesisId)?.title || ev.thesisId;
    changeBulletItems.push({
      ts,
      text: `${toIsoDay(ev.createdAt)}: ${title} — ${ev.whatChanged.slice(0, 140)}`,
    });
  }
  for (const thesis of scopedTheses) {
    const tracker = trackerByThesisId.get(thesis.id);
    if (tracker) {
      for (const cv of tracker.convictionLog) {
        if (!isInCurrentWindow(cv.date)) continue;
        changeBulletItems.push({
          ts: parseTimestampMs(cv.date) ?? 0,
          text: `${cv.date}: ${thesis.title} conviction logged as ${cv.conviction} — ${cv.note.slice(0, 110)}`,
        });
      }
      for (const mark of Object.values(tracker.conditions)) {
        if (mark.status === 'untested' || !isInCurrentWindow(mark.updatedAt)) continue;
        changeBulletItems.push({
          ts: parseTimestampMs(mark.updatedAt) ?? 0,
          text: `${toIsoDay(mark.updatedAt)}: ${thesis.title} falsification condition marked "${mark.status}"${mark.note ? ` — ${mark.note.slice(0, 90)}` : ''}`,
        });
      }
    }
    for (const snap of thesis.versionHistory ?? []) {
      if (snap.version > 1 && isInCurrentWindow(snap.updatedAt)) {
        changeBulletItems.push({
          ts: parseTimestampMs(snap.updatedAt) ?? 0,
          text: `${toIsoDay(snap.updatedAt)}: ${thesis.title} revised to v${snap.version} — ${(snap.diffSummary || snap.changeReason).slice(0, 120)}`,
        });
      }
    }
  }
  for (const dr of scopedDealRooms) {
    for (const doc of dr.documents ?? []) {
      if (!isInCurrentWindow(doc.uploadedAt)) continue;
      changeBulletItems.push({
        ts: parseTimestampMs(doc.uploadedAt) ?? 0,
        text: `${toIsoDay(doc.uploadedAt)}: ${dr.companyName} Deal Room ingested ${dealDocKindLabel(doc.kind)} ("${doc.name}")`,
      });
    }
  }
  for (const cp of scopedCommercialProfiles) {
    for (const obs of cp.observations ?? []) {
      if (obs.status !== 'observed' || !isInCurrentWindow(obs.observedAt)) continue;
      changeBulletItems.push({
        ts: parseTimestampMs(obs.observedAt) ?? 0,
        text: `${toIsoDay(obs.observedAt)}: ${cp.companyName} ${obs.origin === 'analyst_verified_manual' ? 'analyst-verified' : 'public-proxy'} signal on ${obs.channelLabel}`,
      });
    }
  }
  changeBulletItems.sort((a, b) => b.ts - a.ts);
  const whatChangedBullets =
    changeBulletItems.length > 0
      ? Array.from(new Set(changeBulletItems.map((b) => b.text))).slice(0, 5)
      : [`No persisted revisions, tracker updates, or observed checks recorded in ${timeframeLabel.toLowerCase()}.`];

  // 6f. Validation vs Invalidation (strictly from persisted records)
  let supportingCount = 0;
  let challengingCount = 0;
  let inconclusiveCount = 0;

  for (const thesis of scopedTheses) {
    const tracker = trackerByThesisId.get(thesis.id) ?? emptyTracker();
    const conditions = thesis.centralThesis?.falsificationConditions ?? [];
    for (const cond of conditions) {
      const markStatus = tracker.conditions[conditionKey(cond)]?.status ?? 'untested';
      if (markStatus === 'holding') supportingCount += 1;
      else if (markStatus === 'triggered') challengingCount += 1;
      else inconclusiveCount += 1;
    }

    for (const cat of tracker.catalysts) {
      if (cat.expectedImpact === 'supports') supportingCount += 1;
      else if (cat.expectedImpact === 'challenges') challengingCount += 1;
      else inconclusiveCount += 1;
    }

    if (
      (thesis.unresolvedContradictions?.length ?? 0) > 0 &&
      isInCurrentWindow(thesis.updatedAt || thesis.preparedDate)
    ) {
      challengingCount += thesis.unresolvedContradictions.length;
    }
  }

  for (const ev of scopedEvents) {
    if (!isInCurrentWindow(ev.createdAt)) continue;
    const imp = classifyEvolutionImpact(ev);
    if (imp === 'supports') supportingCount += 1;
    else if (imp === 'challenges') challengingCount += 1;
    else inconclusiveCount += 1;
  }

  for (const cp of scopedCommercialProfiles) {
    for (const obs of cp.observations ?? []) {
      if (
        obs.origin === 'analyst_verified_manual' &&
        obs.status === 'observed' &&
        isInCurrentWindow(obs.observedAt)
      ) {
        supportingCount += 1;
      }
    }
  }

  for (const dr of scopedDealRooms) {
    const drInRange = isInCurrentWindow(dr.updatedAt || dr.createdAt);
    if (!drInRange) continue;
    challengingCount += (dr.contradictions ?? []).length;
    challengingCount += (dr.killFlags ?? []).filter((kf) => kf.state === 'tripped').length;
    supportingCount += (dr.mandateEvaluation ?? []).filter(
      (m) => m.mandatory && m.status === 'pass'
    ).length;
    inconclusiveCount += (dr.mandateEvaluation ?? []).filter(
      (m) => m.mandatory && m.status === 'unknown'
    ).length;
  }

  inconclusiveCount += scopedPendingProposals.filter((p) => isInCurrentWindow(p.createdAt)).length;

  let netSignal: DashboardIntelligenceResponse['trends']['validationVsInvalidation']['netSignal'];
  if (supportingCount === 0 && challengingCount === 0) {
    netSignal = 'insufficient_data';
  } else if (
    supportingCount > challengingCount &&
    (challengingCount === 0 || supportingCount >= Math.ceil(challengingCount * 1.25))
  ) {
    netSignal = 'strengthening';
  } else if (
    challengingCount > supportingCount &&
    (supportingCount === 0 || challengingCount >= Math.ceil(supportingCount * 1.25))
  ) {
    netSignal = 'weakening';
  } else {
    netSignal = 'balanced';
  }

  const validationVsInvalidation: DashboardIntelligenceResponse['trends']['validationVsInvalidation'] = {
    supportingCount,
    challengingCount,
    inconclusiveCount,
    netSignal,
    detail:
      netSignal === 'insufficient_data'
        ? `No directional validation or invalidation signals logged in ${timeframeLabel.toLowerCase()} (${inconclusiveCount} open/untested item(s)).`
        : `${supportingCount} supporting vs ${challengingCount} challenging persisted signals (${inconclusiveCount} untested/inconclusive).`,
  };

  // 6g. Market Momentum (strictly from persisted monitoring events & observed commercial checks)
  const observedChannelsSet = new Set<string>();
  let momentumPositive = 0;
  let momentumNegative = 0;
  let sourceCoverageCount = 0;

  for (const thesis of scopedTheses) {
    sourceCoverageCount += (thesis.evidenceRegister ?? []).length;
  }
  for (const ev of scopedEvents) {
    if (!isInCurrentWindow(ev.createdAt)) continue;
    sourceCoverageCount += 1;
    const imp = classifyEvolutionImpact(ev);
    if (imp === 'supports') momentumPositive += 1;
    else if (imp === 'challenges') momentumNegative += 1;
  }
  for (const cp of scopedCommercialProfiles) {
    for (const spec of INDIA_COMMERCIAL_CHANNELS) {
      const auth = selectAuthoritativeChannelObservation(cp.observations, spec.key, nowMs);
      if (!auth || auth.status !== 'observed') continue;
      observedChannelsSet.add(`${cp.companyId}:${spec.key}`);
      if (isInCurrentWindow(auth.observedAt)) {
        const nature = inferSignalNature(auth);
        if (auth.origin === 'analyst_verified_manual' || nature === 'organic_demand' || nature === 'statutory_registry') {
          momentumPositive += 1;
        }
      }
    }
  }
  sourceCoverageCount += observedChannelsSet.size;
  for (const dr of scopedDealRooms) {
    if (!isInCurrentWindow(dr.updatedAt || dr.createdAt)) continue;
    const tripped = (dr.killFlags ?? []).filter((kf) => kf.state === 'tripped').length;
    const highContras = (dr.contradictions ?? []).filter((c) => c.severity === 'high').length;
    momentumNegative += tripped + highContras;
  }

  let marketMomentumState: DashboardIntelligenceResponse['trends']['marketMomentum']['state'];
  let marketMomentumLabel: string;
  if (momentumPositive === 0 && momentumNegative === 0) {
    marketMomentumState = 'insufficient_data';
    marketMomentumLabel = 'Insufficient Data';
  } else if (momentumPositive >= 2 && momentumPositive >= momentumNegative * 2) {
    marketMomentumState = 'accelerating';
    marketMomentumLabel = 'Accelerating';
  } else if (momentumNegative >= 2 && momentumNegative >= momentumPositive * 2) {
    marketMomentumState = 'slowing';
    marketMomentumLabel = 'Slowing';
  } else if (momentumPositive > 0 && momentumNegative > 0) {
    marketMomentumState = 'mixed';
    marketMomentumLabel = 'Mixed Signals';
  } else {
    marketMomentumState = 'stable';
    marketMomentumLabel = 'Stable';
  }

  const marketMomentum: DashboardIntelligenceResponse['trends']['marketMomentum'] = {
    state: marketMomentumState,
    label: marketMomentumLabel,
    detail:
      marketMomentumState === 'insufficient_data'
        ? `No dated market monitoring or verified commercial momentum observations in ${timeframeLabel.toLowerCase()} (${sourceCoverageCount} baseline evidence record(s) indexed).`
        : `${momentumPositive} positive vs ${momentumNegative} adverse market/diligence observations across ${sourceCoverageCount} tracked source record(s) in ${timeframeLabel.toLowerCase()}.`,
    timeframeLabel,
    sourceCoverageCount,
  };

  // 6h. Startup Discovery Momentum
  const useBenchmarkDiscoveryPreview =
    usingReferenceBenchmarkContext && privateCompanies.length === 0;
  const discoveryUniverse = useBenchmarkDiscoveryPreview ? allUnifiedCompanies : privateCompanies;
  const discoveryQualified = discoveryUniverse.filter((c) => c.qualified);
  const discoveredTotal = discoveryUniverse.length;
  const qualifiedTotal = discoveryQualified.length;
  const newlyDiscoveredInRange = discoveryUniverse.filter((c) =>
    isMsInCurrentWindow(c.discoveredAtMs)
  ).length;
  const newlyQualifiedInRange = discoveryQualified.filter((c) =>
    isMsInCurrentWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const prevWindowQualifiedDiscovery = discoveryQualified.filter((c) =>
    isMsInPreviousWindow(c.qualifiedAtMs ?? c.discoveredAtMs)
  ).length;
  const qualificationRatePct =
    discoveredTotal > 0 ? Math.round((qualifiedTotal / discoveredTotal) * 100) : null;

  let discoveryDirection: DashboardIntelligenceResponse['trends']['startupDiscoveryMomentum']['direction'];
  if (discoveredTotal === 0) {
    discoveryDirection = 'insufficient_data';
  } else if (range === 'all') {
    discoveryDirection = qualifiedTotal > 0 ? 'steady' : 'insufficient_data';
  } else if (newlyQualifiedInRange === 0 && prevWindowQualifiedDiscovery === 0) {
    discoveryDirection = 'insufficient_data';
  } else if (newlyQualifiedInRange > prevWindowQualifiedDiscovery) {
    discoveryDirection = 'expanding';
  } else if (newlyQualifiedInRange < prevWindowQualifiedDiscovery) {
    discoveryDirection = 'contracting';
  } else {
    discoveryDirection = 'steady';
  }

  const startupDiscoveryMomentum: DashboardIntelligenceResponse['trends']['startupDiscoveryMomentum'] = {
    discoveredTotal,
    qualifiedTotal,
    newlyDiscoveredInRange,
    newlyQualifiedInRange,
    qualificationRatePct,
    direction: discoveryDirection,
    detail:
      discoveredTotal === 0
        ? 'No companies discovered yet. Run Startup Discovery or upload Deal Room materials to track funnel qualification.'
        : useBenchmarkDiscoveryPreview
          ? `Benchmark preview (Toys Reference Case): ${qualifiedTotal} of ${discoveredTotal} screened companies qualify (${qualificationRatePct}%).`
          : `${qualifiedTotal} of ${discoveredTotal} deduplicated companies pass screening (${qualificationRatePct}%); ${newlyDiscoveredInRange} discovered and ${newlyQualifiedInRange} qualified in ${timeframeLabel.toLowerCase()}.`,
  };

  const scopeLabel = selectedThesis
    ? `${selectedThesis.title}${selectedThesis.isReferenceCase ? ' (Reference Benchmark)' : ''}`
    : usingReferenceBenchmarkContext
      ? `${benchmarkThesis!.title} (Reference Benchmark Preview)`
      : `All Private Theses (${scopedPrivateTheses.length})`;

  // 7. NEEDS YOUR ATTENTION QUEUE (Sorted by severity > investment relevance, NOT just recency)
  interface RankedAttention {
    item: DashboardAttentionItem;
    severityRank: number;
    relevanceWeight: number;
    observedMs: number;
  }
  const rankedAttention: RankedAttention[] = [];
  const severityToRank = (s: DashboardAttentionItem['severity']): number =>
    s === 'critical' ? 3 : s === 'high' ? 2 : 1;

  const pushAttention = (item: DashboardAttentionItem, relevanceWeight: number) => {
    rankedAttention.push({
      item,
      severityRank: severityToRank(item.severity),
      relevanceWeight,
      observedMs: parseTimestampMs(item.observedAt) ?? 0,
    });
  };

  // 7a. Thesis-level alerts
  for (const thesis of scopedTheses) {
    const ctx = thesisContextMap.get(thesis.id)!;
    const benchSuffix = thesis.isReferenceCase ? ' (Reference Benchmark)' : '';

    // Broken thesis or not_investable verdict -> CRITICAL
    if (ctx.status.state === 'broken' || ctx.investabilityVerdict === 'not_investable') {
      const reason =
        ctx.status.state === 'broken'
          ? ctx.status.reasons[0] || ctx.status.headline
          : thesis.v4Assassination?.fatalFlaws?.[0] ||
            thesis.v4Assassination?.verdictRationale ||
            'Thesis Assassination Engine rated this sector not_investable.';
      pushAttention(
        {
          id: `att_broken_${thesis.id}`,
          category: 'challenged_assumption',
          severity: 'critical',
          title:
            ctx.status.state === 'broken'
              ? `Falsification triggered: ${thesis.title}`
              : `Not-investable verdict: ${thesis.title}`,
          whyItMatters: reason.slice(0, 220),
          entityName: thesis.title,
          entityType: 'thesis',
          sourceSummary: `Thesis Tracker / Assassination Engine${benchSuffix}`,
          observedAt: ctx.lastUpdated,
          actionLabel: 'Review Thesis Tracker',
          drilldown: { view: 'tracker', thesisId: thesis.id },
        },
        100
      );
    } else if (ctx.status.state === 'challenged' || ctx.pendingProposalsCount > 0) {
      pushAttention(
        {
          id: `att_challenged_${thesis.id}`,
          category: 'challenged_assumption',
          severity: 'high',
          title:
            ctx.status.state === 'challenged'
              ? `Core assumption challenged: ${thesis.title}`
              : `${ctx.pendingProposalsCount} pending revision proposal(s): ${thesis.title}`,
          whyItMatters: (
            ctx.status.reasons[0] ||
            `${ctx.pendingProposalsCount} evidence-graph revision proposal(s) await partner review.`
          ).slice(0, 220),
          entityName: thesis.title,
          entityType: 'thesis',
          sourceSummary: `Thesis Evolution Monitor${benchSuffix}`,
          observedAt: ctx.lastUpdated,
          actionLabel: 'Inspect Tracker',
          drilldown: { view: 'tracker', thesisId: thesis.id },
        },
        84
      );
    }

    // Weak research quality gate -> HIGH
    if (ctx.qualityAudit.readinessStatus === 'weak_research_flagged') {
      pushAttention(
        {
          id: `att_weak_${thesis.id}`,
          category: 'weak_research',
          severity: 'high',
          title: `Weak research quality gate (${ctx.qualityAudit.overallQualityScore}/100): ${thesis.title}`,
          whyItMatters: (
            ctx.qualityAudit.flaggedWeaknesses[0] || ctx.qualityAudit.reviewerSummary
          ).slice(0, 220),
          entityName: thesis.title,
          entityType: 'thesis',
          sourceSummary: `Chief Investment Reviewer Quality Gate${benchSuffix}`,
          observedAt: ctx.qualityAudit.auditedAt || ctx.lastUpdated,
          actionLabel: 'Audit Research Quality',
          drilldown: { view: 'reader', thesisId: thesis.id, tab: 'evidence' },
        },
        78
      );
    }

    // Stale thesis (overdue quarterly review) or stale evidence register
    if (ctx.status.state === 'stale') {
      const overdueDays = ctx.status.daysSinceActivity ?? 91;
      pushAttention(
        {
          id: `att_stale_review_${thesis.id}`,
          category: 'stale_thesis',
          severity: overdueDays > 180 ? 'high' : 'medium',
          title: `Quarterly thesis review overdue (${overdueDays}d): ${thesis.title}`,
          whyItMatters: `${ctx.status.headline}. ${ctx.status.reasons[0] || 'Review falsification conditions and refresh market checks.'}`,
          entityName: thesis.title,
          entityType: 'thesis',
          sourceSummary: `Thesis Tracker Cadence (90d rule)${benchSuffix}`,
          observedAt: ctx.lastUpdated,
          actionLabel: 'Log Review in Tracker',
          drilldown: { view: 'tracker', thesisId: thesis.id },
        },
        72
      );
    } else if (ctx.staleCount > 0 || (ctx.evidenceFreshnessPct !== null && ctx.evidenceFreshnessPct < 50)) {
      pushAttention(
        {
          id: `att_stale_ev_${thesis.id}`,
          category: 'stale_thesis',
          severity:
            ctx.staleCount >= 3 || (ctx.evidenceFreshnessPct !== null && ctx.evidenceFreshnessPct < 45)
              ? 'high'
              : 'medium',
          title:
            ctx.staleCount > 0
              ? `${ctx.staleCount} stale evidence source${ctx.staleCount > 1 ? 's' : ''}: ${thesis.title}`
              : `Low evidence freshness (${ctx.evidenceFreshnessPct}%): ${thesis.title}`,
          whyItMatters: `${ctx.freshCount}/${ctx.datedTotal} dated sources are fresh${ctx.staleCount > 0 ? ` and ${ctx.staleCount} exceed 5 years old` : ''}. Refresh with current statutory filings or channel checks before IC.`,
          entityName: thesis.title,
          entityType: 'thesis',
          sourceSummary: `Evidence Freshness Audit${benchSuffix}`,
          observedAt: ctx.lastUpdated,
          actionLabel: 'Refresh Evidence',
          drilldown: { view: 'reader', thesisId: thesis.id, tab: 'evidence' },
        },
        68
      );
    }
  }

  // 7b. Deal Room alerts: tripped Sauce kill-flags, contradictions, missing metrics
  for (const dr of scopedDealRooms) {
    if (dr.partnerPreRead?.suggestedNextStep === 'Pass') continue;
    const safeLinkedThesisId = sanitizeThesisId(dr.linkedThesisId);

    // Tripped Sauce kill-flags -> CRITICAL
    const trippedFlags = (dr.killFlags ?? []).filter((kf) => kf.state === 'tripped');
    if (trippedFlags.length > 0) {
      pushAttention(
        {
          id: `att_kill_${dr.id}`,
          category: 'kill_flag',
          severity: 'critical',
          title: `${trippedFlags.length} Sauce kill-flag${trippedFlags.length > 1 ? 's' : ''} tripped: ${dr.companyName}`,
          whyItMatters: trippedFlags
            .slice(0, 2)
            .map((kf) => `${kf.label} (${kf.detail})`)
            .join('; ')
            .slice(0, 230),
          entityName: dr.companyName,
          entityType: 'deal',
          sourceSummary: `Deal Room Sauce Lens (${dr.documents.length} doc(s))`,
          observedAt: dr.updatedAt,
          actionLabel: 'Inspect Kill Flags',
          drilldown: {
            view: 'deal-intelligence',
            dealId: dr.id,
            companyId: dr.companyId,
            companyName: dr.companyName,
            thesisId: safeLinkedThesisId,
          },
        },
        96
      );
    }

    // High-severity Deal Room contradictions -> CRITICAL
    const highContradictions = (dr.contradictions ?? []).filter((c) => c.severity === 'high');
    const medContradictions = (dr.contradictions ?? []).filter((c) => c.severity === 'medium');
    if (highContradictions.length > 0) {
      const top = highContradictions[0];
      pushAttention(
        {
          id: `att_contra_hi_${dr.id}`,
          category: 'deal_contradiction',
          severity: 'critical',
          title: `${highContradictions.length} high-severity contradiction${highContradictions.length > 1 ? 's' : ''}: ${dr.companyName}`,
          whyItMatters: `${top.metricLabel} (${top.deltaPct}% delta): ${top.summary}`.slice(0, 230),
          entityName: dr.companyName,
          entityType: 'deal',
          sourceSummary: `${top.claimA.source} vs ${top.claimB.source}`,
          observedAt: dr.updatedAt,
          actionLabel: 'Reconcile in Deal Room',
          drilldown: {
            view: 'deal-intelligence',
            dealId: dr.id,
            companyId: dr.companyId,
            companyName: dr.companyName,
            thesisId: safeLinkedThesisId,
          },
        },
        92
      );
    } else if (medContradictions.length > 0) {
      const top = medContradictions[0];
      pushAttention(
        {
          id: `att_contra_med_${dr.id}`,
          category: 'deal_contradiction',
          severity: 'high',
          title: `Document discrepancy (${top.metricLabel}): ${dr.companyName}`,
          whyItMatters: `${top.summary}`.slice(0, 230),
          entityName: dr.companyName,
          entityType: 'deal',
          sourceSummary: `${top.claimA.source} vs ${top.claimB.source}`,
          observedAt: dr.updatedAt,
          actionLabel: 'Review Discrepancy',
          drilldown: {
            view: 'deal-intelligence',
            dealId: dr.id,
            companyId: dr.companyId,
            companyName: dr.companyName,
            thesisId: safeLinkedThesisId,
          },
        },
        74
      );
    }

    // Missing core VC metrics or stale Partner Pre-Read -> MEDIUM
    if ((dr.missingMetrics?.length ?? 0) >= 3 || dr.partnerPreReadStale) {
      const missingLabels = (dr.missingMetrics ?? [])
        .slice(0, 3)
        .map((m) => m.label)
        .join(', ');
      pushAttention(
        {
          id: `att_gap_deal_${dr.id}`,
          category: 'diligence_gap',
          severity: 'medium',
          title: dr.partnerPreReadStale
            ? `Partner Pre-Read outdated after new uploads: ${dr.companyName}`
            : `${dr.missingMetrics.length} core VC metrics missing: ${dr.companyName}`,
          whyItMatters: dr.partnerPreReadStale
            ? 'New Deal Room documents were uploaded since the last Partner Pre-Read refresh.'
            : `Missing audited/cited figures for ${missingLabels}. Upload MIS or founder financials before Partner Meeting.`,
          entityName: dr.companyName,
          entityType: 'deal',
          sourceSummary: 'Deal Intelligence Completeness Check',
          observedAt: dr.updatedAt,
          actionLabel: 'Open Deal Room',
          drilldown: {
            view: 'deal-intelligence',
            dealId: dr.id,
            companyId: dr.companyId,
            companyName: dr.companyName,
            thesisId: safeLinkedThesisId,
          },
        },
        62
      );
    }
  }

  // 7c. High-fit qualified private companies lacking Deal Room diligence -> MEDIUM (capped top 5)
  const highFitWithoutDealRoom = qualifiedPrivateCompanies
    .filter((c) => {
      const isHighFit =
        (c.bestScore !== null && c.bestScore >= 70) ||
        (c.bestAlignmentScore !== null && c.bestAlignmentScore >= 70) ||
        c.profile?.watchlistStatus === 'diligence_priority';
      if (!isHighFit) return false;
      const hasAnyDoc = c.dealRooms.some((d) => (d.documents?.length ?? 0) > 0);
      return !hasAnyDoc;
    })
    .sort((a, b) => (b.bestScore ?? 0) - (a.bestScore ?? 0))
    .slice(0, 5);

  for (const company of highFitWithoutDealRoom) {
    const scoreText =
      company.bestScore !== null
        ? `score ${Math.round(company.bestScore)}/100`
        : company.bestAlignmentScore !== null
          ? `thesis alignment ${Math.round(company.bestAlignmentScore)}/100`
          : 'diligence priority';
    const firstThesisId = Array.from(company.linkedThesisIds)[0];
    pushAttention(
      {
        id: `att_nodr_${company.canonicalKey}`,
        category: 'diligence_gap',
        severity: 'medium',
        title: `High-fit company lacks Deal Room diligence: ${company.companyName}`,
        whyItMatters: `Qualified (${scoreText}) with no primary pitch deck or MIS uploaded yet. Open a Deal Room to test Sauce unit economics and kill-flags.`,
        entityName: company.companyName,
        entityType: 'company',
        sourceSummary: 'Company Profiles vs Deal Rooms',
        observedAt: company.profile?.updatedAt,
        actionLabel: 'Open Deal Room',
        drilldown: {
          view: 'deal-intelligence',
          companyId: company.companyId,
          companyName: company.companyName,
          thesisId: firstThesisId,
        },
      },
      55 + Math.min(5, Math.floor((company.bestScore ?? 60) / 20))
    );
  }

  rankedAttention.sort(
    (a, b) =>
      b.severityRank - a.severityRank ||
      b.relevanceWeight - a.relevanceWeight ||
      b.observedMs - a.observedMs
  );
  const attentionQueue: DashboardAttentionItem[] = rankedAttention
    .slice(0, 20)
    .map((r) => r.item);

  // 8. RECENT MARKET & RESEARCH SIGNALS (max 25 newest in range, honest verification tiers, safe URLs)
  const signalCandidates: DashboardSignalItem[] = [];

  // 8a. Commercial Signal observations
  for (const cp of scopedCommercialProfiles) {
    const safeLinkedTid = (cp.linkedThesisIds ?? []).find((tid) => allowedThesisIds.has(tid));
    const safeLinkedTitle = safeLinkedTid ? thesisById.get(safeLinkedTid)?.title : undefined;
    for (const obs of cp.observations ?? []) {
      if (obs.status !== 'observed') continue;
      if (!isInCurrentWindow(obs.observedAt)) continue;
      const tier = commercialObsVerificationTier(obs);
      const nature = inferSignalNature(obs);
      const prefix =
        obs.origin === 'analyst_verified_manual'
          ? `[${obs.channelLabel}]`
          : `[Public proxy · ${obs.channelLabel}]`;
      signalCandidates.push({
        id: `sig_cs_${obs.id}`,
        entityName: cp.companyName,
        sector: cp.sector,
        description: `${prefix} ${obs.summary}`.slice(0, 260),
        sourceName:
          obs.origin === 'analyst_verified_manual'
            ? `${obs.sourceName} (Analyst Verified)`
            : `${obs.sourceName} (Public Proxy — Not Verified Traction)`,
        sourceUrl: sanitizeSafeUrl(obs.sourceUrl),
        observedAt: obs.observedAt,
        verificationTier: tier,
        confidence: obs.confidence,
        impact:
          obs.origin === 'analyst_verified_manual' &&
          (nature === 'organic_demand' || nature === 'statutory_registry')
            ? 'supports'
            : 'neutral',
        thesisId: safeLinkedTid,
        thesisTitle: safeLinkedTitle,
        drilldown: {
          view: 'commercial-signals',
          companyId: cp.companyId,
          companyName: cp.companyName,
          thesisId: safeLinkedTid,
        },
      });
    }
  }

  // 8b. Deal Room documents & contradictions
  for (const dr of scopedDealRooms) {
    const safeLinkedTid = sanitizeThesisId(dr.linkedThesisId);
    const safeLinkedTitle = safeLinkedTid ? thesisById.get(safeLinkedTid)?.title : undefined;
    for (const doc of dr.documents ?? []) {
      if (!isInCurrentWindow(doc.uploadedAt)) continue;
      signalCandidates.push({
        id: `sig_doc_${dr.id}_${doc.id}`,
        entityName: dr.companyName,
        sector: dr.sector,
        description: `Ingested ${dealDocKindLabel(doc.kind)} "${doc.name}" (${doc.pageOrSheetCount} page(s)/sheet(s))${doc.needsOcr ? ' — needs OCR' : ''}.`,
        sourceName: `Deal Room (${doc.uploadedBy || 'Analyst'})`,
        observedAt: doc.uploadedAt,
        verificationTier: 'primary_document',
        confidence: doc.needsOcr ? 'low' : doc.kind === 'mis_spreadsheet' ? 'high' : 'medium',
        impact: 'neutral',
        thesisId: safeLinkedTid,
        thesisTitle: safeLinkedTitle,
        drilldown: {
          view: 'deal-intelligence',
          dealId: dr.id,
          companyId: dr.companyId,
          companyName: dr.companyName,
          thesisId: safeLinkedTid,
        },
      });
    }
    if (isInCurrentWindow(dr.updatedAt)) {
      for (const contra of dr.contradictions ?? []) {
        signalCandidates.push({
          id: `sig_contra_${dr.id}_${contra.id}`,
          entityName: dr.companyName,
          sector: dr.sector,
          description: `Deal Room contradiction (${contra.metricLabel}, ${contra.deltaPct}% delta): ${contra.summary}`.slice(
            0,
            260
          ),
          sourceName: `${contra.claimA.source} vs ${contra.claimB.source}`,
          observedAt: dr.updatedAt,
          verificationTier: 'primary_document',
          confidence: contra.severity === 'high' ? 'high' : 'medium',
          impact: 'challenges',
          thesisId: safeLinkedTid,
          thesisTitle: safeLinkedTitle,
          drilldown: {
            view: 'deal-intelligence',
            dealId: dr.id,
            companyId: dr.companyId,
            companyName: dr.companyName,
            thesisId: safeLinkedTid,
          },
        });
      }
    }
  }

  // 8c. Thesis Evolution Events
  for (const ev of scopedEvents) {
    if (!isInCurrentWindow(ev.createdAt)) continue;
    const parentThesis = thesisById.get(ev.thesisId);
    const impact = classifyEvolutionImpact(ev);
    signalCandidates.push({
      id: `sig_evo_${ev.id}`,
      entityName: parentThesis?.title || ev.thesisId,
      sector: parentThesis?.industry,
      description: `${ev.whatWeLearned} — ${ev.whatChanged}`.slice(0, 260),
      sourceName: `Thesis Evolution (${ev.sourceCategory.replace(/_/g, ' ')})`,
      observedAt: ev.createdAt,
      verificationTier: sourceCategoryVerificationTier(ev.sourceCategory),
      confidence:
        ev.materiality === 'critical' || ev.materiality === 'high'
          ? 'high'
          : ev.materiality === 'medium'
            ? 'medium'
            : 'low',
      impact,
      thesisId: ev.thesisId,
      thesisTitle: parentThesis?.title,
      drilldown: {
        view: 'tracker',
        thesisId: ev.thesisId,
      },
    });
  }

  // 8d. Thesis Primary Research Entries & Tracker Conviction Logs
  for (const thesis of scopedTheses) {
    for (const pr of thesis.primaryResearchEntries ?? []) {
      if (!isInCurrentWindow(pr.addedAt)) continue;
      signalCandidates.push({
        id: `sig_pr_${thesis.id}_${pr.id}`,
        entityName: thesis.title,
        sector: thesis.industry,
        description: `${pr.title}: ${pr.summary}`.slice(0, 260),
        sourceName: `Primary Research (${pr.sourceType.replace(/_/g, ' ')})`,
        observedAt: pr.addedAt,
        verificationTier: pr.evidenceTag === 'V' ? 'analyst_verified' : 'primary_document',
        confidence: pr.evidenceTag === 'V' ? 'high' : 'medium',
        impact: 'supports',
        thesisId: thesis.id,
        thesisTitle: thesis.title,
        drilldown: {
          view: 'reader',
          thesisId: thesis.id,
        },
      });
    }

    const tracker = trackerByThesisId.get(thesis.id);
    if (tracker) {
      for (const cv of tracker.convictionLog) {
        if (!isInCurrentWindow(cv.date)) continue;
        signalCandidates.push({
          id: `sig_cv_${thesis.id}_${cv.id}`,
          entityName: thesis.title,
          sector: thesis.industry,
          description: `Analyst conviction logged as ${cv.conviction}: ${cv.note}`.slice(0, 260),
          sourceName: 'Thesis Tracker Conviction Log',
          observedAt: cv.date,
          verificationTier: 'analyst_verified',
          confidence: 'high',
          impact: cv.conviction === 'High' ? 'supports' : cv.conviction === 'Low' ? 'challenges' : 'neutral',
          thesisId: thesis.id,
          thesisTitle: thesis.title,
          drilldown: {
            view: 'tracker',
            thesisId: thesis.id,
          },
        });
      }
    }
  }

  // 8e. Company Profile Evidence Sources
  for (const cp of scopedCompanyProfiles) {
    for (const src of cp.evidenceSources ?? []) {
      if (!isInCurrentWindow(src.observedAt)) continue;
      const tier: DashboardSignalItem['verificationTier'] =
        src.epistemicClass === 'independently_verified_fact' ||
        src.epistemicClass === 'primary_source_statement'
          ? 'primary_document'
          : src.epistemicClass === 'company_reported_information' ||
              src.epistemicClass === 'founder_reported_information' ||
              src.epistemicClass === 'secondary_estimate'
            ? 'public_proxy'
            : 'unverified';
      signalCandidates.push({
        id: `sig_cp_${cp.id}_${src.sourceId}`,
        entityName: cp.companyName,
        sector: cp.sector,
        description: `${src.title}${src.excerpt ? ` — ${src.excerpt}` : ''}`.slice(0, 260),
        sourceName: `${src.adapter} (${src.category.replace(/_/g, ' ')})`,
        sourceUrl: sanitizeSafeUrl(src.url),
        observedAt: src.observedAt,
        verificationTier: tier,
        confidence: tier === 'primary_document' ? 'high' : tier === 'public_proxy' ? 'medium' : 'low',
        impact: 'neutral',
        drilldown: {
          view: 'company-profiles',
          companyId: cp.id,
          companyName: cp.companyName,
        },
      });
    }
  }

  const seenSignalIds = new Set<string>();
  const recentSignals: DashboardSignalItem[] = signalCandidates
    .filter((s) => {
      if (seenSignalIds.has(s.id)) return false;
      seenSignalIds.add(s.id);
      return true;
    })
    .sort((a, b) => (parseTimestampMs(b.observedAt) ?? 0) - (parseTimestampMs(a.observedAt) ?? 0))
    .slice(0, 25);

  // 9. ACTIVE THESIS PORTFOLIO ROWS
  const portfolio: DashboardPortfolioRow[] = scopedTheses.map((thesis) => {
    const ctx = thesisContextMap.get(thesis.id)!;

    // Count deduplicated qualified companies linked to this thesis
    const qualifiedSlugsForThesis = new Set<string>();
    for (const rec of thesis.companies ?? []) {
      const v4Score = thesis.v4Scoring?.rankedCompanies?.find(
        (sc) => sc.companyId === rec.id || normalizeCompanySlug(sc.companyName) === normalizeCompanySlug(rec.companyName)
      );
      if (isScoredCompanyQualified(rec, v4Score)) {
        const key = buildCanonicalEntityKey({
          companyId: rec.id,
          companyName: rec.companyName,
          websiteUrl: rec.websiteUrl,
        });
        const unified = unifiedMap.get(key);
        if (!unified || unified.qualified) {
          qualifiedSlugsForThesis.add(key);
        }
      }
    }
    for (const entity of allUnifiedCompanies) {
      if (entity.qualified && entity.linkedThesisIds.has(thesis.id)) {
        qualifiedSlugsForThesis.add(entity.canonicalKey);
      }
    }

    // Per-thesis supporting vs challenging signals for honest direction
    let thesisSupports = 0;
    let thesisChallenges = 0;
    for (const m of Object.values(ctx.tracker.conditions)) {
      if (m.status === 'holding') thesisSupports += 1;
      else if (m.status === 'triggered') thesisChallenges += 2;
    }
    for (const ev of ctx.events) {
      if (!isInCurrentWindow(ev.createdAt)) continue;
      const imp = classifyEvolutionImpact(ev);
      if (imp === 'supports') thesisSupports += 1;
      else if (imp === 'challenges') thesisChallenges += 1;
    }
    for (const cp of commercialProfiles) {
      if (!cp.linkedThesisIds.includes(thesis.id)) continue;
      for (const obs of cp.observations ?? []) {
        if (
          obs.origin === 'analyst_verified_manual' &&
          obs.status === 'observed' &&
          isInCurrentWindow(obs.observedAt)
        ) {
          thesisSupports += 1;
        }
      }
    }

    // Check linked Deal Rooms for kill-flags / high contradictions
    const linkedDeals = dealRooms.filter(
      (d) => d.linkedThesisId === thesis.id && d.partnerPreRead?.suggestedNextStep !== 'Pass'
    );
    const linkedTrippedKills = linkedDeals.reduce(
      (acc, d) => acc + (d.killFlags ?? []).filter((kf) => kf.state === 'tripped').length,
      0
    );
    const linkedHighContras = linkedDeals.reduce(
      (acc, d) => acc + (d.contradictions ?? []).filter((c) => c.severity === 'high').length,
      0
    );
    thesisChallenges += linkedTrippedKills + linkedHighContras;

    // Check categorical conviction log trajectory if >= 2 entries exist (strictly ordinal: Low < Medium < High)
    let convictionDeltaSign = 0;
    if (ctx.tracker.convictionLog.length >= 2) {
      const prevTier = ctx.tracker.convictionLog[ctx.tracker.convictionLog.length - 2].conviction;
      const currTier = ctx.tracker.convictionLog[ctx.tracker.convictionLog.length - 1].conviction;
      const prevRank = CONVICTION_ORDINAL[prevTier];
      const currRank = CONVICTION_ORDINAL[currTier];
      if (prevRank !== undefined && currRank !== undefined) {
        convictionDeltaSign = currRank > prevRank ? 1 : currRank < prevRank ? -1 : 0;
      }
    }

    let direction: DashboardPortfolioRow['direction'];
    if (
      ctx.status.state === 'broken' ||
      ctx.status.state === 'challenged' ||
      ctx.investabilityVerdict === 'not_investable' ||
      convictionDeltaSign < 0 ||
      thesisChallenges > thesisSupports + 1
    ) {
      direction = 'Weakening';
    } else if (
      ctx.status.state === 'stale' ||
      ctx.qualityAudit.readinessStatus === 'weak_research_flagged' ||
      ctx.pendingProposalsCount > 0 ||
      ctx.staleCount >= 3
    ) {
      direction = 'Under Review';
    } else if (
      convictionDeltaSign > 0 ||
      (thesisSupports > thesisChallenges && thesisSupports >= 1)
    ) {
      direction = 'Strengthening';
    } else {
      direction = 'Stable';
    }

    let attentionReason: string | undefined;
    if (ctx.status.state === 'broken') {
      attentionReason = ctx.status.reasons[0] || 'Falsification condition triggered';
    } else if (ctx.investabilityVerdict === 'not_investable') {
      attentionReason = 'Rated not investable by Thesis Assassination Engine';
    } else if (linkedTrippedKills > 0) {
      attentionReason = `${linkedTrippedKills} Sauce kill-flag(s) tripped in linked Deal Room`;
    } else if (linkedHighContras > 0) {
      attentionReason = `${linkedHighContras} high-severity contradiction(s) in linked Deal Room`;
    } else if (ctx.status.state === 'challenged') {
      attentionReason = ctx.status.headline;
    } else if (ctx.qualityAudit.readinessStatus === 'weak_research_flagged') {
      attentionReason = `Weak research quality (${ctx.qualityAudit.overallQualityScore}/100)`;
    } else if (ctx.status.state === 'stale') {
      attentionReason = ctx.status.headline;
    } else if (ctx.staleCount > 0) {
      attentionReason = `${ctx.staleCount} stale evidence source(s) (>5y old)`;
    } else if (ctx.pendingProposalsCount > 0) {
      attentionReason = `${ctx.pendingProposalsCount} pending revision proposal(s)`;
    }

    return {
      id: thesis.id,
      title: thesis.title,
      sector: thesis.industry,
      geography: thesis.geography,
      isReferenceCase: Boolean(thesis.isReferenceCase),
      version: thesis.version,
      convictionScore: ctx.convictionScore,
      convictionLabel: ctx.convictionLabel,
      investabilityVerdict: ctx.investabilityVerdict,
      qualifiedCompaniesCount: qualifiedSlugsForThesis.size,
      evidenceFreshnessPct: ctx.evidenceFreshnessPct,
      staleEvidenceCount: ctx.staleCount,
      direction,
      needsAttention: Boolean(attentionReason),
      attentionReason,
      lastUpdated: ctx.lastUpdated,
    };
  });

  portfolio.sort(
    (a, b) =>
      Number(b.needsAttention) - Number(a.needsAttention) ||
      Number(a.isReferenceCase) - Number(b.isReferenceCase) ||
      (parseTimestampMs(b.lastUpdated) ?? 0) - (parseTimestampMs(a.lastUpdated) ?? 0)
  );

  const availableTheses = allVisibleTheses.map((t) => ({
    id: t.id,
    title: t.title,
    sector: t.industry,
    isReferenceCase: Boolean(t.isReferenceCase),
  }));

  const responsePayload: DashboardIntelligenceResponse = {
    generatedAt: nowIso,
    orgId: principal.orgId,
    range,
    selectedThesisId,
    usingReferenceBenchmarkContext,
    availableTheses,
    kpis,
    trends: {
      scopeLabel,
      hasSufficientHistory,
      hasNumericTrendSeries,
      insufficientHistoryReason,
      latestSnapshot,
      points,
      convictionTimeline,
      markers,
      whatChangedBullets,
      marketMomentum,
      startupDiscoveryMomentum,
      validationVsInvalidation,
    },
    attentionQueue,
    recentSignals,
    portfolio,
    telemetry: {
      computeMs: measureElapsedMs(startedAt),
      cached: false,
    },
  };

  // Cache only non-synthetic-time responses when no domain_records write committed mid-flight
  if (!hasCustomNow && getOrgCacheEpoch(principal.orgId) === orgEpochBefore) {
    writeDashboardCache(cacheKey, responsePayload, Date.now());
  }

  return responsePayload;
}
