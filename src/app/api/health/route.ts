import { NextResponse } from 'next/server';
import { ENGINE_VERSION } from '@/lib/radar/engine';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'thesis-radar',
      version: ENGINE_VERSION,
      timestamp: new Date().toISOString(),
      capabilities: [
        '7-node-sourcing-loop',
        'live-github-rest-harvester',
        'ssrf-hardened-html-parser',
        'anti-thesis-hype-skeptic',
        'byok-multi-llm',
        'hmac-webhook-dispatcher',
      ],
    },
    { status: 200 }
  );
}
