import { randomBytes, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import { DEFAULT_MANDATE } from '@/lib/radar/presets';
import { buildWebhookPayload } from '@/lib/radar/exporter';
import {
  signWebhookPayload,
  validateExternalUrl,
  validateExternalUrlWithDns,
} from '@/lib/radar/security';
import type {
  DiscoveryRunResult,
  RankedStartupDossier,
  SourcingMandate,
  WebhookConfig,
  WebhookDeliveryLog,
} from '@/lib/radar/types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

// Ephemeral per-process signing key strictly for non-delivering dryRun: true previews
const DRY_RUN_PREVIEW_KEY = randomBytes(32).toString('hex');

interface WebhookRequestBody {
  url?: string;
  format?: 'slack' | 'affinity' | 'airtable';
  dryRun?: boolean;
  secret?: string;
  config?: Partial<WebhookConfig>;
  mandate?: SourcingMandate;
  dossiers?: RankedStartupDossier[];
  summary?: DiscoveryRunResult['summary'];
  runId?: string;
  result?: Partial<DiscoveryRunResult>;
}

async function handlePOST(request: Request) {
  try {
    const body = (await request.json()) as WebhookRequestBody;
    const rawUrl = (body.url ?? body.config?.url ?? '').trim();
    const format: 'slack' | 'affinity' | 'airtable' =
      body.format ?? body.config?.format ?? 'slack';
    const dryRun = body.dryRun !== undefined ? Boolean(body.dryRun) : true;

    const timestamp = new Date().toISOString();
    const logId = `wh_${randomUUID().slice(0, 8)}`;

    if (!rawUrl) {
      return NextResponse.json(
        {
          ok: false,
          httpStatus: 400,
          message: 'Webhook URL is required.',
        },
        { status: 400 }
      );
    }

    // Always run static SSRF validation (blocks localhost, RFC1918, metadata, non-HTTP(S))
    const staticCheck = validateExternalUrl(rawUrl);
    if (!staticCheck.ok || !staticCheck.normalizedUrl) {
      const log: WebhookDeliveryLog = {
        id: logId,
        timestamp,
        url: rawUrl,
        format,
        dryRun,
        ok: false,
        httpStatus: 400,
        message: `SSRF guard rejected webhook URL: ${staticCheck.reason}`,
      };
      return NextResponse.json(
        {
          ok: false,
          dryRun,
          httpStatus: 400,
          message: log.message,
          deliveryLog: log,
        },
        { status: 400 }
      );
    }

    const mandate = body.mandate ?? body.result?.mandate ?? DEFAULT_MANDATE;
    const dossiers = body.dossiers ?? body.result?.rankedDossiers ?? [];
    const summary = body.summary ?? body.result?.summary;
    const runId = body.runId ?? body.result?.runId ?? 'manual';

    const payload = buildWebhookPayload(format, {
      mandate,
      dossiers,
      summary,
      runId,
    });
    const serialized = JSON.stringify(payload);

    if (dryRun) {
      const drySecret =
        body.secret?.trim() || process.env.THESIS_RADAR_WEBHOOK_SECRET?.trim() || DRY_RUN_PREVIEW_KEY;
      const signature = signWebhookPayload(serialized, drySecret);
      const log: WebhookDeliveryLog = {
        id: logId,
        timestamp,
        url: staticCheck.normalizedUrl,
        format,
        dryRun: true,
        ok: true,
        httpStatus: 200,
        message: `Dry-run validated (${format.toUpperCase()}, ${serialized.length} bytes, HMAC-SHA256 signed). Ready for live dispatch.`,
      };
      return NextResponse.json(
        {
          ok: true,
          dryRun: true,
          httpStatus: 200,
          message: log.message,
          signature,
          payloadPreview: payload,
          deliveryLog: log,
        },
        { status: 200 }
      );
    }

    // Live outbound delivery: enforce CSRF same-origin, authenticated partner RBAC, and explicit signing secret
    const originCheck = verifySameOriginRequest(request);
    if (!originCheck.ok) {
      return NextResponse.json(
        {
          ok: false,
          dryRun: false,
          httpStatus: 403,
          message: originCheck.reason || 'CSRF_BLOCKED: Cross-origin live webhook dispatch rejected.',
        },
        { status: 403 }
      );
    }

    const principal = await resolvePrincipal(request);
    try {
      assertRole(principal, 'partner');
    } catch (err) {
      const status = principal.authenticated ? 403 : 401;
      return NextResponse.json(
        {
          ok: false,
          dryRun: false,
          httpStatus: status,
          message:
            err instanceof Error
              ? err.message
              : 'Partner role required for live outbound webhook delivery.',
        },
        { status }
      );
    }

    const signingSecret =
      body.secret?.trim() || process.env.THESIS_RADAR_WEBHOOK_SECRET?.trim() || '';
    if (!signingSecret) {
      return NextResponse.json(
        {
          ok: false,
          dryRun: false,
          httpStatus: 400,
          message:
            'Live webhook dispatch requires an explicit signing secret (body.secret or THESIS_RADAR_WEBHOOK_SECRET). Refusing to sign with a default fallback secret.',
        },
        { status: 400 }
      );
    }
    const signature = signWebhookPayload(serialized, signingSecret);

    // Live dispatch: enforce full DNS rebinding check before sending outbound request
    const dnsCheck = await validateExternalUrlWithDns(staticCheck.normalizedUrl, 2500);
    if (!dnsCheck.ok || !dnsCheck.normalizedUrl) {
      const log: WebhookDeliveryLog = {
        id: logId,
        timestamp,
        url: staticCheck.normalizedUrl,
        format,
        dryRun: false,
        ok: false,
        httpStatus: 403,
        message: `SSRF DNS guard blocked live dispatch: ${dnsCheck.reason}`,
      };
      return NextResponse.json(
        {
          ok: false,
          dryRun: false,
          httpStatus: 403,
          message: log.message,
          deliveryLog: log,
        },
        { status: 403 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(dnsCheck.normalizedUrl, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ThesisRadar-Webhook/1.0',
          'X-ThesisRadar-Signature': signature,
          'X-ThesisRadar-Format': format,
          'X-ThesisRadar-Timestamp': timestamp,
        },
        body: serialized,
        signal: controller.signal,
      });

      const log: WebhookDeliveryLog = {
        id: logId,
        timestamp,
        url: dnsCheck.normalizedUrl,
        format,
        dryRun: false,
        ok: res.ok,
        httpStatus: res.status,
        message: res.ok
          ? `Delivered ${format.toUpperCase()} payload (HTTP ${res.status}, signed).`
          : `Remote webhook endpoint returned HTTP ${res.status}.`,
      };

      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'webhook.live_dispatch',
        resourceType: 'webhook',
        resourceId: logId,
        details: { format, httpStatus: res.status, ok: res.ok },
      }).catch(() => {});

      return NextResponse.json(
        {
          ok: res.ok,
          dryRun: false,
          httpStatus: res.status,
          message: log.message,
          signature,
          deliveryLog: log,
        },
        { status: res.ok ? 200 : 502 }
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Outbound webhook dispatch failed.';
      const log: WebhookDeliveryLog = {
        id: logId,
        timestamp,
        url: dnsCheck.normalizedUrl,
        format,
        dryRun: false,
        ok: false,
        httpStatus: 502,
        message: `Webhook delivery failed: ${errMsg}`,
      };
      return NextResponse.json(
        {
          ok: false,
          dryRun: false,
          httpStatus: 502,
          message: log.message,
          deliveryLog: log,
        },
        { status: 502 }
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON request.';
    return NextResponse.json(
      { ok: false, httpStatus: 400, message },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/webhook', 'partner', handlePOST);
