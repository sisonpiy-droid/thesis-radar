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
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import { queryLicensedProviderIfConfigured } from '@/lib/radar/sourceRouterV4';
import { THESIS_RECORD_TYPE } from '@/lib/radar/thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';
import { normalizeWebsiteHostname, resolveOrCreateCanonicalCompany } from './sharedIntelligence';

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

export type SignalNature =
  | 'organic_demand'
  | 'paid_acquisition'
  | 'pr_self_reported'
  | 'statutory_registry'
  | 'catalog_presence';

export type SignalFreshness = 'fresh' | 'aging' | 'stale';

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
    domains: ['swiggy.com/instamart'],
    queryHint: 'site:swiggy.com/instamart',
    limitationNote: 'Catalog indexing is partial; live assortment should be verified in-app for Tier-1 pin codes.',
  },
  {
    key: 'meta_ad_library',
    label: 'Meta Ad Library',
    category: 'brand_activity',
    domains: ['facebook.com/ads/library'],
    queryHint: '(site:facebook.com/ads/library OR "Meta Ad Library")',
    limitationNote: 'Meta Ad Library tracks paid advertising spend (paid acquisition, not organic demand); API token required for live active-ad counts.',
  },
  {
    key: 'mca_roc',
    label: 'MCA / RoC Filings',
    category: 'regulatory_corporate',
    domains: ['mca.gov.in', 'zaubacorp.com', 'tofler.in', 'thecompanycheck.com'],
    queryHint: '(site:zaubacorp.com OR site:tofler.in OR site:mca.gov.in OR "CIN")',
    limitationNote: 'Statutory filings lag fiscal year-end by 6–12 months; verify audited balance sheet directly via MCA V3.',
  },
  {
    key: 'fssai',
    label: 'FSSAI Registry',
    category: 'regulatory_corporate',
    domains: ['foscos.fssai.gov.in', 'fssai.gov.in'],
    queryHint: '(site:fssai.gov.in OR "FSSAI license" OR "FSSAI Lic")',
    limitationNote: 'Mandatory for F&B/consumables; direct FoSCoS lookup required to verify active license expiry.',
  },
  {
    key: 'bis',
    label: 'BIS Certification',
    category: 'regulatory_corporate',
    domains: ['bis.gov.in', 'manakonline.in'],
    queryHint: '(site:bis.gov.in OR "BIS certification" OR "CM/L")',
    limitationNote: 'Mandatory for regulated Indian toys, electronics & appliances under QCO orders; verify CM/L number on BIS Care.',
  },
  {
    key: 'ip_india',
    label: 'IP India Trademarks',
    category: 'regulatory_corporate',
    domains: ['tmrsearch.ipindia.gov.in', 'ipindia.gov.in'],
    queryHint: '(site:ipindia.gov.in OR "IP India" trademark application)',
    limitationNote: 'IP India public search requires CAPTCHA for live register status; public web mirrors may lag.',
  },
];

export const VALID_COMMERCIAL_CHANNELS: ReadonlySet<string> = new Set(
  INDIA_COMMERCIAL_CHANNELS.map((c) => c.key)
);
export const VALID_SIGNAL_CATEGORIES: ReadonlySet<string> = new Set<SignalCategory>([
  'marketplace',
  'qcommerce',
  'consumer_response',
  'brand_activity',
  'distribution',
  'regulatory_corporate',
]);
export const VALID_SIGNAL_STATUSES: ReadonlySet<string> = new Set<SignalObservationStatus>([
  'observed',
  'not_found_publicly',
  'unavailable_needs_access',
]);
export const VALID_SIGNAL_CONFIDENCES: ReadonlySet<string> = new Set(['high', 'medium', 'low']);
export const VALID_SIGNAL_NATURES: ReadonlySet<string> = new Set<SignalNature>([
  'organic_demand',
  'paid_acquisition',
  'pr_self_reported',
  'statutory_registry',
  'catalog_presence',
]);

export function isValidCommercialChannel(v: unknown): v is CommercialChannelKey {
  return typeof v === 'string' && VALID_COMMERCIAL_CHANNELS.has(v);
}
export function isValidSignalCategory(v: unknown): v is SignalCategory {
  return typeof v === 'string' && VALID_SIGNAL_CATEGORIES.has(v);
}
export function isValidSignalStatus(v: unknown): v is SignalObservationStatus {
  return typeof v === 'string' && VALID_SIGNAL_STATUSES.has(v);
}
export function isValidSignalConfidence(v: unknown): v is 'high' | 'medium' | 'low' {
  return typeof v === 'string' && VALID_SIGNAL_CONFIDENCES.has(v);
}
export function isValidSignalNature(v: unknown): v is SignalNature {
  return typeof v === 'string' && VALID_SIGNAL_NATURES.has(v);
}

