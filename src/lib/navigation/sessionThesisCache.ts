'use client';

// Org-scoped session thesis cache.
// CRITICAL MULTI-USER INVARIANT:
//   - Server PostgreSQL is ALWAYS the single authoritative source of truth when durableProduction === true.
//   - Every cached entry is strictly bound to its orgId so switching accounts/orgs NEVER leaks Org A's theses into Org B.
//   - Clearing cache on logout/org-switch prevents cross-tenant leakage.
//   - Ephemeral fallback merging ONLY runs when durableProduction === false (degraded serverless preview),
//     preventing ghost resurrection of theses deleted by a teammate in durable multi-user workspaces.

import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';
import type { ThesisDocument } from '@/lib/radar/v3Types';

const CACHE_KEY_PREFIX = 'thesisradar:sessionTheses:v2:';
const MAX_CACHED_DOCS = 5;

interface CachedEntry {
  orgId: string;
  doc: ThesisDocument;
  savedAt: number;
}

let activeCacheOrgId = 'org_guest_thesis-radar';
let durableServerMode = false;
const memoryCache = new Map<string, CachedEntry>();

function compositeKey(orgId: string, thesisId: string): string {
  return `${orgId}::${thesisId}`;
}

export function setSessionThesisCacheContext(opts: {
  orgId?: string;
  durableProduction?: boolean;
}): void {
  if (typeof opts.durableProduction === 'boolean') {
    durableServerMode = opts.durableProduction;
  }
  if (opts.orgId && opts.orgId !== activeCacheOrgId) {
    activeCacheOrgId = opts.orgId;
    for (const [k, entry] of memoryCache.entries()) {
      if (entry.orgId !== activeCacheOrgId) {
        memoryCache.delete(k);
      }
    }
  }
}

export function isDurableServerMode(): boolean {
  return durableServerMode;
}

export function getActiveCacheOrgId(): string {
  return activeCacheOrgId;
}

export function clearSessionThesisCache(): void {
  memoryCache.clear();
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (
        k &&
        (k.startsWith(CACHE_KEY_PREFIX) ||
          k === 'thesisradar:sessionTheses:v1' ||
          k.startsWith('thesisradar:sessionTracker:'))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    /* ignore storage errors */
  }
}

export function toThesisSummaryCard(doc: ThesisDocument): ThesisSummaryCard {
  const baseScen = doc.marketSizing?.scenarios?.[1] ?? doc.marketSizing?.scenarios?.[0];
  return {
    id: doc.id,
    slug: doc.slug,
    title: doc.title,
    subtitle: doc.subtitle,
    preparedDate: doc.preparedDate,
    version: doc.version,
    provenance: doc.provenance,
    provenanceDisclaimer: doc.provenanceDisclaimer,
    isReferenceCase: Boolean(doc.isReferenceCase),
    readOnlyReference: Boolean(doc.readOnlyReference),
    industry: doc.industry,
    geography: doc.geography,
    researchMode: doc.researchMode,
    investabilityVerdict: doc.investabilityVerdict ?? doc.v4Assassination?.investabilityVerdict,
    convictionLevel: doc.executiveSummary?.convictionLevel || 'Conditional',
    companiesCount: doc.companies?.length ?? 0,
    somBaseRevenue: baseScen?.somBrandNetRevenue ?? 0,
    expectedMoic: doc.ventureReturns?.expectedMoic ?? 0,
    currencySymbol: doc.rubric?.fundParameters?.currencySymbol ?? '₹',
    unitLabel: doc.rubric?.fundParameters?.unitLabel ?? 'cr',
    mandateFitScore: doc.v5MandateAlignment?.overallFitScore,
    mandateAlignmentVerdict: doc.v5MandateAlignment?.alignmentVerdict,
    qualityScore: doc.v5QualityAudit?.overallQualityScore,
    qualityReadiness: doc.v5QualityAudit?.readinessStatus,
    createdBy: doc.createdBy,
    createdByName: doc.createdByName,
    lastEditedBy: doc.lastEditedBy,
    lastEditedByName: doc.lastEditedByName,
    decisionStage: doc.decisionStage,
    updatedAt: doc.updatedAt,
  };
}

