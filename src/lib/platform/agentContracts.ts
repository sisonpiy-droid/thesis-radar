// Project Ascension V4 — Formal Agent Contracts & Bounded 6-Loop Intelligence Framework
// Implements Section 4.1 (Formal Agent Contracts) and Section 4.2 (6 Dynamic Agentic Loops).

export type IntelligenceLoopType =
  | 'research_loop'
  | 'adversarial_loop'
  | 'financial_validation_loop'
  | 'monitoring_loop'
  | 'institutional_learning_loop'
  | 'quality_assurance_loop';

export interface AgentContractSpec {
  agentId: string;
  name: string;
  product: 'thesis-radar' | 'meridian-vc' | 'shared';
  loopTypes: IntelligenceLoopType[];
  responsibility: string;
  inputSchemaSummary: string;
  outputSchemaSummary: string;
  authorizedTools: string[];
  accessRestrictions: string[];
  evidenceRequirements: string[];
  resourceBudget: {
    maxIterations: number;
    maxToolCalls: number;
    maxElapsedMs: number;
  };
  terminationConditions: string[];
  errorHandling: string;
  retryPolicy: {
    maxRetries: number;
    backoffStrategy: 'exponential' | 'fixed';
    deadLetterOnExhaustion: boolean;
  };
  evaluationCriteria: string[];
}

export interface LoopIterationTrace {
  iteration: number;
  phase: string;
  inputsUsed: string[];
  findingsCount: number;
  gapsRemaining: number;
  stoppedReason?: string;
  elapsedMs: number;
}

export interface BoundedLoopOutcome<T> {
  loopType: IntelligenceLoopType;
  converged: boolean;
  stopReason: 'information_satisfied' | 'max_iterations_reached' | 'blocked_missing_inputs' | 'quality_gate_passed';
  iterationsRun: number;
  trace: LoopIterationTrace[];
  result: T;
}

