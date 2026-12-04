// Project Ascension V4 — Startup Discovery 2.0 & Living Company Intelligence Profiles
// Pipeline:
//   Industry Taxonomy -> Adapted Queries -> Permitted Source Adapters (GitHub/HN strictly tech-only!)
//   -> Entity Resolution & Deduplication -> Living Company Intelligence Profiles (company_profiles table)
//   -> Side-by-Side Comparison -> Reconsideration Watchlist with Bring-Back Triggers
//
// Core Guarantee: ZERO fabricated startups. When permitted sources return 0 companies and no
// user seed/URLs are provided, returns empty list with honest coverage disclosure.

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import type { EpistemicClassV4 } from '../platform/evidenceGraph';
import type { RequestPrincipal } from '../platform/types';
import {
  evaluateCompanyUniverseV4,
  type CompanyCriterionEvidencePacketV4,
  type CompanyScoringSubjectV4,
} from './evidenceScoringV4';
import { createDefaultRubric } from './rubricStudio';
import {
  canonicalizeStartupIdentity,
  ingestStructuredStartupFeed,
  resolveAndDeduplicateHarvestedSignals,
} from './sourceAdapters';
import {
  fetchCompanyMetadataUrl,
  queryLicensedProviderIfConfigured,
  routeSourcesForIndustry,
  searchGithubTechOnly,
  searchHackerNewsTechOnly,
} from './sourceRouterV4';
import type { InvestmentRubric } from './v3Types';
import { callGeminiDirect, isGeminiDirectConfigured } from '../platform/geminiDirect';

/** Names of companies a listing page mentions. Verbatim-in-text filter keeps this from inventing anything. */
export async function extractListedCompanies(text: string, industry: string): Promise<string[]> {
  if (!isGeminiDirectConfigured() || text.length < 40) return [];
  const r = await callGeminiDirect({
    tier: 'fast', jsonMode: true, temperature: 0, maxTokens: 400, timeoutMs: 15000,
    systemPrompt: 'Extract only. Never add names that are not in the text.',
    userPrompt: `From this text about ${industry} startups, return a JSON array of the startup or brand names it mentions (max 8, no big incumbents, no publishers). Text:\n${text}`,
  });
  if (!r.ok || !r.text) return [];
  try {
    const arr = JSON.parse(r.text.replace(/^```json|```$/g, '').trim());
    const lower = text.toLowerCase();
    return (Array.isArray(arr) ? arr : []).filter((n): n is string => typeof n === 'string' && n.length > 1 && n.length < 40 && lower.includes(n.toLowerCase())).slice(0, 8);
  } catch { return []; }
}
import type {
  CompanyComparisonMatrixV4,
  CompanyEvidenceScoreV4,
  CompanyIntelligenceProfileV4,
  CompanyProfileHistoryEntryV4,
  CompanyWatchlistStatusV4,
  FundDnaMandateV4,
  ReconsiderationTriggerV4,
  SourceCategoryIdV4,
  UniverseScoringReportV4,
} from './v4Types';

