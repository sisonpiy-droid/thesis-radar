// Shared Intelligence Layer — Canonical Company Identity & Cross-Module Context
// Connects all 6 ThesisRadar product modules without duplicate company records or second databases.
// Preserves strict org-level multi-tenant isolation and RBAC on every shared entity.

import type { RequestPrincipal } from '@/lib/platform/types';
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

export function normalizeCompanySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Resolves an existing canonical company_profiles record in the caller's organisation
 * by ID or normalized name/website, or creates a single canonical profile if none exists.
 * Ensures Thesis Tracker, Commercial Signal Radar, Deal Intelligence, IC Financial Modelling
 * and IC Pack share one canonical company identity without creating duplicates.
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
  if (input.companyId) {
    const byId = await getCompanyProfile(principal, input.companyId);
    if (byId) return byId;
  }

  const trimmedName = input.companyName?.trim();
  if (!trimmedName) return null;

  const existing = await listCompanyProfiles(principal);
  const targetSlug = normalizeCompanySlug(trimmedName);
  const matched = existing.find(
    (p) =>
      p.id === input.companyId ||
      normalizeCompanySlug(p.companyName) === targetSlug ||
      p.aliases.some((a) => normalizeCompanySlug(a) === targetSlug)
  );
  if (matched) return matched;

  return upsertCompanyProfile(principal, {
    companyName: trimmedName,
    sector: input.sector?.trim() || 'Indian Consumer Brands',
    subCategory: input.subCategory?.trim(),
    geography: input.geography?.trim() || 'India',
    stage: input.stage?.trim() || 'Unknown',
    websiteUrl: input.websiteUrl?.trim(),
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
