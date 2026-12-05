import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  type GenerateThesisInput,
  type ThesisProgressEvent,
} from '@/lib/radar/thesisGenerator';
import type { PipelineTelemetryV5 } from '@/lib/radar/v4Types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const HEARTBEAT_INTERVAL_MS = 15_000;

type StreamWireEvent =
  | ThesisProgressEvent
  | {
      type: 'step_completed';
      runId: string;
      stepIndex: number;
      stepId: string;
      label: string;
      summary: string;
      status: 'completed' | 'failed' | 'blocked' | 'skipped';
      durationMs: number;
      elapsedMs: number;
      metrics: Record<string, string | number | boolean | null>;
      timestamp: string;
    }
  | {
      type: 'complete';
      thesis: Extract<ThesisProgressEvent, { type: 'complete' }>['thesis'];
      runId: string;
      runState: string;
      v5Telemetry: PipelineTelemetryV5;
      timestamp: string;
    }
  | {
      type: 'heartbeat';
      runId?: string;
      lastStepIndex: number;
      lastStepId?: string;
      lastStepLabel?: string;
      elapsedMs: number;
      timestamp: string;
    }
  | {
      type: 'error';
      error: string;
      code: string;
      recoverable: true;
      runId?: string;
      lastStepIndex: number;
      lastStepId?: string;
      lastStepLabel?: string;
      elapsedMs: number;
      timestamp: string;
    };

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
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'Request body must be a valid JSON object.' },
        { status: 400 }
      );
    }
    body = parsed as Partial<GenerateThesisInput>;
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

  const resolvedFundDna = body.fundDnaMandate ?? body.fundDna;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const runStartedAtMs = Date.now();
      let lastActivityMs = runStartedAtMs;
      let terminalEmitted = false;
      let streamClosed = false;

      let activeRunId: string | undefined;
      let lastStepIndex = -1;
      let lastStepId: string | undefined;
      let lastStepLabel: string | undefined;

      const stepStartedAtMs = new Map<string, number>();
      const stepDurationsMs: Record<string, number> = {};

      const enqueueLine = (payload: StreamWireEvent): void => {
        if (streamClosed) return;
        lastActivityMs = Date.now();
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          streamClosed = true;
        }
      };

      const onAbort = () => {
        streamClosed = true;
      };
      req.signal?.addEventListener('abort', onAbort, { once: true });

      const heartbeatTimer = setInterval(() => {
        if (streamClosed || terminalEmitted) return;
        const now = Date.now();
        if (now - lastActivityMs < HEARTBEAT_INTERVAL_MS) return;
        enqueueLine({
          type: 'heartbeat',
          runId: activeRunId,
          lastStepIndex,
          lastStepId,
          lastStepLabel,
          elapsedMs: Math.max(0, now - runStartedAtMs),
          timestamp: new Date(now).toISOString(),
        });
      }, HEARTBEAT_INTERVAL_MS);
      if (typeof heartbeatTimer.unref === 'function') {
        heartbeatTimer.unref();
      }

      const emit = (event: ThesisProgressEvent): void => {
        const now = Date.now();
        if ('runId' in event && event.runId) {
          activeRunId = event.runId;
        }

        if (event.type === 'step_started') {
          stepStartedAtMs.set(event.stepId, now);
          lastStepIndex = event.stepIndex;
          lastStepId = event.stepId;
          lastStepLabel = event.label;
          enqueueLine(event);
          return;
        }

        if (event.type === 'step_completed') {
          const startedAt = stepStartedAtMs.get(event.stepId) ?? runStartedAtMs;
          const computedDurationMs =
            typeof event.durationMs === 'number' &&
            Number.isFinite(event.durationMs) &&
            event.durationMs >= 0
              ? Math.round(event.durationMs)
              : Math.max(0, now - startedAt);
          stepDurationsMs[event.stepId] = computedDurationMs;
          lastStepIndex = event.stepIndex;
          lastStepId = event.stepId;
          lastStepLabel = event.label;
          enqueueLine({
            ...event,
            durationMs: computedDurationMs,
            elapsedMs: Math.max(0, now - runStartedAtMs),
          });
          return;
        }

        if (event.type === 'complete') {
          terminalEmitted = true;
          const totalElapsedMs = Math.max(0, now - runStartedAtMs);
          const v5Telemetry: PipelineTelemetryV5 = event.thesis.v5Telemetry
            ? {
                ...event.thesis.v5Telemetry,
                totalElapsedMs:
                  event.thesis.v5Telemetry.totalElapsedMs > 0
                    ? event.thesis.v5Telemetry.totalElapsedMs
                    : totalElapsedMs,
                stepDurationsMs: {
                  ...stepDurationsMs,
                  ...event.thesis.v5Telemetry.stepDurationsMs,
                },
              }
            : {
                totalElapsedMs,
                timeToFirstInsightMs: stepDurationsMs.tr_plan ?? totalElapsedMs,
                stepDurationsMs: { ...stepDurationsMs },
                cacheHits: 0,
                cacheMisses: 0,
                deduplicatedRequests: 0,
                llmCallsCount: 0,
                llmFallbackCount: 0,
                promptTokens: 0,
                completionTokens: 0,
                estimatedCostUsd: 0,
                gatewayMode: 'deterministic_local',
                modelsUsed: [],
              };
          enqueueLine({
            ...event,
            v5Telemetry,
          });
          return;
        }

        if (event.type === 'error') {
          terminalEmitted = true;
          enqueueLine({
            type: 'error',
            error: event.error,
            code: 'PIPELINE_STEP_ERROR',
            recoverable: true,
            runId: event.runId ?? activeRunId,
            lastStepIndex,
            lastStepId,
            lastStepLabel,
            elapsedMs: Math.max(0, now - runStartedAtMs),
            timestamp: event.timestamp || new Date(now).toISOString(),
          });
          return;
        }

        enqueueLine(event);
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
            fundDna: resolvedFundDna,
            fundDnaMandate: resolvedFundDna,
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
        if (!terminalEmitted && !streamClosed) {
          terminalEmitted = true;
          enqueueLine({
            type: 'error',
            error: err instanceof Error ? err.message : 'Streaming thesis generation failed.',
            code: 'STREAM_EXECUTION_ERROR',
            recoverable: true,
            runId: activeRunId,
            lastStepIndex,
            lastStepId,
            lastStepLabel,
            elapsedMs: Math.max(0, Date.now() - runStartedAtMs),
            timestamp: new Date().toISOString(),
          });
        }
      } finally {
        clearInterval(heartbeatTimer);
        req.signal?.removeEventListener('abort', onAbort);
        if (!streamClosed) {
          streamClosed = true;
          try {
            controller.close();
          } catch {
            // Ignore double-close
          }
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