export interface CommercialSignalObservation {
  id: string;
  channel: CommercialChannelKey;
  channelLabel: string;
  category: SignalCategory;
  status: SignalObservationStatus;
  signalNature?: SignalNature;
  summary: string;
  evidenceMetric?: string;
  sourceName: string;
  sourceUrl?: string;
  sourcePublishedAt?: string;
  observedAt: string;
  freshness?: SignalFreshness;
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

const PR_WIRE_MARKERS = [
  'pr newswire',
  'prnewswire',
  'business wire',
  'businesswire',
  'globenewswire',
  'accesswire',
  'ein presswire',
  'ani news',
  'pti news',
  'prweb',
  'newswire',
  'press release',
  'media release',
  'sponsored',
  'advertorial',
  'brand spotlight',
];

const BRAND_STOP_TOKENS = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'inc',
  'incorporated',
  'llc',
  'corp',
  'corporation',
  'co',
  'company',
  'technologies',
  'technology',
  'consumer',
  'india',
  'the',
  'and',
  'of',
  'by',
  'for',
]);

const INDIAN_CIN_REGEX = /\b[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Deterministic freshness window per channel category:
 * - Q-commerce & Meta Ads: <= 30d fresh, 31-60d aging, > 60d stale
 * - Marketplaces / Consumer / Distribution: <= 45d fresh, 46-90d aging, > 90d stale
 * - Statutory / Regulatory: <= 180d fresh, 181-365d aging, > 365d stale
 */
export function computeObservationFreshness(
  obs: Pick<CommercialSignalObservation, 'observedAt' | 'category' | 'channel'>,
  nowMs = Date.now()
): SignalFreshness {
  const ts = Date.parse(obs.observedAt);
  if (Number.isNaN(ts)) return 'stale';
  const ageDays = Math.max(0, (nowMs - ts) / 86_400_000);

  let freshMaxDays = 45;
  let agingMaxDays = 90;
  if (
    obs.category === 'qcommerce' ||
    obs.category === 'brand_activity' ||
    obs.channel === 'meta_ad_library'
  ) {
    freshMaxDays = 30;
    agingMaxDays = 60;
  } else if (obs.category === 'regulatory_corporate') {
    freshMaxDays = 180;
    agingMaxDays = 365;
  }

  if (ageDays <= freshMaxDays) return 'fresh';
  if (ageDays <= agingMaxDays) return 'aging';
  return 'stale';
}

export function inferSignalNature(obs: CommercialSignalObservation): SignalNature {
  if (obs.signalNature && isValidSignalNature(obs.signalNature)) {
    return obs.signalNature;
  }
  if (obs.channel === 'meta_ad_library') return 'paid_acquisition';
  if (obs.category === 'regulatory_corporate') return 'statutory_registry';
  if (obs.category === 'consumer_response') return 'organic_demand';
  if (obs.origin === 'analyst_verified_manual') {
    const combined = `${obs.evidenceMetric || ''} ${obs.summary}`.toLowerCase();
    if (
      /\b(rating|review|reviews|repeat|bestseller|best[- ]seller|rank|velocity|orders?|stockout|out of stock)\b|★/.test(
        combined
      )
    ) {
      return 'organic_demand';
    }
    return 'catalog_presence';
  }
  return obs.confidence === 'low' ? 'pr_self_reported' : 'catalog_presence';
}

/**
 * Single authoritative selector for a channel's current observation.
 * Guarantees:
 *  - An automated `not_found_publicly` / `unavailable_needs_access` scan NEVER overwrites
 *    a non-stale `analyst_verified_manual` observation.
 *  - A non-stale `analyst_verified_manual` `observed` record takes precedence over
 *    automated public web-index hits.
 *  - A temporary `unavailable_needs_access` outage does not mask a non-stale prior `observed` check.
 */
export function selectAuthoritativeChannelObservation(
  observations: CommercialSignalObservation[],
  channel: CommercialChannelKey,
  nowMs = Date.now()
): CommercialSignalObservation | undefined {
  const channelObs = observations
    .filter((o) => o.channel === channel)
    .sort((a, b) => (Date.parse(b.observedAt) || 0) - (Date.parse(a.observedAt) || 0));

  if (channelObs.length === 0) return undefined;

  const latestManual = channelObs.find((o) => o.origin === 'analyst_verified_manual');
  const latestAuto = channelObs.find((o) => o.origin !== 'analyst_verified_manual');

  let chosen: CommercialSignalObservation;

  if (latestManual && computeObservationFreshness(latestManual, nowMs) !== 'stale') {
    if (!latestAuto) {
      chosen = latestManual;
    } else if (
      latestAuto.status === 'not_found_publicly' ||
      latestAuto.status === 'unavailable_needs_access'
    ) {
      chosen = latestManual;
    } else if (latestManual.status === 'observed') {
      chosen = latestManual;
    } else {
      const manualTs = Date.parse(latestManual.observedAt) || 0;
      const autoTs = Date.parse(latestAuto.observedAt) || 0;
      chosen = autoTs > manualTs ? latestAuto : latestManual;
    }
  } else {
    const newest = channelObs[0];
    if (newest.status === 'unavailable_needs_access') {
      const priorObserved = channelObs.find(
        (o) => o.status === 'observed' && computeObservationFreshness(o, nowMs) !== 'stale'
      );
      chosen = priorObserved ?? newest;
    } else {
      chosen = newest;
    }
  }

  return {
    ...chosen,
    signalNature: inferSignalNature(chosen),
    freshness: computeObservationFreshness(chosen, nowMs),
  };
}

function hydrateProfileFreshness(
  profile: CommercialSignalProfile,
  version: number,
  updatedAt: string,
  nowMs = Date.now()
): CommercialSignalProfile {
  return {
    ...profile,
    observations: (profile.observations ?? []).map((obs) => ({
      ...obs,
      signalNature: inferSignalNature(obs),
      freshness: computeObservationFreshness(obs, nowMs),
    })),
    version,
    updatedAt,
  };
}

function mergeObservationsPreservingManual(
  incoming: CommercialSignalObservation[],
  existing: CommercialSignalObservation[],
  maxTotal = 120
): CommercialSignalObservation[] {
  const combined = [...incoming, ...existing];
  const byId = new Map<string, CommercialSignalObservation>();
  for (const obs of combined) {
    if (!byId.has(obs.id)) byId.set(obs.id, obs);
  }
  const unique = Array.from(byId.values());
  const sortNewest = (a: CommercialSignalObservation, b: CommercialSignalObservation) =>
    (Date.parse(b.observedAt) || 0) - (Date.parse(a.observedAt) || 0);

  const manual = unique.filter((o) => o.origin === 'analyst_verified_manual').sort(sortNewest);
  const auto = unique.filter((o) => o.origin !== 'analyst_verified_manual').sort(sortNewest);

  // Protect analyst-verified manual observations from FIFO slice eviction by automated scans
  const maxManualSlots = Math.min(manual.length, Math.max(90, maxTotal - 30));
  const keptManual = manual.slice(0, maxManualSlots);
  const remainingSlots = Math.max(0, maxTotal - keptManual.length);
  const keptAuto = auto.slice(0, remainingSlots);

  return [...keptManual, ...keptAuto].sort(sortNewest);
}

export function computeCommercialSignalSummary(
  profile: CommercialSignalProfile,
  nowMs = Date.now()
) {
  const authoritative = INDIA_COMMERCIAL_CHANNELS.map((spec) =>
    selectAuthoritativeChannelObservation(profile.observations, spec.key, nowMs)
  ).filter((o): o is CommercialSignalObservation => Boolean(o));

  const observed = authoritative.filter((o) => o.status === 'observed');
  const marketplacesObserved = observed.filter((o) => o.category === 'marketplace').length;
  const qcommObserved = observed.filter((o) => o.category === 'qcommerce').length;
  const regulatoryObserved = observed.filter((o) => o.category === 'regulatory_corporate').length;
  const brandActivityObserved = observed.filter(
    (o) =>
      o.category === 'brand_activity' ||
      o.category === 'consumer_response' ||
      o.category === 'distribution'
  ).length;

  const verifiedManualCount = observed.filter(
    (o) => o.origin === 'analyst_verified_manual'
  ).length;
  const organicObservedCount = observed.filter(
    (o) => inferSignalNature(o) === 'organic_demand'
  ).length;
  const statutoryObservedCount = observed.filter(
    (o) => inferSignalNature(o) === 'statutory_registry'
  ).length;
  const publicProxyCount = observed.filter((o) => {
    const nature = inferSignalNature(o);
    return (
      nature === 'paid_acquisition' ||
      nature === 'pr_self_reported' ||
      (o.origin === 'live_public_scan' && nature === 'catalog_presence')
    );
  }).length;
  const staleChannelsCount = authoritative.filter((o) => o.freshness === 'stale').length;

  // Preserve manualVerifiedCount field for existing downstream consumers (e.g., IC Pack)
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
    verifiedManualCount,
    organicObservedCount,
    statutoryObservedCount,
    publicProxyCount,
    staleChannelsCount,
    coveragePct: Math.round((observed.length / INDIA_COMMERCIAL_CHANNELS.length) * 100),
  };
}

