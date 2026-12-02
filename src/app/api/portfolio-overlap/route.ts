import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { APP_PLATFORM_CONFIG } from '@/lib/platform/appConfig';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  hasRoleAtLeast,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import { DEFAULT_MANDATE, STARTER_CANDIDATES } from '@/lib/radar/presets';
import {
  DEFAULT_WEIGHT_PROFILES,
  buildDefaultSeedPortfolio,
  buildMarketMapAndContrarianLane,
  createManualScoreOverrideRecord,
  evaluateOpportunity,
  evaluatePortfolioOverlap,
  normalizeWeights,
  runWeightSensitivityAnalysis,
  type ManualScoreOverride,
  type OpportunityCandidateInput,
  type OpportunityWeights,
  type PortfolioCompanyRecord,
} from '@/lib/radar/opportunityEngine';
import { canonicalizeStartupIdentity } from '@/lib/radar/sourceAdapters';
import type { SourcingMandate, SourcingStage } from '@/lib/radar/types';

export const runtime = 'nodejs';

const DEFAULT_STEALTH_BENCHMARK_CANDIDATE: OpportunityCandidateInput = {
  id: 'ent_stealth_bio_sparse',
  companyName: 'Helion Protein Compiler (Stealth)',
  sector: 'Deep Tech / Computational Bio',
  stage: 'Pre-Seed',
  geography: 'US & India',
  foundedYear: 2026,
  founderSummary:
    'Ex-DeepMind Staff Research Scientist + Stanford PhD Principal Systems Architect (published in Nature).',
  priorCompanies: ['DeepMind', 'Stanford'],
  pitchDescription:
    'Unannounced stealth deterministic protein compiler and workflow verification runtime for regulated bio-pharma enterprise agents; incorporated Delaware C-Corp.',
  isStealth: true,
  sourceChannel: 'stealth-departure',
  knownUnknowns: [
    'Public product website and pricing page are not yet indexed.',
    'Design-partner pilot count and commercial ARR are currently unobserved (pre-launch stealth).',
  ],
};

function readOrgPortfolio(
  domainData: Record<string, Record<string, unknown>>,
  orgId: string
): PortfolioCompanyRecord[] {
  const orgDomain = domainData[orgId] ?? {};
  const raw = orgDomain.portfolioCompanies;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw as PortfolioCompanyRecord[];
  }
  if (orgId === APP_PLATFORM_CONFIG.defaultOrgId) {
    return buildDefaultSeedPortfolio(orgId, 'copperline-seed');
  }
  return [];
}

function readOrgOverrides(
  domainData: Record<string, Record<string, unknown>>,
  orgId: string
): ManualScoreOverride[] {
  const orgDomain = domainData[orgId] ?? {};
  return Array.isArray(orgDomain.scoreOverrides)
    ? (orgDomain.scoreOverrides as ManualScoreOverride[])
    : [];
}

