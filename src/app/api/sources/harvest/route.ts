import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { computeEvidenceHash } from '@/lib/platform/evidence';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  hasRoleAtLeast,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import type { EntityNode, EvidenceRecord } from '@/lib/platform/types';
import {
  getSourceAdaptersReadiness,
  runMultiSourceHarvest,
  type SourceAdapterKey,
} from '@/lib/radar/sourceAdapters';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();

  const startupTwins = state.entities.filter(
    (e) => e.entityType === 'startup_twin' && canPrincipalAccessRecord(principal, e)
  );
  const orgDomain = state.domainData[principal.orgId] ?? {};
  const harvestLogs = Array.isArray(orgDomain.harvestLogs)
    ? orgDomain.harvestLogs.slice(0, 15)
    : [];
  const accessibleEvidenceCount = state.evidence.filter((e) =>
    canPrincipalAccessRecord(principal, e)
  ).length;

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    sourcesHealth: getSourceAdaptersReadiness(),
    startupTwins,
    harvestLogs,
    accessibleEvidenceCount,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot trigger source harvests.' },
      { status: 403 }
    );
  }

  let body: {
    query?: string;
    sources?: SourceAdapterKey[];
    websiteUrls?: string[];
    structuredCsv?: string;
    structuredJson?: Array<Record<string, unknown>>;
    limitPerSource?: number;
    bypassCache?: boolean;
    skipDnsCheck?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const allowedSources: SourceAdapterKey[] = [
    'github_search',
    'hn_algolia',
    'website_metadata',
    'structured_intake',
  ];
  const requestedSources = Array.isArray(body.sources)
    ? body.sources.filter((s): s is SourceAdapterKey => allowedSources.includes(s))
    : (['github_search', 'hn_algolia'] as SourceAdapterKey[]);

  const report = await runMultiSourceHarvest({
    query: body.query || 'ai agent developer tools',
    sources: requestedSources,
    websiteUrls: Array.isArray(body.websiteUrls) ? body.websiteUrls : undefined,
    structuredCsv: typeof body.structuredCsv === 'string' ? body.structuredCsv : undefined,
    structuredJson: Array.isArray(body.structuredJson) ? body.structuredJson : undefined,
    limitPerSource:
      typeof body.limitPerSource === 'number'
        ? Math.max(1, Math.min(10, body.limitPerSource))
        : 4,
    bypassCache: Boolean(body.bypassCache),
    skipDnsCheck: Boolean(body.skipDnsCheck),
  });

  // Persist canonical entities into Startup Digital Twins (longitudinal snapshots) & traceable EvidenceRecords
  const persistence = await mutatePlatformState((state) => {
    const now = new Date().toISOString();
    const persistedEntities: EntityNode[] = [];
    let deduplicatedCount = 0;
    let evidenceCreatedCount = 0;

    for (const ent of report.canonicalEntities) {
      let existing = state.entities.find(
        (node) =>
          node.orgId === principal.orgId &&
          (node.canonicalKey === ent.canonicalKey ||
            node.aliases.some((a) => ent.aliases.includes(a)))
      );

      const snapshotSummary = `Harvest ${report.harvestId} via ${ent.mergedSources.join(' + ')}: ${ent.signals.length} signal(s) observed.${
        typeof ent.observedMetrics.githubStars === 'number'
          ? ` GitHub ${ent.observedMetrics.githubStars} stars.`
          : ''
      }${
        typeof ent.observedMetrics.hnPoints === 'number'
          ? ` HN ${ent.observedMetrics.hnPoints} pts.`
          : ''
      }`;

      const snapshotAttrs: Record<string, unknown> = {
        sector: ent.primarySector,
        stage: ent.stage,
        geography: ent.geography,
        websiteUrl: ent.websiteUrl,
        githubRepo: ent.githubRepo,
        mergedSources: ent.mergedSources,
        observedMetrics: ent.observedMetrics,
        knownUnknowns: ent.knownUnknowns,
        pitchSummary: ent.pitchSummary,
        founderSummary: ent.founderSummary,
      };

      if (existing) {
        deduplicatedCount += 1;
        for (const alias of [ent.companyName, ...ent.aliases]) {
          if (alias && alias !== existing.name && !existing.aliases.includes(alias)) {
            existing.aliases.push(alias);
          }
        }
        existing.attributes = { ...existing.attributes, ...snapshotAttrs };
        existing.snapshots.push({
          timestamp: now,
          sourceRef: `harvest:${report.harvestId}`,
          summary: snapshotSummary,
          attributes: snapshotAttrs,
        });
        if (existing.snapshots.length > 40) {
          existing.snapshots = existing.snapshots.slice(-40);
        }
        existing.updatedAt = now;
      } else {
        existing = {
          id: `ent_${crypto.randomBytes(5).toString('hex')}`,
          orgId: principal.orgId,
          canonicalKey: ent.canonicalKey,
          entityType: 'startup_twin',
          name: ent.companyName,
          aliases: Array.from(new Set(ent.aliases)),
          attributes: snapshotAttrs,
          snapshots: [
            {
              timestamp: now,
              sourceRef: `harvest:${report.harvestId}`,
              summary: snapshotSummary,
              attributes: snapshotAttrs,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        state.entities.unshift(existing);
      }

      persistedEntities.push(existing);

      // Write traceable EvidenceRecords per observed signal (strictly never fabricating revenue/customers)
      for (const sig of ent.signals) {
        const contentHash = computeEvidenceHash({
          sourceUrl: sig.sourceUrl,
          documentRef: sig.sourceDocumentRef,
          excerpt: sig.excerpt,
        });
        const alreadyRecorded = state.evidence.some(
          (ev) => ev.orgId === principal.orgId && ev.contentHash === contentHash
        );
        if (alreadyRecorded) continue;

        const sourceType: EvidenceRecord['sourceType'] =
          sig.sourceAdapter === 'github_search'
            ? 'github_api'
            : sig.sourceAdapter === 'hn_algolia'
              ? 'hn_api'
              : sig.sourceAdapter === 'website_metadata'
                ? 'live_web'
                : 'uploaded_document';

        const evRecord: EvidenceRecord = {
          id: `EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          orgId: principal.orgId,
          entityId: existing.id,
          claim: `${ent.companyName}: ${sig.pitchSummary.slice(0, 180)}`,
          classification: sig.evidenceClassification,
          sourceUrl: sig.sourceUrl,
          documentRef: sig.sourceDocumentRef,
          excerpt: sig.excerpt,
          sourceType,
          sourceReliability: sig.sourceReliability,
          extractionMethod: `source-adapter:${sig.sourceAdapter}`,
          evidenceVersion: 1,
          publishedAt: sig.observedAt,
          retrievedAt: now,
          citedEvidenceIds: [],
          contradictsEvidenceIds: [],
          contentHash,
        };
        state.evidence.unshift(evRecord);
        evidenceCreatedCount += 1;
      }

      // Explicitly log epistemic unknowns as an 'unknown' evidence record if absent
      if (ent.knownUnknowns.length > 0) {
        const unkExcerpt = ent.knownUnknowns.slice(0, 3).join('; ');
        const unkHash = computeEvidenceHash({
          documentRef: `Uncertainty Ledger (${ent.canonicalKey})`,
          excerpt: unkExcerpt,
        });
        if (!state.evidence.some((ev) => ev.orgId === principal.orgId && ev.contentHash === unkHash)) {
          state.evidence.unshift({
            id: `EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            orgId: principal.orgId,
            entityId: existing.id,
            claim: `${ent.companyName} commercial metrics & unverified diligence slots remain unknown.`,
            classification: 'unknown',
            documentRef: `Uncertainty Ledger (${ent.canonicalKey})`,
            excerpt: unkExcerpt,
            sourceType: 'internal_eval',
            sourceReliability: 90,
            extractionMethod: 'epistemic-gap-tracker',
            evidenceVersion: 1,
            retrievedAt: now,
            citedEvidenceIds: [],
            contradictsEvidenceIds: [],
            contentHash: unkHash,
          });
          evidenceCreatedCount += 1;
        }
      }
    }

    if (!state.domainData[principal.orgId]) {
      state.domainData[principal.orgId] = {};
    }
    const existingLogs = Array.isArray(state.domainData[principal.orgId].harvestLogs)
      ? (state.domainData[principal.orgId].harvestLogs as Array<Record<string, unknown>>)
      : [];
    existingLogs.unshift({
      harvestId: report.harvestId,
      executedAt: report.executedAt,
      query: report.query,
      rawItemsFound: report.rawItemsFound,
      canonicalEntitiesCount: report.canonicalEntities.length,
      evidenceCreatedCount,
      sourcesHealth: report.sourcesHealth,
    });
    state.domainData[principal.orgId].harvestLogs = existingLogs.slice(0, 25);

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'sources.harvest_executed',
      resourceType: 'harvest',
      resourceId: report.harvestId,
      details: {
        query: report.query,
        sources: requestedSources,
        rawItemsFound: report.rawItemsFound,
        canonicalEntitiesCount: report.canonicalEntities.length,
        evidenceCreatedCount,
      },
    });

    return { persistedEntities, deduplicatedCount, evidenceCreatedCount };
  });

  return NextResponse.json({
    report,
    persistedEntities: persistence.persistedEntities,
    deduplicatedEntitiesCount: persistence.deduplicatedCount,
    evidenceCreatedCount: persistence.evidenceCreatedCount,
  });
}

export const GET = withPolicy('GET /api/sources/harvest', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/sources/harvest', 'ai', handlePOST);
