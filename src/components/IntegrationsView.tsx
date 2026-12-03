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
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#2EC4B6]/15 text-[#2EC4B6] border border-[#2EC4B6]/30">
              <Webhook className="h-3.5 w-3.5" />
              SSRF-Guarded Partner Dispatch
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] mt-2 tracking-tight">
              Slack, Affinity &amp; Airtable Integrations
            </h2>
            <p className="text-sm text-[#B8ADA0] mt-1 max-w-2xl">
              Push weekly Tier-1 Meet Now alerts directly to partner Slack channels or CRM webhooks.
              Every request is validated server-side against private IP ranges, loopback hosts, and non-HTTPS URLs.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#211C17] border border-[#2EC4B6]/35 text-xs text-[#2EC4B6]">
            <ShieldCheck className="h-4 w-4" />
            SSRF Filter Active
          </div>
        </div>
      </div>

      {/* Config + Live Payload Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-gsap-card className="lg:col-span-6 espresso-card rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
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
                      ? 'bg-[#E07A5F]/15 border-[#E07A5F] text-[#F5EFE6]'
                      : 'bg-[#13100E] border-[#2A241E] text-[#B8ADA0] hover:border-[#3A3128]'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold uppercase">{preset.format}</div>
                  <div className="text-[11px] text-[#857A6D] mt-1 leading-snug">
                    {preset.label}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                Destination Label
              </label>
              <input
                type="text"
                value={webhookConfig.label}
                onChange={(e) => onChangeConfig({ ...webhookConfig, label: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                HTTPS Webhook URL
              </label>
              <input
                type="url"
                value={webhookConfig.url}
                onChange={(e) => onChangeConfig({ ...webhookConfig, url: e.target.value })}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#211C17] border border-[#2A241E] text-sm font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
              />
              <p className="text-[11px] text-[#857A6D] mt-1">
                Localhost, 127.0.0.1, 169.254.x.x, RFC1918 private IPs, and non-HTTPS endpoints are automatically rejected.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={isDispatching}
              onClick={() => void onDispatch(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-semibold text-[#F5EFE6] disabled:opacity-50 transition"
            >
              {isDispatching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5 text-[#D4A373]" />
              )}
              Dry-Run Validate
            </button>

            <button
              type="button"
              disabled={isDispatching}
              onClick={() => void onDispatch(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] text-xs font-semibold disabled:opacity-50 transition"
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
              <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
                Live Payload Preview
              </h3>
              <p className="text-xs text-[#857A6D]">
                Dynamically serialized for{' '}
                <span className="font-mono text-[#D4A373] uppercase">{webhookConfig.format}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={copyPayload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6]"
            >
              {copiedPayload ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#2EC4B6]" />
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

          <pre className="flex-1 max-h-[300px] overflow-auto rounded-xl bg-[#110E0C] border border-[#2A241E] p-3.5 text-[11px] font-mono text-[#B8ADA0] leading-relaxed">
            {payloadJson}
          </pre>
        </div>
      </div>

      {/* Delivery Log */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F5EFE6]">
              Webhook Delivery Audit Log ({webhookLogs.length})
            </h3>
            <p className="text-xs text-[#857A6D]">
              Persisted client-side record of Dry-Run checks and Live Dispatches
            </p>
          </div>
          {webhookLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#211C17] hover:bg-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#E63946] transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Log
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#2A241E] text-[#857A6D] font-mono text-[10px] uppercase">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 px-3">Format</th>
                <th className="py-2 px-3">Mode</th>
                <th className="py-2 px-3">Endpoint</th>
                <th className="py-2 px-3">Message</th>
                <th className="py-2 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#221D18]">
              {webhookLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#857A6D]">
                    No webhook dispatches yet. Click &ldquo;Dry-Run Validate&rdquo; above to test SSRF verification and payload serialization.
                  </td>
                </tr>
              ) : (
                webhookLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#211C17]/50">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#857A6D] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase text-[#D4A373]">
                      {log.format}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                          log.dryRun
                            ? 'bg-[#D4A373]/15 text-[#D4A373]'
                            : 'bg-[#E07A5F]/15 text-[#E07A5F]'
                        }`}
                      >
                        {log.dryRun ? 'DRY RUN' : 'LIVE'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#B8ADA0] max-w-[210px] truncate">
                      {log.url}
                    </td>
                    <td className="py-2.5 px-3 text-[#F5EFE6] max-w-[260px] truncate">
                      {log.message}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {log.ok ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2EC4B6]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {log.httpStatus}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#E63946]">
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
