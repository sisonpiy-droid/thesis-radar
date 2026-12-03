// ThesisRadar V3 — Investment Mandate & Scoring Rubric Studio
// Distinguishes mandatory gates, editable 7-criterion weighted preferences (20/20/15/15/10/10/10),
// soft preferences, anti-thesis exclusions, unknown criteria, and exploratory hypotheses.
// Includes document extractor (plain text/Markdown/PDF via unpdf) proposing criteria for confirmation,
// plus rubric version history & diffing stored in normalized domain_records.

import crypto from 'node:crypto';
import {
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '../platform/store';
import type { RequestPrincipal } from '../platform/types';
import { scoreCompanyWithRubric } from './financialLab';
import type {
  CurrencyCode,
  FundParameters,
  InvestmentRubric,
  MandateGate,
  RubricCriterion,
  RubricCriterionKey,
  RubricVersionDiff,
  ScoredCompanyRecord,
} from './v3Types';

export const DEFAULT_SEVEN_CRITERIA: RubricCriterion[] = [
  {
    key: 'RQ',
    label: 'Revenue Quality & Traction',
    weightPct: 20,
    description: 'Verified or filed net revenue, growth trajectory, profitability, and revenue quality (net vs GMV).',
    scoringGuide5: 'Audited/filed scaled revenue with strong domestic/core growth and verified margin quality.',
    scoringGuide1: 'Unverified/pre-revenue or heavily discounted GMV without filing corroboration.',
  },
  {
    key: 'MO',
    label: 'Market Opportunity & Scalability',
    weightPct: 20,
    description: 'Bottom-up addressable SAM, realistic leader SOM, expansion headroom, and category tailwinds.',
    scoringGuide5: 'Large verifiable SAM with clear multi-year compounding runway and pricing power.',
    scoringGuide1: 'Capped niche or shrinking segment with structural willingness-to-pay limits.',
  },
  {
    key: 'UE',
    label: 'Unit Economics & Repeat',
    weightPct: 15,
    description: 'Gross margin, pre-marketing contribution margin by channel, blended CAC, organic share, and repeat cohort retention.',
    scoringGuide5: 'Verified >55% GM, >35% owned contribution, >3x blended LTV:CAC, payback <9m.',
    scoringGuide1: 'Sub-40% GM, negative contribution after platform/ad costs, or unproven one-off purchase.',
  },
  {
    key: 'CA',
    label: 'Competitive Advantage & Defensibility',
    weightPct: 15,
    description: 'Compounding moats: granted patents/IP, trust, organic brand demand, owned customer data, switching costs.',
    scoringGuide5: 'Verifiable compounding moat (patents, organic demand, data lock-in, high copy cost).',
    scoringGuide1: 'Easily copied positioning/theme or pure commodity reselling.',
  },
  {
    key: 'FM',
    label: 'Founder-Market Fit',
    weightPct: 10,
    description: 'Verified domain tenure, prior execution track record, distribution/product insight, and team completeness.',
    scoringGuide5: 'Verified founder depth with direct category execution and complementary leadership.',
    scoringGuide1: 'Unverified generalist background with no demonstrated channel or product edge.',
  },
  {
    key: 'DA',
    label: 'Distribution Advantage',
    weightPct: 10,
    description: 'Multi-channel execution (owned, marketplace, quick-commerce, offline/enterprise), shelf/pipeline velocity, working capital discipline.',
    scoringGuide5: 'Proven multi-channel distribution with healthy cash conversion cycle and owned demand.',
    scoringGuide1: 'Single-channel ad dependence or unsustainable platform fee/working capital drag.',
  },
  {
    key: 'VF',
    label: 'Valuation & Fund Fit',
    weightPct: 10,
    description: 'Entry post-money valuation, stage alignment, ownership math, and venture return potential for target fund size.',
    scoringGuide5: 'Entry valuation supports ≥3x probability-weighted MOIC and target ownership for initial cheque.',
    scoringGuide1: 'Stage or valuation outside mandate with insufficient ownership or exit math.',
  },
];

export function createDefaultFundParameters(overrides?: Partial<FundParameters>): FundParameters {
  const currency: CurrencyCode = overrides?.currency ?? 'INR_CR';
  const isInr = currency === 'INR_CR';
  return {
    fundName: overrides?.fundName ?? 'Early-Stage Consumer & Tech Fund',
    currency,
    currencySymbol: isInr ? '₹' : '$',
    unitLabel: isInr ? 'cr' : 'M',
    fxInrPerUsd: overrides?.fxInrPerUsd ?? 94,
    checkSize: overrides?.checkSize ?? (isInr ? 5 : 2),
    entryPostMoney: overrides?.entryPostMoney ?? (isInr ? 60 : 18),
    fundSize: overrides?.fundSize ?? (isInr ? 300 : 100),
    targetRevenueScale: overrides?.targetRevenueScale ?? (isInr ? 1000 : 100),
    horizonYears: overrides?.horizonYears ?? 8,
    stageFocus: overrides?.stageFocus ?? 'Pre-Seed to Seed',
    geographyFocus: overrides?.geographyFocus ?? (isInr ? 'India' : 'US & Global'),
  };
}

export function normalizeRubricCriteria(criteria: RubricCriterion[]): RubricCriterion[] {
  const clean = criteria.map((c) => ({
    ...c,
    weightPct: Math.max(0, Number.isFinite(c.weightPct) ? c.weightPct : 0),
  }));
  const sum = clean.reduce((acc, c) => acc + c.weightPct, 0);
  if (sum <= 0) {
    return DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }));
  }
  // Normalize cleanly so weights sum strictly to 100
  let running = 0;
  return clean.map((c, idx) => {
    if (idx === clean.length - 1) {
      return { ...c, weightPct: Math.max(0, Number((100 - running).toFixed(1))) };
    }
    const w = Number(((c.weightPct / sum) * 100).toFixed(1));
    running += w;
    return { ...c, weightPct: w };
  });
}

