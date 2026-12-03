// Project Ascension V4 — Full 23-Parameter Fund DNA Workspace & Visual Sandbox Store
// Implements Section 7 Fund DNA Architecture:
//  1. All 23 institutional fund parameters cleanly typed & persisted in normalized V4 tables
//     (`funds`, `fund_mandates`, `rubrics`, `rubric_versions`).
//  2. Explicit rule separation: mandatory gates, weighted criteria, soft preferences,
//     exploratory hypotheses, data-dependent conditions, and anti-thesis exclusions.
//  3. Document upload extraction (PDF/Markdown/Text) saving a DRAFT mandate that strictly
//     REQUIRES explicit human confirmation before becoming active (autoApplied === false).
//  4. Full version history with diff summaries.
//  5. Visual Sandbox Re-Ranker API simulating weight/gate/cap changes WITHOUT mutating active DNA.

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import type { RequestPrincipal } from '../platform/types';
import {
  evaluateCompanyUniverseV4,
  type CompanyScoringSubjectV4,
} from './evidenceScoringV4';
import {
  DEFAULT_SEVEN_CRITERIA,
  createDefaultRubric,
  extractMandateProposalFromText,
  extractTextFromUploadedBuffer,
  normalizeRubricCriteria,
} from './rubricStudio';
import type { InvestmentRubric, MandateGate, RubricCriterion, RubricCriterionKey } from './v3Types';
import type {
  DataDependentConditionV4,
  FundDnaExtractionProposalV4,
  FundDnaMandateV4,
  FundDnaParameters23,
  RankOverlapGuardV4,
} from './v4Types';

export type {
  DataDependentConditionV4,
  FundDnaExtractionProposalV4,
  FundDnaMandateV4,
  FundDnaParameters23,
};

/* -------------------------------------------------------------------------- */
/* 1. Exact 23 Institutional Fund DNA Parameter Keys                          */
/* -------------------------------------------------------------------------- */

export const FUND_DNA_23_PARAMETER_KEYS: ReadonlyArray<keyof FundDnaParameters23> = [
  'fundName', // 1
  'fundVintageYear', // 2
  'fundSize', // 3
  'currency', // 4
  'strategyType', // 5
  'stageFocus', // 6
  'geographyFocus', // 7
  'sectorMandates', // 8
  'subSectorThemes', // 9
  'targetCheckMin', // 10
  'targetCheckMax', // 11
  'entryValuationCap', // 12
  'targetOwnershipPct', // 13
  'reserveRatioPct', // 14
  'fundHorizonYears', // 15
  'targetFundReturnMultiple', // 16
  'targetIrrPct', // 17
  'leadOrCoInvestPreference', // 18
  'boardSeatPolicy', // 19
  'businessModelPreferences', // 20
  'grossMarginFloorPct', // 21
  'esgAndEthicalExclusions', // 22
  'portfolioConcentrationCapPct', // 23
] as const;