function hydrateOrgFromStorage(orgId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(`${CACHE_KEY_PREFIX}${orgId}`);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry?.doc?.id === id && entry.orgId === orgId) {
        const key = compositeKey(orgId, id);
        if (!memoryCache.has(key)) {
          memoryCache.set(key, entry);
        }
      }
    }
  } catch {
    /* ignore storage errors */
  }
}

function persistOrgToStorage(orgId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const orgEntries = Array.from(memoryCache.values())
      .filter((e) => e.orgId === orgId)
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_CACHED_DOCS);
    const obj: Record<string, CachedEntry> = {};
    for (const entry of orgEntries) {
      obj[entry.doc.id] = entry;
    }
    window.sessionStorage.setItem(`${CACHE_KEY_PREFIX}${orgId}`, JSON.stringify(obj));
  } catch {
    try {
      const top2 = Array.from(memoryCache.values())
        .filter((e) => e.orgId === orgId)
        .sort((a, b) => b.savedAt - a.savedAt)
        .slice(0, 2);
      const obj: Record<string, CachedEntry> = {};
      for (const entry of top2) obj[entry.doc.id] = entry;
      window.sessionStorage.setItem(`${CACHE_KEY_PREFIX}${orgId}`, JSON.stringify(obj));
    } catch {
      /* in-memory cache still works */
    }
  }
}

export function cacheSessionThesis(doc: ThesisDocument, orgIdOverride?: string): void {
  if (!doc?.id) return;
  const orgId = orgIdOverride || doc.orgId || activeCacheOrgId;
  if (!orgId) return;
  hydrateOrgFromStorage(orgId);
  memoryCache.set(compositeKey(orgId, doc.id), { orgId, doc, savedAt: Date.now() });
  persistOrgToStorage(orgId);
}

export function getCachedSessionThesis(id: string, orgIdOverride?: string): ThesisDocument | null {
  if (!id) return null;
  const orgId = orgIdOverride || activeCacheOrgId;
  hydrateOrgFromStorage(orgId);
  const entry = memoryCache.get(compositeKey(orgId, id));
  if (!entry || entry.orgId !== orgId) return null;
  return entry.doc;
}

export function removeCachedSessionThesis(id: string, orgIdOverride?: string): void {
  const orgId = orgIdOverride || activeCacheOrgId;
  hydrateOrgFromStorage(orgId);
  memoryCache.delete(compositeKey(orgId, id));
  persistOrgToStorage(orgId);
}

export function listCachedSessionTheses(orgIdOverride?: string): ThesisDocument[] {
  const orgId = orgIdOverride || activeCacheOrgId;
  hydrateOrgFromStorage(orgId);
  return Array.from(memoryCache.values())
    .filter((e) => e.orgId === orgId)
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((e) => e.doc);
}

export function mergeOrgThesesWithSessionCache(
  serverList: ThesisSummaryCard[],
  orgIdOverride?: string,
  opts?: { allowEphemeralMerge?: boolean }
): ThesisSummaryCard[] {
  const orgId = orgIdOverride || activeCacheOrgId;
  // In durable multi-user PostgreSQL mode, NEVER resurrect server-deleted rows or override server state!
  const allowMerge = opts?.allowEphemeralMerge ?? !durableServerMode;
  if (!allowMerge) {
    return [...serverList].sort((a, b) =>
      (b.updatedAt || b.preparedDate || '').localeCompare(a.updatedAt || a.preparedDate || '')
    );
  }

  hydrateOrgFromStorage(orgId);
  const byId = new Map<string, ThesisSummaryCard>();
  for (const card of serverList) {
    byId.set(card.id, card);
  }
  for (const doc of listCachedSessionTheses(orgId)) {
    if (doc.isReferenceCase) continue;
    const existing = byId.get(doc.id);
    if (!existing) {
      byId.set(doc.id, toThesisSummaryCard(doc));
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || b.preparedDate || '').localeCompare(a.updatedAt || a.preparedDate || '')
  );
}