export function createDefaultRubric(input?: {
  orgId?: string;
  name?: string;
  createdBy?: string;
  fundParameters?: Partial<FundParameters>;
  criteria?: RubricCriterion[];
  mandatoryGates?: MandateGate[];
  softPreferences?: MandateGate[];
  exclusions?: MandateGate[];
  unknownCriteria?: MandateGate[];
  exploratoryHypotheses?: MandateGate[];
}): InvestmentRubric {
  const now = new Date().toISOString();
  const fp = createDefaultFundParameters(input?.fundParameters);
  return {
    id: `rub_${crypto.randomBytes(5).toString('hex')}`,
    orgId: input?.orgId ?? 'default',
    name: input?.name?.trim() || 'Institutional 7-Criterion Investment Rubric',
    version: 1,
    description:
      'Separates mandatory scope gates, editable 7-criterion weighted scoring (20/20/15/15/10/10/10), soft preferences, anti-thesis exclusions, unknown criteria (widening uncertainty bounds instead of guessing), and exploratory hypotheses.',
    fundParameters: fp,
    criteria: normalizeRubricCriteria(input?.criteria ?? DEFAULT_SEVEN_CRITERIA),
    mandatoryGates: input?.mandatoryGates ?? [
      {
        id: 'gate_brand_ownership',
        label: 'Brand / IP / Product Ownership',
        ruleType: 'mandatory_gate',
        expression: 'Product-owning brand or software platform (not pure trader or low-margin contract maker)',
        rationale: 'Value accrues to design, retention, and demand ownership rather than commodity trading.',
      },
      {
        id: 'gate_gross_margin',
        label: 'Minimum Gross Margin Floor',
        ruleType: 'mandatory_gate',
        expression: 'Gross margin ≥ 50% (or sector-equivalent software margin ≥ 70%)',
        rationale: 'Required to absorb channel fees, fulfilment, returns, and acquisition costs.',
      },
    ],
    softPreferences: input?.softPreferences ?? [
      {
        id: 'pref_domestic_led',
        label: 'Core Geography Led, Export Optional',
        ruleType: 'soft_preference',
        expression: `Design for ${fp.geographyFocus} economics first; treat exports as optional upside`,
        rationale: 'Avoids disqualifying strong multi-market operators while prioritizing core mandate fit.',
      },
      {
        id: 'pref_stage_entry',
        label: 'Early-Stage Entry Discipline',
        ruleType: 'soft_preference',
        expression: `Prefer entry post-money aligned with ${fp.currencySymbol}${fp.checkSize} ${fp.unitLabel} initial cheque`,
        rationale: 'Valuation is scored in VF (10%) and gated on stage fit rather than blindly discarding benchmark leaders.',
      },
    ],
    exclusions: input?.exclusions ?? [
      {
        id: 'excl_traders',
        label: 'Pure White-Label Traders & Contract Makers',
        ruleType: 'exclusion',
        expression: 'Exclude 8–10% margin contract manufacturers and dropshipping resellers',
        rationale: 'No compounding brand equity or margin structure for venture returns.',
      },
      {
        id: 'excl_unbacked_hype',
        label: 'Paid-Ads-Only Vanity Growth Without Retention',
        ruleType: 'exclusion',
        expression: 'Exclude businesses reliant on deep discounting with zero repeat cohort proof',
        rationale: 'Negative contribution after marketing destroys venture capital efficiency.',
      },
    ],
    unknownCriteria: input?.unknownCriteria ?? [
      {
        id: 'unk_repeat_cac',
        label: 'Verified Cohort Repeat & Blended CAC',
        ruleType: 'unknown_criterion',
        expression: 'Leave UE scored as U until audited cohort/data-room disclosure is received',
        rationale: 'Unknowns widen min–max uncertainty bounds instead of being guessed.',
      },
      {
        id: 'unk_cap_table',
        label: 'Actual Round Valuation & Cap Table',
        ruleType: 'unknown_criterion',
        expression: 'Leave VF scored as U when no recent verified round valuation exists',
        rationale: 'Prevents false precision on entry price.',
      },
    ],
    exploratoryHypotheses: input?.exploratoryHypotheses ?? [
      {
        id: 'hyp_adjacent_expansion',
        label: 'Adjacent Category & Export Optionality',
        ruleType: 'exploratory_hypothesis',
        expression: 'Track adjacent consumables, subscriptions, or cross-border lanes separately from base TAM',
        rationale: 'Preserves upside optionality without inflating base-case underwriting.',
      },
    ],
    createdBy: input?.createdBy ?? 'system',
    createdAt: now,
    updatedAt: now,
  };
}

