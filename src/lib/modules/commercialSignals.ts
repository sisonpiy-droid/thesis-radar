// Module 2 — Commercial Signal Radar (India Consumer Brands)
// Tracks verifiable public marketplace, Q-commerce, brand activity, distribution & regulatory signals
// with strict source provenance, observation dates, confidence & honest limitations.
// NEVER fabricates live sales, review counts, ratings, or revenue figures.

import crypto from 'node:crypto';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { queryLicensedProviderIfConfigured } from '@/lib/radar/sourceRouterV4';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const COMMERCIAL_SIGNAL_RECORD_TYPE = 'commercial_signal_profile';

export type CommercialChannelKey =
  | 'amazon_india'
  | 'flipkart'
  | 'nykaa'
  | 'blinkit'
  | 'zepto'
  | 'swiggy_instamart'
  | 'meta_ad_library'
  | 'mca_roc'
  | 'fssai'
  | 'bis'
  | 'ip_india';

export type SignalCategory =
  | 'marketplace'
  | 'qcommerce'
  | 'consumer_response'
  | 'brand_activity'
  | 'distribution'
  | 'regulatory_corporate';

export type SignalObservationStatus =
  | 'observed'
  | 'not_found_publicly'
  | 'unavailable_needs_access';

export interface CommercialChannelSpec {
  key: CommercialChannelKey;
  label: string;
  category: SignalCategory;
  domains: string[];
  queryHint: string;
  limitationNote: string;
}

export const INDIA_COMMERCIAL_CHANNELS: CommercialChannelSpec[] = [
  {
    key: 'amazon_india',
    label: 'Amazon India',
    category: 'marketplace',
    domains: ['amazon.in'],
    queryHint: 'site:amazon.in',
    limitationNote: 'Public search indexing captures storefront/ASIN listings; live SKU sell-through velocity requires seller/API data.',
  },
  {
    key: 'flipkart',
    label: 'Flipkart',
    category: 'marketplace',
    domains: ['flipkart.com'],
    queryHint: 'site:flipkart.com',
    limitationNote: 'Public search reveals catalog presence; GMV and return rates require primary seller MIS.',
  },
  {
    key: 'nykaa',
    label: 'Nykaa',
    category: 'marketplace',
    domains: ['nykaa.com', 'nykaafashion.com'],
    queryHint: 'site:nykaa.com',
    limitationNote: 'Applicable primarily to beauty, personal care, wellness & lifestyle brands.',
  },
  {
    key: 'blinkit',
    label: 'Blinkit',
    category: 'qcommerce',
    domains: ['blinkit.com'],
    queryHint: 'site:blinkit.com',
    limitationNote: 'Dark-store pincode availability varies by city; public web pages do not expose dark-store fill rates.',
  },
  {
    key: 'zepto',
    label: 'Zepto',
    category: 'qcommerce',
    domains: ['zeptonow.com'],
    queryHint: 'site:zeptonow.com',
    limitationNote: 'Public listing visibility does not disclose city-level repeat rates or ad-spend take rates.',
  },
  {
    key: 'swiggy_instamart',
    label: 'Swiggy Instamart',
    category: 'qcommerce',
    domains: ['swiggy.com'],
    queryHint: 'site:swiggy.com instamart',
    limitationNote: 'Catalog indexing is partial; live assortment should be verified in-app for Tier-1 pin codes.',
  },
  {
    key: 'meta_ad_library',
    label: 'Meta Ad Library',
    category: 'brand_activity',
    domains: ['facebook.com/ads/library', 'meta.com'],
    queryHint: 'Meta Ad Library India ads',
    limitationNote: 'Meta Ad Library API requires app token for live active-ad counts; public web search only catches press/snapshots.',
  },
  {
    key: 'mca_roc',
    label: 'MCA / RoC Filings',
    category: 'regulatory_corporate',
    domains: ['mca.gov.in', 'zaubacorp.com', 'tofler.in', 'thecompanycheck.com'],
    queryHint: 'MCA ROC CIN director financial filing India',
    limitationNote: 'Statutory filings lag fiscal year-end by 6–12 months; verify audited balance sheet directly via MCA V3.',
  },
  {
    key: 'fssai',
    label: 'FSSAI Registry',
    category: 'regulatory_corporate',
    domains: ['foscos.fssai.gov.in', 'fssai.gov.in'],
    queryHint: 'FSSAI license number food safety India',
    limitationNote: 'Mandatory for F&B/consumables; direct FoSCoS lookup required to verify active license expiry.',
  },
  {
    key: 'bis',
    label: 'BIS Certification',
    category: 'regulatory_corporate',
    domains: ['bis.gov.in', 'manakonline.in'],
    queryHint: 'BIS ISI certification license India',
    limitationNote: 'Mandatory for regulated Indian toys, electronics & appliances under QCO orders; verify CM/L number on BIS Care.',
  },
  {
    key: 'ip_india',
    label: 'IP India Trademarks',
    category: 'regulatory_corporate',
    domains: ['tmrsearch.ipindia.gov.in', 'ipindia.gov.in'],
    queryHint: 'trademark application IP India class',
    limitationNote: 'IP India public search requires CAPTCHA for live register status; public web mirrors may lag.',
  },
];

