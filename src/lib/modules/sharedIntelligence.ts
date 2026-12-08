// Shared Intelligence Layer — Canonical Company Identity & Cross-Module Context
// Connects all 6 ThesisRadar product modules without duplicate company records or second databases.
// Preserves strict org-level multi-tenant isolation and RBAC on every shared entity.

import crypto from 'node:crypto';
import type { RequestPrincipal } from '@/lib/platform/types';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import { canonicalizeStartupIdentity } from '@/lib/radar/sourceAdapters';
import {
  getCompanyProfile,
  listCompanyProfiles,
  upsertCompanyProfile,
} from '@/lib/radar/startupDiscoveryV4';
import type { CompanyIntelligenceProfileV4 } from '@/lib/radar/v4Types';

export interface CrossModuleLaunchContext {
  companyId?: string | null;
  companyName?: string | null;
  thesisId?: string | null;
  dealId?: string | null;
  modelId?: string | null;
  packId?: string | null;
}

const LEGAL_AND_ENTITY_SUFFIXES = new Set([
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
  'tech',
  'consumer',
  'labs',
  'lab',
  'systems',
  'software',
  'solutions',
  'ventures',
  'studios',
  'studio',
  'hq',
]);

const GENERIC_NON_BRAND_HOSTS = new Set([
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'nykaa.com',
  'nykaafashion.com',
  'blinkit.com',
  'zeptonow.com',
  'swiggy.com',
  'instagram.com',
  'facebook.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'github.com',
  'medium.com',
  'substack.com',
  'notion.so',
  'vercel.app',
  'netlify.app',
  'shopify.com',
  'zaubacorp.com',
  'tofler.in',
  'mca.gov.in',
]);

/**
 * Normalizes a company name into a legal-suffix-stripped canonical slug matching
 * canonicalizeStartupIdentity conventions. Returns '' for empty or symbol-only inputs
 * so invalid inputs can never silently collide.
 */