interface SearchHitCandidate {
  title: string;
  url: string;
  snippet: string;
  provider: string;
  publishedDate?: string;
  category?: string;
}

function matchesDomainSpec(parsedUrl: URL, domainRule: string): boolean {
  const slashIdx = domainRule.indexOf('/');
  const ruleHost = (slashIdx >= 0 ? domainRule.slice(0, slashIdx) : domainRule)
    .toLowerCase()
    .replace(/^www\./, '');
  const rulePath = slashIdx >= 0 ? domainRule.slice(slashIdx).toLowerCase() : '';

  const hostname = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
  const hostOk = hostname === ruleHost || hostname.endsWith(`.${ruleHost}`);
  if (!hostOk) return false;
  if (!rulePath) return true;
  return parsedUrl.pathname.toLowerCase().includes(rulePath);
}

function matchesChannelHost(spec: CommercialChannelSpec, rawUrl: string): boolean {
  if (!isSafeHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    if (spec.key === 'swiggy_instamart') {
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      return (
        (host === 'swiggy.com' || host.endsWith('.swiggy.com')) &&
        parsed.pathname.toLowerCase().includes('/instamart')
      );
    }
    if (spec.key === 'meta_ad_library') {
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const path = parsed.pathname.toLowerCase();
      return (
        (host === 'facebook.com' || host.endsWith('.facebook.com')) &&
        path.includes('/ads/library')
      );
    }
    return spec.domains.some((d) => matchesDomainSpec(parsed, d));
  } catch {
    return false;
  }
}

