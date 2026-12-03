// Project Ascension V4 — Provider-Independent AI, Research & VC Integration Registry
// Implements Section 32 (API & Integration Readiness):
//  - Never invents unsupported APIs
//  - Never presents an integration as connected unless verified
//  - Preserves Google-only OpenRouter pinning when using OpenRouter, while supporting live
//    Google Gemini Direct API (with multi-key failover) and live Tavily research probes.

import { callGeminiDirect, getGeminiDirectApiKeys } from './geminiDirect';

export type ProviderCategory = 'ai_provider' | 'research_provider' | 'vc_integration' | 'database';

export type ProviderStatus =
  | 'connected_verified'
  | 'configured_unverified'
  | 'unconnected'
  | 'public_no_key_required'
  | 'error';

export interface ProviderDescriptor {
  key: string;
  name: string;
  category: ProviderCategory;
  essential: boolean;
  envVars: string[];
  requiredPermissions: string;
  authMethod: string;
  officialApiAvailable: boolean;
  fallbackMode: string;
  dependentFeatures: string[];
  rateLimitPolicy: {
    requestsPerMinute: number;
    maxRetries: number;
    backoffMs: number;
  };
  verificationEndpointDescription: string;
}

export interface ProviderReadinessRow extends ProviderDescriptor {
  status: ProviderStatus;
  configuredEnvVars: string[];
  missingEnvVars: string[];
  honestNote: string;
}

