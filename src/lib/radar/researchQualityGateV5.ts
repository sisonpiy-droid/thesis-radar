// ThesisRadar V5/V6 — Chief Investment Research Reviewer (Automated Research Quality Control Gate)
// Pure deterministic TypeScript (zero node:* imports; safe in server & client bundles).
// Evaluates every investment thesis before presenting it as IC-ready across 8 measurable axes:
//   1. Source Reliability & Primary Authority
//   2. Evidence Freshness / Recency
//   3. Topical & Geographic Relevance
//   4. Evidence Coverage & Financial Model Grounding
//   5. Startup Entity Hygiene & Deduplication
//   6. Internal Consistency & Contradiction Check
//   7. Analytical Depth & Anti-Boilerplate Audit
//   8. Claims Requiring Verification (Actionable Diligence Queue)

import type { EvidenceRegisterItem, ScoredCompanyRecord, ThesisDocument } from './v3Types';
import type {
  ClaimVerificationTargetV5,
  ResearchQualityAuditV5,
  ResearchQualityCheckV5,
} from './v4Types';

const PUBLISHER_LEAK_PATTERNS =
  /\b(indianstartupnews|inc42|yourstory|entrackr|economictimes|etfoodworld|livemint|moneycontrol|vccircle|techcrunch|reuters|bloomberg|forbes|statista|kenresearch|mordor|imarc|grandview|wikipedia|prnewswire|businesswire|globenewswire|startuppedia|startuptalky)\b/i;

const PAGE_TITLE_PREFIX_PATTERN = /^(?:about|home|welcome\s+to|shop|buy|official|top\s+\d+|best\s+\d+)\s+/i;

const DUPLICATE_WORD_PATTERN = /\b([a-z]{4,})\s+\1\b/i;

function parseYear(raw?: string, referenceYear = new Date().getUTCFullYear()): number | null {
  if (!raw) return null;
  const years: number[] = [];
  for (const m of raw.matchAll(/(?:^|[^\d])((?:19|20)\d{2})(?!\d)/g)) {
    years.push(Number(m[1]));
  }
  for (const m of raw.matchAll(/\bFY\s*'?(\d{2})\b/gi)) {
    const yy = Number(m[1]);
    if (Number.isFinite(yy)) years.push(yy >= 80 ? 1900 + yy : 2000 + yy);
  }
  if (years.length === 0) return null;
  // Prefer publication years <= referenceYear so forecast ranges like "2019–2030" do NOT parse as 2030 (fresh)
  const publishedYears = years.filter((y) => y <= referenceYear);
  if (publishedYears.length === 0) return null;
  return Math.max(...publishedYears);
}

export function classifySourceFreshness(
  periodOrDate?: string,
  referenceYear = new Date().getUTCFullYear()
): 'fresh' | 'aging' | 'stale' | 'unknown' {
  const year = parseYear(periodOrDate, referenceYear);
  if (!year) return 'unknown';
  const age = referenceYear - year;
  if (age < 0) return 'unknown';
  if (age <= 2) return 'fresh';
  if (age <= 5) return 'aging';
  return 'stale';
}

function tokenizeTopic(text: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'india', 'indian',
    'united', 'states', 'global', 'market', 'industry', 'sector', 'thesis', 'investment',
    'autonomous', 'research', 'case', 'study', 'reference', 'brand', 'brands', 'clean', 'label',
  ]);
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stop.has(w))
    )
  );
}

