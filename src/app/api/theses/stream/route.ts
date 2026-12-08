import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { loadAgentRunForPrincipal } from '@/lib/platform/controlPlane';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { checkRateLimit, extractClientKey } from '@/lib/platform/rateLimit';
import { hasRoleAtLeast, insertSingleAuditLogRow } from '@/lib/platform/store';
import type { StorageDurabilityMeta } from '@/lib/platform/types';
import {
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  resumeAutonomousThesis,
  type GenerateThesisInput,
  type ThesisProgressEvent,
} from '@/lib/radar/thesisGenerator';
import type { PipelineTelemetryV5 } from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const HEARTBEAT_INTERVAL_MS = 8_000;
const IN_FLIGHT_JOB_TTL_MS = 55_000;
const inFlightStreamJobs = new Map<string, { startedAt: number; runId?: string; industry: string }>();

function pruneInFlightStreamJobs(): void {
  const now = Date.now();
  for (const [k, v] of inFlightStreamJobs.entries()) {
    if (now - v.startedAt > IN_FLIGHT_JOB_TTL_MS) {
      inFlightStreamJobs.delete(k);
    }
  }
}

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
      storageDurability?: StorageDurabilityMeta;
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

async function handlePOST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot generate theses.' },
      { status: 403 }
    );
  }

  let body: Partial<GenerateThesisInput> & { resumeRunId?: string; forceNewRun?: boolean };
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'Request body must be a valid JSON object.' },
        { status: 400 }
      );
    }
    body = parsed as Partial<GenerateThesisInput> & { resumeRunId?: string; forceNewRun?: boolean };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const resumeRunId = typeof body.resumeRunId === 'string' ? body.resumeRunId.trim() : '';
  const industry = (body.industry ?? '').trim();
  if (!resumeRunId && !industry) {
    return NextResponse.json(
      { error: 'industry is required to generate a streaming autonomous investment thesis.' },
      { status: 400 }
    );
  }

  // Sliding-window rate limit parity with POST /api/theses
  const clientKey = extractClientKey(req, principal.orgId);
  const rateCheck = checkRateLimit(`theses:stream:${clientKey}`, {
    maxRequests: 20,
    windowMs: 5 * 60 * 1000,
  });
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Please retry in ${rateCheck.retryAfterSec} seconds.`,
        code: 'RATE_LIMITED',
        retryAfterSec: rateCheck.retryAfterSec,
      },
      { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSec) } }
    );
  }

  let dedupKey: string | null = null;
  let inFlightEntry: { startedAt: number; runId?: string; industry: string } | null = null;
  if (resumeRunId) {
    // Validate checkpointed run existence + tenant/room ACL BEFORE opening a 200 NDJSON stream
    const existingRun = await loadAgentRunForPrincipal(principal, resumeRunId);
    if (!existingRun) {
      return NextResponse.json(
        { error: 'Research run not found or access denied.', code: 'RUN_NOT_FOUND' },
        { status: 404 }
      );
    }
  } else {
    // In-flight deduplication guard: prevents duplicate 7-agent runs when navigating away & returning
    pruneInFlightStreamJobs();
    dedupKey = `${principal.orgId}::${industry.toLowerCase()}::${(body.subSector ?? '').trim().toLowerCase()}::${(body.geography ?? 'India').trim().toLowerCase()}::${body.researchMode ?? 'deep_research'}`;
    const existingInFlight = inFlightStreamJobs.get(dedupKey);
    if (existingInFlight && !(body.forceNewRun === true)) {
      return NextResponse.json(
        {
          error: `A research run for "${existingInFlight.industry}" is already in progress. Return to the active job instead of creating a duplicate run.`,
          code: 'JOB_ALREADY_RUNNING',
          runId: existingInFlight.runId,
          startedAt: new Date(existingInFlight.startedAt).toISOString(),
        },
        { status: 409 }
      );
    }
    inFlightEntry = { startedAt: Date.now(), industry };
    inFlightStreamJobs.set(dedupKey, inFlightEntry);
  }

  const releaseInFlightDedup = () => {
    if (dedupKey && (!inFlightEntry || inFlightStreamJobs.get(dedupKey) === inFlightEntry)) {
      inFlightStreamJobs.delete(dedupKey);
    }
  };

  const resolvedFundDna = body.fundDnaMandate ?? body.fundDna;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const runStartedAtMs = Date.now();
      let lastActivityMs = runStartedAtMs;
      let terminalEmitted = false;
      let streamClosed = false;

      let activeRunId: string | undefined = resumeRunId || undefined;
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
        // Release dedup lock immediately on abort if no resumable runId exists yet;
        // when a valid runId is already running, keep the entry until finally so
        // duplicate requests receive 409 WITH runId and seamlessly attach.
        if (!activeRunId && !inFlightEntry?.runId) {
          releaseInFlightDedup();
        }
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
          if (inFlightEntry) {
            inFlightEntry.runId = activeRunId;
          }
          if (dedupKey) {
            const job = inFlightStreamJobs.get(dedupKey);
            if (job && (!inFlightEntry || job === inFlightEntry)) {
              job.runId = activeRunId;
            }
          }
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
          const storageDurability = getStorageDurabilityMeta();
          void insertSingleAuditLogRow({
            orgId: principal.orgId,
            actorId: principal.userId,
            actorRole: principal.role,
            action: 'thesis.generated_stream',
            resourceType: 'thesis_document',
            resourceId: event.thesis.id,
            details: {
              industry: event.thesis.industry || industry,
              geography: event.thesis.geography,
              runId: event.runId,
              resumed: Boolean(resumeRunId),
              durable: storageDurability.durable,
            },
          }).catch(() => {});
          enqueueLine({
            ...event,
            v5Telemetry,
            storageDurability,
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
        if (req.signal?.aborted) {
          streamClosed = true;
          return;
        }
        const deadlineAtMs = Date.now() + 46_000;
        if (resumeRunId) {
          await resumeAutonomousThesis(principal, resumeRunId, {
            onProgress: emit,
            deadlineAtMs,
          });
        } else {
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
              disableLiveNetwork: body.disableLiveNetwork,
              primaryContextNotes: body.primaryContextNotes,
              disableLiveLlm: body.disableLiveLlm,
              seed: body.seed,
            },
            { onProgress: emit, deadlineAtMs }
          );
        }
      } catch (err) {
        if (!terminalEmitted && !streamClosed) {
          terminalEmitted = true;
          const errMessage =
            err instanceof Error ? err.message : 'Streaming thesis generation failed.';
          const isNotFound = errMessage.startsWith('RUN_NOT_FOUND:');
          enqueueLine({
            type: 'error',
            error: errMessage,
            code: isNotFound ? 'RUN_NOT_FOUND' : 'STREAM_EXECUTION_ERROR',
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
        releaseInFlightDedup();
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
    cancel() {
      if (dedupKey && inFlightEntry && !inFlightEntry.runId) {
        releaseInFlightDedup();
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

export const POST = withPolicy('POST /api/theses/stream', 'ai', handlePOST);