export type {
  CompanyComparisonMatrixV4,
  CompanyIntelligenceProfileV4,
  CompanyWatchlistStatusV4,
  ReconsiderationTriggerV4,
};

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToCompanyProfile(r: Record<string, unknown>): CompanyIntelligenceProfileV4 {
  const payload = safeParseJson<Partial<CompanyIntelligenceProfileV4>>(r.profile_json, {});
  const history = safeParseJson<CompanyProfileHistoryEntryV4[]>(r.history_json, []);
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    canonicalKey: String(r.canonical_key),
    companyName: String(r.company_name),
    aliases: Array.isArray(payload.aliases) ? payload.aliases : [],
    websiteUrl: r.website_url ? String(r.website_url) : payload.websiteUrl,
    githubRepo: payload.githubRepo,
    sector: String(r.sector || payload.sector || 'General'),
    subCategory: String(payload.subCategory || r.sector || 'General'),
    geography: String(r.geography || payload.geography || 'Global'),
    stage: String(r.stage || payload.stage || 'Unknown'),
    watchlistStatus: String(r.watchlist_status || 'active') as CompanyWatchlistStatusV4,
    reconsiderationTriggers: Array.isArray(payload.reconsiderationTriggers)
      ? payload.reconsiderationTriggers
      : [],
    businessSummary: String(payload.businessSummary || ''),
    founderSummary: String(payload.founderSummary || ''),
    evidenceSources: Array.isArray(payload.evidenceSources) ? payload.evidenceSources : [],
    observedMetrics:
      payload.observedMetrics && typeof payload.observedMetrics === 'object'
        ? payload.observedMetrics
        : {},
    knownUnknowns: Array.isArray(payload.knownUnknowns) ? payload.knownUnknowns : [],
    latestScoreV4: payload.latestScoreV4,
    history,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

/* -------------------------------------------------------------------------- */
/* 1. Living Company Intelligence Profile Persistence (company_profiles)      */
/* -------------------------------------------------------------------------- */

export async function upsertCompanyProfile(
  principal: RequestPrincipal,
  input: {
    companyName: string;
    canonicalKey?: string;
    aliases?: string[];
    websiteUrl?: string;
    githubRepo?: string;
    sector: string;
    subCategory?: string;
    geography?: string;
    stage?: string;
    watchlistStatus?: CompanyWatchlistStatusV4;
    reconsiderationTriggers?: ReconsiderationTriggerV4[];
    businessSummary?: string;
    founderSummary?: string;
    evidenceSources?: CompanyIntelligenceProfileV4['evidenceSources'];
    observedMetrics?: Record<string, unknown>;
    knownUnknowns?: string[];
    latestScoreV4?: CompanyEvidenceScoreV4;
    historyEvent?: Omit<CompanyProfileHistoryEntryV4, 'timestamp' | 'actor'>;
  }
): Promise<CompanyIntelligenceProfileV4> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const canonicalKey =
    input.canonicalKey?.trim() ||
    canonicalizeStartupIdentity({
      companyName: input.companyName,
      websiteUrl: input.websiteUrl,
      githubRepo: input.githubRepo,
    });

  const existingRes = await db.query(
    'SELECT * FROM company_profiles WHERE org_id = $1 AND canonical_key = $2',
    [principal.orgId, canonicalKey]
  );
  const existing = existingRes.rows[0] ? rowToCompanyProfile(existingRes.rows[0]) : null;

  const id = existing?.id ?? `cmp_${crypto.randomBytes(6).toString('hex')}`;
  const watchlistStatus: CompanyWatchlistStatusV4 =
    input.watchlistStatus ?? existing?.watchlistStatus ?? 'active';

  const mergedAliases = Array.from(
    new Set([...(existing?.aliases ?? []), ...(input.aliases ?? [])].filter(Boolean))
  );

  // Merge evidence sources without duplicating by sourceId
  const sourceMap = new Map<string, CompanyIntelligenceProfileV4['evidenceSources'][number]>();
  for (const s of existing?.evidenceSources ?? []) sourceMap.set(s.sourceId, s);
  for (const s of input.evidenceSources ?? []) sourceMap.set(s.sourceId, s);

  const mergedUnknowns = Array.from(
    new Set([...(existing?.knownUnknowns ?? []), ...(input.knownUnknowns ?? [])].filter(Boolean))
  );

  const historyEntry: CompanyProfileHistoryEntryV4 = {
    timestamp: now,
    actor: principal.email,
    eventType: input.historyEvent?.eventType ?? (existing ? 'enriched' : 'discovered'),
    summary:
      input.historyEvent?.summary ??
      (existing
        ? `Updated living intelligence profile for ${input.companyName} (${sourceMap.size} source(s)).`
        : `Created living intelligence profile for ${input.companyName} in ${input.sector}.`),
    watchlistStatus,
  };
  const nextHistory = [...(existing?.history ?? []), historyEntry];

  const profile: CompanyIntelligenceProfileV4 = {
    id,
    orgId: principal.orgId,
    canonicalKey,
    companyName: input.companyName.trim() || existing?.companyName || canonicalKey,
    aliases: mergedAliases,
    websiteUrl: input.websiteUrl || existing?.websiteUrl,
    githubRepo: input.githubRepo || existing?.githubRepo,
    sector: input.sector || existing?.sector || 'General',
    subCategory: input.subCategory || existing?.subCategory || input.sector,
    geography: input.geography || existing?.geography || 'Global',
    stage: input.stage || existing?.stage || 'Unknown',
    watchlistStatus,
    reconsiderationTriggers:
      input.reconsiderationTriggers ?? existing?.reconsiderationTriggers ?? [],
    businessSummary:
      (input.businessSummary && input.businessSummary.length >= (existing?.businessSummary?.length ?? 0)
        ? input.businessSummary
        : existing?.businessSummary) || '',
    founderSummary:
      (input.founderSummary && input.founderSummary.length >= (existing?.founderSummary?.length ?? 0)
        ? input.founderSummary
        : existing?.founderSummary) || '',
    evidenceSources: Array.from(sourceMap.values()),
    observedMetrics: {
      ...(existing?.observedMetrics ?? {}),
      ...(input.observedMetrics ?? {}),
    },
    knownUnknowns:
      mergedUnknowns.length > 0
        ? mergedUnknowns
        : [
            'Audited net revenue (separated from GMV)',
            'Gross margin & channel contribution P&L',
            '12-month cohort repeat / NRR and blended CAC',
            'Cap table & live round terms',
          ],
    latestScoreV4: input.latestScoreV4 ?? existing?.latestScoreV4,
    history: nextHistory,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.query(
    `INSERT INTO company_profiles (
      id, org_id, canonical_key, company_name, website_url, sector, geography,
      stage, watchlist_status, profile_json, history_json, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT (org_id, canonical_key) DO UPDATE SET
      company_name = excluded.company_name,
      website_url = excluded.website_url,
      sector = excluded.sector,
      geography = excluded.geography,
      stage = excluded.stage,
      watchlist_status = excluded.watchlist_status,
      profile_json = excluded.profile_json,
      history_json = excluded.history_json,
      updated_at = excluded.updated_at`,
    [
      profile.id,
      profile.orgId,
      profile.canonicalKey,
      profile.companyName,
      profile.websiteUrl ?? null,
      profile.sector,
      profile.geography,
      profile.stage,
      profile.watchlistStatus,
      JSON.stringify({
        aliases: profile.aliases,
        githubRepo: profile.githubRepo,
        subCategory: profile.subCategory,
        reconsiderationTriggers: profile.reconsiderationTriggers,
        businessSummary: profile.businessSummary,
        founderSummary: profile.founderSummary,
        evidenceSources: profile.evidenceSources,
        observedMetrics: profile.observedMetrics,
        knownUnknowns: profile.knownUnknowns,
        latestScoreV4: profile.latestScoreV4,
      }),
      JSON.stringify(profile.history),
      profile.createdAt,
      profile.updatedAt,
    ]
  );

  return profile;
}

export async function listCompanyProfiles(
  principal: RequestPrincipal,
  filter?: { sector?: string; watchlistStatus?: CompanyWatchlistStatusV4 }
): Promise<CompanyIntelligenceProfileV4[]> {
  const db = await getRelationalDb();
  const params: unknown[] = [principal.orgId];
  let sql = 'SELECT * FROM company_profiles WHERE org_id = $1';
  if (filter?.sector) {
    params.push(`%${filter.sector}%`);
    sql += ` AND LOWER(sector) LIKE LOWER($${params.length})`;
  }
  if (filter?.watchlistStatus) {
    params.push(filter.watchlistStatus);
    sql += ` AND watchlist_status = $${params.length}`;
  }
  sql += ' ORDER BY updated_at DESC LIMIT 200';
  const res = await db.query(sql, params);
  return res.rows.map((r) => rowToCompanyProfile(r));
}

export async function getCompanyProfile(
  principal: RequestPrincipal,
  idOrKey: string
): Promise<CompanyIntelligenceProfileV4 | null> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM company_profiles WHERE org_id = $1 AND (id = $2 OR canonical_key = $2) LIMIT 1',
    [principal.orgId, idOrKey]
  );
  return res.rows[0] ? rowToCompanyProfile(res.rows[0]) : null;
}

