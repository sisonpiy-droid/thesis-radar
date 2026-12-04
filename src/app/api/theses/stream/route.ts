import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  type GenerateThesisInput,
  type ThesisProgressEvent,
} from '@/lib/radar/thesisGenerator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot generate theses.' },
      { status: 403 }
    );
  }

  let body: Partial<GenerateThesisInput>;
  try {
    body = (await req.json()) as Partial<GenerateThesisInput>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const industry = (body.industry ?? '').trim();
  if (!industry) {
    return NextResponse.json(
      { error: 'industry is required to generate a streaming autonomous investment thesis.' },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let terminalEmitted = false;
      const emit = (event: ThesisProgressEvent): void => {
        if (event.type === 'complete' || event.type === 'error') {
          terminalEmitted = true;
        }
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Stream may have been cancelled by client
        }
      };

      try {
        await generateAutonomousThesis(
          principal,
          {
            industry,
            subSector: body.subSector,
            geography: body.geography,
            businessModelArchetype: body.businessModelArchetype,
            currency: body.currency,
            researchMode: body.researchMode,
            fundParameters: body.fundParameters,
            fundDna: body.fundDna,
            rubric: body.rubric,
            targetUrls: body.targetUrls,
            rssFeedUrls: body.rssFeedUrls,
            seedCompaniesCsv: body.seedCompaniesCsv,
            seedCompaniesJson: body.seedCompaniesJson,
            userAssumptions: body.userAssumptions,
            explicitScenarioAssumptions: body.explicitScenarioAssumptions,
            enableLivePublicDiscovery: body.enableLivePublicDiscovery,
            primaryContextNotes: body.primaryContextNotes,
            disableLiveLlm: body.disableLiveLlm,
            seed: body.seed,
          },
          { onProgress: emit }
        );
      } catch (err) {
        if (!terminalEmitted) {
          emit({
            type: 'error',
            error: err instanceof Error ? err.message : 'Streaming thesis generation failed.',
            timestamp: new Date().toISOString(),
          });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Ignore double-close
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
