import { NextRequest, NextResponse } from 'next/server';
import { isAuthSecretConfigured } from '@/lib/platform/auth';
import { listRegisteredStepHandlers } from '@/lib/platform/controlPlane';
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

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  ensureThesisHandlersRegistered();

  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const probeRequested = searchParams?.get('probe') === '1';
  const forceRetry = searchParams?.get('retry') === '1';
  const databaseProbe = probeRequested
    ? await verifyDatabaseRoundTrip({ forceRetry })
    : undefined;

  const databaseStatus = getDbStatusSummary();
  const storageDurability = getStorageDurabilityMeta();
  const providerMatrix = getProviderReadinessMatrix();
  const perfCacheStats = getPerfCacheStats();
  const gatewayUsage = getGatewayUsageSnapshot();

  const providerReadiness = {
    summary: providerMatrix.summary,
    providers: providerMatrix.providers.map((p) => ({
      key: p.key,
      name: p.name,
      category: p.category,
      status: p.status,
      essential: p.essential,
      officialApiAvailable: p.officialApiAvailable,
      configuredEnvVars: p.configuredEnvVars,
      missingEnvVars: p.missingEnvVars,
      honestNote: p.honestNote,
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
      storageMode: getStorageMode(),
      durableProduction: databaseStatus.durableProduction,
      authSecretConfigured: isAuthSecretConfigured(),
      openRouterConfigured: isOpenRouterConfigured(),
      geminiDirectConfigured: isGeminiDirectConfigured(),
      openRouterDefaultModel: VERIFIED_GOOGLE_MODELS.default,
      aiGatewayPolicy: 'openrouter_google_only' as const,
      directGoogleApiDisabled: !isGeminiDirectConfigured(),
      perfCacheStats,
      gatewayUsage,
      providerReadiness,
      registeredHandlers: listRegisteredStepHandlers(),
      sourceAdapters: getSourceAdaptersReadiness(),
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
