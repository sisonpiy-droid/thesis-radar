'use client';

// Resilient session-scoped thesis document cache.
// Eliminates serverless cold-lambda 404 stoppages when external DB is in ephemeral preview fallback,
// while always deferring to fresher server versions whenever durable PostgreSQL is available.

import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';
import type { ThesisDocument } from '@/lib/radar/v3Types';

const CACHE_KEY = 'thesisradar:sessionTheses:v1';
const MAX_CACHED_DOCS = 5;

interface CachedEntry {
  doc: ThesisDocument;
  savedAt: number;
}

const memoryCache = new Map<string, CachedEntry>();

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
    updatedAt: doc.updatedAt,
  };
}

function hydrateFromStorage(): void {
  if (typeof window === 'undefined' || memoryCache.size > 0) return;
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry?.doc?.id === id) {
        memoryCache.set(id, entry);
      }
    }
  } catch {
    /* ignore storage errors */
  }
}

function persistToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = Array.from(memoryCache.entries())
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, MAX_CACHED_DOCS);
    const obj: Record<string, CachedEntry> = {};
    for (const [id, entry] of sorted) {
      obj[id] = entry;
    }
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Quota exceeded: trim to 2 most recent docs and retry once
    try {
      const top2 = Array.from(memoryCache.entries())
        .sort((a, b) => b[1].savedAt - a[1].savedAt)
        .slice(0, 2);
      const obj: Record<string, CachedEntry> = {};
      for (const [id, entry] of top2) obj[id] = entry;
      window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(obj));
    } catch {
      /* in-memory cache still works */
    }
  }
}

export function cacheSessionThesis(doc: ThesisDocument): void {
  if (!doc?.id) return;
  hydrateFromStorage();
  memoryCache.set(doc.id, { doc, savedAt: Date.now() });
  persistToStorage();
}

export function getCachedSessionThesis(id: string): ThesisDocument | null {
  if (!id) return null;
  hydrateFromStorage();
  return memoryCache.get(id)?.doc ?? null;
}

export function removeCachedSessionThesis(id: string): void {
  hydrateFromStorage();
  memoryCache.delete(id);
  persistToStorage();
}

export function listCachedSessionTheses(): ThesisDocument[] {
  hydrateFromStorage();
  return Array.from(memoryCache.values())
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((e) => e.doc);
}

export function mergeOrgThesesWithSessionCache(
  serverList: ThesisSummaryCard[]
): ThesisSummaryCard[] {
  hydrateFromStorage();
  const byId = new Map<string, ThesisSummaryCard>();
  for (const card of serverList) {
    byId.set(card.id, card);
  }
  for (const doc of listCachedSessionTheses()) {
    if (doc.isReferenceCase) continue;
    const existing = byId.get(doc.id);
    if (!existing || doc.version > existing.version) {
      byId.set(doc.id, toThesisSummaryCard(doc));
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || b.preparedDate || '').localeCompare(a.updatedAt || a.preparedDate || '')
  );
}
