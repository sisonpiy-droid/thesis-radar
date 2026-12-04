import { NextResponse } from 'next/server';
import { isAuthSecretConfigured } from '@/lib/platform/auth';
import { listRegisteredStepHandlers } from '@/lib/platform/controlPlane';
import { getActiveSchemaVersion } from '@/lib/platform/db';
import { isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import { getDbStatusSummary, getStorageMode } from '@/lib/platform/store';
import { ENGINE_VERSION } from '@/lib/radar/engine';
import { getSourceAdaptersReadiness } from '@/lib/radar/sourceAdapters';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';

export const runtime = 'nodejs';

export async function GET() {
  ensureThesisHandlersRegistered();
  return NextResponse.json(
    {
      status: 'ok',
      service: 'thesis-radar',
      version: `3.0.0-${ENGINE_VERSION}`,
      schemaVersion: getActiveSchemaVersion(),
      databaseStatus: getDbStatusSummary(),
      storageMode: getStorageMode(),
      authSecretConfigured: isAuthSecretConfigured(),
      openRouterConfigured: isOpenRouterConfigured(),
      openRouterDefaultModel: VERIFIED_GOOGLE_MODELS.default,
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
      ],
    },
    { status: 200 }
  );
}