function compactBrandRoot(name: string): string {
  return name
    .toLowerCase()
    .replace(PAGE_TITLE_PREFIX_PATTERN, '')
    .replace(/\b(inc|ltd|limited|pvt|private|llp|llc|corp|holdings|india|co|official)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/^(my|get|try|shop|buy|the|use|go)/, '');
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function statusForScore(score: number, passFloor = 70, warnFloor = 45): 'pass' | 'warn' | 'fail' {
  if (score >= passFloor) return 'pass';
  if (score >= warnFloor) return 'warn';
  return 'fail';
}

export function evaluateResearchQualityGateV5(
  thesis: Pick<
    ThesisDocument,
    | 'industry'
    | 'subSector'
    | 'geography'
    | 'businessModelArchetype'
    | 'investabilityVerdict'
    | 'evidenceRegister'
    | 'companies'
    | 'executiveSummary'
    | 'v4ResearchPlan'
    | 'v4CompiledModel'
    | 'v4Assassination'
    | 'v4InformationValue'
    | 'v5ResearchDepth'
    | 'v5MandateAlignment'
    | 'v5DevilsAdvocate'
    | 'unresolvedContradictions'
  >,
  referenceYear = new Date().getUTCFullYear()
): ResearchQualityAuditV5 {
  const evidence: EvidenceRegisterItem[] = Array.isArray(thesis.evidenceRegister)
    ? thesis.evidenceRegister
    : [];
  const companies: ScoredCompanyRecord[] = Array.isArray(thesis.companies) ? thesis.companies : [];
  const companyTokens = companies
    .slice(0, 20)
    .flatMap((c) => tokenizeTopic(c.companyName || ''));
  const topicTokens = Array.from(
    new Set([
      ...tokenizeTopic(`${thesis.industry} ${thesis.subSector || ''}`),
      ...companyTokens,
    ])
  );
  const isIndiaGeo = /\bindia\b/i.test(thesis.geography || '');

  const checks: ResearchQualityCheckV5[] = [];
  const flaggedWeaknesses: string[] = [];
  const claimsRequiringVerification: ClaimVerificationTargetV5[] = [];

  // 1. Source Reliability & Primary Authority
  // STRICT EPISTEMIC SEPARATION: Only independently verified [V] items qualify as primary/statutory
  // authority (never [F] founder/company-reported, never non-[V] user_verified, never press-article claim bodies).
  const STATUTORY_AUTHORITY_REGEX =
    /\b(sec|edgar|mca|roc|rbi|mospi|fssai|bis|census|annual\s+report|drhp|statutory|filing|government|mohfw|sebi|fda|uspto|wipo|audited)\b/i;

  const totalEv = evidence.length;
  const primaryCount = evidence.filter((e) => {
    if (e.tag !== 'V') return false;
    const sourceAndUrl = `${e.source || ''} ${e.url || ''}`;
    if (STATUTORY_AUTHORITY_REGEX.test(sourceAndUrl)) return true;
    // Allow verified [V] primary non-press sources (e.g. government/academic/audited briefs),
    // but never grant primary authority to press/blog publishers lacking statutory authority.
    return !PUBLISHER_LEAK_PATTERNS.test(sourceAndUrl);
  }).length;
  const citedUrlCount = evidence.filter((e) => Boolean(e.url && /^https?:\/\//i.test(e.url))).length;
  const primaryAuthorityPct = totalEv > 0 ? Math.round((primaryCount / totalEv) * 100) : 0;
  const urlTraceabilityPct = totalEv > 0 ? Math.round((citedUrlCount / totalEv) * 100) : 0;
  const reliabilityScore =
    totalEv === 0
      ? 10
      : clamp(
          Math.min(40, totalEv * 4) +
            Math.round(primaryAuthorityPct * 0.35) +
            Math.round(urlTraceabilityPct * 0.25)
        );
  const relStatus = statusForScore(reliabilityScore, 70, 45);
  checks.push({
    checkId: 'source_reliability',
    label: 'Source Reliability & URL Traceability',
    status: relStatus,
    score: reliabilityScore,
    detail:
      totalEv === 0
        ? 'Zero retrieved evidence records — connect public/licensed adapters or upload primary documents.'
        : `${totalEv} evidence item(s); ${primaryAuthorityPct}% primary/statutory authority; ${urlTraceabilityPct}% carry verifiable URLs.`,
  });
  if (relStatus !== 'pass') {
    flaggedWeaknesses.push(
      `Source reliability needs strengthening (${primaryAuthorityPct}% primary authority across ${totalEv} sources).`
    );
  }

  // 2. Evidence Freshness / Recency
  let freshCount = 0;
  let agingCount = 0;
  let staleCount = 0;
  for (const e of evidence) {
    const tier = e.freshnessTier ?? classifySourceFreshness(e.period, referenceYear);
    if (tier === 'fresh') freshCount += 1;
    else if (tier === 'aging') agingCount += 1;
    else if (tier === 'stale') staleCount += 1;
  }
  const datedCount = freshCount + agingCount + staleCount;
  const freshSourcesPct = datedCount > 0 ? Math.round((freshCount / datedCount) * 100) : 0;
  const staleRatio = datedCount > 0 ? staleCount / datedCount : 0;
  const freshnessScore =
    datedCount === 0
      ? 40
      : clamp(freshSourcesPct * 0.75 + (agingCount / datedCount) * 30 - staleRatio * 65);
  const freshStatus = statusForScore(freshnessScore, 68, 42);
  checks.push({
    checkId: 'evidence_freshness',
    label: 'Data Freshness & Recency',
    status: freshStatus,
    score: freshnessScore,
    detail:
      datedCount === 0
        ? 'Evidence items lack publication dates; verify source recency before IC.'
        : `${freshSourcesPct}% fresh (<=2y), ${agingCount} aging (3–5y), ${staleCount} stale (>5y).`,
  });
  if (staleCount > 0) {
    flaggedWeaknesses.push(
      `${staleCount} stale source(s) (>5 years old) remain in the evidence register; verify against 2025–2026 filings/data.`
    );
  }

  // 3. Topical & Geographic Relevance
  let onTopicCount = 0;
  let geoMismatchCount = 0;
  for (const e of evidence) {
    const blob = `${e.claim} ${e.source}`.toLowerCase();
    const matchedTopic =
      (e.topicalRelevanceScore !== undefined && e.topicalRelevanceScore >= 35) ||
      topicTokens.some((tok) => blob.includes(tok));
    if (matchedTopic) onTopicCount += 1;
    if (
      isIndiaGeo &&
      /\b(sec form|edgar|cik\s+\d+|u\.s\. securities and exchange)\b/i.test(blob) &&
      !/\bindia\b/i.test(blob)
    ) {
      geoMismatchCount += 1;
    }
  }
  const topicalPct = totalEv > 0 ? Math.round((onTopicCount / totalEv) * 100) : 0;
  const geoPenalty = totalEv > 0 ? Math.min(30, Math.round((geoMismatchCount / totalEv) * 45)) : 0;
  const relevanceScore = totalEv === 0 ? 15 : clamp(topicalPct - geoPenalty);
  const relvStatus = statusForScore(relevanceScore, 68, 45);
  checks.push({
    checkId: 'topical_geo_relevance',
    label: 'Topical & Geographic Relevance',
    status: relvStatus,
    score: relevanceScore,
    detail:
      totalEv === 0
        ? 'No sources available to verify industry/geography alignment.'
        : `${topicalPct}% of evidence directly references "${thesis.industry}" topic terms${geoMismatchCount > 0 ? `; ${geoMismatchCount} foreign SEC comparator filing(s) detected for ${thesis.geography}` : ''}.`,
  });
  if (relvStatus !== 'pass') {
    flaggedWeaknesses.push(
      `Only ${topicalPct}% of evidence directly matches "${thesis.industry}" (${geoMismatchCount} foreign-geography filing(s)).`
    );
  }

  // 4. Evidence Coverage & Financial Model Grounding
  const unknownVars = thesis.v4CompiledModel?.unknownVariables ?? [];
  const totalModelVars = Math.max(
    1,
    thesis.v4CompiledModel?.inputs?.length ?? unknownVars.length
  );
  const populatedVarsPct = Math.round(((totalModelVars - unknownVars.length) / totalModelVars) * 100);
  const coverageScore = thesis.v4CompiledModel
    ? clamp(populatedVarsPct * 0.8 + (totalEv >= 8 ? 20 : totalEv * 2))
    : clamp(totalEv >= 15 ? 82 : totalEv * 5);
  const covStatus = statusForScore(coverageScore, 65, 35);
  checks.push({
    checkId: 'evidence_coverage',
    label: 'Financial Model & Claim Grounding',
    status: covStatus,
    score: coverageScore,
    detail: thesis.v4CompiledModel
      ? `${totalModelVars - unknownVars.length}/${totalModelVars} core financial variables backed (${unknownVars.length} explicitly preserved as UNKNOWN — zero fabrication).`
      : `Reference/compiled thesis backed by ${totalEv} evidence items.`,
  });
  if (unknownVars.length > 0) {
    claimsRequiringVerification.push({
      id: 'cv_model_unknowns',
      area: 'Market Sizing & Unit Economics',
      claimOrGap: `${unknownVars.length} unverified financial model inputs (${unknownVars.slice(0, 5).join(', ')})`,
      reasonFlagged: 'Public sources did not disclose audited bottom-up figures; preserved honestly as UNKNOWN.',
      recommendedSource: 'Founder data room P&L, MCA/RoC statutory filings, or audited distributor invoices.',
      priority: 'high',
    });
  }

  // 5. Startup Entity Hygiene & Deduplication
  let publisherLeaks = 0;
  let pageTitleLeaks = 0;
  let duplicateBrands = 0;
  let foreignStartups = 0;
  const seenRoots = new Map<string, string>();
  for (const c of companies) {
    const name = c.companyName || '';
    if (PUBLISHER_LEAK_PATTERNS.test(name) || PUBLISHER_LEAK_PATTERNS.test(c.websiteUrl || '')) {
      publisherLeaks += 1;
    }
    if (PAGE_TITLE_PREFIX_PATTERN.test(name)) {
      pageTitleLeaks += 1;
    }
    const root = compactBrandRoot(name);
    if (root.length >= 3) {
      if (seenRoots.has(root)) duplicateBrands += 1;
      else seenRoots.set(root, name);
    }
    if (isIndiaGeo && /\b(us|usa|united states|sec registrant|delaware)\b/i.test(`${c.geography} ${c.stage}`)) {
      foreignStartups += 1;
    }
  }
  const suspectedEntityIssuesCount = publisherLeaks + pageTitleLeaks + duplicateBrands + foreignStartups;
  const hygieneScore =
    companies.length === 0
      ? 60
      : clamp(100 - publisherLeaks * 28 - duplicateBrands * 22 - pageTitleLeaks * 18 - foreignStartups * 12);
  const hygStatus = statusForScore(hygieneScore, 75, 50);
  checks.push({
    checkId: 'entity_hygiene',
    label: 'Startup Entity Hygiene & Deduplication',
    status: hygStatus,
    score: hygieneScore,
    detail:
      companies.length === 0
        ? 'No startups screened yet; supply seed CSV/URLs or connect private-market APIs.'
        : suspectedEntityIssuesCount === 0
          ? `${companies.length} clean startup profile(s) with zero publisher leaks or duplicate brand aliases.`
          : `${suspectedEntityIssuesCount} issue(s) across ${companies.length} entities (${publisherLeaks} publisher leaks, ${duplicateBrands} duplicate aliases, ${pageTitleLeaks} page-title artifacts, ${foreignStartups} non-${thesis.geography} filers).`,
  });
  if (suspectedEntityIssuesCount > 0) {
    flaggedWeaknesses.push(
      `Startup universe contains ${suspectedEntityIssuesCount} entity hygiene issue(s) requiring cleanup before partner review.`
    );
  }

  // 6. Internal Consistency, Mandate-Veto Invariant & Duplicate Evidence Check
  const verdict = thesis.investabilityVerdict ?? thesis.v4Assassination?.investabilityVerdict;
  const skepticism = thesis.v5DevilsAdvocate?.overallSkepticismScore ?? 50;
  const mandateFit = thesis.v5MandateAlignment?.overallFitScore ?? 70;
  const fatalFlaws = thesis.v5DevilsAdvocate?.fatalFlawsCount ?? 0;
  const isInvestableVerdict =
    verdict === 'investable_high_conviction' || verdict === 'investable_conditional';
  const consistencyIssues: string[] = [];
  let mandateVetoContradiction = false;

  if (thesis.v5MandateAlignment?.excludedByMandate && isInvestableVerdict) {
    mandateVetoContradiction = true;
    consistencyIssues.push(
      `Mandate-veto contradiction: Thesis triggers explicit fund exclusion (excludedByMandate=true) yet carries an investable verdict (${verdict}).`
    );
  }
  if (thesis.v5MandateAlignment?.alignmentVerdict === 'outside_mandate' && isInvestableVerdict) {
    mandateVetoContradiction = true;
    consistencyIssues.push(
      `Mandate-veto contradiction: Thesis is outside_mandate (${mandateFit}/100) yet carries an investable verdict (${verdict}).`
    );
  }
  if (
    thesis.v5MandateAlignment?.alignmentVerdict === 'weak_mandate_fit' &&
    verdict === 'investable_high_conviction'
  ) {
    consistencyIssues.push(
      `High-conviction verdict conflicts with weak fund mandate alignment (${mandateFit}/100).`
    );
  }
  if (
    thesis.v4Assassination?.investabilityVerdict &&
    thesis.investabilityVerdict &&
    thesis.v4Assassination.investabilityVerdict !== thesis.investabilityVerdict
  ) {
    consistencyIssues.push(
      `Verdict mismatch: Thesis investabilityVerdict (${thesis.investabilityVerdict}) contradicts assassination verdict (${thesis.v4Assassination.investabilityVerdict}).`
    );
  }
  if (verdict === 'investable_high_conviction' && (skepticism >= 75 || fatalFlaws >= 2)) {
    consistencyIssues.push(
      `High-conviction verdict conflicts with severe Devil's Advocate skepticism (${skepticism}/100, ${fatalFlaws} fatal flaw(s)).`
    );
  }
  if (verdict === 'investable_high_conviction' && mandateFit < 55) {
    consistencyIssues.push(
      `High-conviction verdict conflicts with weak fund mandate alignment (${mandateFit}/100).`
    );
  }
  if (verdict === 'investable_high_conviction' && unknownVars.length >= 6) {
    consistencyIssues.push(
      `High-conviction call issued despite ${unknownVars.length} unverified core financial inputs.`
    );
  }

  // Flag duplicate evidence claims or duplicate verifiable URLs in the Evidence Register
  const seenClaims = new Set<string>();
  const seenUrls = new Set<string>();
  let duplicateEvidenceCount = 0;
  for (const e of evidence) {
    const normClaim = (e.claim || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const normUrl = (e.url || '').trim().toLowerCase().replace(/\/+$/, '');
    const dupClaim = normClaim.length >= 20 && seenClaims.has(normClaim);
    const dupUrl = normUrl.length >= 12 && /^https?:\/\//.test(normUrl) && seenUrls.has(normUrl);
    if (dupClaim || dupUrl) {
      duplicateEvidenceCount += 1;
    }
    if (normClaim.length >= 20) seenClaims.add(normClaim);
    if (normUrl.length >= 12 && /^https?:\/\//.test(normUrl)) seenUrls.add(normUrl);
  }
  if (duplicateEvidenceCount > 0) {
    consistencyIssues.push(
      `Evidence register contains ${duplicateEvidenceCount} duplicate claim/URL record(s); deduplicate to prevent inflated coverage.`
    );
  }

  const rawConsistencyScore = clamp(
    100 - consistencyIssues.length * 30 - (duplicateEvidenceCount > 0 ? Math.min(20, duplicateEvidenceCount * 6) : 0)
  );
  const consistencyScore = mandateVetoContradiction ? Math.min(rawConsistencyScore, 25) : rawConsistencyScore;
  const consStatus = statusForScore(consistencyScore, 75, 50);
  checks.push({
    checkId: 'internal_consistency',
    label: 'Internal Consistency & Verdict Discipline',
    status: consStatus,
    score: consistencyScore,
    detail:
      consistencyIssues.length === 0
        ? `Verdict (${verdict ?? 'conditional'}) is aligned with skepticism (${skepticism}/100), mandate fit (${mandateFit}/100), and known evidence gaps.`
        : consistencyIssues.join(' '),
  });
  flaggedWeaknesses.push(...consistencyIssues);

  // 7. Analytical Depth & Anti-Boilerplate Audit
  const vertical = thesis.v5ResearchDepth?.vertical ?? thesis.v4ResearchPlan?.vertical ?? 'general_venture';
  const vcLayersCount = thesis.v5ResearchDepth?.valueChainLayers?.length ?? 0;
  const insightsCount = thesis.v5ResearchDepth?.nonObviousInsights?.length ?? 0;
  const hyp = thesis.v5ResearchDepth?.thirtySecondBrief?.oneSentenceHypothesis ?? '';
  const hasDupWord = DUPLICATE_WORD_PATTERN.test(hyp);
  const genericFallbackForConsumer =
    vertical === 'general_venture' &&
    (thesis.businessModelArchetype === 'consumer_repeat_cpg' ||
      /\b(beverage|drink|food|snack|beauty|pet|toy|apparel|consumer|d2c)\b/i.test(thesis.industry));
  let depthScore = 55;
  if (vcLayersCount >= 5) depthScore += 20;
  else if (vcLayersCount >= 3) depthScore += 10;
  if (insightsCount >= 4) depthScore += 15;
  if (vertical !== 'general_venture') depthScore += 10;
  if (genericFallbackForConsumer) depthScore -= 28;
  if (hasDupWord) depthScore -= 15;
  depthScore = clamp(depthScore);
  const depthStatus = statusForScore(depthScore, 75, 50);
  checks.push({
    checkId: 'analytical_depth',
    label: 'Analytical Depth & Vertical Specificity',
    status: depthStatus,
    score: depthScore,
    detail: `Vertical="${vertical}", ${vcLayersCount} value-chain layers, ${insightsCount} non-obvious insights${genericFallbackForConsumer ? ' (WARNING: generic vertical fallback on consumer category)' : ''}${hasDupWord ? ' (WARNING: repeated phrase detected)' : ''}.`,
  });
  if (genericFallbackForConsumer) {
    flaggedWeaknesses.push(
      `Industry "${thesis.industry}" fell back to generic vertical template instead of sector-specific analysis.`
    );
  }

  // 8. Claims Requiring Primary Verification (VOI + Unresolved Contradictions)
  const topVoi = thesis.v4InformationValue?.prioritizedQuestions ?? [];
  for (const q of topVoi.slice(0, 3)) {
    claimsRequiringVerification.push({
      id: `cv_voi_${q.id || claimsRequiringVerification.length + 1}`,
      area: q.category || 'Primary Diligence',
      claimOrGap: q.question,
      reasonFlagged: `High Value-of-Information diligence gap (VOI ${q.voiScore}/100) affecting IC conviction.`,
      recommendedSource: q.recommendedChannel || 'Primary operator interviews & audited data room.',
      priority: q.voiScore >= 75 ? 'high' : 'medium',
    });
  }
  for (const c of (thesis.unresolvedContradictions ?? []).slice(0, 2)) {
    if (!claimsRequiringVerification.some((x) => x.claimOrGap === c)) {
      claimsRequiringVerification.push({
        id: `cv_contra_${claimsRequiringVerification.length + 1}`,
        area: 'Contradiction / Gap',
        claimOrGap: c,
        reasonFlagged: 'Unresolved contradiction or missing data disclosed in thesis register.',
        recommendedSource: 'Cross-source triangulation or primary fieldwork verification.',
        priority: 'medium',
      });
    }
  }
  const verifyScore = clamp(
    claimsRequiringVerification.length <= 2 ? 85 : Math.max(45, 90 - claimsRequiringVerification.length * 7)
  );
  checks.push({
    checkId: 'claim_verification',
    label: 'Verification Queue & Diligence Readiness',
    status: statusForScore(verifyScore, 75, 50),
    score: verifyScore,
    detail: `${claimsRequiringVerification.length} specific claim(s)/gap(s) flagged for primary verification prior to Investment Committee.`,
  });

  // Weighted Overall Quality Score & Honest Readiness Verdict
  const weights: Record<ResearchQualityCheckV5['checkId'], number> = {
    source_reliability: 0.16,
    evidence_freshness: 0.12,
    topical_geo_relevance: 0.16,
    evidence_coverage: 0.14,
    entity_hygiene: 0.14,
    internal_consistency: 0.10,
    analytical_depth: 0.12,
    claim_verification: 0.06,
  };
  const overallQualityScore = clamp(
    checks.reduce((acc, ch) => acc + ch.score * (weights[ch.checkId] ?? 0.1), 0)
  );

  const failCount = checks.filter((c) => c.status === 'fail').length;
  let readinessStatus: ResearchQualityAuditV5['readinessStatus'];
  if (failCount >= 2 || overallQualityScore < 52) {
    readinessStatus = 'weak_research_flagged';
  } else if (failCount >= 1 || overallQualityScore < 76 || unknownVars.length >= 4) {
    readinessStatus = 'needs_verification';
  } else {
    readinessStatus = 'ic_ready';
  }

  const reviewerSummary =
    readinessStatus === 'ic_ready'
      ? `Chief Investment Reviewer: Quality gate passed (${overallQualityScore}/100) with ${freshSourcesPct}% fresh evidence, ${primaryAuthorityPct}% primary authority, and clean entity hygiene.`
      : readinessStatus === 'needs_verification'
        ? `Chief Investment Reviewer: Solid analytical baseline (${overallQualityScore}/100), but NOT term-sheet ready until ${claimsRequiringVerification.length} flagged verification gap(s) close.`
        : `Chief Investment Reviewer: Weak research flagged (${overallQualityScore}/100) — ${flaggedWeaknesses[0] || 'insufficient primary evidence and source relevance'}. Do not circulate to IC without remediation.`;

  return {
    auditedAt: new Date().toISOString(),
    overallQualityScore,
    readinessStatus,
    reviewerSummary,
    freshSourcesPct,
    staleSourcesCount: staleCount,
    primaryAuthorityPct,
    suspectedEntityIssuesCount,
    checks,
    flaggedWeaknesses: Array.from(new Set(flaggedWeaknesses)).slice(0, 8),
    claimsRequiringVerification: claimsRequiringVerification.slice(0, 8),
  };
}