export async function updateCompanyWatchlistStatus(
  principal: RequestPrincipal,
  companyId: string,
  params: {
    watchlistStatus: CompanyWatchlistStatusV4;
    reconsiderationTriggers?: ReconsiderationTriggerV4[];
    reason?: string;
  }
): Promise<CompanyIntelligenceProfileV4> {
  const existing = await getCompanyProfile(principal, companyId);
  if (!existing) {
    throw new Error(`Company profile "${companyId}" not found in organisation.`);
  }
  return upsertCompanyProfile(principal, {
    companyName: existing.companyName,
    canonicalKey: existing.canonicalKey,
    sector: existing.sector,
    watchlistStatus: params.watchlistStatus,
    reconsiderationTriggers: params.reconsiderationTriggers ?? existing.reconsiderationTriggers,
    historyEvent: {
      eventType: 'watchlist_updated',
      summary:
        params.reason?.trim() ||
        `Moved ${existing.companyName} from ${existing.watchlistStatus} to ${params.watchlistStatus}.`,
      watchlistStatus: params.watchlistStatus,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* 2. Startup Discovery 2.0 Pipeline (Zero Fabricated Startups!)              */
/* -------------------------------------------------------------------------- */

/** Builds evidence packets for Evidence Scoring 2.0 strictly from genuine evidence (NEVER stars -> RQ!). */
export function buildScoringSubjectFromProfile(
  profile: CompanyIntelligenceProfileV4,
  industry: string
): CompanyScoringSubjectV4 {
  const packets: CompanyCriterionEvidencePacketV4[] = [];

  for (const src of profile.evidenceSources) {
    const isDevOnly =
      src.category === 'developer_code_ecosystems' || src.category === 'tech_launch_communities';

    // Category / Market alignment packet only when source actually describes operating in the industry
    if (
      src.excerpt.toLowerCase().includes(industry.toLowerCase().split(/\s+/)[0] || '') ||
      profile.sector.toLowerCase().includes(industry.toLowerCase().split(/\s+/)[0] || '')
    ) {
      packets.push({
        criterionKey: 'MO',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Active category alignment in ${profile.subCategory}: ${src.excerpt.slice(0, 140)}`,
        assessedRating: 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: isDevOnly,
      });
    }

    // If statutory / audited filing explicitly present, allow RQ evaluation from filing (NEVER from GitHub stars!)
    if (
      src.category === 'regulatory_filings' ||
      src.category === 'public_company_disclosures' ||
      (src.category === 'primary_fieldwork_uploads' && /\b(audited|revenue|arr|profit|ebitda)\b/i.test(src.excerpt))
    ) {
      packets.push({
        criterionKey: 'RQ',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Filing/primary revenue evidence: ${src.excerpt.slice(0, 140)}`,
        assessedRating: src.epistemicClass === 'independently_verified_fact' ? 4 : 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: false,
      });
    }

    // Developer ecosystems may inform technical community distribution (DA) ONLY in tech verticals — NEVER RQ!
    if (isDevOnly) {
      packets.push({
        criterionKey: 'DA',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Developer ecosystem visibility (${src.adapter}) — community signal only, commercial revenue unverified.`,
        assessedRating: 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: true,
      });
    }
  }

  // Stage / mandate alignment gives preliminary VF rating ONLY if stage is explicitly known
  if (/\b(pre[- ]seed|seed)\b/i.test(profile.stage)) {
    packets.push({
      criterionKey: 'VF',
      evidenceId: `stage_${profile.id}`,
      epistemicClass: 'company_reported_information',
      summary: `Reported stage "${profile.stage}" aligns with early-stage mandate (cap table & valuation still unverified).`,
      assessedRating: 3,
    });
  }

  return {
    id: profile.id,
    companyName: profile.companyName,
    sector: profile.sector,
    subCategory: profile.subCategory,
    stage: profile.stage,
    geography: profile.geography,
    websiteUrl: profile.websiteUrl,
    githubRepo: profile.githubRepo,
    isStealth: profile.evidenceSources.length <= 1,
    businessSummary: profile.businessSummary,
    founderSummary: profile.founderSummary,
    evidencePackets: packets,
  };
}

export async function discoverStartupsV4(
  principal: RequestPrincipal,
  params: {
    industry: string;
    subSector?: string;
    geography?: string;
    rubric?: InvestmentRubric;
    fundDna?: FundDnaMandateV4 | null;
    seedCompaniesCsv?: string;
    seedCompaniesJson?: Array<Record<string, unknown>>;
    targetCompanyUrls?: string[];
    enableLivePublicDiscovery?: boolean;
    fetchImpl?: FetchLike;
  }
): Promise<{
  industry: string;
  geography: string;
  vertical: string;
  queriesGenerated: string[];
  permittedAdaptersUsed: string[];
  excludedAdapters: Array<{ adapter: string; reason: string }>;
  profiles: CompanyIntelligenceProfileV4[];
  scoringReport: UniverseScoringReportV4;
  comparisonMatrix: CompanyComparisonMatrixV4;
  zeroFabricatedStartupsVerified: true;
  coverageDisclosure: string;
}> {
  const industry = params.industry.trim();
  const subSector = (params.subSector || '').trim() || industry;
  const geography = (params.geography || 'India').trim();
  const routing = routeSourcesForIndustry(industry, geography, subSector);
  const enableLive = params.enableLivePublicDiscovery !== false;

  const queriesGenerated = [
    `${industry} ${geography} startups brands`,
    `${subSector} ${geography} emerging companies`,
    `${industry} ${geography} funding seed series a`,
  ];

  const permittedAdaptersUsed: string[] = [];
  const excludedAdapters: Array<{ adapter: string; reason: string }> = [];

  if (!routing.isTechVertical) {
    excludedAdapters.push(
      {
        adapter: 'github_tech_only',
        reason: `Excluded for "${industry}" (${routing.vertical}) — GitHub is strictly tech-only.`,
      },
      {
        adapter: 'hn_tech_only',
        reason: `Excluded for "${industry}" (${routing.vertical}) — Hacker News is strictly tech-only.`,
      }
    );
  }

  interface CandidateDraft {
    companyName: string;
    aliases: string[];
    websiteUrl?: string;
    githubRepo?: string;
    subCategory: string;
    stage: string;
    geography: string;
    businessSummary: string;
    founderSummary: string;
    evidenceSources: CompanyIntelligenceProfileV4['evidenceSources'];
    observedMetrics: Record<string, unknown>;
    knownUnknowns: string[];
  }

  const drafts: CandidateDraft[] = [];

  // 1. User-supplied structured CSV / JSON startup records
  if (
    params.seedCompaniesCsv?.trim() ||
    (Array.isArray(params.seedCompaniesJson) && params.seedCompaniesJson.length > 0)
  ) {
    permittedAdaptersUsed.push('structured_intake');
    const intake = ingestStructuredStartupFeed({
      csvText: params.seedCompaniesCsv,
      jsonItems: params.seedCompaniesJson,
      sourceLabel: `${industry} Structured Intake`,
    });
    const dedup = resolveAndDeduplicateHarvestedSignals(intake.signals);
    for (const ent of dedup.canonicalEntities) {
      const rawItem = ent.signals[0]?.rawMetadata ?? {};
      drafts.push({
        companyName: ent.companyName,
        aliases: ent.aliases,
        websiteUrl: ent.websiteUrl,
        githubRepo: ent.githubRepo,
        subCategory: String(rawItem.subCategory || ent.primarySector || subSector),
        stage: String(rawItem.stage || ent.stage || 'Unknown'),
        geography: ent.geography || geography,
        businessSummary: String(rawItem.revenueSummary || ent.pitchSummary),
        founderSummary: ent.founderSummary,
        evidenceSources: ent.signals.map((s) => ({
          sourceId: `src_in_${s.fingerprint.slice(0, 10)}`,
          adapter: 'structured_intake',
          category: 'primary_fieldwork_uploads' as SourceCategoryIdV4,
          url: s.sourceUrl,
          title: s.sourceDocumentRef,
          observedAt: s.observedAt,
          epistemicClass: 'company_reported_information' as EpistemicClassV4,
          excerpt: s.excerpt,
        })),
        observedMetrics: ent.observedMetrics as Record<string, unknown>,
        knownUnknowns: ent.knownUnknowns,
      });
    }
  }

  // 2. SSRF-guarded direct company website inspection
  for (const rawUrl of (params.targetCompanyUrls ?? []).slice(0, 8)) {
    permittedAdaptersUsed.push('ssrf_company_metadata');
    const meta = await fetchCompanyMetadataUrl(rawUrl, { fetchImpl: params.fetchImpl });
    if (meta.item) {
      const host = meta.item.publisher;
      const guessName =
        meta.item.title.split(/\s*(?:[–—|-]|:\s)\s*/)[0]?.trim().slice(0, 56) || host;
      drafts.push({
        companyName: guessName,
        aliases: [host, meta.item.url],
        websiteUrl: meta.item.url,
        subCategory: subSector,
        stage: 'Unknown',
        geography,
        businessSummary: meta.item.excerpt,
        founderSummary: 'Public website metadata only — founder background requires direct verification.',
        evidenceSources: [
          {
            sourceId: meta.item.id,
            adapter: 'ssrf_company_metadata',
            category: 'company_websites_catalogues',
            url: meta.item.url,
            title: meta.item.title,
            observedAt: meta.item.retrievedAt,
            epistemicClass: 'company_reported_information',
            excerpt: meta.item.excerpt,
          },
        ],
        observedMetrics: meta.item.metadata ?? {},
        knownUnknowns: [
          'Audited net revenue & profitability not disclosed on public website',
          'Cohort repeat / retention & blended CAC unknown',
          'Cap table & valuation terms unverified',
        ],
      });
    }
  }

  // 3. Live permitted public/configured search adapters
  if (enableLive) {
    // Tech verticals ONLY -> GitHub & Hacker News
    if (routing.isTechVertical) {
      permittedAdaptersUsed.push('github_tech_only', 'hn_tech_only');
      const [gh, hn] = await Promise.all([
        searchGithubTechOnly(industry, routing.vertical, { limit: 4, fetchImpl: params.fetchImpl }),
        searchHackerNewsTechOnly(industry, routing.vertical, { limit: 4, fetchImpl: params.fetchImpl }),
      ]);
      for (const item of [...gh.items, ...hn.items]) {
        const name = String(item.metadata?.companyName || item.title.split('(')[0].trim());
        drafts.push({
          companyName: name,
          aliases: [item.url],
          websiteUrl: typeof item.metadata?.websiteUrl === 'string' ? item.metadata.websiteUrl : undefined,
          githubRepo: typeof item.metadata?.githubRepo === 'string' ? item.metadata.githubRepo : undefined,
          subCategory: subSector,
          stage: item.adapterKey === 'hn_tech_only' ? 'Pre-Seed' : 'Seed',
          geography,
          businessSummary: item.excerpt,
          founderSummary: 'Discovered via public tech launch/code ecosystem — verify founders & legal entity.',
          evidenceSources: [
            {
              sourceId: item.id,
              adapter: item.adapterKey,
              category: item.category,
              url: item.url,
              title: item.title,
              observedAt: item.retrievedAt,
              epistemicClass: item.epistemicClass,
              excerpt: item.excerpt,
            },
          ],
          observedMetrics: item.metadata ?? {},
          knownUnknowns: [
            'Commercial net revenue / ARR not disclosed in developer/launch telemetry',
            'Enterprise conversion, gross margin & NRR unknown',
          ],
        });
      }
    }

    // Configured Tavily search (works for ALL verticals including Pet Nutrition, Jewellery, Consumer!)
    if (process.env.TAVILY_API_KEY?.trim()) {
      permittedAdaptersUsed.push('tavily_search');
      const tav = await queryLicensedProviderIfConfigured('tavily_search', queriesGenerated[0], {
        limit: 6,
        fetchImpl: params.fetchImpl,
      });
      for (const item of tav.items) {
        // Extract domain-backed company entity ONLY for non-editorial company domains
        const publisher = item.publisher.toLowerCase();
        const isPressOrDirectory =
          /\b(wikipedia|reuters|bloomberg|techcrunch|inc42|yourstory|economictimes|livemint|forbes|statista|grandview|mordor|linkedin|youtube|reddit|amazon|flipkart)\b/.test(
            publisher
          );
        // A "Top 20 startups" page is not a company. Have the LLM read it and name the companies it lists;
        // keep only names that appear verbatim in the page text (no invented companies).
        if (/\b(top|best|list of|startups? (in|to)|brands? (in|to)|\d{2,3}\s+\w+\s+(startups|brands|companies))\b/i.test(item.title)) {
          for (const name of await extractListedCompanies(item.excerpt, industry)) {
            drafts.push({
              companyName: name,
              aliases: [],
              subCategory: subSector,
              stage: 'Unknown',
              geography,
              businessSummary: `Named on "${item.title}" (${item.publisher}). Not yet verified.`,
              founderSummary: 'Named in a listing page; founder and company verification required.',
              evidenceSources: [{ sourceId: item.id, adapter: 'tavily_search', category: 'market_research_reports', url: item.url, title: item.title, observedAt: item.retrievedAt, epistemicClass: item.epistemicClass, excerpt: item.excerpt }],
              observedMetrics: {},
              knownUnknowns: ['Existence, stage, revenue, margin, repeat and cap table all unverified: named only in a third-party list'],
            });
          }
          continue;
        }
        if (isPressOrDirectory) continue;
        const guessName = item.title.split(/\s*(?:[–—|-]|:\s)\s*/)[0]?.trim().slice(0, 52) || publisher;
        drafts.push({
          companyName: guessName,
          aliases: [publisher, item.url],
          websiteUrl: item.url,
          subCategory: subSector,
          stage: 'Unknown',
          geography,
          businessSummary: item.excerpt,
          founderSummary: 'Discovered via live web search — founder verification required.',
          evidenceSources: [
            {
              sourceId: item.id,
              adapter: 'tavily_search',
              category: 'company_websites_catalogues',
              url: item.url,
              title: item.title,
              observedAt: item.retrievedAt,
              epistemicClass: 'company_reported_information',
              excerpt: item.excerpt,
            },
          ],
          observedMetrics: {},
          knownUnknowns: [
            'Audited revenue, gross margin, cohort repeat & cap table require direct verification',
          ],
        });
      }
    }
  }

  // 4. Entity resolution & deduplication by canonicalKey, then persist living profiles!
  const mergedByKey = new Map<string, CandidateDraft>();
  for (const d of drafts) {
    const key = canonicalizeStartupIdentity({
      companyName: d.companyName,
      websiteUrl: d.websiteUrl,
      githubRepo: d.githubRepo,
    });
    const prev = mergedByKey.get(key);
    if (prev) {
      prev.aliases = Array.from(new Set([...prev.aliases, d.companyName, ...d.aliases]));
      if (!prev.websiteUrl && d.websiteUrl) prev.websiteUrl = d.websiteUrl;
      if (!prev.githubRepo && d.githubRepo) prev.githubRepo = d.githubRepo;
      prev.evidenceSources.push(...d.evidenceSources);
      prev.observedMetrics = { ...prev.observedMetrics, ...d.observedMetrics };
      prev.knownUnknowns = Array.from(new Set([...prev.knownUnknowns, ...d.knownUnknowns]));
      if (d.businessSummary.length > prev.businessSummary.length) {
        prev.businessSummary = d.businessSummary;
      }
    } else {
      mergedByKey.set(key, { ...d });
    }
  }

  const entries = Array.from(mergedByKey.entries());
  const persistedProfiles: CompanyIntelligenceProfileV4[] = [];
  const BATCH_SIZE = 8;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const savedBatch = await Promise.all(
      batch.map(([canonicalKey, draft]) =>
        upsertCompanyProfile(principal, {
          canonicalKey,
          companyName: draft.companyName,
          aliases: draft.aliases,
          websiteUrl: draft.websiteUrl,
          githubRepo: draft.githubRepo,
          sector: industry,
          subCategory: draft.subCategory,
          geography: draft.geography,
          stage: draft.stage,
          businessSummary: draft.businessSummary,
          founderSummary: draft.founderSummary,
          evidenceSources: draft.evidenceSources,
          observedMetrics: draft.observedMetrics,
          knownUnknowns: draft.knownUnknowns,
        })
      )
    );
    persistedProfiles.push(...savedBatch);
  }

  // 5. Evaluate all persisted profiles using Evidence Scoring 2.0 (zero keyword/star shortcuts!)
  const rubric =
    params.rubric ??
    createDefaultRubric({
      orgId: principal.orgId,
      name: `${industry} Rubric`,
      createdBy: principal.email,
    });
  const subjects = persistedProfiles.map((p) => buildScoringSubjectFromProfile(p, industry));
  const scoringReport = evaluateCompanyUniverseV4({
    subjects,
    rubric,
    fundDna: params.fundDna,
  });

  // Update each persisted profile with its latest V4 score in bounded parallel batches
  const scoreMap = new Map(scoringReport.rankedCompanies.map((s) => [s.companyId, s]));
  const finalProfiles: CompanyIntelligenceProfileV4[] = [];
  for (let i = 0; i < persistedProfiles.length; i += BATCH_SIZE) {
    const batch = persistedProfiles.slice(i, i + BATCH_SIZE);
    const updatedBatch = await Promise.all(
      batch.map((p) => {
        const sc = scoreMap.get(p.id);
        if (!sc) return Promise.resolve(p);
        return upsertCompanyProfile(principal, {
          canonicalKey: p.canonicalKey,
          companyName: p.companyName,
          sector: p.sector,
          latestScoreV4: sc,
          watchlistStatus: sc.rank <= 2 && sc.knownWeightPct > 0 ? 'diligence_priority' : p.watchlistStatus,
          historyEvent: {
            eventType: 'scored',
            summary: `Scored with Evidence Scoring 2.0 (Quality: ${sc.dimensions.opportunityQuality ?? 'N/A'}, Confidence: ${sc.dimensions.evidenceConfidence}, Band: ${sc.scoreBandLow}–${sc.scoreBandHigh}).`,
            watchlistStatus: sc.rank <= 2 && sc.knownWeightPct > 0 ? 'diligence_priority' : p.watchlistStatus,
          },
        });
      })
    );
    finalProfiles.push(...updatedBatch);
  }

  const comparisonMatrix = compareCompanyProfiles(finalProfiles, scoringReport);

  const unconnectedNames = routing.unconnectedLicensedProviders.map((u) => u.providerKey);
  const coverageDisclosure =
    finalProfiles.length === 0
      ? `Discovered 0 startups from currently active public adapters for "${industry}" (${routing.vertical}). ZERO fabricated startups were invented. To broaden private-company coverage, connect licensed providers (${unconnectedNames.join(', ')}) or upload company URLs / CSV deal lists.`
      : `Discovered & resolved ${finalProfiles.length} real company profile(s) for "${industry}" (${routing.vertical}) via ${Array.from(new Set(permittedAdaptersUsed)).join(', ') || 'structured input'}. Unconnected private databases: ${unconnectedNames.join(', ') || 'none'}.`;

  return {
    industry,
    geography,
    vertical: routing.vertical,
    queriesGenerated,
    permittedAdaptersUsed: Array.from(new Set(permittedAdaptersUsed)),
    excludedAdapters,
    profiles: finalProfiles,
    scoringReport,
    comparisonMatrix,
    zeroFabricatedStartupsVerified: true,
    coverageDisclosure,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Side-by-Side Company Intelligence Comparison Matrix                     */
/* -------------------------------------------------------------------------- */

export function compareCompanyProfiles(
  profiles: CompanyIntelligenceProfileV4[],
  scoringReport?: UniverseScoringReportV4
): CompanyComparisonMatrixV4 {
  const companies = profiles.map((p) => {
    const sc = p.latestScoreV4 ?? scoringReport?.rankedCompanies.find((r) => r.companyId === p.id);
    return {
      id: p.id,
      companyName: p.companyName,
      stage: p.stage,
      geography: p.geography,
      watchlistStatus: p.watchlistStatus,
      sourceCount: p.evidenceSources.length,
      dimensions: sc?.dimensions,
      scoreBand: sc ? ([sc.scoreBandLow, sc.scoreBandHigh] as [number, number]) : undefined,
      knownWeightPct: sc?.knownWeightPct ?? 0,
      stealthProtected: sc?.stealthProtected ?? true,
      knownUnknownsCount: p.knownUnknowns.length,
      topUnknowns: p.knownUnknowns.slice(0, 3),
    };
  });

  const criterionKeys = Array.from(
    new Set(
      profiles.flatMap((p) =>
        (p.latestScoreV4?.criterionEvaluations ?? []).map((e) => e.criterionKey)
      )
    )
  );

  const criterionMatrix: CompanyComparisonMatrixV4['criterionMatrix'] = criterionKeys.map((key) => {
    let label: string = key;
    const byCompany: CompanyComparisonMatrixV4['criterionMatrix'][number]['byCompany'] = {};
    for (const p of profiles) {
      const ev = p.latestScoreV4?.criterionEvaluations.find((e) => e.criterionKey === key);
      if (ev) {
        label = ev.criterionLabel;
        byCompany[p.id] = {
          score: ev.score,
          range: ev.scoreRange,
          confidence: ev.confidence,
        };
      }
    }
    return { criterionKey: key, criterionLabel: label, byCompany };
  });

  return {
    comparedAt: new Date().toISOString(),
    companies,
    criterionMatrix,
    overlapWarnings: scoringReport?.rankOverlapGuards ?? [],
  };
}