function matchesTargetBrandEntity(
  item: SearchHitCandidate,
  brandName: string,
  websiteUrl?: string
): boolean {
  const hay = `${item.title} ${item.url} ${item.snippet}`.toLowerCase();
  const compactHay = hay.replace(/[^a-z0-9]/g, '');

  const canonicalHost = normalizeWebsiteHostname(websiteUrl);
  if (canonicalHost) {
    const hostRx = new RegExp(`(^|[^a-z0-9])${escapeRegex(canonicalHost)}([^a-z0-9]|$)`, 'i');
    if (hostRx.test(hay)) return true;
    const hostRoot = canonicalHost.split('.')[0];
    if (hostRoot && hostRoot.length >= 4) {
      const rootRx = new RegExp(`(^|[^a-z0-9])${escapeRegex(hostRoot)}([^a-z0-9]|$)`, 'i');
      if (rootRx.test(hay)) return true;
    }
  }

  const rawTokens = brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (rawTokens.length === 0) return false;

  const stripped = rawTokens.filter((t) => !BRAND_STOP_TOKENS.has(t));
  const coreTokens = (stripped.length > 0 ? stripped : rawTokens).filter(
    (t) => t.length >= 2 || rawTokens.length === 1
  );
  if (coreTokens.length === 0) return false;

  if (coreTokens.length === 1) {
    const tok = coreTokens[0];
    const rx = new RegExp(`(^|[^a-z0-9])${escapeRegex(tok)}([^a-z0-9]|$)`, 'i');
    return rx.test(hay);
  }

  // Exact multi-word phrase match (allowing spaces/hyphens/punctuation between tokens)
  const phraseRx = new RegExp(
    `(^|[^a-z0-9])${coreTokens.map(escapeRegex).join('[^a-z0-9]+')}([^a-z0-9]|$)`,
    'i'
  );
  if (phraseRx.test(hay)) return true;

  // Compact concatenated brand handle (e.g. "wholetruth" in URL/handle)
  const compactBrand = coreTokens.join('');
  if (compactBrand.length >= 5 && compactHay.includes(compactBrand)) {
    return true;
  }

  // Token-level match requiring all tokens (2-3 token names) or >= 75% (4+ tokens)
  let matchedCount = 0;
  for (const tok of coreTokens) {
    const rx = new RegExp(`(^|[^a-z0-9])${escapeRegex(tok)}([^a-z0-9]|$)`, 'i');
    if (rx.test(hay)) matchedCount += 1;
  }
  const requiredCount =
    coreTokens.length <= 3 ? coreTokens.length : Math.max(2, Math.ceil(coreTokens.length * 0.75));
  return matchedCount >= requiredCount;
}

function isPressReleaseOrWire(item: SearchHitCandidate): boolean {
  if (item.category === 'press_releases_syndication') return true;
  const hay = `${item.url} ${item.title} ${item.snippet}`.toLowerCase();
  return PR_WIRE_MARKERS.some((marker) => hay.includes(marker));
}

