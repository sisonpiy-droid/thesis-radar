'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Webhook,
  ShieldCheck,
  Send,
  FlaskConical,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type {
  DiscoveryRunResult,
  WebhookConfig,
  WebhookDeliveryLog,
} from '@/lib/radar/types';

interface IntegrationsViewProps {
  webhookConfig: WebhookConfig;
  webhookLogs: WebhookDeliveryLog[];
  runResult: DiscoveryRunResult | null;
  onChangeConfig: (cfg: WebhookConfig) => void;
  onDispatch: (dryRun: boolean) => Promise<void>;
  onClearLogs: () => void;
  isDispatching: boolean;
}

const FORMAT_PRESETS: Array<{
  format: WebhookConfig['format'];
  label: string;
  placeholder: string;
  desc: string;
}> = [
  {
    format: 'slack',
    label: 'Slack Deal Channel',
    placeholder: 'https://hooks.slack.com/services/T00000000/B00000000/XXXX',
    desc: 'Posts Tier-1 Meet Now gems & hype-filter count to #deal-sourcing',
  },
  {
    format: 'affinity',
    label: 'Affinity CRM Webhook',
    placeholder: 'https://hooks.zapier.com/hooks/catch/affinity-sourcing/',
    desc: 'Pushes structured deal list rows (Company, Fit, Velocity, Intro Path)',
  },
  {
    format: 'airtable',
    label: 'Airtable Deal Base',
    placeholder: 'https://hooks.airtable.com/workflows/v1/genericWebhook/XXXX',
    desc: 'Appends ranked startup dossiers into your Sourcing Tracker table',
  },
];