export interface CommercialSignalObservation {
  id: string;
  channel: CommercialChannelKey;
  channelLabel: string;
  category: SignalCategory;
  status: SignalObservationStatus;
  summary: string;
  evidenceMetric?: string;
  sourceName: string;
  sourceUrl?: string;
  observedAt: string;
  confidence: 'high' | 'medium' | 'low';
  limitations: string;
  recordedBy: string;
  origin: 'live_public_scan' | 'analyst_verified_manual';
}

export interface CommercialSignalProfile {
  companyId: string;
  companyName: string;
  sector: string;
  geography: string;
  websiteUrl?: string;
  linkedThesisIds: string[];
  observations: CommercialSignalObservation[];
  lastScannedAt?: string;
  scanStatus: 'idle' | 'scanned' | 'partial_access';
  version: number;
  createdBy: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  updatedAt: string;
}

function summarizeChannels(observations: CommercialSignalObservation[]) {
  const byChannel = new Map<CommercialChannelKey, CommercialSignalObservation>();
  for (const obs of observations) {
    const prev = byChannel.get(obs.channel);
    if (!prev || obs.observedAt >= prev.observedAt) {
      byChannel.set(obs.channel, obs);
    }
  }
  return Array.from(byChannel.values());
}

export function computeCommercialSignalSummary(profile: CommercialSignalProfile) {
  const latest = summarizeChannels(profile.observations);
  const observed = latest.filter((o) => o.status === 'observed');
  const marketplacesObserved = observed.filter((o) => o.category === 'marketplace').length;
  const qcommObserved = observed.filter((o) => o.category === 'qcommerce').length;
  const regulatoryObserved = observed.filter((o) => o.category === 'regulatory_corporate').length;
  const brandActivityObserved = observed.filter(
    (o) => o.category === 'brand_activity' || o.category === 'consumer_response' || o.category === 'distribution'
  ).length;
  const manualVerifiedCount = profile.observations.filter(
    (o) => o.origin === 'analyst_verified_manual'
  ).length;
  return {
    totalObservations: profile.observations.length,
    observedChannelsCount: observed.length,
    marketplacesObserved,
    qcommObserved,
    regulatoryObserved,
    brandActivityObserved,
    manualVerifiedCount,
    coveragePct: Math.round((observed.length / INDIA_COMMERCIAL_CHANNELS.length) * 100),
  };
}