export function createDefaultFundDnaParameters23(
  overrides?: Partial<FundDnaParameters23>
): FundDnaParameters23 {
  const currency = overrides?.currency ?? 'INR';
  const isInr = currency === 'INR';
  return {
    fundName: overrides?.fundName ?? 'Institutional Early-Stage Fund I',
    fundVintageYear: overrides?.fundVintageYear ?? 2026,
    fundSize: overrides?.fundSize ?? (isInr ? 300 : 100),
    currency,
    unitLabel: overrides?.unitLabel ?? (isInr ? 'cr' : 'M'),
    strategyType: overrides?.strategyType ?? 'early_stage_vc',
    stageFocus: overrides?.stageFocus ?? ['Pre-Seed', 'Seed'],
    geographyFocus: overrides?.geographyFocus ?? [isInr ? 'India' : 'US'],
    sectorMandates: overrides?.sectorMandates ?? ['Consumer Brands', 'B2B Software', 'Fintech'],
    subSectorThemes: overrides?.subSectorThemes ?? ['High-repeat consumables', 'System-of-record vertical workflows'],
    targetCheckMin: overrides?.targetCheckMin ?? (isInr ? 3 : 1),
    targetCheckMax: overrides?.targetCheckMax ?? (isInr ? 8 : 3),
    entryValuationCap: overrides?.entryValuationCap ?? (isInr ? 60 : 20),
    targetOwnershipPct: overrides?.targetOwnershipPct ?? 10,
    reserveRatioPct: overrides?.reserveRatioPct ?? 45,
    fundHorizonYears: overrides?.fundHorizonYears ?? 8,
    targetFundReturnMultiple: overrides?.targetFundReturnMultiple ?? 3.5,
    targetIrrPct: overrides?.targetIrrPct ?? 28,
    leadOrCoInvestPreference: overrides?.leadOrCoInvestPreference ?? 'lead_preferred',
    boardSeatPolicy: overrides?.boardSeatPolicy ?? 'observer_or_seat',
    businessModelPreferences: overrides?.businessModelPreferences ?? ['Owned brand/IP', 'High repeat retention', 'Capital-efficient GTM'],
    grossMarginFloorPct: overrides?.grossMarginFloorPct ?? 50,
    esgAndEthicalExclusions: overrides?.esgAndEthicalExclusions ?? ['Gambling', 'Unregulated crypto tokens', 'Predatory lending'],
    portfolioConcentrationCapPct: overrides?.portfolioConcentrationCapPct ?? 12,
  };
}