export function IntegrationsView({
  webhookConfig,
  webhookLogs,
  runResult,
  onChangeConfig,
  onDispatch,
  onClearLogs,
  isDispatching,
}: IntegrationsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const payloadPreview = useMemo(() => {
    const tier1 = (runResult?.rankedDossiers ?? [])
      .filter((d) => d.convictionTier === 'TIER_1_MEET_NOW')
      .slice(0, 3);

    if (webhookConfig.format === 'slack') {
      return {
        text: `ThesisRadar Alert · ${runResult?.mandate.fundName ?? 'Primary Investment Workspace'}`,
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: `🎯 ${tier1.length} Tier-1 Gems · ${runResult?.summary.hypeTrapsCaught ?? 0} Hype Traps Filtered`,
            },
          },
          ...tier1.map((d) => ({
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*${d.candidate.companyName}* (${d.candidate.stage} · ${d.candidate.geography}) — Fit ${d.thesisFitScore} | Vel ${d.momentumVelocityScore}\n_${d.warmIntro.mutualBridgeHint}_`,
            },
          })),
        ],
      };
    }

    if (webhookConfig.format === 'affinity') {
      return {
        source: 'ThesisRadar',
        fund: runResult?.mandate.fundName ?? 'Primary Investment Workspace',
        mandate: runResult?.mandate.mandateTitle ?? 'Active Sourcing Mandate',
        records: tier1.map((d) => ({
          organization_name: d.candidate.companyName,
          domain: d.candidate.websiteUrl ?? '',
          thesis_fit: d.thesisFitScore,
          momentum_velocity: d.momentumVelocityScore,
          tier: d.convictionTier,
          intro_path: d.warmIntro.bestPathType,
          status: d.pipelineStatus,
        })),
      };
    }

    return {
      table: 'ThesisRadar_Sourcing_Deals',
      records: tier1.map((d) => ({
        fields: {
          Company: d.candidate.companyName,
          Sector: d.candidate.sector,
          Stage: d.candidate.stage,
          ThesisFit: d.thesisFitScore,
          Velocity: d.momentumVelocityScore,
          WhyNow: d.whyNowSummary,
          OutreachSubject: d.warmIntro.outreachSubject,
        },
      })),
    };
  }, [runResult, webhookConfig.format]);

  const payloadJson = useMemo(() => JSON.stringify(payloadPreview, null, 2), [payloadPreview]);

  function copyPayload() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(payloadJson);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1600);
    }
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#17694A]/15 text-[#17694A] border border-[#17694A]/30">
              <Webhook className="h-3.5 w-3.5" />
              SSRF-Guarded Partner Dispatch
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14171A] mt-2 tracking-tight">
              Slack, Affinity &amp; Airtable Integrations
            </h2>
            <p className="text-sm text-[#3F4542] mt-1 max-w-2xl">
              Push weekly Tier-1 Meet Now alerts directly to partner Slack channels or CRM webhooks.
              Every request is validated server-side against private IP ranges, loopback hosts, and non-HTTPS URLs.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#17694A]/35 text-xs text-[#17694A]">
            <ShieldCheck className="h-4 w-4" />
            SSRF Filter Active
          </div>
        </div>
      </div>

      {/* Config + Live Payload Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-gsap-card className="lg:col-span-6 espresso-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#14171A]">
            Destination Configuration
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {FORMAT_PRESETS.map((preset) => {
              const active = webhookConfig.format === preset.format;
              return (
                <button
                  key={preset.format}
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...webhookConfig,
                      format: preset.format,
                      label: preset.label,
                    })
                  }
                  className={`p-3 rounded-xl border text-left transition ${
                    active
                      ? 'bg-[#D93A0F]/15 border-[#D93A0F] text-[#14171A]'
                      : 'bg-[#ECF1EE] border-[#BECEC6] text-[#3F4542] hover:border-[#A5B9AF]'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold uppercase">{preset.format}</div>
                  <div className="text-[11px] text-[#626A66] mt-1 leading-snug">
                    {preset.label}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                Destination Label
              </label>
              <input
                type="text"
                value={webhookConfig.label}
                onChange={(e) => onChangeConfig({ ...webhookConfig, label: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#626A66] mb-1">
                HTTPS Webhook URL
              </label>
              <input
                type="url"
                value={webhookConfig.url}
                onChange={(e) => onChangeConfig({ ...webhookConfig, url: e.target.value })}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-sm font-mono text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#D93A0F]"
              />
              <p className="text-[11px] text-[#626A66] mt-1">
                Localhost, 127.0.0.1, 169.254.x.x, RFC1918 private IPs, and non-HTTPS endpoints are automatically rejected.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={isDispatching}
              onClick={() => void onDispatch(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-semibold text-[#14171A] disabled:opacity-50 transition"
            >
              {isDispatching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5 text-[#8A5A12]" />
              )}
              Dry-Run Validate
            </button>

            <button
              type="button"
              disabled={isDispatching}
              onClick={() => void onDispatch(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] text-xs font-semibold disabled:opacity-50 transition"
            >
              {isDispatching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Live Dispatch via /api/webhook
            </button>
          </div>
        </div>

        {/* Live Payload Preview */}
        <div data-gsap-card className="lg:col-span-6 espresso-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#14171A]">
                Live Payload Preview
              </h3>
              <p className="text-xs text-[#626A66]">
                Dynamically serialized for{' '}
                <span className="font-mono text-[#8A5A12] uppercase">{webhookConfig.format}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={copyPayload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#BECEC6] text-xs text-[#3F4542] hover:text-[#14171A]"
            >
              {copiedPayload ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#17694A]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy JSON
                </>
              )}
            </button>
          </div>

          <pre className="flex-1 max-h-[300px] overflow-auto rounded-xl bg-[#EAEFEC] border border-[#BECEC6] p-3.5 text-[11px] font-mono text-[#3F4542] leading-relaxed">
            {payloadJson}
          </pre>
        </div>
      </div>

      {/* Delivery Log */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#14171A]">
              Webhook Delivery Audit Log ({webhookLogs.length})
            </h3>
            <p className="text-xs text-[#626A66]">
              Persisted client-side record of Dry-Run checks and Live Dispatches
            </p>
          </div>
          {webhookLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] text-xs text-[#3F4542] hover:text-[#B3122A] transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Log
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#BECEC6] text-[#626A66] font-mono text-[10px] uppercase">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 px-3">Format</th>
                <th className="py-2 px-3">Mode</th>
                <th className="py-2 px-3">Endpoint</th>
                <th className="py-2 px-3">Message</th>
                <th className="py-2 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFE6E2]">
              {webhookLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#626A66]">
                    No webhook dispatches yet. Click &ldquo;Dry-Run Validate&rdquo; above to test SSRF verification and payload serialization.
                  </td>
                </tr>
              ) : (
                webhookLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#DFE6E2]/50">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#626A66] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase text-[#8A5A12]">
                      {log.format}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                          log.dryRun
                            ? 'bg-[#8A5A12]/15 text-[#8A5A12]'
                            : 'bg-[#D93A0F]/15 text-[#D93A0F]'
                        }`}
                      >
                        {log.dryRun ? 'DRY RUN' : 'LIVE'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#3F4542] max-w-[210px] truncate">
                      {log.url}
                    </td>
                    <td className="py-2.5 px-3 text-[#14171A] max-w-[260px] truncate">
                      {log.message}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {log.ok ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#17694A]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {log.httpStatus}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#B3122A]">
                          <XCircle className="h-3.5 w-3.5" />
                          {log.httpStatus || 'ERR'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
