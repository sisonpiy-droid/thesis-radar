import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { listOrgIntegrations } from '@/lib/platform/integrations';
import { isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import {
  getSourceAdaptersReadiness,
  runMultiSourceHarvest,
  type SourceAdapterKey,
} from '@/lib/radar/sourceAdapters';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

export interface SourceConnectionCard {
  id: string;
  name: string;
  category: 'live_public' | 'enterprise_registry' | 'commerce_telemetry' | 'llm_gateway' | 'crm_handoff';
  status: 'live' | 'unconnected' | 'requires_credentials' | 'degraded';
  authMode: string;
  coverageScope: string;
  limitations: string;
  actionHint: string;
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const liveAdapters = getSourceAdaptersReadiness();
  const orgIntegrations = principal.authenticated ? await listOrgIntegrations(principal) : [];
  const openRouterReady = isOpenRouterConfigured();

  const sources: SourceConnectionCard[] = [
    {
      id: 'hn_algolia',
      name: 'Hacker News Algolia API (Show HN / Launch HN)',
      category: 'live_public',
      status: 'live',
      authMode: 'Public API (no key required)',
      coverageScope: 'Early-stage software, AI, developer tools & technical startup launches',
      limitations: 'Heavily skewed toward global tech/software; sparse coverage of regional offline consumer brands.',
      actionHint: 'Active in Autonomous Thesis Engine & Live Discovery.',
    },
    {
      id: 'github_search',
      name: 'GitHub Public Repository Search API',
      category: 'live_public',
      status: 'live',
      authMode: process.env.GITHUB_TOKEN ? 'Bearer GITHUB_TOKEN configured' : 'Public unauthenticated tier (10 req/min)',
      coverageScope: 'Open-source repos, star velocity, commit activity, languages, linked homepages',
      limitations: 'Software & OSS ecosystems only; does not disclose revenue or cap tables.',
      actionHint: 'Set GITHUB_TOKEN in environment for elevated search quotas.',
    },
    {
      id: 'ssrf_web_harvester',
      name: 'SSRF-Hardened Public Web & Wikipedia Extractor',
      category: 'live_public',
      status: 'live',
      authMode: 'Public HTTP(S) with strict DNS/IP SSRF guard',
      coverageScope: 'Public company websites, pricing/careers pages, Wikipedia sector summaries, regulatory docs',
      limitations: 'Respects WAF/403 walls honestly (never bypasses logins or scrapes private platforms).',
      actionHint: 'Supply target URLs inside the New Thesis wizard or External Monitors.',
    },
    {
      id: 'structured_intake',
      name: 'Structured CSV / JSON / PDF Document Intake',
      category: 'live_public',
      status: 'live',
      authMode: 'Direct workspace upload (unpdf + RFC-4180 CSV)',
      coverageScope: 'Fund mandate PDFs, associate deal sheets, MCA extracts, primary survey CSVs',
      limitations: 'Accuracy reflects user-supplied source quality; all claims retain provenance tags.',
      actionHint: 'Upload in Rubric Studio, New Thesis Wizard, or Thesis Reader Section 23.',
    },
    {
      id: 'openrouter_google',
      name: 'OpenRouter Google-Only Model Gateway',
      category: 'llm_gateway',
      status: openRouterReady ? 'live' : 'requires_credentials',
      authMode: `OPENROUTER_API_KEY (strictly google/* models: ${VERIFIED_GOOGLE_MODELS.default})`,
      coverageScope: 'Narrative synthesis & adversarial critique enrichment over verified evidence',
      limitations: openRouterReady
        ? 'Active; numerical models ALWAYS execute deterministically in TypeScript.'
        : 'OPENROUTER_API_KEY not configured — deterministic engines & real public sourcing run 100% end-to-end without it.',
      actionHint: 'Set valid OPENROUTER_API_KEY in server environment to enable Google Gemini synthesis.',
    },
    {
      id: 'mca21_filings',
      name: 'India MCA21 / Zauba / Tofler Private Financials',
      category: 'enterprise_registry',
      status: 'unconnected',
      authMode: 'Paid commercial API / manual PDF upload',
      coverageScope: 'Audited Indian P&L, balance sheet, ROC charges, SH-7/PAS-3 cap-table filings',
      limitations: 'Not connected via live API; upload MCA extracts directly into Primary Research Ledger.',
      actionHint: 'Upload extracted MCA filings in Thesis Reader Section 23 or connect API credentials.',
    },
    {
      id: 'tracxn_crunchbase_pitchbook',
      name: 'Tracxn / Crunchbase / PitchBook Deal Databases',
      category: 'enterprise_registry',
      status: 'unconnected',
      authMode: 'Enterprise OAuth / API key required',
      coverageScope: 'Private round histories, investors, M&A comparables, global startup directories',
      limitations: 'Requires paid vendor subscription; never fabricated when unconnected.',
      actionHint: 'Export CSV deal lists from your subscription and import via Structured Intake.',
    },
    {
      id: 'quick_commerce_telemetry',
      name: 'Quick-Commerce & Marketplace Shelf Telemetry (Blinkit / Zepto / Instamart / Amazon)',
      category: 'commerce_telemetry',
      status: 'unconnected',
      authMode: 'Commercial retail-panel API required',
      coverageScope: 'Multi-city SKU pricing, discount depth, dark-store availability, category share',
      limitations: 'Platforms prohibit automated scraping; requires licensed panel provider or manual multi-city audit.',
      actionHint: 'Log structured multi-city shelf audit results via Primary Research Ingestion.',
    },
    {
      id: 'meta_ad_library',
      name: 'Meta Ad Library & Similarweb Traffic Intelligence',
      category: 'commerce_telemetry',
      status: 'unconnected',
      authMode: 'Vendor API key required',
      coverageScope: 'Active ad creative counts, web traffic & branded search share (discovery signals only)',
      limitations: 'Discovery signals never prove cohort repeat or profitable contribution.',
      actionHint: 'Configure API token or upload snapshot summary as discovery evidence.',
    },
    {
      id: 'meridian_vc_handoff',
      name: 'MeridianVC IC Diligence Handoff Bridge',
      category: 'crm_handoff',
      status: 'live',
      authMode: 'ascension-handoff-1.0 JSON + optional SSRF-guarded webhook dispatch',
      coverageScope: 'Full thesis + rubric + evidence register + financial models + known unknowns + diligence questions',
      limitations: 'Remote HTTP push requires a configured MeridianVC target URL; local packet export always available.',
      actionHint: 'Use "Open in MeridianVC" inside any Thesis Reader or Pipeline card.',
    },
  ];

  return NextResponse.json({
    orgId: principal.orgId,
    sources,
    liveAdapterTelemetry: liveAdapters,
    orgIntegrationCount: orgIntegrations.length,
    openRouterConfigured: openRouterReady,
  });
}

async function handlePOST(req: NextRequest) {
  let body: { query?: string; sources?: SourceAdapterKey[]; websiteUrls?: string[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const report = await runMultiSourceHarvest({
    query: body.query || 'consumer brand software',
    sources: body.sources ?? ['hn_algolia', 'github_search'],
    websiteUrls: body.websiteUrls,
    limitPerSource: 4,
    timeoutMs: 6000,
  });

  return NextResponse.json({ report }, { status: 200 });
}

export const GET = withPolicy('GET /api/sources', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/sources', 'write', handlePOST);
