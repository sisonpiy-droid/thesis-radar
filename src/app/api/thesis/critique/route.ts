import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { APP_PLATFORM_CONFIG } from '@/lib/platform/appConfig';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  appendAuditLog,
  hasRoleAtLeast,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import { DEFAULT_MANDATE } from '@/lib/radar/presets';
import {
  buildSeedThesisVersionFromMandate,
  compileNaturalLanguageThesis,
  critiqueThesis,
  diffThesisVersions,
  type CompiledThesisRuleset,
  type ThesisVersionRecord,
} from '@/lib/radar/thesisStudio';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

function readOrgThesisVersions(
  domainData: Record<string, Record<string, unknown>>,
  orgId: string
): ThesisVersionRecord[] {
  const orgDomain = domainData[orgId] ?? {};
  const raw = orgDomain.thesisVersions;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw as ThesisVersionRecord[];
  }
  if (orgId === APP_PLATFORM_CONFIG.defaultOrgId) {
    return [buildSeedThesisVersionFromMandate(DEFAULT_MANDATE, 'copperline-seed')];
  }
  return [];
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const thesisKeyFilter = req.nextUrl.searchParams.get('thesisKey') || undefined;

  let versions = readOrgThesisVersions(state.domainData, principal.orgId);
  if (thesisKeyFilter) {
    versions = versions.filter((v) => v.thesisKey === thesisKeyFilter);
  }
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  const activeVersion = sorted.find((v) => v.status === 'active') ?? sorted[0] ?? null;

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    versions: sorted,
    activeVersion,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);

  let body: {
    title?: string;
    thesisKey?: string;
    naturalLanguageThesis?: string;
    ruleOverrides?: Partial<CompiledThesisRuleset>;
    confirmSave?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const naturalLanguageThesis = (body.naturalLanguageThesis ?? '').trim();
  if (naturalLanguageThesis.length < 6) {
    return NextResponse.json(
      { error: 'naturalLanguageThesis must be at least 6 characters.' },
      { status: 400 }
    );
  }

  const title = (body.title ?? '').trim() || 'Fund Investment Thesis';
  const thesisKey = (body.thesisKey ?? 'primary-fund-thesis')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-') || 'primary-fund-thesis';

  const compiledRules = compileNaturalLanguageThesis({
    title,
    naturalLanguageThesis,
    existingOverrides: body.ruleOverrides,
  });

  const critique = critiqueThesis({
    title,
    naturalLanguageThesis,
    compiledRules,
  });

  // Preview / critique mode — NEVER silently mutates mandates!
  if (body.confirmSave !== true) {
    const state = await loadPlatformState();
    const existing = readOrgThesisVersions(state.domainData, principal.orgId).filter(
      (v) => v.thesisKey === thesisKey
    );
    const latest = existing.sort((a, b) => b.version - a.version)[0];
    const nextVersionNumber = latest ? latest.version + 1 : 1;
    const diffPreview = diffThesisVersions(latest, compiledRules, title, nextVersionNumber);

    return NextResponse.json({
      preview: true,
      saved: false,
      thesisKey,
      nextVersion: nextVersionNumber,
      title,
      naturalLanguageThesis,
      compiledRules,
      critique,
      diffPreview,
    });
  }

  // Explicit user confirmation required to persist a new thesis version
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot save thesis versions.' },
      { status: 403 }
    );
  }

  const savedResult = await mutatePlatformState((state) => {
    if (!state.domainData[principal.orgId]) {
      state.domainData[principal.orgId] = {};
    }
    const currentAll = readOrgThesisVersions(state.domainData, principal.orgId);
    const sameKey = currentAll.filter((v) => v.thesisKey === thesisKey);
    const latest = [...sameKey].sort((a, b) => b.version - a.version)[0];
    const nextVersionNumber = latest ? latest.version + 1 : 1;
    const diff = diffThesisVersions(latest, compiledRules, title, nextVersionNumber);
    const now = new Date().toISOString();

    const updatedAll: ThesisVersionRecord[] = currentAll.map((v) =>
      v.thesisKey === thesisKey && v.status === 'active'
        ? { ...v, status: 'archived' as const }
        : v
    );

    const record: ThesisVersionRecord = {
      id: `thv_${crypto.randomBytes(5).toString('hex')}`,
      thesisKey,
      version: nextVersionNumber,
      title,
      naturalLanguageThesis,
      compiledRules,
      critique,
      diffFromPrevious: diff,
      createdBy: principal.email,
      createdAt: now,
      confirmedByUser: true,
      status: 'active',
    };

    updatedAll.unshift(record);
    state.domainData[principal.orgId].thesisVersions = updatedAll;

    // Record immutable procedural memory entry for the confirmed thesis version
    state.memories.unshift({
      id: `mem_thv_${crypto.randomBytes(4).toString('hex')}`,
      orgId: principal.orgId,
      layer: 'procedural',
      title: `Confirmed Thesis v${record.version}: ${record.title}`,
      content: `${diff.summary} Critique health=${critique.healthScore}/100 (${critique.verdict}), ${critique.issues.length} issue(s) noted.`,
      tags: ['thesis-version', thesisKey, `v${record.version}`, critique.verdict],
      sourceRef: `thesis:${record.id}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'thesis.version_confirmed',
      resourceType: 'thesis_version',
      resourceId: record.id,
      details: {
        thesisKey,
        version: record.version,
        healthScore: critique.healthScore,
        verdict: critique.verdict,
        issuesCount: critique.issues.length,
      },
    });

    return {
      version: record,
      versions: updatedAll.sort((a, b) => b.version - a.version),
    };
  });

  return NextResponse.json(
    {
      preview: false,
      saved: true,
      version: savedResult.version,
      versions: savedResult.versions,
    },
    { status: 201 }
  );
}

export const GET = withPolicy('GET /api/thesis/critique', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/thesis/critique', 'write', handlePOST);