export function createDefaultDataDependentConditions(): DataDependentConditionV4[] {
  return [
    {
      id: 'ddc_repeat_upgrade',
      label: 'Audited Repeat Cohort Upgrade Trigger',
      triggerMetric: 'orders_per_customer_12m',
      operator: '>=',
      thresholdValue: '2.5 orders/yr (or NRR >= 115%)',
      actionIfMet: 'Upgrade candidate from Conditional to IC Diligence Priority.',
      actionIfFailed: 'Hold in Reconsideration Watchlist until full-price repeat improves.',
    },
    {
      id: 'ddc_gm_gate',
      label: 'Verified Landed Gross Margin Gate',
      triggerMetric: 'gross_margin_pct',
      operator: '>=',
      thresholdValue: '50% (consumer) / 72% (software)',
      actionIfMet: 'Clear unit-economics pre-screen.',
      actionIfFailed: 'Flag mandatory gate breach; escalate to IC exception review or pass.',
    },
  ];
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToMandate(r: Record<string, unknown>): FundDnaMandateV4 {
  const dna = safeParseJson<Partial<FundDnaMandateV4>>(r.dna_json, {});
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    fundId: String(r.fund_id || dna.fundId || ''),
    rubricId: String(dna.rubricId || ''),
    name: String(r.name),
    philosophy: String(r.philosophy || ''),
    version: Number(r.version ?? 1),
    status: String(r.status || 'draft') as FundDnaMandateV4['status'],
    confirmedBy: r.confirmed_by ? String(r.confirmed_by) : undefined,
    confirmedAt: r.confirmed_at ? String(r.confirmed_at) : undefined,
    parameters: createDefaultFundDnaParameters23(dna.parameters),
    weightedCriteria: normalizeRubricCriteria(dna.weightedCriteria ?? DEFAULT_SEVEN_CRITERIA),
    mandatoryGates: Array.isArray(dna.mandatoryGates) ? dna.mandatoryGates : [],
    softPreferences: Array.isArray(dna.softPreferences) ? dna.softPreferences : [],
    exploratoryHypotheses: Array.isArray(dna.exploratoryHypotheses) ? dna.exploratoryHypotheses : [],
    dataDependentConditions: Array.isArray(dna.dataDependentConditions)
      ? dna.dataDependentConditions
      : createDefaultDataDependentConditions(),
    exclusions: Array.isArray(dna.exclusions) ? dna.exclusions : [],
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Persistent Fund DNA CRUD & Versioned Rubrics (Normalized V4 Tables)     */
/* -------------------------------------------------------------------------- */

export async function saveFundDnaMandate(
  principal: RequestPrincipal,
  input: {
    id?: string;
    name: string;
    philosophy?: string;
    status?: 'draft' | 'active';
    parameters?: Partial<FundDnaParameters23>;
    weightedCriteria?: RubricCriterion[];
    mandatoryGates?: MandateGate[];
    softPreferences?: MandateGate[];
    exploratoryHypotheses?: MandateGate[];
    dataDependentConditions?: DataDependentConditionV4[];
    exclusions?: MandateGate[];
    diffSummary?: string;
  }
): Promise<FundDnaMandateV4> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();

  const existing = input.id ? await getFundDnaMandate(principal, input.id) : null;
  const mandateId = existing?.id ?? input.id ?? `fdna_${crypto.randomBytes(6).toString('hex')}`;
  const fundId = existing?.fundId || `fnd_${crypto.randomBytes(5).toString('hex')}`;
  const rubricId = existing?.rubricId || `rubv4_${crypto.randomBytes(5).toString('hex')}`;
  const nextVersion = existing ? existing.version + 1 : 1;
  const status: FundDnaMandateV4['status'] = input.status ?? existing?.status ?? 'active';

  const parameters = createDefaultFundDnaParameters23({
    ...(existing?.parameters ?? {}),
    ...(input.parameters ?? {}),
  });
  const weightedCriteria = normalizeRubricCriteria(
    input.weightedCriteria ?? existing?.weightedCriteria ?? DEFAULT_SEVEN_CRITERIA
  );
  const mandatoryGates = input.mandatoryGates ?? existing?.mandatoryGates ?? [];
  const softPreferences = input.softPreferences ?? existing?.softPreferences ?? [];
  const exploratoryHypotheses = input.exploratoryHypotheses ?? existing?.exploratoryHypotheses ?? [];
  const dataDependentConditions =
    input.dataDependentConditions ??
    existing?.dataDependentConditions ??
    createDefaultDataDependentConditions();
  const exclusions = input.exclusions ?? existing?.exclusions ?? [];

  // 1. Upsert normalized `funds` row
  await db.query(
    `INSERT INTO funds (
      id, org_id, name, currency, unit_label, fund_size, stage_focus, geography_focus,
      target_check_min, target_check_max, target_ownership_pct, reserve_ratio_pct,
      horizon_years, settings_json, created_by, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
    ON CONFLICT (id) DO UPDATE SET
      name = excluded.name,
      currency = excluded.currency,
      unit_label = excluded.unit_label,
      fund_size = excluded.fund_size,
      stage_focus = excluded.stage_focus,
      geography_focus = excluded.geography_focus,
      target_check_min = excluded.target_check_min,
      target_check_max = excluded.target_check_max,
      target_ownership_pct = excluded.target_ownership_pct,
      reserve_ratio_pct = excluded.reserve_ratio_pct,
      horizon_years = excluded.horizon_years,
      settings_json = excluded.settings_json,
      updated_at = excluded.updated_at`,
    [
      fundId,
      principal.orgId,
      parameters.fundName,
      parameters.currency,
      parameters.unitLabel,
      parameters.fundSize,
      parameters.stageFocus.join(', '),
      parameters.geographyFocus.join(', '),
      parameters.targetCheckMin,
      parameters.targetCheckMax,
      parameters.targetOwnershipPct,
      parameters.reserveRatioPct,
      parameters.fundHorizonYears,
      JSON.stringify(parameters),
      existing?.createdBy ?? principal.email,
      existing?.createdAt ?? now,
      now,
    ]
  );

  // If activating this mandate, archive previous active mandates in the org cleanly
  if (status === 'active') {
    await db.query(
      "UPDATE fund_mandates SET status = 'archived', updated_at = $1 WHERE org_id = $2 AND status = 'active' AND id != $3",
      [now, principal.orgId, mandateId]
    );
  }

  const confirmedBy = status === 'active' ? principal.email : existing?.confirmedBy;
  const confirmedAt = status === 'active' ? now : existing?.confirmedAt;

  const dnaPayload = {
    fundId,
    rubricId,
    parameters,
    weightedCriteria,
    mandatoryGates,
    softPreferences,
    exploratoryHypotheses,
    dataDependentConditions,
    exclusions,
  };

  // 2. Upsert `fund_mandates` row
  await db.query(
    `INSERT INTO fund_mandates (
      id, org_id, fund_id, name, philosophy, version, status, confirmed_by, confirmed_at,
      dna_json, created_by, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT (id) DO UPDATE SET
      name = excluded.name,
      philosophy = excluded.philosophy,
      version = excluded.version,
      status = excluded.status,
      confirmed_by = excluded.confirmed_by,
      confirmed_at = excluded.confirmed_at,
      dna_json = excluded.dna_json,
      updated_at = excluded.updated_at`,
    [
      mandateId,
      principal.orgId,
      fundId,
      input.name.trim() || parameters.fundName,
      input.philosophy ?? existing?.philosophy ?? '',
      nextVersion,
      status,
      confirmedBy ?? null,
      confirmedAt ?? null,
      JSON.stringify(dnaPayload),
      existing?.createdBy ?? principal.email,
      existing?.createdAt ?? now,
      now,
    ]
  );

  // 3. Upsert `rubrics` + append immutable `rubric_versions` snapshot
  await db.query(
    `INSERT INTO rubrics (
      id, org_id, mandate_id, name, active_version, criteria_json, gates_json,
      exclusions_json, created_by, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT (id) DO UPDATE SET
      name = excluded.name,
      active_version = excluded.active_version,
      criteria_json = excluded.criteria_json,
      gates_json = excluded.gates_json,
      exclusions_json = excluded.exclusions_json,
      updated_at = excluded.updated_at`,
    [
      rubricId,
      principal.orgId,
      mandateId,
      `${input.name.trim() || parameters.fundName} Rubric`,
      nextVersion,
      JSON.stringify(weightedCriteria),
      JSON.stringify({ mandatoryGates, softPreferences, exploratoryHypotheses, dataDependentConditions }),
      JSON.stringify(exclusions),
      existing?.createdBy ?? principal.email,
      existing?.createdAt ?? now,
      now,
    ]
  );

  await db.query(
    `INSERT INTO rubric_versions (
      id, org_id, rubric_id, version, snapshot_json, diff_summary, approved_by, created_by, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (rubric_id, version) DO UPDATE SET
      snapshot_json = excluded.snapshot_json,
      diff_summary = excluded.diff_summary,
      approved_by = excluded.approved_by`,
    [
      `rv_${crypto.randomBytes(5).toString('hex')}`,
      principal.orgId,
      rubricId,
      nextVersion,
      JSON.stringify(dnaPayload),
      input.diffSummary || (existing ? `Updated Fund DNA to v${nextVersion} (${status}).` : `Initial Fund DNA v1 (${status}).`),
      status === 'active' ? principal.email : null,
      principal.email,
      now,
    ]
  );

  return {
    id: mandateId,
    orgId: principal.orgId,
    fundId,
    rubricId,
    name: input.name.trim() || parameters.fundName,
    philosophy: input.philosophy ?? existing?.philosophy ?? '',
    version: nextVersion,
    status,
    confirmedBy,
    confirmedAt,
    parameters,
    weightedCriteria,
    mandatoryGates,
    softPreferences,
    exploratoryHypotheses,
    dataDependentConditions,
    exclusions,
    createdBy: existing?.createdBy ?? principal.email,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export async function listFundDnaMandates(
  principal: RequestPrincipal
): Promise<FundDnaMandateV4[]> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM fund_mandates WHERE org_id = $1 ORDER BY updated_at DESC',
    [principal.orgId]
  );
  return res.rows.map((r) => rowToMandate(r));
}

export async function getFundDnaMandate(
  principal: RequestPrincipal,
  mandateId: string
): Promise<FundDnaMandateV4 | null> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM fund_mandates WHERE org_id = $1 AND id = $2 LIMIT 1',
    [principal.orgId, mandateId]
  );
  return res.rows[0] ? rowToMandate(res.rows[0]) : null;
}