function matchesStrictChannelKeyword(spec: CommercialChannelSpec, item: SearchHitCandidate): boolean {
  const text = `${item.title} ${item.snippet}`;
  switch (spec.key) {
    case 'mca_roc':
      // Require exact 21-char Indian CIN or explicit MCA/RoC statutory filing language (never loose "private limited")
      return (
        INDIAN_CIN_REGEX.test(text) ||
        /\b(?:mca\s+filing|roc\s+filing|registrar\s+of\s+companies|ministry\s+of\s+corporate\s+affairs|corporate\s+identification\s+number)\b/i.test(
          text
        )
      );
    case 'fssai':
      return (
        /\bfssai\b.{0,30}\b\d{14}\b/i.test(text) ||
        /\bfssai\s+(?:licen[cs]e|lic\.?|registration|approval|certified)\b/i.test(text)
      );
    case 'bis':
      return (
        /\bcm\/l[- ]?\d{7,10}\b/i.test(text) ||
        /\b(?:bis\s+(?:certifi(?:ed|cation)|licen[cs]e|isi\s+mark|qco|standard)|isi\s+mark\s+certifi(?:ed|cation))\b/i.test(
          text
        )
      );
    case 'ip_india':
      return /\b(?:ip\s+india|tmr\s+search|trademark\s+(?:application|registration|class\s+\d+|no\.?\s*\d{6,8}))\b/i.test(
        text
      );
    case 'meta_ad_library':
      return /\b(?:meta\s+ad\s+library|facebook\s+ad\s+library)\b/i.test(text);
    case 'amazon_india':
      return /\b(?:available|listed|selling|storefront|launched|live)\s+(?:on|via|across)\b.{0,35}\bamazon(?:\.in|\s+india)\b/i.test(
        text
      );
    case 'flipkart':
      return /\b(?:available|listed|selling|storefront|launched|live)\s+(?:on|via|across)\b.{0,35}\bflipkart\b/i.test(
        text
      );
    case 'nykaa':
      return /\b(?:available|listed|selling|storefront|launched|live)\s+(?:on|via|across)\b.{0,35}\bnykaa\b/i.test(
        text
      );
    case 'blinkit':
      return /\b(?:available|listed|selling|launched|live)\s+(?:on|via|across)\b.{0,35}\bblinkit\b/i.test(
        text
      );
    case 'zepto':
      return /\b(?:available|listed|selling|launched|live)\s+(?:on|via|across)\b.{0,35}\bzepto\b/i.test(
        text
      );
    case 'swiggy_instamart':
      return /\b(?:available|listed|selling|launched|live)\s+(?:on|via|across)\b.{0,35}\b(?:swiggy\s+)?instamart\b/i.test(
        text
      );
    default:
      return false;
  }
}