export function diffRubricVersions(
  prev: InvestmentRubric,
  next: InvestmentRubric
): RubricVersionDiff {
  const weightChanges: RubricVersionDiff['weightChanges'] = [];
  for (const nc of next.criteria) {
    const pc = prev.criteria.find((c) => c.key === nc.key);
    if (!pc || pc.weightPct !== nc.weightPct) {
      weightChanges.push({
        key: nc.key,
        label: nc.label,
        before: pc?.weightPct ?? 0,
        after: nc.weightPct,
      });
    }
  }

  const prevGateLabels = new Set([
    ...prev.mandatoryGates.map((g) => g.label),
    ...prev.softPreferences.map((g) => g.label),
    ...prev.exclusions.map((g) => g.label),
    ...prev.exploratoryHypotheses.map((g) => g.label),
  ]);
  const nextGateLabels = new Set([
    ...next.mandatoryGates.map((g) => g.label),
    ...next.softPreferences.map((g) => g.label),
    ...next.exclusions.map((g) => g.label),
    ...next.exploratoryHypotheses.map((g) => g.label),
  ]);

  const addedGates = [...nextGateLabels].filter((l) => !prevGateLabels.has(l));
  const removedGates = [...prevGateLabels].filter((l) => !nextGateLabels.has(l));

  const parts: string[] = [];
  if (weightChanges.length > 0) {
    parts.push(
      `Weight updates: ${weightChanges.map((w) => `${w.key} ${w.before}%→${w.after}%`).join(', ')}`
    );
  }
  if (addedGates.length > 0) parts.push(`+${addedGates.length} rule(s) added`);
  if (removedGates.length > 0) parts.push(`-${removedGates.length} rule(s) removed`);

  return {
    fromVersion: prev.version,
    toVersion: next.version,
    weightChanges,
    addedGates,
    removedGates,
    summary: parts.length > 0 ? parts.join(' | ') : `Saved rubric v${next.version}.`,
  };
}