export async function getActiveFundDnaMandate(
  principal: RequestPrincipal
): Promise<FundDnaMandateV4 | null> {
  const db = await getRelationalDb();
  const res = await db.query(
    "SELECT * FROM fund_mandates WHERE org_id = $1 AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
    [principal.orgId]
  );
  return res.rows[0] ? rowToMandate(res.rows[0]) : null;
}

export async function listFundDnaVersionHistory(
  principal: RequestPrincipal,
  rubricId: string
): Promise<Array<{ version: number; diffSummary: string; approvedBy?: string; createdBy: string; createdAt: string }>> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT version, diff_summary, approved_by, created_by, created_at FROM rubric_versions WHERE org_id = $1 AND rubric_id = $2 ORDER BY version DESC',
    [principal.orgId, rubricId]
  );
  return res.rows.map((r) => ({
    version: Number(r.version),
    diffSummary: String(r.diff_summary || ''),
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  }));
}

/* -------------------------------------------------------------------------- */
/* 3. Confirmation-Gated Document Upload Extraction (NEVER Auto-Applies!)     */
/* -------------------------------------------------------------------------- */

export async function extractFundDnaProposalFromDocument(
  principal: RequestPrincipal,
  params: { rawText?: string; buffer?: Buffer; filename?: string }
): Promise<FundDnaExtractionProposalV4> {
  const filename = params.filename || 'fund-mandate.txt';
  const text =
    params.rawText?.trim() ||
    (params.buffer ? await extractTextFromUploadedBuffer(params.buffer, filename) : '');
  if (!text.trim()) {
    throw new Error('Mandate document text is empty.');
  }

  const baseProposal = extractMandateProposalFromText(text, filename);
  const isInr = baseProposal.proposedFundParameters.currency === 'INR_CR';

  // Extract additional 23-parameter fields (fund size, ownership, reserve ratio, GM floor, horizon, IRR/MOIC)
  const proposedParameters: Partial<FundDnaParameters23> = {
    currency: isInr ? 'INR' : 'USD',
    unitLabel: isInr ? 'cr' : 'M',
    stageFocus: baseProposal.proposedFundParameters.stageFocus
      ? baseProposal.proposedFundParameters.stageFocus.split('/').map((s) => s.trim())
      : undefined,
    geographyFocus: baseProposal.proposedFundParameters.geographyFocus
      ? baseProposal.proposedFundParameters.geographyFocus.split(',').map((s) => s.trim())
      : undefined,
    targetCheckMax: baseProposal.proposedFundParameters.checkSize,
    entryValuationCap: baseProposal.proposedFundParameters.entryPostMoney,
  };

  const fundSizeMatch = text.match(/fund\s+size[^.\n]{0,30}?(?:₹|\$)\s*(\d+(?:\.\d+)?)\s*(?:cr|m)/i);
  if (fundSizeMatch) proposedParameters.fundSize = Number(fundSizeMatch[1]);

  const ownMatch = text.match(/ownership[^.\n]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  if (ownMatch) proposedParameters.targetOwnershipPct = Number(ownMatch[1]);

  const resMatch = text.match(/reserve[^.\n]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  if (resMatch) proposedParameters.reserveRatioPct = Number(resMatch[1]);

  const gmMatch = text.match(/gross\s+margin[^.\n]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  if (gmMatch) proposedParameters.grossMarginFloorPct = Number(gmMatch[1]);

  const moicMatch = text.match(/(?:target|net|gross)\s+(?:return|moic)[^.\n]{0,20}?(\d+(?:\.\d+)?)\s*x/i);
  if (moicMatch) proposedParameters.targetFundReturnMultiple = Number(moicMatch[1]);

  const proposedCriteria: RubricCriterion[] = DEFAULT_SEVEN_CRITERIA.map((c) => ({
    ...c,
    weightPct: baseProposal.proposedWeightHints[c.key] ?? c.weightPct,
  }));

  const proposedDataDependentConditions = createDefaultDataDependentConditions();

  // Save STRICTLY as status='draft' — NEVER overwrites active Fund DNA until explicit human confirmation!
  const draft = await saveFundDnaMandate(principal, {
    name: `Draft Mandate Extracted from ${filename}`,
    philosophy: text.slice(0, 420),
    status: 'draft',
    parameters: proposedParameters,
    weightedCriteria: normalizeRubricCriteria(proposedCriteria),
    mandatoryGates: baseProposal.proposedMandatoryGates,
    softPreferences: baseProposal.proposedSoftPreferences,
    exploratoryHypotheses: baseProposal.proposedExploratoryHypotheses,
    dataDependentConditions: proposedDataDependentConditions,
    exclusions: baseProposal.proposedExclusions,
    diffSummary: `Draft extracted from ${filename} (awaiting explicit human confirmation; active mandate untouched).`,
  });

  return {
    draftMandateId: draft.id,
    sourceFilename: filename,
    extractedChars: text.length,
    status: 'draft_awaiting_confirmation',
    requiresHumanConfirmation: true,
    autoApplied: false,
    proposedParameters,
    proposedMandatoryGates: baseProposal.proposedMandatoryGates,
    proposedSoftPreferences: baseProposal.proposedSoftPreferences,
    proposedExclusions: baseProposal.proposedExclusions,
    proposedHypotheses: baseProposal.proposedExploratoryHypotheses,
    proposedDataDependentConditions,
    proposedWeightHints: baseProposal.proposedWeightHints,
    extractionNotes: [
      ...baseProposal.extractionNotes,
      `Saved as unconfirmed draft "${draft.id}". Active Fund DNA remains unchanged until explicit confirmFundDnaMandate() approval.`,
    ],
  };
}

/** Explicitly confirms and activates a draft Fund DNA mandate (human confirmation gate). */
export async function confirmFundDnaMandate(
  principal: RequestPrincipal,
  mandateId: string,
  edits?: {
    name?: string;
    philosophy?: string;
    parameters?: Partial<FundDnaParameters23>;
    weightedCriteria?: RubricCriterion[];
    mandatoryGates?: MandateGate[];
    softPreferences?: MandateGate[];
    exploratoryHypotheses?: MandateGate[];
    dataDependentConditions?: DataDependentConditionV4[];
    exclusions?: MandateGate[];
  }
): Promise<FundDnaMandateV4> {
  const draft = await getFundDnaMandate(principal, mandateId);
  if (!draft) {
    throw new Error(`Fund DNA mandate "${mandateId}" not found.`);
  }
  return saveFundDnaMandate(principal, {
    id: draft.id,
    name: edits?.name ?? draft.name.replace(/^Draft Mandate Extracted from\s*/i, ''),
    philosophy: edits?.philosophy ?? draft.philosophy,
    status: 'active',
    parameters: { ...draft.parameters, ...(edits?.parameters ?? {}) },
    weightedCriteria: edits?.weightedCriteria ?? draft.weightedCriteria,
    mandatoryGates: edits?.mandatoryGates ?? draft.mandatoryGates,
    softPreferences: edits?.softPreferences ?? draft.softPreferences,
    exploratoryHypotheses: edits?.exploratoryHypotheses ?? draft.exploratoryHypotheses,
    dataDependentConditions: edits?.dataDependentConditions ?? draft.dataDependentConditions,
    exclusions: edits?.exclusions ?? draft.exclusions,
    diffSummary: `Explicitly confirmed and activated by ${principal.email}.`,
  });
}

/* -------------------------------------------------------------------------- */
/* 4. Visual Sandbox Re-Ranker (Non-Mutating What-If Simulation)              */
/* -------------------------------------------------------------------------- */

export function runFundDnaSandbox(params: {
  baseMandate: FundDnaMandateV4;
  hypotheticalWeightOverrides?: Partial<Record<RubricCriterionKey, number>>;
  hypotheticalParameterOverrides?: Partial<FundDnaParameters23>;
  subjects: CompanyScoringSubjectV4[];
}): {
  mutatedActiveMandate: false;
  baselineRanking: Array<{ companyId: string; companyName: string; rank: number; opportunityQuality: number | null; fundFit: number; scoreBand: [number, number] }>;
  sandboxRanking: Array<{ companyId: string; companyName: string; rank: number; rankDelta: number; opportunityQuality: number | null; qualityDelta: number; fundFit: number; fundFitDelta: number; scoreBand: [number, number] }>;
  sandboxOverlapGuards: RankOverlapGuardV4[];
  summary: string;
} {
  const toRubric = (m: FundDnaMandateV4): InvestmentRubric =>
    createDefaultRubric({
      orgId: m.orgId,
      name: m.name,
      criteria: m.weightedCriteria,
      fundParameters: {
        fundName: m.parameters.fundName,
        currency: m.parameters.currency === 'INR' ? 'INR_CR' : 'USD_M',
        checkSize: m.parameters.targetCheckMax,
        entryPostMoney: m.parameters.entryValuationCap,
        fundSize: m.parameters.fundSize,
        horizonYears: m.parameters.fundHorizonYears,
        stageFocus: m.parameters.stageFocus.join(' / '),
        geographyFocus: m.parameters.geographyFocus.join(', '),
      },
    });

  const baselineReport = evaluateCompanyUniverseV4({
    subjects: params.subjects,
    rubric: toRubric(params.baseMandate),
    fundDna: params.baseMandate,
  });

  const sandboxCriteria = normalizeRubricCriteria(
    params.baseMandate.weightedCriteria.map((c) => ({
      ...c,
      weightPct: params.hypotheticalWeightOverrides?.[c.key] ?? c.weightPct,
    }))
  );
  const sandboxMandate: FundDnaMandateV4 = {
    ...params.baseMandate,
    parameters: {
      ...params.baseMandate.parameters,
      ...(params.hypotheticalParameterOverrides ?? {}),
    },
    weightedCriteria: sandboxCriteria,
  };

  const sandboxReport = evaluateCompanyUniverseV4({
    subjects: params.subjects,
    rubric: toRubric(sandboxMandate),
    fundDna: sandboxMandate,
  });

  const baseById = new Map(baselineReport.rankedCompanies.map((r) => [r.companyId, r]));

  const baselineRanking = baselineReport.rankedCompanies.map((r) => ({
    companyId: r.companyId,
    companyName: r.companyName,
    rank: r.rank,
    opportunityQuality: r.dimensions.opportunityQuality,
    fundFit: r.dimensions.fundFit,
    scoreBand: [r.scoreBandLow, r.scoreBandHigh] as [number, number],
  }));

  const sandboxRanking = sandboxReport.rankedCompanies.map((r) => {
    const prev = baseById.get(r.companyId);
    const prevRank = prev?.rank ?? r.rank;
    const prevQual = prev?.dimensions.opportunityQuality ?? 0;
    const currQual = r.dimensions.opportunityQuality ?? 0;
    return {
      companyId: r.companyId,
      companyName: r.companyName,
      rank: r.rank,
      rankDelta: prevRank - r.rank, // positive means moved UP in rank
      opportunityQuality: r.dimensions.opportunityQuality,
      qualityDelta: currQual - prevQual,
      fundFit: r.dimensions.fundFit,
      fundFitDelta: r.dimensions.fundFit - (prev?.dimensions.fundFit ?? r.dimensions.fundFit),
      scoreBand: [r.scoreBandLow, r.scoreBandHigh] as [number, number],
    };
  });

  const movedCount = sandboxRanking.filter((r) => r.rankDelta !== 0 || r.qualityDelta !== 0 || r.fundFitDelta !== 0).length;

  return {
    mutatedActiveMandate: false,
    baselineRanking,
    sandboxRanking,
    sandboxOverlapGuards: sandboxReport.rankOverlapGuards,
    summary: `Sandbox simulation evaluated ${params.subjects.length} company(ies): ${movedCount} shifted score/rank under hypothetical weights/parameters. Active Fund DNA was NOT mutated.`,
  };
}