function rankChannelCandidates(
  spec: CommercialChannelSpec,
  items: SearchHitCandidate[],
  brandName: string,
  websiteUrl?: string
): {
  item: SearchHitCandidate;
  exactHost: boolean;
  isPr: boolean;
  score: number;
} | null {
  const brandLower = brandName.toLowerCase();
  const scored: Array<{
    item: SearchHitCandidate;
    exactHost: boolean;
    isPr: boolean;
    score: number;
  }> = [];

  for (const item of items) {
    if (!isSafeHttpUrl(item.url)) continue;
    if (!matchesTargetBrandEntity(item, brandName, websiteUrl)) continue;

    const exactHost = matchesChannelHost(spec, item.url);
    const strictKeyword = exactHost ? false : matchesStrictChannelKeyword(spec, item);
    if (!exactHost && !strictKeyword) continue;

    const isPr = isPressReleaseOrWire(item);
    let score = 0;
    if (exactHost) score += 100;
    else score += 30;
    if (!isPr) score += 25;
    if (item.title.toLowerCase().includes(brandLower)) score += 15;
    if (spec.key === 'mca_roc' && INDIAN_CIN_REGEX.test(`${item.title} ${item.snippet}`)) {
      score += 15;
    }
    if (item.publishedDate) {
      const pubMs = Date.parse(item.publishedDate);
      if (!Number.isNaN(pubMs) && Date.now() - pubMs <= 180 * 86_400_000) {
        score += 5;
      }
    }

    scored.push({ item, exactHost, isPr, score });
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

function buildScopedSearchQueries(
  brand: string,
  targetSpecs: CommercialChannelSpec[]
): { tavilyQueries: string[]; exaQuery: string } {
  const tavilyQueries: string[] = [];

  if (targetSpecs.length <= 4) {
    // Dedicated per-channel query when scanning a narrow subset of channels
    for (const spec of targetSpecs) {
      tavilyQueries.push(`"${brand}" India ${spec.queryHint}`);
    }
  } else {
    const marketplaces = targetSpecs.filter((s) => s.category === 'marketplace');
    const qcomm = targetSpecs.filter((s) => s.category === 'qcommerce');
    const meta = targetSpecs.find((s) => s.key === 'meta_ad_library');
    const mca = targetSpecs.find((s) => s.key === 'mca_roc');
    const productRegs = targetSpecs.filter(
      (s) => s.key === 'fssai' || s.key === 'bis' || s.key === 'ip_india'
    );

    if (marketplaces.length > 0) {
      tavilyQueries.push(
        `"${brand}" India (${marketplaces.map((s) => s.queryHint).join(' OR ')})`
      );
    }
    if (qcomm.length > 0) {
      tavilyQueries.push(`"${brand}" India (${qcomm.map((s) => s.queryHint).join(' OR ')})`);
    }
    if (meta) {
      tavilyQueries.push(`"${brand}" India ${meta.queryHint}`);
    }
    if (mca) {
      tavilyQueries.push(`"${brand}" India ${mca.queryHint}`);
    }
    if (productRegs.length > 0) {
      tavilyQueries.push(
        `"${brand}" India (${productRegs.map((s) => s.queryHint).join(' OR ')})`
      );
    }
  }

  const channelNames = targetSpecs
    .slice(0, 6)
    .map((s) => s.label)
    .join(' ');
  const exaQuery = `"${brand}" India consumer brand ${channelNames}`;
  return { tavilyQueries, exaQuery };
}

async function assertThesisExistsInOrg(
  principal: RequestPrincipal,
  thesisId: string
): Promise<void> {
  const cleanId = thesisId.trim();
  if (!cleanId) {
    throw new Error('thesisId is required.');
  }
  if (cleanId === TOYS_REFERENCE_CASE_ID) return;
  const [invRow, docRow] = await Promise.all([
    getDomainRecord(principal, THESIS_RECORD_TYPE, cleanId),
    getDomainRecord(principal, 'thesis_document', cleanId),
  ]);
  if (!invRow && !docRow) {
    throw new Error(`Thesis "${cleanId}" not found in organisation.`);
  }
}

export async function listCommercialSignalProfiles(
  principal: RequestPrincipal
): Promise<CommercialSignalProfile[]> {
  const rows = await listDomainRecords<CommercialSignalProfile>(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE
  );
  const nowMs = Date.now();
  return rows
    .map((r) => hydrateProfileFreshness(r.payload, r.version, r.updatedAt, nowMs))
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
  return hydrateProfileFreshness(row.payload, row.version, row.updatedAt);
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
    expectedVersion?: number;
  }
): Promise<{
  profile: CommercialSignalProfile;
  providerStatus: { tavily: string; exa: string };
  scannedChannelsCount: number;
  observedInScanCount: number;
}> {
  if (input.websiteUrl?.trim() && !isSafeHttpUrl(input.websiteUrl.trim())) {
    throw new Error('Invalid websiteUrl: only http:// and https:// URLs are permitted.');
  }

  let targetSpecs = INDIA_COMMERCIAL_CHANNELS;
  if (input.channels !== undefined) {
    if (!Array.isArray(input.channels) || input.channels.length === 0) {
      throw new Error('channels must be a non-empty array of valid channel keys.');
    }
    const invalidChannels = input.channels.filter((ch) => !isValidCommercialChannel(ch));
    if (invalidChannels.length > 0) {
      throw new Error(`Invalid channel key(s): ${invalidChannels.join(', ')}.`);
    }
    const requestedSet = new Set(input.channels);
    targetSpecs = INDIA_COMMERCIAL_CHANNELS.filter((spec) => requestedSet.has(spec.key));
  }

  if (input.thesisId?.trim()) {
    await assertThesisExistsInOrg(principal, input.thesisId.trim());
  }

  const canonical = await resolveOrCreateCanonicalCompany(principal, {
    companyId: input.companyId,
    companyName: input.companyName,
    sector: input.sector,
    geography: input.geography || 'India',
    websiteUrl: input.websiteUrl?.trim() || undefined,
    historySummary: `Scanned in Commercial Signal Radar for ${input.companyName}.`,
  });
  if (!canonical) {
    throw new Error('Company name or valid companyId is required.');
  }

  const existing = await getCommercialSignalProfile(principal, canonical.id);
  const now = new Date().toISOString();
  const brand = canonical.companyName;

  const { tavilyQueries, exaQuery } = buildScopedSearchQueries(brand, targetSpecs);

  const settled = await Promise.allSettled([
    ...tavilyQueries.map((q) =>
      queryLicensedProviderIfConfigured('tavily', q, { limit: 6, timeoutMs: 8000 })
    ),
    queryLicensedProviderIfConfigured('exa', exaQuery, { limit: 6, timeoutMs: 8000 }),
  ]);

  const tavilyResults = settled.slice(0, tavilyQueries.length);
  const exaResult = settled[tavilyQueries.length];

  const allItems: SearchHitCandidate[] = [];
  const seenUrls = new Set<string>();
  let tavilyStatus = 'unconnected';
  let exaStatus = 'unconnected';

  for (const res of tavilyResults) {
    if (res.status === 'fulfilled') {
      if (res.value.status === 'ok') tavilyStatus = 'ok';
      else if (tavilyStatus !== 'ok') tavilyStatus = res.value.status;
      for (const item of res.value.items) {
        const key = item.url.trim().toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        allItems.push({
          title: item.title,
          url: item.url,
          snippet: item.excerpt || '',
          provider: 'Tavily Public Index',
          publishedDate: item.publishedDate,
          category: item.category,
        });
      }
    }
  }
  if (exaResult && exaResult.status === 'fulfilled') {
    exaStatus = exaResult.value.status;
    for (const item of exaResult.value.items) {
      const key = item.url.trim().toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      allItems.push({
        title: item.title,
        url: item.url,
        snippet: item.excerpt || '',
        provider: 'Exa Neural Search',
        publishedDate: item.publishedDate,
        category: item.category,
      });
    }
  }

  const anyLiveSearch = tavilyStatus === 'ok' || exaStatus === 'ok';
  const newObservations: CommercialSignalObservation[] = [];

  for (const spec of targetSpecs) {
    const ranked = rankChannelCandidates(spec, allItems, brand, canonical.websiteUrl);

    if (ranked) {
      const { item: match, exactHost, isPr } = ranked;
      const signalNature: SignalNature =
        spec.key === 'meta_ad_library'
          ? 'paid_acquisition'
          : isPr
            ? 'pr_self_reported'
            : spec.category === 'regulatory_corporate'
              ? 'statutory_registry'
              : exactHost
                ? 'catalog_presence'
                : 'pr_self_reported';

      // Automated web-index hits are capped at 'medium' (and 'low' for PR/keyword-only mentions)
      const confidence: 'medium' | 'low' = exactHost && !isPr ? 'medium' : 'low';
      const safeSourceUrl = isSafeHttpUrl(match.url) ? match.url : undefined;

      newObservations.push({
        id: `cso_${crypto.randomBytes(5).toString('hex')}`,
        channel: spec.key,
        channelLabel: spec.label,
        category: spec.category,
        status: 'observed',
        signalNature,
        summary: `${match.title}${match.snippet ? ` — ${match.snippet.slice(0, 190)}` : ''}`,
        sourceName: isPr ? `${match.provider} (PR/Wire)` : match.provider,
        sourceUrl: safeSourceUrl,
        sourcePublishedAt: match.publishedDate,
        observedAt: now,
        freshness: 'fresh',
        confidence,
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
        signalNature:
          spec.key === 'meta_ad_library'
            ? 'paid_acquisition'
            : spec.category === 'regulatory_corporate'
              ? 'statutory_registry'
              : 'catalog_presence',
        summary: `No live public search adapter connected (Tavily: ${tavilyStatus}, Exa: ${exaStatus}). Log a verified manual observation or configure search API keys.`,
        sourceName: 'Public Search Adapter Check',
        observedAt: now,
        freshness: 'fresh',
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
        signalNature:
          spec.key === 'meta_ad_library'
            ? 'paid_acquisition'
            : spec.category === 'regulatory_corporate'
              ? 'statutory_registry'
              : 'catalog_presence',
        summary: `No brand-verified public ${spec.label} listing surfaced for "${brand}" in this scan.`,
        sourceName: tavilyStatus === 'ok' ? 'Tavily + Exa Public Index' : 'Exa Public Index',
        observedAt: now,
        freshness: 'fresh',
        confidence: 'low',
        limitations: spec.limitationNote,
        recordedBy: principal.displayName,
        origin: 'live_public_scan',
      });
    }
  }

  const mergedObservations = mergeObservationsPreservingManual(
    newObservations,
    existing?.observations ?? [],
    120
  );
  const linkedThesisIds = Array.from(
    new Set([
      ...(existing?.linkedThesisIds ?? []),
      ...(input.thesisId?.trim() ? [input.thesisId.trim()] : []),
    ])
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

  const expectedVer =
    typeof input.expectedVersion === 'number'
      ? input.expectedVersion
      : existing
        ? existing.version
        : undefined;

  const saved = await upsertDomainRecord(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    canonical.id,
    payload,
    undefined,
    expectedVer !== undefined ? { expectedVersion: expectedVer } : undefined
  );

  const observedInScanCount = newObservations.filter((o) => o.status === 'observed').length;

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.scanned',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: canonical.id,
    details: {
      companyName: canonical.companyName,
      scannedChannelsCount: targetSpecs.length,
      observedCount: observedInScanCount,
      tavilyStatus,
      exaStatus,
    },
  });

  return {
    profile: hydrateProfileFreshness(saved.payload, saved.version, saved.updatedAt),
    providerStatus: { tavily: tavilyStatus, exa: exaStatus },
    scannedChannelsCount: targetSpecs.length,
    observedInScanCount,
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
    signalNature?: SignalNature;
    summary: string;
    evidenceMetric?: string;
    sourceName: string;
    sourceUrl?: string;
    sourcePublishedAt?: string;
    confidence?: 'high' | 'medium' | 'low';
    limitations?: string;
    thesisId?: string;
    expectedVersion?: number;
  }
): Promise<CommercialSignalProfile> {
  if (!isValidCommercialChannel(input.channel)) {
    throw new Error(`Invalid channel "${String(input.channel)}".`);
  }
  if (input.category !== undefined && !isValidSignalCategory(input.category)) {
    throw new Error(`Invalid category "${String(input.category)}".`);
  }
  const status = input.status ?? 'observed';
  if (!isValidSignalStatus(status)) {
    throw new Error(`Invalid status "${String(status)}".`);
  }
  const confidence = input.confidence ?? 'high';
  if (!isValidSignalConfidence(confidence)) {
    throw new Error(`Invalid confidence "${String(confidence)}".`);
  }
  if (input.signalNature !== undefined && !isValidSignalNature(input.signalNature)) {
    throw new Error(`Invalid signalNature "${String(input.signalNature)}".`);
  }
  if (input.sourceUrl?.trim() && !isSafeHttpUrl(input.sourceUrl.trim())) {
    throw new Error('Invalid sourceUrl: only http:// and https:// URLs are permitted.');
  }
  if (input.thesisId?.trim()) {
    await assertThesisExistsInOrg(principal, input.thesisId.trim());
  }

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

  const spec = INDIA_COMMERCIAL_CHANNELS.find((c) => c.key === input.channel)!;
  const existing = await getCommercialSignalProfile(principal, canonical.id);
  const now = new Date().toISOString();

  const resolvedCategory = input.category ?? spec.category;
  const baseObs: CommercialSignalObservation = {
    id: `cso_${crypto.randomBytes(5).toString('hex')}`,
    channel: input.channel,
    channelLabel: spec.label,
    category: resolvedCategory,
    status,
    signalNature: input.signalNature,
    summary: input.summary.trim(),
    evidenceMetric: input.evidenceMetric?.trim() || undefined,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl?.trim() || undefined,
    sourcePublishedAt: input.sourcePublishedAt?.trim() || undefined,
    observedAt: now,
    freshness: 'fresh',
    confidence,
    limitations:
      input.limitations?.trim() || spec.limitationNote || 'Point-in-time analyst verification.',
    recordedBy: principal.displayName,
    origin: 'analyst_verified_manual',
  };
  baseObs.signalNature = input.signalNature ?? inferSignalNature(baseObs);

  const linkedThesisIds = Array.from(
    new Set([
      ...(existing?.linkedThesisIds ?? []),
      ...(input.thesisId?.trim() ? [input.thesisId.trim()] : []),
    ])
  );

  const payload: CommercialSignalProfile = {
    companyId: canonical.id,
    companyName: canonical.companyName,
    sector: canonical.sector,
    geography: canonical.geography,
    websiteUrl: canonical.websiteUrl,
    linkedThesisIds,
    observations: mergeObservationsPreservingManual([baseObs], existing?.observations ?? [], 120),
    lastScannedAt: existing?.lastScannedAt,
    scanStatus: existing?.scanStatus ?? 'idle',
    version: (existing?.version ?? 0) + 1,
    createdBy: existing?.createdBy ?? principal.userId,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const expectedVer =
    typeof input.expectedVersion === 'number'
      ? input.expectedVersion
      : existing
        ? existing.version
        : undefined;

  const saved = await upsertDomainRecord(
    principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    canonical.id,
    payload,
    undefined,
    expectedVer !== undefined ? { expectedVersion: expectedVer } : undefined
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.observation_logged',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: canonical.id,
    details: {
      channel: baseObs.channel,
      status: baseObs.status,
      signalNature: baseObs.signalNature,
      sourceName: baseObs.sourceName,
    },
  });

  return hydrateProfileFreshness(saved.payload, saved.version, saved.updatedAt);
}

