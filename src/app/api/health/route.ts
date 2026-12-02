import { NextResponse } from 'next/server';
import { isAuthSecretConfigured } from '@/lib/platform/auth';
import { getStorageMode } from '@/lib/platform/store';
import { ENGINE_VERSION } from '@/lib/radar/engine';
import { getSourceAdaptersReadiness } from '@/lib/radar/sourceAdapters';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'thesis-radar',
      version: ENGINE_VERSION,
      schemaVersion: '0001_ascension_core',
      storageMode: getStorageMode(),
      authSecretConfigured: isAuthSecretConfigured(),
      sourceAdapters: getSourceAdaptersReadiness(),
      timestamp: new Date().toISOString(),
      capabilities: [
        '7-node-sourcing-loop',
        'live-github-rest-harvester',
        'hn-algolia-show-hn-adapter',
        'ssrf-hardened-html-parser',
        'anti-thesis-hype-skeptic',
        'thesis-compiler-and-critique-agent',
        'sparse-data-stealth-scoring',
        'portfolio-overlap-conflict-synergy',
        'meridian-ascension-handoff-1.0',
        'byok-multi-llm',
        'hmac-webhook-dispatcher',
      ],
    },
    { status: 200 }
  );
}