export const SHARED_V4_AGENT_CONTRACTS: AgentContractSpec[] = [
  {
    agentId: 'v4_research_planner',
    name: 'Dynamic Industry Research Planner',
    product: 'thesis-radar',
    loopTypes: ['research_loop'],
    responsibility:
      'Construct an industry-native taxonomy, customer segmentation, regulatory map, operating metrics, source-category routing matrix, research questions, and initial falsifiable hypotheses BEFORE retrieval begins.',
    inputSchemaSummary: '{ industry, subSector?, geography, researchMode, fundDna }',
    outputSchemaSummary: '{ industryBoundaries, subcategories, customerSegments, operatingMetrics, sourcePlan, researchQuestions, hypotheses, modeBudget }',
    authorizedTools: ['source_registry.list', 'fund_dna.read'],
    accessRestrictions: ['Read-only tenant mandate; zero external mutations; never assigns hardcoded market-size figures'],
    evidenceRequirements: ['Every planned financial metric must declare required primary/secondary source category'],
    resourceBudget: { maxIterations: 2, maxToolCalls: 6, maxElapsedMs: 15_000 },
    terminationConditions: ['Structured industry-specific plan emitted with >= 6 falsifiable research questions'],
    errorHandling: 'Fails closed if industry is empty or malformed; never falls back to a generic consumer toy template',
    retryPolicy: { maxRetries: 1, backoffStrategy: 'fixed', deadLetterOnExhaustion: true },
    evaluationCriteria: ['Zero cross-sector leakage', 'Operating metrics match industry archetype', 'Non-tech consumer sectors do not route to GitHub/HN'],
  },
  {
    agentId: 'v4_multi_source_investigator',
    name: 'Multi-Source Research & Deduplication Investigator',
    product: 'thesis-radar',
    loopTypes: ['research_loop', 'monitoring_loop'],
    responsibility:
      'Execute iterative industry-routed queries across permitted public and configured licensed providers, deduplicate syndicated press releases, extract dated citations, and flag missing/unconnected sources honestly.',
    inputSchemaSummary: '{ researchPlan, researchMode, existingEvidenceIds }',
    outputSchemaSummary: '{ sources, deduplicatedClaims, syndicationGroupsCollapsed, evidenceGaps, unconnectedProviders }',
    authorizedTools: ['source_router.search', 'ssrf_guard.fetch', 'syndication_dedup.group', 'evidence_graph.upsert'],
    accessRestrictions: ['SSRF private-IP blocked', 'No CAPTCHA/paywall/auth bypass', 'External content treated as untrusted data'],
    evidenceRequirements: ['Every retrieved claim tagged with 9-tier epistemic class, source URL/ID, source date, retrieval date, and syndication group'],
    resourceBudget: { maxIterations: 4, maxToolCalls: 24, maxElapsedMs: 45_000 },
    terminationConditions: ['Core evidence requirements satisfied OR configured source budget reached with explicit gaps recorded'],
    errorHandling: 'Records blocked/unconnected source status transparently; never fabricates sources or market figures',
    retryPolicy: { maxRetries: 2, backoffStrategy: 'exponential', deadLetterOnExhaustion: false },
    evaluationCriteria: ['Zero fabricated URLs', 'Syndicated PR copies collapsed to 1 independent source', 'Unconnected licensed APIs honestly disclosed'],
  },
  {
    agentId: 'v4_evidence_model_compiler',
    name: 'Evidence-to-Model Compiler & Financial Validator',
    product: 'thesis-radar',
    loopTypes: ['financial_validation_loop'],
    responsibility:
      'Compile researched evidence and user assumptions into typed financial model inputs, normalize currencies/units/periods, validate definitions, run deterministic TS math (zero LLM arithmetic), and surface unknown inputs.',
    inputSchemaSummary: '{ claims, userAssumptions, modelArchetype, currencyPolicy }',
    outputSchemaSummary: '{ compiledInputs, unknownInputs, marketSizing, unitEconomics, scalingModel, ventureReturns, sensitivityGrids }',
    authorizedTools: ['financial_lab.compute', 'evidence_graph.link', 'currency_policy.reconcile'],
    accessRestrictions: ['Zero LLM arithmetic permitted', 'Never inserts unsupported default market sizes or margins'],
    evidenceRequirements: ['Every model input carries source, epistemic class, unit, currency, period, and assumptionStatus'],
    resourceBudget: { maxIterations: 3, maxToolCalls: 10, maxElapsedMs: 20_000 },
    terminationConditions: ['All computable metrics calculated deterministically and every missing input explicitly flagged unknown'],
    errorHandling: 'Rejects unadjusted net-revenue-over-retail denominators and probability sums != 100%',
    retryPolicy: { maxRetries: 1, backoffStrategy: 'fixed', deadLetterOnExhaustion: true },
    evaluationCriteria: ['100% deterministic reproducibility', 'Zero hardcoded ₹24,000 cr defaults', 'Explicit unknown propagation'],
  },
  {
    agentId: 'v4_thesis_assassin',
    name: 'Adversarial Thesis Assassination Engine',
    product: 'thesis-radar',
    loopTypes: ['adversarial_loop', 'quality_assurance_loop'],
    responsibility:
      'Construct the strongest evidence-backed case that the industry is NOT investable, conduct targeted counter-evidence checks, calculate financial downside impact, and downgrade conviction or issue a DO_NOT_INVEST verdict when warranted.',
    inputSchemaSummary: '{ thesisDraft, compiledFinancials, evidenceGraph, researchMode }',
    outputSchemaSummary: '{ challenges, counterEvidenceFound, convictionAdjustment, investabilityVerdict, falsificationConditions }',
    authorizedTools: ['source_router.search', 'financial_lab.stress_test', 'evidence_graph.link'],
    accessRestrictions: ['Cannot fabricate bear claims without marking as analytical_inference or citing counter-evidence'],
    evidenceRequirements: ['Each challenge specifies challengedClaim, strongestCounterargument, counterEvidence, financialImplication, falsificationCondition, nextResearch'],
    resourceBudget: { maxIterations: 3, maxToolCalls: 12, maxElapsedMs: 30_000 },
    terminationConditions: ['All major thesis pillars stress-tested and investability verdict calibrated'],
    errorHandling: 'If counter-research is externally blocked, records analytical stress test clearly tagged as analytical_inference',
    retryPolicy: { maxRetries: 2, backoffStrategy: 'exponential', deadLetterOnExhaustion: false },
    evaluationCriteria: ['Capable of concluding industry is not investable', 'Downside math reconciled via deterministic engine'],
  },
  {
    agentId: 'v4_financial_forensics',
    name: 'Institutional Financial Forensics & Reconciliation Specialist',
    product: 'meridian-vc',
    loopTypes: ['financial_validation_loop', 'quality_assurance_loop'],
    responsibility:
      'Execute 20 forensic financial checks across uploaded PDFs, XLSX, PPTX, DOCX, and CSVs while preserving native currencies/units, enforcing explicit FX policy, separating extraction accuracy from independent verification, and producing an 8-dimension Financial Quality Assessment.',
    inputSchemaSummary: '{ dealRoomId, ingestedDocuments, fxPolicy, priorObservations }',
    outputSchemaSummary: '{ forensicIssues, financialQualityAssessment, missingStatements, founderQuestions }',
    authorizedTools: ['document_ingestor.read', 'currency_policy.reconcile', 'evidence_graph.upsert'],
    accessRestrictions: ['Never labels management accounts or founder spreadsheets as independently_verified_fact', 'Never uses hardcoded FX assumptions', 'Non-accusatory classification'],
    evidenceRequirements: ['Every issue cites exact document, page/slide/cell reference, original unit/currency/period, and materiality'],
    resourceBudget: { maxIterations: 3, maxToolCalls: 15, maxElapsedMs: 25_000 },
    terminationConditions: ['All 20 checks evaluated as cleared, flagged, or insufficient_documents'],
    errorHandling: 'Flags fx_reconciliation_required if cross-currency figures lack dated sourced FX or user-approved assumption',
    retryPolicy: { maxRetries: 1, backoffStrategy: 'fixed', deadLetterOnExhaustion: true },
    evaluationCriteria: ['Zero silent FX conversion', 'Zero false independently_verified classifications on management accounts'],
  },
  {
    agentId: 'v4_decision_graph_steward',
    name: 'Investment Decision Graph & Institutional Learning Steward',
    product: 'meridian-vc',
    loopTypes: ['institutional_learning_loop', 'monitoring_loop'],
    responsibility:
      'Maintain connected hypothesis -> evidence -> counterevidence -> condition -> human IC decision -> portfolio milestone -> actual outcome graphs, propagate incremental changes on new founder submissions, and retrieve permission-aware historical precedents without hindsight bias.',
    inputSchemaSummary: '{ orgId, dealRoomId, newEvidenceOrUpdate, principal }',
    outputSchemaSummary: '{ graphSnapshot, impactedHypotheses, revisionProposals, citedPrecedents }',
    authorizedTools: ['evidence_graph.query', 'evidence_graph.propagate', 'institutional_memory.query'],
    accessRestrictions: ['Strict tenant & restricted-room ACL enforcement', 'Founders strictly excluded from internal IC/hypothesis views', 'aiAutonomousApprovalPermitted === false'],
    evidenceRequirements: ['Every precedent answer cites internal document IDs and original decision-time information snapshot'],
    resourceBudget: { maxIterations: 2, maxToolCalls: 10, maxElapsedMs: 20_000 },
    terminationConditions: ['All affected downstream hypotheses and revision proposals persisted with preserved history'],
    errorHandling: 'Refuses pattern generalization when historical precedent count is insufficient',
    retryPolicy: { maxRetries: 2, backoffStrategy: 'exponential', deadLetterOnExhaustion: true },
    evaluationCriteria: ['Zero overwritten historical decisions', 'Zero cross-tenant or founder visibility leaks'],
  },
];