export async function linkCommercialProfileToThesis(
  principal: RequestPrincipal,
  companyId: string,
  thesisId: string,
  expectedVersion?: number
): Promise<CommercialSignalProfile> {
  const existing = await getCommercialSignalProfile(principal, companyId);
  if (!existing) throw new Error('Commercial signal profile not found.');

  await assertThesisExistsInOrg(principal, thesisId);

  const now = new Date().toISOString();
  const cleanThesisId = thesisId.trim();
  const linkedThesisIds = Array.from(new Set([...existing.linkedThesisIds, cleanThesisId]));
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
    updated,
    undefined,
    { expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.thesis_linked',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: companyId,
    details: { companyName: existing.companyName, thesisId: cleanThesisId },
  });

  return hydrateProfileFreshness(saved.payload, saved.version, saved.updatedAt);
}

export async function unlinkCommercialProfileFromThesis(
  principal: RequestPrincipal,
  companyId: string,
  thesisId: string,
  expectedVersion?: number
): Promise<CommercialSignalProfile> {
  const existing = await getCommercialSignalProfile(principal, companyId);
  if (!existing) throw new Error('Commercial signal profile not found.');

  const now = new Date().toISOString();
  const cleanThesisId = thesisId.trim();
  const linkedThesisIds = existing.linkedThesisIds.filter((id) => id !== cleanThesisId);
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
    updated,
    undefined,
    { expectedVersion: typeof expectedVersion === 'number' ? expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'commercial_signals.thesis_unlinked',
    resourceType: COMMERCIAL_SIGNAL_RECORD_TYPE,
    resourceId: companyId,
    details: { companyName: existing.companyName, thesisId: cleanThesisId },
  });

  return hydrateProfileFreshness(saved.payload, saved.version, saved.updatedAt);
}