export function rerankCompaniesWithRubric(
  companies: ScoredCompanyRecord[],
  criteria: RubricCriterion[]
): ScoredCompanyRecord[] {
  const normalized = normalizeRubricCriteria(criteria);
  const rescored = companies.map((comp) => {
    const res = scoreCompanyWithRubric(comp.scores, normalized);
    return {
      ...comp,
      centreScore: res.centreScore,
      minScore: res.minScore,
      maxScore: res.maxScore,
      knownWeightPct: res.knownWeightPct,
    };
  });
  return rescored.sort((a, b) => {
    if (b.centreScore !== a.centreScore) return b.centreScore - a.centreScore;
    if (b.knownWeightPct !== a.knownWeightPct) return b.knownWeightPct - a.knownWeightPct;
    return a.companyName.localeCompare(b.companyName);
  });
}

/* -------------------------------------------------------------------------- */
/* Mandate Document Extractor (Plain Text / Markdown / PDF via unpdf)         */
/* Proposes structured criteria for explicit user confirmation — never silent */
/* -------------------------------------------------------------------------- */

export interface ProposedMandateExtraction {
  sourceFilename: string;
  extractedChars: number;
  proposedFundParameters: Partial<FundParameters>;
  proposedMandatoryGates: MandateGate[];
  proposedSoftPreferences: MandateGate[];
  proposedExclusions: MandateGate[];
  proposedExploratoryHypotheses: MandateGate[];
  proposedUnknownCriteria: MandateGate[];
  proposedWeightHints: Partial<Record<RubricCriterionKey, number>>;
  requiresHumanConfirmation: true;
  extractionNotes: string[];
}

export async function extractTextFromUploadedBuffer(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const { extractText } = await import('unpdf');
    const uint8 = new Uint8Array(buffer);
    const extracted = await extractText(uint8, { mergePages: true });
    const rawText = (extracted as { text?: string | string[] }).text;
    return typeof rawText === 'string'
      ? rawText
      : Array.isArray(rawText)
        ? rawText.join('\n')
        : '';
  }
  return buffer.toString('utf-8');
}

