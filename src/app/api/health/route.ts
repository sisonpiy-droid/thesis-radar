import { NextRequest, NextResponse } from 'next/server';
import { isAuthSecretConfigured, resolvePrincipal } from '@/lib/platform/auth';
import { listRegisteredStepHandlers } from '@/lib/platform/controlPlane';
import { isAuthorizedSchedulerRequest } from '@/lib/platform/crypto';
import { getActiveSchemaVersion, getStorageDurabilityMeta, verifyDatabaseRoundTrip } from '@/lib/platform/db';
import { isGeminiDirectConfigured } from '@/lib/platform/geminiDirect';
import { getGatewayUsageSnapshot } from '@/lib/platform/modelGateway';
import { isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import { getPerfCacheStats } from '@/lib/platform/perfCache';
import { getProviderReadinessMatrix } from '@/lib/platform/providerConfig';
import { getDbStatusSummary, getStorageMode } from '@/lib/platform/store';
import { ENGINE_VERSION } from '@/lib/radar/engine';
import { getSourceAdaptersReadiness } from '@/lib/radar/sourceAdapters';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  ensureThesisHandlersRegistered();

  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const probeRequested = searchParams?.get('probe') === '1';
  const retryRequested = searchParams?.get('retry') === '1';

  const isCron = req ? isAuthorizedSchedulerRequest(req) : false;
  let isAdmin = isCron;
  if (!isAdmin && req) {
    const hasCookieHeader = Boolean(
      ('cookies' in req && typeof req.cookies?.get === 'function') ||
        req.headers?.get('cookie')
    );
    if (hasCookieHeader || retryRequested) {
      const principal = await resolvePrincipal(req);
      isAdmin = principal.authenticated && principal.role === 'admin';
    }
  }

  // Gate ?retry=1 (forceRetry) strictly to authenticated admin or valid CRON_SECRET bearer token
  const forceRetry = retryRequested && (isAdmin || isCron);

  const rawDatabaseProbe = probeRequested
    ? await verifyDatabaseRoundTrip({ forceRetry })
    : undefined;

  const rawDatabaseStatus = getDbStatusSummary();
  const rawStorageDurability = getStorageDurabilityMeta();
  const providerMatrix = getProviderReadinessMatrix();
  const perfCacheStats = getPerfCacheStats();
  const gatewayUsage = getGatewayUsageSnapshot();

  const sanitizedWarning = rawDatabaseStatus.durableProduction
    ? undefined
    : rawDatabaseStatus.engine === 'sqlite-local-dev'
      ? 'Using local normalized SQLite database for development/testing.'
      : 'PostgreSQL unavailable; running in non-durable ephemeral preview mode.';

  // Sanitize raw DB host and low-level error messages for unauthenticated / non-admin callers
  const databaseStatus = isAdmin
    ? rawDatabaseStatus
    : {
        engine: rawDatabaseStatus.engine,
        databaseConfigured: rawDatabaseStatus.databaseConfigured,
        durableProduction: rawDatabaseStatus.durableProduction,
        schemaVersion: rawDatabaseStatus.schemaVersion,
        writeIntegrityMode: rawDatabaseStatus.writeIntegrityMode,
        connectionHost: null,
        ...(sanitizedWarning ? { warning: sanitizedWarning } : {}),
      };

  const storageDurability = isAdmin
    ? rawStorageDurability
    : {
        durable: rawStorageDurability.durable,
        engine: rawStorageDurability.engine,
        writeIntegrityMode: rawStorageDurability.writeIntegrityMode,
        ...(rawStorageDurability.durable
          ? {}
          : sanitizedWarning
            ? { warning: sanitizedWarning }
            : {}),
      };

  const databaseProbe = rawDatabaseProbe
    ? isAdmin
      ? rawDatabaseProbe
      : {
          checkedAt: rawDatabaseProbe.checkedAt,
          ok: rawDatabaseProbe.ok,
          engine: rawDatabaseProbe.engine,
          latencyMs: rawDatabaseProbe.latencyMs,
          writeReadVerified: rawDatabaseProbe.writeReadVerified,
          errorCode: rawDatabaseProbe.ok ? null : 'DATABASE_UNAVAILABLE',
          error: rawDatabaseProbe.ok ? null : 'Database connectivity probe failed.',
        }
    : undefined;

  const providerReadiness = {
    summary: providerMatrix.summary,
    providers: providerMatrix.providers.map((p) => ({
      key: p.key,
      name: p.name,
      category: p.category,
      status: p.status,
      essential: p.essential,
      officialApiAvailable: p.officialApiAvailable,
      ...(isAdmin
        ? { configuredEnvVars: p.configuredEnvVars, missingEnvVars: p.missingEnvVars, honestNote: p.honestNote }
        : {}),
    })),
  };

  return NextResponse.json(
    {
      status: 'ok',
      service: 'thesis-radar',
      version: `3.0.0-${ENGINE_VERSION}`,
      schemaVersion: getActiveSchemaVersion(),
      databaseStatus,
      storageDurability,
      ...(databaseProbe ? { databaseProbe } : {}),
      ...(retryRequested ? { retryApplied: forceRetry } : {}),
      storageMode: getStorageMode(),
      durableProduction: databaseStatus.durableProduction,
      // Secret-presence flags, gateway counters and internals are admin/scheduler only.
      ...(isAdmin
        ? {
            authSecretConfigured: isAuthSecretConfigured(),
            openRouterConfigured: isOpenRouterConfigured(),
            geminiDirectConfigured: isGeminiDirectConfigured(),
            openRouterDefaultModel: VERIFIED_GOOGLE_MODELS.default,
            aiGatewayPolicy: 'openrouter_google_only' as const,
            directGoogleApiDisabled: !isGeminiDirectConfigured(),
            perfCacheStats,
            gatewayUsage,
            registeredHandlers: listRegisteredStepHandlers(),
            sourceAdapters: getSourceAdaptersReadiness(),
          }
        : {}),
      providerReadiness,
      timestamp: new Date().toISOString(),
      capabilities: [
        'autonomous-25-section-thesis-engine',
        'isolated-toys-reference-case-2026-12-02',
        'deterministic-financial-and-robustness-lab',
        'editable-7-criterion-rubric-studio',
        'point-in-time-historical-backtester',
        'real-binary-exports-pdf-docx-pptx-xlsx-csv',
        'meridian-ascension-handoff-1.0-thesis-transfer',
        'live-github-hn-wikipedia-web-harvester',
        'google-only-openrouter-gateway',
        'streaming-7-agent-research',
        'section-level-followup-qa-and-regeneration',
        'side-by-side-thesis-comparison-matrix',
        'mandate-alignment-v5-scoring',
        'devils-advocate-7-point-review',
        'sliding-window-rate-limiting-and-structured-logging',
        'multi-industry-living-flagship-evals',
      ],
    },
    { status: 200 }
  );
}

export const GET = withPolicy('GET /api/health', 'public', handleGET);
