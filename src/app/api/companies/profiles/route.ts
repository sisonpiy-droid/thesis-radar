// Project Ascension V4 — Living Company Intelligence Profiles, Discovery 2.0, Comparison & Reconsideration Watchlist API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import {
  applyTeamOverrideAndRecompute,
  evaluateCompanyUniverseV4,
} from '@/lib/radar/evidenceScoringV4';
import { getActiveFundDnaMandate } from '@/lib/radar/fundDnaStore';
import { createDefaultRubric } from '@/lib/radar/rubricStudio';
import {
  buildScoringSubjectFromProfile,
  compareCompanyProfiles,
  discoverStartupsV4,
  getCompanyProfile,
  listCompanyProfiles,
  updateCompanyWatchlistStatus,
  upsertCompanyProfile,
} from '@/lib/radar/startupDiscoveryV4';
import type { CriterionScoreValue, RubricCriterionKey } from '@/lib/radar/v3Types';
import type {
  CompanyWatchlistStatusV4,
  ReconsiderationTriggerV4,
} from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const watchlistStatus = (url.searchParams.get('watchlistStatus') || undefined) as
    | CompanyWatchlistStatusV4
    | undefined;
  const sector = url.searchParams.get('sector') || undefined;

  if (id) {
    const profile = await getCompanyProfile(principal, id);
    if (!profile) {
      return NextResponse.json({ error: 'Company profile not found.' }, { status: 404 });
    }
    return NextResponse.json({ profile });
  }

  const profiles = await listCompanyProfiles(principal, {
    watchlistStatus,
    sector,
  });

  return NextResponse.json({
    orgId: principal.orgId,
    count: profiles.length,
    profiles,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  // Enforce analyst+ RBAC strictly for authenticated org members while permitting isolated guest-sandbox evaluation
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const action = String(body.action || 'discover');

  try {
    if (action === 'discover') {
      const industry = String(body.industry || '').trim();
      if (!industry) {
        return NextResponse.json({ error: 'industry is required for startup discovery.' }, { status: 400 });
      }
      const fundDna = await getActiveFundDnaMandate(principal);
      const result = await discoverStartupsV4(principal, {
        industry,
        subSector: typeof body.subSector === 'string' ? body.subSector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        fundDna,
        seedCompaniesCsv: typeof body.seedCompaniesCsv === 'string' ? body.seedCompaniesCsv : undefined,
        seedCompaniesJson: Array.isArray(body.seedCompaniesJson)
          ? (body.seedCompaniesJson as Array<Record<string, unknown>>)
          : undefined,
        targetCompanyUrls: Array.isArray(body.targetCompanyUrls)
          ? body.targetCompanyUrls.filter((u): u is string => typeof u === 'string')
          : undefined,
        enableLivePublicDiscovery: body.enableLivePublicDiscovery !== false,
      });
      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'company_profiles.discovered',
        resourceType: 'company_profile',
        resourceId: industry,
        details: { discovered: result.profiles.length, durable: storageDurability.durable },
      }).catch(() => {});
      return NextResponse.json(
        { ...result, storageDurability },
        { status: 201, headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
      );
    }

    if (action === 'watchlist') {
      const companyId = String(body.companyId || '').trim();
      if (!companyId) {
        return NextResponse.json({ error: 'companyId is required.' }, { status: 400 });
      }
      const updated = await updateCompanyWatchlistStatus(principal, companyId, {
        watchlistStatus: String(body.watchlistStatus || 'reconsideration_watchlist') as CompanyWatchlistStatusV4,
        reconsiderationTriggers: Array.isArray(body.reconsiderationTriggers)
          ? (body.reconsiderationTriggers as ReconsiderationTriggerV4[])
          : undefined,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      });
      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'company_profile.watchlist_updated',
        resourceType: 'company_profile',
        resourceId: companyId,
        details: { watchlistStatus: updated.watchlistStatus, durable: storageDurability.durable },
      }).catch(() => {});
      return NextResponse.json(
        { profile: updated, storageDurability },
        { headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
      );
    }

    if (action === 'compare') {
      const ids = Array.isArray(body.companyIds)
        ? body.companyIds.filter((x): x is string => typeof x === 'string')
        : [];
      const all = await listCompanyProfiles(principal);
      const selected = ids.length > 0 ? all.filter((p) => ids.includes(p.id)) : all.slice(0, 6);
      const rubric = createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email });
      const subjects = selected.map((p) => buildScoringSubjectFromProfile(p, p.sector));
      const report = evaluateCompanyUniverseV4({ subjects, rubric });
      const matrix = compareCompanyProfiles(selected, report);
      return NextResponse.json({ comparisonMatrix: matrix, scoringReport: report });
    }

    if (action === 'override') {
      const companyId = String(body.companyId || '').trim();
      const criterionKey = String(body.criterionKey || '') as RubricCriterionKey;
      const overriddenScore = body.overriddenScore as CriterionScoreValue;
      const profile = await getCompanyProfile(principal, companyId);
      if (!profile) {
        return NextResponse.json({ error: 'Company profile not found.' }, { status: 404 });
      }
      const fundDna = await getActiveFundDnaMandate(principal);
      const rubric = createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email });
      const subject = buildScoringSubjectFromProfile(profile, profile.sector);
      const result = applyTeamOverrideAndRecompute({
        subject,
        rubric,
        fundDna,
        criterionKey,
        overriddenScore,
        reviewerEmail: principal.email,
        reviewerRole: principal.role,
        rationale: String(body.rationale || 'Team judgment override'),
      });
      const saved = await upsertCompanyProfile(principal, {
        canonicalKey: profile.canonicalKey,
        companyName: profile.companyName,
        sector: profile.sector,
        latestScoreV4: result.updatedScore,
        historyEvent: {
          eventType: 'override_recorded',
          summary: `${principal.email} overrode ${criterionKey} -> ${overriddenScore}: ${result.override.rationale}`,
          watchlistStatus: profile.watchlistStatus,
        },
      });
      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'company_profile.override_recorded',
        resourceType: 'company_profile',
        resourceId: companyId,
        details: { criterionKey, overriddenScore, durable: storageDurability.durable },
      }).catch(() => {});
      return NextResponse.json(
        {
          profile: saved,
          override: result.override,
          updatedScore: result.updatedScore,
          storageDurability,
        },
        { headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
      );
    }

    const companyName = String(body.companyName || '').trim();
    if (!companyName) {
      return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
    }
    const profile = await upsertCompanyProfile(principal, {
      companyName,
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : undefined,
      githubRepo: typeof body.githubRepo === 'string' ? body.githubRepo : undefined,
      sector: String(body.sector || 'Venture'),
      subCategory: typeof body.subCategory === 'string' ? body.subCategory : undefined,
      geography: typeof body.geography === 'string' ? body.geography : 'India',
      stage: typeof body.stage === 'string' ? body.stage : 'Unknown',
      businessSummary: typeof body.businessSummary === 'string' ? body.businessSummary : undefined,
      founderSummary: typeof body.founderSummary === 'string' ? body.founderSummary : undefined,
      watchlistStatus: body.watchlistStatus as CompanyWatchlistStatusV4 | undefined,
    });
    const storageDurability = getStorageDurabilityMeta();
    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'company_profile.upserted',
      resourceType: 'company_profile',
      resourceId: profile.id,
      details: { companyName, watchlistStatus: profile.watchlistStatus, durable: storageDurability.durable },
    }).catch(() => {});
    return NextResponse.json(
      { profile, storageDurability },
      { status: 201, headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Company profiles operation failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/companies/profiles', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/companies/profiles', 'write', handlePOST);