export function extractMandateProposalFromText(
  rawText: string,
  sourceFilename = 'pasted-mandate.txt'
): ProposedMandateExtraction {
  const text = rawText.trim();
  const notes: string[] = [];

  const isInr = /₹|\binr\b|\bcr\b|\bcrore/i.test(text);
  const currency: CurrencyCode = isInr ? 'INR_CR' : 'USD_M';
  const proposedFundParameters: Partial<FundParameters> = {
    currency,
    currencySymbol: isInr ? '₹' : '$',
    unitLabel: isInr ? 'cr' : 'M',
  };

  // Detect check size
  const inrCheck = text.match(/(?:cheque|check|ticket)[^.\n]{0,40}?₹\s*(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?\s*cr/i);
  const usdCheck = text.match(/(?:cheque|check|ticket)[^.\n]{0,40}?\$\s*(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?\s*m/i);
  if (inrCheck) {
    proposedFundParameters.checkSize = Number(inrCheck[2] || inrCheck[1]);
    notes.push(`Detected target check size: ₹${proposedFundParameters.checkSize} cr.`);
  } else if (usdCheck) {
    proposedFundParameters.checkSize = Number(usdCheck[2] || usdCheck[1]);
    notes.push(`Detected target check size: $${proposedFundParameters.checkSize}M.`);
  }

  // Detect valuation ceiling / entry post-money
  const valMatch = text.match(/(?:valuation|post[- ]money|under|below|cap)[^.\n]{0,35}?(?:₹|\$)\s*(\d+(?:\.\d+)?)\s*(?:cr|m)/i);
  if (valMatch) {
    proposedFundParameters.entryPostMoney = Number(valMatch[1]);
    notes.push(`Detected valuation reference: ${isInr ? '₹' : '$'}${valMatch[1]} ${isInr ? 'cr' : 'M'}.`);
  }

  // Detect target revenue scale
  const scaleMatch = text.match(/(?:path to|scale to|reach|target)[^.\n]{0,30}?(?:₹|\$)\s*(\d[\d,]*)\s*(?:cr|m)/i);
  if (scaleMatch) {
    proposedFundParameters.targetRevenueScale = Number(scaleMatch[1].replace(/,/g, ''));
    notes.push(`Detected target revenue scale: ${isInr ? '₹' : '$'}${proposedFundParameters.targetRevenueScale} ${isInr ? 'cr' : 'M'}.`);
  }

  // Detect stage & geography
  const stageMatches: string[] = [];
  if (/\bpre[-\s]?seed\b/i.test(text)) stageMatches.push('Pre-Seed');
  if (/\b(?<!pre[-\s])seed\b/i.test(text)) stageMatches.push('Seed');
  if (/\bseries\s*a\b/i.test(text)) stageMatches.push('Series A');
  if (stageMatches.length > 0) proposedFundParameters.stageFocus = stageMatches.join(' / ');

  const geoMatches: string[] = [];
  if (/\bindia\b/i.test(text)) geoMatches.push('India');
  if (/\b(us|u\.s\.|united states|north america)\b/i.test(text)) geoMatches.push('US');
  if (/\b(europe|uk|eu)\b/i.test(text)) geoMatches.push('Europe');
  if (/\b(southeast asia|sea|singapore)\b/i.test(text)) geoMatches.push('Southeast Asia');
  if (geoMatches.length > 0) proposedFundParameters.geographyFocus = geoMatches.join(', ');

  const proposedMandatoryGates: MandateGate[] = [];
  const proposedSoftPreferences: MandateGate[] = [];
  const proposedExclusions: MandateGate[] = [];
  const proposedExploratoryHypotheses: MandateGate[] = [];
  const proposedUnknownCriteria: MandateGate[] = [];

  const sentences = text
    .split(/(?:[.!?\n;]+)/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  let idx = 1;
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    // Anti-thesis / Exclusion rules (careful with negated clauses!)
    if (
      /\b(exclude|excluding|no\s+(?:traders|makers|crypto|b2b|hardware|dropshipping|agencies)|avoid|hard\s+pass|do\s+not\s+invest|not\s+interested)\b/i.test(
        lower
      )
    ) {
      proposedExclusions.push({
        id: `prop_excl_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'exclusion',
        expression: sentence.slice(0, 180),
        rationale: `Extracted exclusion clause from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(hypothesis|exploratory|contrarian|option|optional|experiment|test\s+whether)\b/i.test(lower)) {
      proposedExploratoryHypotheses.push({
        id: `prop_hyp_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'exploratory_hypothesis',
        expression: sentence.slice(0, 180),
        rationale: `Extracted exploratory hypothesis from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(unknown|unverified|confirm|verify\s+in\s+diligence|not\s+disclosed|missing\s+data)\b/i.test(lower)) {
      proposedUnknownCriteria.push({
        id: `prop_unk_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'unknown_criterion',
        expression: sentence.slice(0, 180),
        rationale: `Extracted diligence unknown from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(must|mandatory|minimum|at\s+least|require|gross\s+margin|payback|repeat|ltv)\b/i.test(lower)) {
      proposedMandatoryGates.push({
        id: `prop_gate_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'mandatory_gate',
        expression: sentence.slice(0, 180),
        rationale: `Extracted mandatory requirement from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(prefer|ideally|favor|favour|bonus|india[- ]led|export[- ]optional|early[- ]stage)\b/i.test(lower)) {
      proposedSoftPreferences.push({
        id: `prop_pref_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'soft_preference',
        expression: sentence.slice(0, 180),
        rationale: `Extracted soft preference from ${sourceFilename}.`,
        source: sourceFilename,
      });
    }
  }

  // Weight hints based on thematic emphasis in the document
  const proposedWeightHints: Partial<Record<RubricCriterionKey, number>> = {
    RQ: 20,
    MO: 20,
    UE: /unit\s+economics|repeat|ltv|cac|margin|retention/i.test(text) ? 20 : 15,
    CA: /moat|defensibility|patent|ip|switching\s+cost/i.test(text) ? 15 : 15,
    FM: /founder/i.test(text) ? 10 : 10,
    DA: /distribution|quick\s+commerce|offline|channel|gtm/i.test(text) ? 10 : 10,
    VF: /valuation|entry\s+price|fund\s+fit|cheque/i.test(text) ? 10 : 10,
  };

  if (proposedMandatoryGates.length === 0 && proposedExclusions.length === 0) {
    notes.push('Document contained few explicit hard-gate keywords; review and add mandatory gates before confirming.');
  } else {
    notes.push(
      `Proposed ${proposedMandatoryGates.length} mandatory gate(s), ${proposedSoftPreferences.length} soft preference(s), ${proposedExclusions.length} exclusion(s), and ${proposedExploratoryHypotheses.length} exploratory hypothesis(es).`
    );
  }

  return {
    sourceFilename,
    extractedChars: text.length,
    proposedFundParameters,
    proposedMandatoryGates: proposedMandatoryGates.slice(0, 8),
    proposedSoftPreferences: proposedSoftPreferences.slice(0, 8),
    proposedExclusions: proposedExclusions.slice(0, 8),
    proposedExploratoryHypotheses: proposedExploratoryHypotheses.slice(0, 6),
    proposedUnknownCriteria: proposedUnknownCriteria.slice(0, 6),
    proposedWeightHints,
    requiresHumanConfirmation: true,
    extractionNotes: notes,
  };
}

/* -------------------------------------------------------------------------- */
/* Persistent Per-Org Rubric CRUD via Normalized domain_records               */
/* -------------------------------------------------------------------------- */

const RUBRIC_RECORD_TYPE = 'investment_rubric';

export async function listOrgRubrics(principal: RequestPrincipal): Promise<InvestmentRubric[]> {
  const rows = await listDomainRecords<InvestmentRubric>(principal, RUBRIC_RECORD_TYPE);
  return rows.map((r) => r.payload);
}

export async function getOrgRubric(
  principal: RequestPrincipal,
  rubricId: string
): Promise<InvestmentRubric | null> {
  const row = await getDomainRecord<InvestmentRubric>(principal, RUBRIC_RECORD_TYPE, rubricId);
  return row?.payload ?? null;
}

export async function saveOrgRubric(
  principal: RequestPrincipal,
  input: Partial<InvestmentRubric> & { name: string }
): Promise<InvestmentRubric> {
  const now = new Date().toISOString();
  const existing = input.id ? await getOrgRubric(principal, input.id) : null;

  const base = existing ?? createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email });
  const nextVersion = existing ? existing.version + 1 : 1;

  const nextRubric: InvestmentRubric = {
    ...base,
    ...input,
    id: existing?.id ?? input.id ?? `rub_${crypto.randomBytes(5).toString('hex')}`,
    orgId: principal.orgId,
    name: input.name.trim() || base.name,
    version: nextVersion,
    fundParameters: createDefaultFundParameters({
      ...base.fundParameters,
      ...(input.fundParameters ?? {}),
    }),
    criteria: normalizeRubricCriteria(input.criteria ?? base.criteria),
    mandatoryGates: input.mandatoryGates ?? base.mandatoryGates,
    softPreferences: input.softPreferences ?? base.softPreferences,
    exclusions: input.exclusions ?? base.exclusions,
    unknownCriteria: input.unknownCriteria ?? base.unknownCriteria,
    exploratoryHypotheses: input.exploratoryHypotheses ?? base.exploratoryHypotheses,
    createdBy: existing?.createdBy ?? principal.email,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  if (existing) {
    nextRubric.diffFromPrevious = diffRubricVersions(existing, nextRubric);
  }

  await upsertDomainRecord(principal, RUBRIC_RECORD_TYPE, nextRubric.id, nextRubric);
  return nextRubric;
}