export async function listCommercialSignalProfiles(
  principal: RequestPrincipal
): Promise<CommercialSignalProfile[]> {
  const rows = await listDomainRecords<CommercialSignalProfile>(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE
  );
  return rows
    .map((r) => ({ ...r.payload, version: r.version, updatedAt: r.updatedAt }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getCommercialSignalProfile(
  principal: RequestPrincipal,
  companyId: string
): Promise<CommercialSignalProfile | null> {
  const row = await getDomainRecord<CommercialSignalProfile>(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    companyId
  );
  if (!row) return null;
  return { ...row.payload, version: row.version, updatedAt: row.updatedAt };
}

export async function scanCommercialSignalsForCompany(
  principal: RequestPrincipal,
  input: {
    companyId?: string;
    companyName: string;
    sector?: string;
    geography?: string;
    websiteUrl?: string;
    thesisId?: string;
    channels?: CommercialChannelKey[];
  }
): Promise<{
  profile: CommercialSignalProfile;
  providerStatus: { tavily: string; exa: string };
}> {
  const canonical = await resolveOrCreateCanonicalCompany(principal, {
    companyId: input.companyId,
    companyName: input.companyName,
    sector: input.sector,
    geography: input.geography || 'India',
    websiteUrl: input.websiteUrl,
    historySummary: `Scanned in Commercial Signal Radar for ${input.companyName}.`,
  });
  if (!canonical) {
    throw new Error('Company name or valid companyId is required.');
  }

  const existing = await getCommercialSignalProfile(principal, canonical.id);
  const now = new Date().toISOString();
  const brand = canonical.companyName;

  // Execute honest public web search queries via configured Tavily / Exa adapters
  const queries = [
    `"${brand}" India (site:amazon.in OR site:flipkart.com OR site:nykaa.com)`,
    `"${brand}" India (site:blinkit.com OR site:zeptonow.com OR site:swiggy.com OR "quick commerce")`,
    `"${brand}" India (MCA OR CIN OR ZaubaCorp OR Tofler OR FSSAI OR BIS OR trademark OR "Meta Ad Library")`,
  ];

  const [t0, t1, t2, e0] = await Promise.allSettled([
    queryLicensedProviderIfConfigured('tavily', queries[0], { limit: 6, timeoutMs: 8000 }),
    queryLicensedProviderIfConfigured('tavily', queries[1], { limit: 6, timeoutMs: 8000 }),
    queryLicensedProviderIfConfigured('tavily', queries[2], { limit: 6, timeoutMs: 8000 }),
    queryLicensedProviderIfConfigured('exa', `"${brand}" India consumer brand marketplace reviews distribution`, {
      limit: 6,
      timeoutMs: 8000,
    }),
  ]);

  const allItems: Array<{ title: string; url: string; snippet: string; provider: string }> = [];
  let tavilyStatus = 'unconnected';
  let exaStatus = 'unconnected';

  for (const res of [t0, t1, t2]) {
    if (res.status === 'fulfilled') {
      if (res.value.status === 'ok') tavilyStatus = 'ok';
      else if (tavilyStatus !== 'ok') tavilyStatus = res.value.status;
      for (const item of res.value.items) {
        allItems.push({
          title: item.title,
          url: item.url,
          snippet: item.excerpt || '',
          provider: 'Tavily Public Index',
        });
      }
    }
  }
  if (e0.status === 'fulfilled') {
    exaStatus = e0.value.status;
    for (const item of e0.value.items) {
      allItems.push({
        title: item.title,
        url: item.url,
        snippet: item.excerpt || '',
        provider: 'Exa Neural Search',
      });
    }
  }

  const anyLiveSearch = tavilyStatus === 'ok' || exaStatus === 'ok';
  const requestedSet = input.channels?.length ? new Set(input.channels) : null;
  const newObservations: CommercialSignalObservation[] = [];

  for (const spec of INDIA_COMMERCIAL_CHANNELS) {
    if (requestedSet && !requestedSet.has(spec.key)) continue;

    const match = allItems.find((item) => {
      const lowerUrl = (item.url || '').toLowerCase();
      const lowerText = `${item.title} ${item.snippet}`.toLowerCase();
      const domainMatch = spec.domains.some((d) => lowerUrl.includes(d));
      const keywordMatch =
        (spec.key === 'mca_roc' && /\b(mca|cin|roc|zaubacorp|tofler|private limited)\b/i.test(lowerText)) ||
        (spec.key === 'fssai' && /\bfssai\b/i.test(lowerText)) ||
        (spec.key === 'bis' && /\b(bis|isi mark|qco)\b/i.test(lowerText)) ||
        (spec.key === 'ip_india' && /\b(trademark|ip india|tmr)\b/i.test(lowerText)) ||
        (spec.key === 'meta_ad_library' && /\b(meta ad|facebook ads|instagram ads)\b/i.test(lowerText));
      return domainMatch || keywordMatch;
    });

    if (match) {
      newObservations.push({
        id: `cso_${crypto.randomBytes(5).toString('hex')}`,
        channel: spec.key,
        channelLabel: spec.label,
        category: spec.category,
        status: 'observed',
        summary: `${match.title}${match.snippet ? ` — ${match.snippet.slice(0, 190)}` : ''}`,
        sourceName: match.provider,
        sourceUrl: match.url,
        observedAt: now,
        confidence: spec.domains.some((d) => match.url.toLowerCase().includes(d)) ? 'high' : 'medium',
        limitations: spec.limitationNote,
        recordedBy: principal.displayName,
        origin: 'live_public_scan',
      });
    } else if (!anyLiveSearch) {
      newObservations.push({
        id: `cso_${crypto.randomBytes(5).toString('hex')}`,
        channel: spec.key,
        channelLabel: spec.label,
        category: spec.category,
        status: 'unavailable_needs_access',
        summary: `No live public search adapter connected (Tavily: ${tavilyStatus}, Exa: ${exaStatus}). Log a verified manual observation or configure search API keys.`,
        sourceName: 'Public Search Adapter Check',
        observedAt: now,
        confidence: 'low',
        limitations: spec.limitationNote,
        recordedBy: principal.displayName,
        origin: 'live_public_scan',
      });
    } else {
      newObservations.push({
        id: `cso_${crypto.randomBytes(5).toString('hex')}`,
        channel: spec.key,
        channelLabel: spec.label,
        category: spec.category,
        status: 'not_found_publicly',
        summary: `No indexed public ${spec.label} listing surfaced for "${brand}" in this scan.`,
        sourceName: tavilyStatus === 'ok' ? 'Tavily + Exa Public Index' : 'Exa Public Index',
        observedAt: now,
        confidence: 'low',
        limitations: spec.limitationNote,
        recordedBy: principal.displayName,
        origin: 'live_public_scan',
      });
    }
  }

  // Retain historical manual & previous observations (cap 120 most recent)
  const mergedObservations = [...newObservations, ...(existing?.observations ?? [])].slice(0, 120);
  const linkedThesisIds = Array.from(
    new Set([...(existing?.linkedThesisIds ?? []), ...(input.thesisId ? [input.thesisId] : [])])
  );

  const payload: CommercialSignalProfile = {
    companyId: canonical.id,
    companyName: canonical.companyName,
    sector: canonical.sector,
    geography: canonical.geography,
    websiteUrl: canonical.websiteUrl,
    linkedThesisIds,
    observations: mergedObservations,
    lastScannedAt: now,
    scanStatus: anyLiveSearch ? 'scanned' : 'partial_access',
    version: (existing?.version ?? 0) + 1,
    createdBy: existing?.createdBy ?? principal.userId,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    canonical.id,
    payload
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.scanned',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: canonical.id,
    details: {
      companyName: canonical.companyName,
      observedCount: newObservations.filter((o) => o.status === 'observed').length,
      tavilyStatus,
      exaStatus,
    },
  });

  return {
    profile: { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt },
    providerStatus: { tavily: tavilyStatus, exa: exaStatus },
  };
}

export async function addManualCommercialObservation(
  principal: RequestPrincipal,
  input: {
    companyId?: string;
    companyName: string;
    sector?: string;
    geography?: string;
    channel: CommercialChannelKey;
    category?: SignalCategory;
    status?: SignalObservationStatus;
    summary: string;
    evidenceMetric?: string;
    sourceName: string;
    sourceUrl?: string;
    confidence?: 'high' | 'medium' | 'low';
    limitations?: string;
    thesisId?: string;
    expectedVersion?: number;
  }
): Promise<CommercialSignalProfile> {
  const canonical = await resolveOrCreateCanonicalCompany(principal, {
    companyId: input.companyId,
    companyName: input.companyName,
    sector: input.sector,
    geography: input.geography || 'India',
    historySummary: `Logged primary commercial observation on ${input.channel}.`,
  });
  if (!canonical) throw new Error('Company name or valid companyId is required.');
  if (!input.summary.trim()) throw new Error('Observation summary is required.');
  if (!input.sourceName.trim()) throw new Error('Source provenance name is required.');

  const spec = INDIA_COMMERCIAL_CHANNELS.find((c) => c.key === input.channel);
  const existing = await getCommercialSignalProfile(principal, canonical.id);
  const now = new Date().toISOString();

  const obs: CommercialSignalObservation = {
    id: `cso_${crypto.randomBytes(5).toString('hex')}`,
    channel: input.channel,
    channelLabel: spec?.label ?? input.channel,
    category: input.category ?? spec?.category ?? 'distribution',
    status: input.status ?? 'observed',
    summary: input.summary.trim(),
    evidenceMetric: input.evidenceMetric?.trim() || undefined,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl?.trim() || undefined,
    observedAt: now,
    confidence: input.confidence ?? 'high',
    limitations: input.limitations?.trim() || spec?.limitationNote || 'Point-in-time analyst verification.',
    recordedBy: principal.displayName,
    origin: 'analyst_verified_manual',
  };

  const linkedThesisIds = Array.from(
    new Set([...(existing?.linkedThesisIds ?? []), ...(input.thesisId ? [input.thesisId] : [])])
  );

  const payload: CommercialSignalProfile = {
    companyId: canonical.id,
    companyName: canonical.companyName,
    sector: canonical.sector,
    geography: canonical.geography,
    websiteUrl: canonical.websiteUrl,
    linkedThesisIds,
    observations: [obs, ...(existing?.observations ?? [])].slice(0, 120),
    lastScannedAt: existing?.lastScannedAt,
    scanStatus: existing?.scanStatus ?? 'idle',
    version: (existing?.version ?? 0) + 1,
    createdBy: existing?.createdBy ?? principal.userId,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    canonical.id,
    payload,
    undefined,
    typeof input.expectedVersion === 'number' ? { expectedVersion: input.expectedVersion } : undefined
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.observation_logged',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: canonical.id,
    details: { channel: obs.channel, status: obs.status, sourceName: obs.sourceName },
  });

  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}

export async function linkCommercialProfileToThesis(
  principal: RequestPrincipal,
  companyId: string,
  thesisId: string
): Promise<CommercialSignalProfile> {
  const existing = await getCommercialSignalProfile(principal, companyId);
  if (!existing) throw new Error('Commercial signal profile not found.');
  const now = new Date().toISOString();
  const linkedThesisIds = Array.from(new Set([...existing.linkedThesisIds, thesisId]));
  const updated: CommercialSignalProfile = {
    ...existing,
    linkedThesisIds,
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };
  const saved = await upsertDomainRecord(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    companyId,
    updated
  );
  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}