export function normalizeCompanySlug(name: string): string {
  if (!name || typeof name !== 'string') return '';
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .replace(/\.(com|ai|io|co|in|dev|app|org|net|xyz|tech|cloud|so|sh)$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';

  const stripped = tokens.filter((tok) => !LEGAL_AND_ENTITY_SUFFIXES.has(tok));
  const finalTokens = stripped.length > 0 ? stripped : tokens;
  return finalTokens.join('-').slice(0, 64);
}

/**
 * Extracts a normalized bare hostname from a brand website URL (excluding generic
 * marketplace/social/hosting hosts that must never unify distinct brands).
 */
export function normalizeWebsiteHostname(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (!isSafeHttpUrl(candidate)) return null;
    const host = new URL(candidate).hostname.toLowerCase().replace(/^www\./, '').trim();
    if (!host || !host.includes('.')) return null;
    if (
      GENERIC_NON_BRAND_HOSTS.has(host) ||
      Array.from(GENERIC_NON_BRAND_HOSTS).some((g) => host.endsWith(`.${g}`))
    ) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

function isUsableCanonicalKey(key?: string | null): key is string {
  return Boolean(key && key.trim().length > 0 && key !== 'unknown-entity');
}

/**
 * Resolves an existing canonical company_profiles record in the caller's organisation
 * by ID, direct canonical_key lookup (O(1), unaffected by the 200-row list cap),
 * normalized name/alias (with legal suffixes stripped), or normalized website hostname,
 * or creates a single canonical profile if none exists.
 */
export async function resolveOrCreateCanonicalCompany(
  principal: RequestPrincipal,
  input: {
    companyId?: string;
    companyName?: string;
    sector?: string;
    subCategory?: string;
    geography?: string;
    stage?: string;
    websiteUrl?: string;
    businessSummary?: string;
    historySummary?: string;
  }
): Promise<CompanyIntelligenceProfileV4 | null> {
  if (input.companyId?.trim()) {
    const byId = await getCompanyProfile(principal, input.companyId.trim());
    if (byId) return byId;
  }

  const trimmedName = input.companyName?.trim() || '';
  const safeWebsiteUrl =
    input.websiteUrl?.trim() && isSafeHttpUrl(input.websiteUrl.trim())
      ? input.websiteUrl.trim()
      : undefined;
  const targetHost = normalizeWebsiteHostname(safeWebsiteUrl ?? input.websiteUrl);

  const targetSlug = normalizeCompanySlug(trimmedName);
  const adapterKey = canonicalizeStartupIdentity({
    companyName: trimmedName || undefined,
    websiteUrl: safeWebsiteUrl,
  });
  const domainOnlyKey = targetHost
    ? canonicalizeStartupIdentity({ websiteUrl: `https://${targetHost}` })
    : null;

  // Reject empty or purely symbolic company names with no valid domain so they never collide
  const hasUnicodeWordChar = /[\p{L}\p{N}]/u.test(trimmedName);
  if (!isUsableCanonicalKey(targetSlug) && !targetHost) {
    if (!trimmedName || !hasUnicodeWordChar) return null;
  }

  // Deterministic non-colliding key for non-ASCII brand names (e.g., Devanagari)
  const unicodeKey =
    !isUsableCanonicalKey(targetSlug) && hasUnicodeWordChar
      ? `u-${crypto.createHash('sha256').update(trimmedName.toLowerCase()).digest('hex').slice(0, 14)}`
      : null;

  // Step 1: Direct O(1) lookup via getCompanyProfile(principal, canonicalKey) BEFORE
  // listCompanyProfiles so companies beyond the 200 most recent are always found without
  // duplicating records or emitting spurious 'discovered' history events.
  const directKeys = Array.from(
    new Set(
      [adapterKey, targetSlug, domainOnlyKey, unicodeKey].filter((k): k is string =>
        isUsableCanonicalKey(k)
      )
    )
  );

  for (const key of directKeys) {
    const byKey = await getCompanyProfile(principal, key);
    if (byKey) return byKey;
  }

  // Step 2: Fallback scan across recent org company profiles for alias / suffix / hostname matches
  const existing = await listCompanyProfiles(principal);
  const matched = existing.find((p) => {
    if (input.companyId && p.id === input.companyId) return true;

    if (targetHost) {
      const pHost = normalizeWebsiteHostname(p.websiteUrl);
      if (pHost && pHost === targetHost) return true;
    }

    if (isUsableCanonicalKey(targetSlug)) {
      const pSlug = normalizeCompanySlug(p.companyName);
      if (isUsableCanonicalKey(pSlug) && pSlug === targetSlug) return true;
      if (isUsableCanonicalKey(p.canonicalKey) && p.canonicalKey === targetSlug) return true;
      if (
        p.aliases.some((alias) => {
          const aliasSlug = normalizeCompanySlug(alias);
          return isUsableCanonicalKey(aliasSlug) && aliasSlug === targetSlug;
        })
      ) {
        return true;
      }
    }

    if (isUsableCanonicalKey(adapterKey)) {
      if (isUsableCanonicalKey(p.canonicalKey) && p.canonicalKey === adapterKey) return true;
      const pAdapterKey = canonicalizeStartupIdentity({
        companyName: p.companyName,
        websiteUrl: p.websiteUrl,
      });
      if (isUsableCanonicalKey(pAdapterKey) && pAdapterKey === adapterKey) return true;
    }

    return false;
  });

  if (matched) return matched;
  if (!trimmedName) return null;

  const preferredCanonicalKey =
    (isUsableCanonicalKey(targetSlug) ? targetSlug : undefined) ??
    (isUsableCanonicalKey(adapterKey) ? adapterKey : undefined) ??
    (isUsableCanonicalKey(domainOnlyKey) ? domainOnlyKey : undefined) ??
    (unicodeKey ?? undefined);

  return upsertCompanyProfile(principal, {
    companyName: trimmedName,
    canonicalKey: preferredCanonicalKey,
    sector: input.sector?.trim() || 'Indian Consumer Brands',
    subCategory: input.subCategory?.trim(),
    geography: input.geography?.trim() || 'India',
    stage: input.stage?.trim() || 'Unknown',
    websiteUrl: safeWebsiteUrl,
    businessSummary:
      input.businessSummary?.trim() ||
      `Canonical company workspace record created via ThesisRadar shared intelligence layer.`,
    historyEvent: {
      eventType: 'discovered',
      summary: input.historySummary || `Canonical profile registered for ${trimmedName}.`,
      watchlistStatus: 'active',
    },
  });
}

export function buildCrossModuleHref(
  target:
    | 'thesis-tracker'
    | 'thesis-reader'
    | 'commercial-signals'
    | 'deal-intelligence'
    | 'financial-modelling'
    | 'ic-pack'
    | 'security',
  ctx: CrossModuleLaunchContext = {}
): string {
  if (target === 'thesis-tracker') {
    return ctx.thesisId
      ? `/thesis/tracker?thesisId=${encodeURIComponent(ctx.thesisId)}`
      : '/thesis/tracker';
  }
  if (target === 'thesis-reader' && ctx.thesisId) {
    return `/thesis/${encodeURIComponent(ctx.thesisId)}`;
  }
  const basePath: Record<string, string> = {
    'thesis-reader': '/thesis',
    'commercial-signals': '/commercial-signals',
    'deal-intelligence': '/deal-intelligence',
    'financial-modelling': '/financial-modelling',
    'ic-pack': '/ic-pack',
    security: '/security',
  };
  const sp = new URLSearchParams();
  if (ctx.companyId) sp.set('companyId', ctx.companyId);
  if (ctx.companyName) sp.set('company', ctx.companyName);
  if (ctx.thesisId) sp.set('thesisId', ctx.thesisId);
  if (ctx.dealId) sp.set('dealId', ctx.dealId);
  if (ctx.modelId) sp.set('modelId', ctx.modelId);
  if (ctx.packId) sp.set('packId', ctx.packId);
  const qs = sp.toString();
  return qs ? `${basePath[target]}?${qs}` : basePath[target];
}