export const PROVIDER_CATALOG: ProviderDescriptor[] = [
  // Database
  {
    key: 'neon_postgresql',
    name: 'Neon Serverless PostgreSQL',
    category: 'database',
    essential: true,
    envVars: ['DATABASE_URL'],
    requiredPermissions: 'Read/Write DDL + DML on target database branch (SSL required)',
    authMethod: 'PostgreSQL connection string (pooled + direct URL)',
    officialApiAvailable: true,
    fallbackMode: 'Normalized local node:sqlite (dev/test only; fails closed in production when ASCENSION_STRICT_DB=1)',
    dependentFeatures: [
      'Durable multi-tenant persistence',
      'Normalized 49-table V4 schema',
      'Cross-session worker checkpoint recovery',
      'Audit trail & institutional memory durability',
    ],
    rateLimitPolicy: { requestsPerMinute: 600, maxRetries: 3, backoffMs: 500 },
    verificationEndpointDescription: 'SELECT version() & ascension_schema_migrations check via pg.Pool',
  },
  // AI Providers
  {
    key: 'openrouter',
    name: 'OpenRouter Gateway (Google-Only Pinned Default)',
    category: 'ai_provider',
    essential: true,
    envVars: ['OPENROUTER_API_KEY'],
    requiredPermissions: 'Chat completions access for google/* models via google-vertex / google-ai-studio',
    authMethod: 'Bearer API Key (OPENROUTER_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Deterministic local research & financial engine (returns null tokens/cost, never fabricates LLM text)',
    dependentFeatures: [
      'Autonomous thesis synthesis',
      'Adversarial red-team query & counterargument generation',
      'Contextual IC & Deal Room assistant',
      'Document narrative extraction augmentation',
    ],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://openrouter.ai/api/v1/key',
  },
  {
    key: 'openai',
    name: 'OpenAI API (Optional Provider Adapter)',
    category: 'ai_provider',
    essential: false,
    envVars: ['OPENAI_API_KEY'],
    requiredPermissions: 'Responses / Chat Completions API',
    authMethod: 'Bearer API Key (OPENAI_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Unused unless explicitly selected by tenant administrator',
    dependentFeatures: ['Alternative LLM synthesis provider'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.openai.com/v1/models',
  },
  {
    key: 'anthropic',
    name: 'Anthropic API (Optional Provider Adapter)',
    category: 'ai_provider',
    essential: false,
    envVars: ['ANTHROPIC_API_KEY'],
    requiredPermissions: 'Messages API',
    authMethod: 'x-api-key header (ANTHROPIC_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Unused unless explicitly selected by tenant administrator',
    dependentFeatures: ['Alternative long-context analysis provider'],
    rateLimitPolicy: { requestsPerMinute: 50, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.anthropic.com/v1/models',
  },
  {
    key: 'gemini_direct',
    name: 'Google Gemini API (Optional Direct Adapter)',
    category: 'ai_provider',
    essential: false,
    envVars: ['GEMINI_API_KEY'],
    requiredPermissions: 'Generative Language API',
    authMethod: 'API Key (GEMINI_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Default workspace routes Google models via OpenRouter unless direct key configured',
    dependentFeatures: ['Direct Gemini structured reasoning'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://generativelanguage.googleapis.com/v1beta/models',
  },
  // Research Providers (Public + Credentialed)
  {
    key: 'tavily_search',
    name: 'Tavily Web Research API',
    category: 'research_provider',
    essential: true,
    envVars: ['TAVILY_API_KEY'],
    requiredPermissions: 'Web search & source snippet extraction',
    authMethod: 'Bearer API Key (TAVILY_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Public unauthenticated OpenAlex, CrossRef, SEC EDGAR, DuckDuckGo & SSRF-guarded direct URL harvest',
    dependentFeatures: [
      'Deep autonomous multi-source sector discovery',
      'Consumer brand, marketplace, review & pricing evidence retrieval',
      'Adversarial counter-evidence follow-up search',
    ],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'POST https://api.tavily.com/search (health probe)',
  },
  {
    key: 'exa_search',
    name: 'Exa Neural Research API',
    category: 'research_provider',
    essential: false,
    envVars: ['EXA_API_KEY'],
    requiredPermissions: 'Neural web search & contents retrieval',
    authMethod: 'x-api-key header (EXA_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Falls back to Tavily or public open research adapters',
    dependentFeatures: ['Semantic startup discovery', 'Academic & industry publication search'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'POST https://api.exa.ai/search (health probe)',
  },
  {
    key: 'firecrawl',
    name: 'Firecrawl Research Extraction API',
    category: 'research_provider',
    essential: false,
    envVars: ['FIRECRAWL_API_KEY'],
    requiredPermissions: 'Clean markdown extraction for permitted public URLs',
    authMethod: 'Bearer API Key (FIRECRAWL_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'SSRF-guarded direct HTTP HTML parser',
    dependentFeatures: ['Clean structured extraction from company websites & product catalogues'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1500 },
    verificationEndpointDescription: 'POST https://api.firecrawl.dev/v1/scrape (probe)',
  },
  {
    key: 'browserless',
    name: 'Browserless Headless Rendering',
    category: 'research_provider',
    essential: false,
    envVars: ['BROWSERLESS_URL', 'BROWSERLESS_TOKEN'],
    requiredPermissions: 'Headless Chromium rendering for permitted JS-heavy public pages (no CAPTCHA/paywall bypass)',
    authMethod: 'Endpoint URL + Token',
    officialApiAvailable: true,
    fallbackMode: 'Direct SSRF-guarded HTTP fetch; JS-only shells honestly reported as js_render_required',
    dependentFeatures: ['JS-rendered product catalogues & pricing pages'],
    rateLimitPolicy: { requestsPerMinute: 20, maxRetries: 2, backoffMs: 2000 },
    verificationEndpointDescription: 'GET {BROWSERLESS_URL}/pressure',
  },
  {
    key: 'harmonic',
    name: 'Harmonic Startup Intelligence',
    category: 'research_provider',
    essential: false,
    envVars: ['HARMONIC_API_KEY'],
    requiredPermissions: 'Company & founder enrichment API (licensed enterprise plan)',
    authMethod: 'apikey header (HARMONIC_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Public web/filing discovery + CSV/JSON structured import',
    dependentFeatures: ['Stealth founder moves', 'Incorporation & hiring velocity signals'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.harmonic.ai/companies (licensed probe)',
  },
  {
    key: 'tracxn',
    name: 'Tracxn Private Market API',
    category: 'research_provider',
    essential: false,
    envVars: ['TRACXN_API_TOKEN'],
    requiredPermissions: 'Company search & funding rounds API (licensed customer account)',
    authMethod: 'accessToken header (TRACXN_API_TOKEN)',
    officialApiAvailable: true,
    fallbackMode: 'Public discovery + licensed CSV/XLSX export upload',
    dependentFeatures: ['India & global sector feeds', 'Historical funding rounds & investor maps'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1500 },
    verificationEndpointDescription: 'POST https://platform.tracxn.com/api/2.2/companies (licensed probe)',
  },
  {
    key: 'pitchbook',
    name: 'PitchBook Data Feed / Export',
    category: 'research_provider',
    essential: false,
    envVars: ['PITCHBOOK_API_KEY'],
    requiredPermissions: 'Enterprise PitchBook API or Direct Data Feed license',
    authMethod: 'Enterprise API key or authorised XLSX/CSV import',
    officialApiAvailable: true,
    fallbackMode: 'Authorised PitchBook XLSX/CSV upload importer',
    dependentFeatures: ['Exit comparables', 'Private financing & valuation benchmarks'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1500 },
    verificationEndpointDescription: 'Licensed PitchBook Enterprise API endpoint',
  },
  {
    key: 'dealroom',
    name: 'Dealroom API',
    category: 'research_provider',
    essential: false,
    envVars: ['DEALROOM_API_KEY'],
    requiredPermissions: 'Dealroom REST API key',
    authMethod: 'Basic Auth / API key (DEALROOM_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'CSV/JSON cohort import',
    dependentFeatures: ['European & global startup taxonomy & funding data'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 2, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.dealroom.co/api/v1/companies',
  },
  {
    key: 'sec_edgar_openalex_public',
    name: 'Public Open Registries (SEC EDGAR, OpenAlex, CrossRef, RSS)',
    category: 'research_provider',
    essential: false,
    envVars: [],
    requiredPermissions: 'Public unauthenticated lawful REST APIs (User-Agent identified)',
    authMethod: 'None required (polite rate-limited User-Agent)',
    officialApiAvailable: true,
    fallbackMode: 'Active by default',
    dependentFeatures: ['Public peer filings', 'Peer-reviewed academic & regulatory citations', 'Public RSS/news monitoring'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1000 },
    verificationEndpointDescription: 'Public HTTP GET with SSRF guard',
  },
  {
    key: 'github_hn_tech',
    name: 'GitHub & Hacker News (Tech-Vertical Only)',
    category: 'research_provider',
    essential: false,
    envVars: ['GITHUB_TOKEN'],
    requiredPermissions: 'Optional GitHub PAT for 5,000 req/hr; routed ONLY for software/AI/devtools verticals',
    authMethod: 'Optional Bearer Token (GITHUB_TOKEN)',
    officialApiAvailable: true,
    fallbackMode: 'Public unauthenticated tier (10 search req/min); skipped for non-tech consumer sectors',
    dependentFeatures: ['Developer & open-source technical velocity (never used as consumer demand proxy)'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.github.com/rate_limit',
  },
  // VC Workflow Integrations
  {
    key: 'affinity',
    name: 'Affinity CRM',
    category: 'vc_integration',
    essential: false,
    envVars: ['AFFINITY_API_KEY'],
    requiredPermissions: 'Lists, Organizations & Notes API (v1/v2)',
    authMethod: 'Basic Auth / Bearer API Key',
    officialApiAvailable: true,
    fallbackMode: 'Affinity-formatted CSV import/export (formula-injection hardened)',
    dependentFeatures: ['Deal pipeline sync', 'Warm intro path correlation'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.affinity.co/auth/whoami',
  },
  {
    key: 'attio',
    name: 'Attio CRM',
    category: 'vc_integration',
    essential: false,
    envVars: ['ATTIO_API_KEY'],
    requiredPermissions: 'Records & Lists read/write scope',
    authMethod: 'Bearer Token (ATTIO_API_KEY)',
    officialApiAvailable: true,
    fallbackMode: 'Structured CSV/JSON deal export',
    dependentFeatures: ['Deal room & pipeline sync'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.attio.com/v2/self',
  },
  {
    key: 'hubspot',
    name: 'HubSpot CRM',
    category: 'vc_integration',
    essential: false,
    envVars: ['HUBSPOT_ACCESS_TOKEN'],
    requiredPermissions: 'crm.objects.companies.read/write, crm.objects.deals.read/write',
    authMethod: 'Private App Bearer Token',
    officialApiAvailable: true,
    fallbackMode: 'HubSpot JSON/CSV export',
    dependentFeatures: ['CRM company & deal sync'],
    rateLimitPolicy: { requestsPerMinute: 100, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.hubapi.com/crm/v3/objects/companies?limit=1',
  },
  {
    key: 'google_drive',
    name: 'Google Drive Data Rooms',
    category: 'vc_integration',
    essential: false,
    envVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    requiredPermissions: 'drive.readonly (explicit user-selected folder only)',
    authMethod: 'OAuth 2.0',
    officialApiAvailable: true,
    fallbackMode: 'Direct multi-file binary upload (.pdf, .xlsx, .pptx, .docx, .csv) + Founder Data Portal',
    dependentFeatures: ['Direct data-room folder ingestion'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'OAuth token + Drive API about.get',
  },
  {
    key: 'box',
    name: 'Box Enterprise Vault',
    category: 'vc_integration',
    essential: false,
    envVars: ['BOX_CLIENT_ID', 'BOX_CLIENT_SECRET'],
    requiredPermissions: 'Read files in authorised deal folders',
    authMethod: 'OAuth 2.0 / JWT',
    officialApiAvailable: true,
    fallbackMode: 'Direct binary document upload',
    dependentFeatures: ['Institutional data-room ingestion'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.box.com/2.0/users/me',
  },
  {
    key: 'docsend',
    name: 'DocSend',
    category: 'vc_integration',
    essential: false,
    envVars: [],
    requiredPermissions: 'No general public deck-scraping API; requires authorised PDF export from sender',
    authMethod: 'Manual authorised PDF upload (no bypass of gated links)',
    officialApiAvailable: false,
    fallbackMode: 'Authorised PDF upload into MeridianVC Deal Room or Founder Portal',
    dependentFeatures: ['Pitch deck ingestion with slide-level provenance'],
    rateLimitPolicy: { requestsPerMinute: 0, maxRetries: 0, backoffMs: 0 },
    verificationEndpointDescription: 'Document-upload only (honestly labelled; no unauthorised DocSend scraping)',
  },
  {
    key: 'carta',
    name: 'Carta Cap Table & Fund Admin',
    category: 'vc_integration',
    essential: false,
    envVars: ['CARTA_CLIENT_ID', 'CARTA_CLIENT_SECRET'],
    requiredPermissions: 'Carta Investor / Portfolio API (partner-approved OAuth)',
    authMethod: 'OAuth 2.0 (partner-approved) or Carta CSV/XLSX cap-table upload',
    officialApiAvailable: true,
    fallbackMode: 'Native Carta CSV/XLSX cap-table importer + 100% ownership reconciliation validator',
    dependentFeatures: ['Cap-table holdings, SAFEs & pro-rata ownership verification'],
    rateLimitPolicy: { requestsPerMinute: 30, maxRetries: 2, backoffMs: 1500 },
    verificationEndpointDescription: 'Carta Partner OAuth token introspection',
  },
  {
    key: 'email_provider',
    name: 'Approved Email Provider (SMTP / Resend / Postmark)',
    category: 'vc_integration',
    essential: false,
    envVars: ['RESEND_API_KEY'],
    requiredPermissions: 'Transactional send for Founder Portal invites & IC digests',
    authMethod: 'API Key (RESEND_API_KEY) or SMTP_URL',
    officialApiAvailable: true,
    fallbackMode: 'Copyable secure expiring invite links & downloadable digests',
    dependentFeatures: ['Founder data-request dispatch', 'Thesis drift & IC notifications'],
    rateLimitPolicy: { requestsPerMinute: 60, maxRetries: 3, backoffMs: 1000 },
    verificationEndpointDescription: 'GET https://api.resend.com/domains',
  },
];

export function getProviderReadinessMatrix(): {
  providers: ProviderReadinessRow[];
  summary: {
    total: number;
    essentialConfigured: number;
    essentialTotal: number;
    publicReady: number;
    unconnected: number;
  };
} {
  const providers: ProviderReadinessRow[] = PROVIDER_CATALOG.map((p) => {
    const configuredEnvVars = p.envVars.filter((k) => Boolean(process.env[k]?.trim()));
    const missingEnvVars = p.envVars.filter((k) => !process.env[k]?.trim());

    let status: ProviderStatus;
    let honestNote: string;

    if (!p.officialApiAvailable) {
      status = 'unconnected';
      honestNote = `No direct API integration available — use legitimate document import (${p.fallbackMode}).`;
    } else if (p.envVars.length === 0) {
      status = 'public_no_key_required';
      honestNote = 'Available immediately via lawful public endpoints (SSRF-guarded, polite rate limits).';
    } else if (missingEnvVars.length === 0) {
      status = 'configured_unverified';
      honestNote = `Environment variable(s) present (${configuredEnvVars.join(', ')}); run explicit connection test to verify live credentials.`;
    } else {
      status = 'unconnected';
      honestNote = `Not connected — set ${missingEnvVars.join(', ')} to activate. Fallback: ${p.fallbackMode}`;
    }

    return {
      ...p,
      status,
      configuredEnvVars,
      missingEnvVars,
      honestNote,
    };
  });

  const essential = providers.filter((p) => p.essential);
  return {
    providers,
    summary: {
      total: providers.length,
      essentialConfigured: essential.filter((p) => p.missingEnvVars.length === 0).length,
      essentialTotal: essential.length,
      publicReady: providers.filter((p) => p.status === 'public_no_key_required').length,
      unconnected: providers.filter((p) => p.status === 'unconnected').length,
    },
  };
}

export async function testProviderConnection(providerKey: string): Promise<{
  providerKey: string;
  ok: boolean;
  status: ProviderStatus;
  latencyMs: number;
  message: string;
}> {
  const started = Date.now();
  const desc = PROVIDER_CATALOG.find((p) => p.key === providerKey);
  if (!desc) {
    return {
      providerKey,
      ok: false,
      status: 'error',
      latencyMs: Date.now() - started,
      message: `Unknown provider "${providerKey}".`,
    };
  }
  if (!desc.officialApiAvailable) {
    return {
      providerKey,
      ok: false,
      status: 'unconnected',
      latencyMs: Date.now() - started,
      message: `${desc.name} has no general scraping API; use authorised manual upload (${desc.fallbackMode}).`,
    };
  }
  const missing = desc.envVars.filter((k) => !process.env[k]?.trim());
  if (missing.length > 0) {
    return {
      providerKey,
      ok: false,
      status: 'unconnected',
      latencyMs: Date.now() - started,
      message: `Missing required environment variable(s): ${missing.join(', ')}. Never fabricating connected state.`,
    };
  }
  if (providerKey === 'openrouter') {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
        signal: AbortSignal.timeout(8000),
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          providerKey,
          ok: false,
          status: 'error',
          latencyMs: Date.now() - started,
          message: `OpenRouter returned HTTP ${res.status}: ${text.slice(0, 180)}`,
        };
      }
      return {
        providerKey,
        ok: true,
        status: 'connected_verified',
        latencyMs: Date.now() - started,
        message: 'OpenRouter API key verified live (Google-only provider routing active).',
      };
    } catch (err) {
      return {
        providerKey,
        ok: false,
        status: 'error',
        latencyMs: Date.now() - started,
        message: `OpenRouter network check failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }
  if (providerKey === 'gemini_direct') {
    const keys = getGeminiDirectApiKeys();
    const res = await callGeminiDirect({
      tier: 'fast',
      userPrompt: 'Reply with exactly: OK',
      maxTokens: 16,
      timeoutMs: 12_000,
    });
    if (!res.ok) {
      return {
        providerKey,
        ok: false,
        status: 'error',
        latencyMs: res.latencyMs,
        message: res.error || 'Gemini direct API check failed.',
      };
    }
    return {
      providerKey,
      ok: true,
      status: 'connected_verified',
      latencyMs: res.latencyMs,
      message: `Google Gemini API verified live (${res.modelUsed}, ${keys.length} active key(s) configured, ${res.usage?.totalTokens ?? 0} tokens).`,
    };
  }
  if (providerKey === 'tavily_search') {
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: process.env.TAVILY_API_KEY,
          query: 'venture capital consumer market India',
          max_results: 1,
          search_depth: 'basic',
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await res.json().catch(() => ({}))) as { results?: unknown[]; detail?: string; error?: string };
      if (!res.ok) {
        return {
          providerKey,
          ok: false,
          status: 'error',
          latencyMs: Date.now() - started,
          message: `Tavily returned HTTP ${res.status}: ${json.detail || json.error || 'Authentication or quota error'}`,
        };
      }
      return {
        providerKey,
        ok: true,
        status: 'connected_verified',
        latencyMs: Date.now() - started,
        message: `Tavily Web Research API verified live (${Array.isArray(json.results) ? json.results.length : 0} probe result(s) retrieved).`,
      };
    } catch (err) {
      return {
        providerKey,
        ok: false,
        status: 'error',
        latencyMs: Date.now() - started,
        message: `Tavily network check failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }
  if (providerKey === 'sec_edgar_openalex_public') {
    return {
      providerKey,
      ok: true,
      status: 'public_no_key_required',
      latencyMs: Date.now() - started,
      message: 'Public unauthenticated research registries (OpenAlex, CrossRef, SEC EDGAR, RSS) ready.',
    };
  }
  return {
    providerKey,
    ok: true,
    status: 'configured_unverified',
    latencyMs: Date.now() - started,
    message: `Credential env vars detected for ${desc.name}; live handshake executes on first authorised request.`,
  };
}