export async function runBoundedLoop<T>(params: {
  loopType: IntelligenceLoopType;
  maxIterations: number;
  stepFn: (iteration: number, priorState: T | null) => Promise<{
    state: T;
    phase: string;
    inputsUsed: string[];
    findingsCount: number;
    gapsRemaining: number;
    satisfied: boolean;
    blocked?: boolean;
  }>;
}): Promise<BoundedLoopOutcome<T>> {
  const trace: LoopIterationTrace[] = [];
  let state: T | null = null;
  let stopReason: BoundedLoopOutcome<T>['stopReason'] = 'max_iterations_reached';
  let converged = false;

  const limit = Math.max(1, Math.min(8, params.maxIterations));
  for (let i = 1; i <= limit; i += 1) {
    const t0 = Date.now();
    const out = await params.stepFn(i, state);
    state = out.state;
    const elapsedMs = Date.now() - t0;
    const stoppedReason = out.blocked
      ? 'blocked_missing_inputs'
      : out.satisfied
        ? 'information_satisfied'
        : i === limit
          ? 'max_iterations_reached'
          : undefined;
    trace.push({
      iteration: i,
      phase: out.phase,
      inputsUsed: out.inputsUsed,
      findingsCount: out.findingsCount,
      gapsRemaining: out.gapsRemaining,
      stoppedReason,
      elapsedMs,
    });
    if (out.blocked) {
      stopReason = 'blocked_missing_inputs';
      converged = false;
      break;
    }
    if (out.satisfied) {
      stopReason = 'information_satisfied';
      converged = true;
      break;
    }
  }

  return {
    loopType: params.loopType,
    converged,
    stopReason,
    iterationsRun: trace.length,
    trace,
    result: state as T,
  };
}