function parsePortfolioCsv(
  csvText: string,
  orgId: string,
  actorEmail: string
): PortfolioCompanyRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const now = new Date().toISOString();
  const results: PortfolioCompanyRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const pick = (keys: string[]) => {
      for (const k of keys) {
        const idx = headers.indexOf(k);
        if (idx >= 0 && cells[idx]) return cells[idx];
      }
      return '';
    };
    const companyName = pick(['companyname', 'company', 'name', 'startup']);
    if (!companyName) continue;
    const sector = pick(['sector', 'category', 'vertical']) || 'Enterprise Software';
    const subSector = pick(['subsector', 'subvertical']) || undefined;
    const geography = pick(['geography', 'geo', 'location']) || 'US & India';
    const stageRaw = pick(['stage', 'round']);
    const stage: SourcingStage =
      stageRaw === 'Pre-Seed' || stageRaw === 'Seed' || stageRaw === 'Series A' || stageRaw === 'Series B'
        ? stageRaw
        : 'Seed';
    const description = pick(['description', 'summary', 'thesis']) || `${companyName} portfolio company in ${sector}.`;
    const kwRaw = pick(['keywords', 'tags']);
    const keywords = kwRaw
      ? kwRaw.split(/[;|]/).map((s) => s.trim().toLowerCase()).filter(Boolean)
      : sector.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    const restrictedRoomId = pick(['restrictedroomid', 'room']) || undefined;

    results.push({
      id: `port_${crypto.randomBytes(4).toString('hex')}`,
      orgId,
      companyName,
      canonicalKey: canonicalizeStartupIdentity({ companyName }),
      sector,
      subSector,
      geography,
      stage,
      description,
      keywords,
      restrictedRoomId,
      importedAt: now,
      importedBy: actorEmail,
    });
  }
  return results;
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();

  const allPortfolio = readOrgPortfolio(state.domainData, principal.orgId);
  const permittedPortfolio = allPortfolio.filter((p) =>
    canPrincipalAccessRecord(principal, {
      orgId: p.orgId ?? principal.orgId,
      restrictedRoomId: p.restrictedRoomId,
    })
  );
  const restrictedHiddenCount = allPortfolio.length - permittedPortfolio.length;
  const overrides = readOrgOverrides(state.domainData, principal.orgId);

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    portfolioCompanies: permittedPortfolio,
    restrictedHiddenCount,
    scoreOverrides: overrides,
    weightPresets: DEFAULT_WEIGHT_PROFILES,
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);

  let body: {
    action?: 'import_portfolio' | 'analyze' | 'override_score' | 'clear_override';
    portfolioCsv?: string;
    portfolioCompanies?: Array<Partial<PortfolioCompanyRecord>>;
    mandate?: SourcingMandate;
    candidates?: OpportunityCandidateInput[];
    weights?: Partial<OpportunityWeights>;
    startupId?: string;
    companyName?: string;
    previousQualityScore?: number;
    overriddenQualityScore?: number;
    reason?: string;
    overrideId?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const action = body.action ?? 'analyze';

  // ---- 1. Import Fund Portfolio Companies ----
  if (action === 'import_portfolio') {
    if (!hasRoleAtLeast(principal.role, 'analyst')) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Viewer role cannot import portfolio holdings.' },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const incoming: PortfolioCompanyRecord[] = [];
    if (typeof body.portfolioCsv === 'string' && body.portfolioCsv.trim()) {
      incoming.push(...parsePortfolioCsv(body.portfolioCsv, principal.orgId, principal.email));
    }
    if (Array.isArray(body.portfolioCompanies)) {
      for (const raw of body.portfolioCompanies) {
        const companyName = String(raw.companyName ?? '').trim();
        if (!companyName) continue;
        const sector = String(raw.sector ?? 'Enterprise Software').trim();
        const stageRaw = String(raw.stage ?? 'Seed');
        const stage: SourcingStage =
          stageRaw === 'Pre-Seed' || stageRaw === 'Seed' || stageRaw === 'Series A' || stageRaw === 'Series B'
            ? stageRaw
            : 'Seed';
        incoming.push({
          id: raw.id || `port_${crypto.randomBytes(4).toString('hex')}`,
          orgId: principal.orgId,
          companyName,
          canonicalKey: canonicalizeStartupIdentity({ companyName }),
          sector,
          subSector: raw.subSector?.trim() || undefined,
          geography: String(raw.geography ?? 'US & India').trim(),
          stage,
          description:
            String(raw.description ?? `${companyName} portfolio holding in ${sector}.`).trim(),
          keywords: Array.isArray(raw.keywords)
            ? raw.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean)
            : sector.toLowerCase().split(/\s+/).filter((t) => t.length >= 3),
          restrictedRoomId: raw.restrictedRoomId?.trim() || undefined,
          importedAt: now,
          importedBy: principal.email,
        });
      }
    }

    if (incoming.length === 0) {
      return NextResponse.json(
        { error: 'Provide at least one portfolio company via portfolioCompanies JSON or portfolioCsv.' },
        { status: 400 }
      );
    }

    const saved = await mutatePlatformState((state) => {
      if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
      const existing = readOrgPortfolio(state.domainData, principal.orgId);
      const byKey = new Map(existing.map((p) => [p.canonicalKey, p]));
      let addedCount = 0;
      for (const item of incoming) {
        if (!byKey.has(item.canonicalKey)) addedCount += 1;
        byKey.set(item.canonicalKey, item);
      }
      const merged = Array.from(byKey.values());
      state.domainData[principal.orgId].portfolioCompanies = merged;

      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'portfolio.imported',
        resourceType: 'portfolio',
        details: { importedCount: incoming.length, addedCount, totalPortfolio: merged.length },
      });

      const permitted = merged.filter((p) =>
        canPrincipalAccessRecord(principal, {
          orgId: p.orgId ?? principal.orgId,
          restrictedRoomId: p.restrictedRoomId,
        })
      );
      return {
        importedCount: incoming.length,
        addedCount,
        portfolioCompanies: permitted,
        restrictedHiddenCount: merged.length - permitted.length,
      };
    });

    return NextResponse.json(saved, { status: 201 });
  }

  // ---- 2. Audited Manual Score Override (Partner/Admin Only + Mandatory Reason) ----
  if (action === 'override_score') {
    if (!hasRoleAtLeast(principal.role, 'partner')) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Only Partner or Admin roles may record manual conviction score overrides.' },
        { status: 403 }
      );
    }
    if (!body.startupId || !body.companyName) {
      return NextResponse.json(
        { error: 'startupId and companyName are required for a manual score override.' },
        { status: 400 }
      );
    }

    try {
      const override = createManualScoreOverrideRecord({
        startupId: body.startupId,
        companyName: body.companyName,
        previousQualityScore: Number(body.previousQualityScore ?? 50),
        overriddenQualityScore: Number(body.overriddenQualityScore),
        reason: body.reason ?? '',
        actorEmail: principal.email,
        actorRole: principal.role,
      });

      const allOverrides = await mutatePlatformState((state) => {
        if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
        const prev = readOrgOverrides(state.domainData, principal.orgId).map((o) =>
          o.startupId === override.startupId ? { ...o, active: false } : o
        );
        prev.unshift(override);
        state.domainData[principal.orgId].scoreOverrides = prev;

        state.memories.unshift({
          id: `mem_ovr_${crypto.randomBytes(4).toString('hex')}`,
          orgId: principal.orgId,
          layer: 'episodic',
          title: `Partner Score Override: ${override.companyName} (${override.previousQualityScore} → ${override.overriddenQualityScore})`,
          content: `Partner ${override.actorEmail} (${override.actorRole}) overrode opportunity quality score with documented reasoning: ${override.reason}`,
          tags: ['score-override', 'partner-judgment', override.startupId],
          sourceRef: `override:${override.id}`,
          immutableOriginal: true,
          createdBy: principal.userId,
          createdAt: override.createdAt,
        });

        appendAuditLog(state, {
          orgId: principal.orgId,
          actorId: principal.userId,
          actorRole: principal.role,
          action: 'scoring.manual_override',
          resourceType: 'score_override',
          resourceId: override.id,
          details: {
            startupId: override.startupId,
            companyName: override.companyName,
            previousQualityScore: override.previousQualityScore,
            overriddenQualityScore: override.overriddenQualityScore,
            reason: override.reason,
          },
        });

        return prev;
      });

      return NextResponse.json({ override, scoreOverrides: allOverrides }, { status: 201 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Manual score override validation failed.' },
        { status: 400 }
      );
    }
  }

  // ---- 3. Clear Override ----
  if (action === 'clear_override') {
    if (!hasRoleAtLeast(principal.role, 'partner')) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Only Partner or Admin roles may clear score overrides.' },
        { status: 403 }
      );
    }
    const updated = await mutatePlatformState((state) => {
      if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
      const list = readOrgOverrides(state.domainData, principal.orgId).map((o) =>
        o.id === body.overrideId || (body.startupId && o.startupId === body.startupId)
          ? { ...o, active: false }
          : o
      );
      state.domainData[principal.orgId].scoreOverrides = list;
      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'scoring.manual_override_cleared',
        resourceType: 'score_override',
        resourceId: body.overrideId || body.startupId,
        details: {},
      });
      return list;
    });
    return NextResponse.json({ ok: true, scoreOverrides: updated });
  }

  // ---- 4. Full Multidimensional Opportunity Scoring + Sensitivity + Market Map + Portfolio Overlap ----
  const state = await loadPlatformState();
  const mandate = body.mandate ?? DEFAULT_MANDATE;
  const baseCandidates: OpportunityCandidateInput[] =
    Array.isArray(body.candidates) && body.candidates.length > 0
      ? body.candidates
      : STARTER_CANDIDATES;
  const hasStealthBenchmark = baseCandidates.some(
    (c) =>
      c.id === DEFAULT_STEALTH_BENCHMARK_CANDIDATE.id ||
      Boolean(c.isStealth) ||
      c.companyName.toLowerCase().includes('helion protein compiler')
  );
  const candidates: OpportunityCandidateInput[] = hasStealthBenchmark
    ? baseCandidates
    : [...baseCandidates, DEFAULT_STEALTH_BENCHMARK_CANDIDATE];

  const normalizedWeights = normalizeWeights(body.weights ?? DEFAULT_WEIGHT_PROFILES[0].weights);
  const allPortfolio = readOrgPortfolio(state.domainData, principal.orgId);
  const overrides = readOrgOverrides(state.domainData, principal.orgId);
  const accessibleEvidence = state.evidence.filter((e) => canPrincipalAccessRecord(principal, e));

  const evaluated = candidates.map((cand) => {
    const activeOverride = overrides.find((o) => o.active && o.startupId === cand.id);
    const matchingEvidence = accessibleEvidence.filter(
      (ev) =>
        ev.claim.toLowerCase().includes(cand.companyName.toLowerCase()) ||
        (cand.id && ev.entityId === cand.id)
    );
    const ev = evaluateOpportunity(
      {
        ...cand,
        evidenceRecords: cand.evidenceRecords ?? matchingEvidence,
      },
      mandate,
      {
        weights: normalizedWeights,
        override: activeOverride,
      }
    );
    const overlap = evaluatePortfolioOverlap(cand, allPortfolio, principal);
    return {
      ...ev,
      portfolioOverlap: overlap,
    };
  });

  evaluated.sort((a, b) => b.opportunityQuality - a.opportunityQuality);

  const sensitivity = runWeightSensitivityAnalysis(candidates, mandate, normalizedWeights);
  const marketMap = buildMarketMapAndContrarianLane(evaluated);

  const permittedPortfolio = allPortfolio.filter((p) =>
    canPrincipalAccessRecord(principal, {
      orgId: p.orgId ?? principal.orgId,
      restrictedRoomId: p.restrictedRoomId,
    })
  );

  return NextResponse.json({
    orgId: principal.orgId,
    weights: normalizedWeights,
    evaluatedOpportunities: evaluated,
    sensitivity,
    marketMap,
    portfolioCompanies: permittedPortfolio,
    restrictedHiddenCount: allPortfolio.length - permittedPortfolio.length,
    scoreOverrides: overrides,
  });
}
