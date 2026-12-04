// Project Ascension V4 — Continuous Thesis Monitoring & Evolution Engine
// Tracks structured living-thesis evolution events in `thesis_monitoring_events`:
//   - whatWeBelieved
//   - whatWeLearned
//   - whatChanged
//   - whyItChanged
//   - decisionImplication (what it means for the decision)
// Wired directly to `evidenceGraph.propagateEvidenceChange` so new evidence incrementally
// identifies every affected model input, hypothesis, and decision node and creates a
// version-preserving RevisionProposal without overwriting history!

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import {
  linkEvidenceGraphNodes,
  propagateEvidenceChange,
  queryEvidenceGraph,
  upsertEvidenceGraphNode,
  type EpistemicClassV4,
  type EvidenceGraphEdgeType,
  type RevisionProposal,
} from '../platform/evidenceGraph';
import type { RequestPrincipal } from '../platform/types';
import type { ThesisDocument } from './v3Types';
import type { SourceCategoryIdV4, ThesisEvolutionEventV4 } from './v4Types';

export type { ThesisEvolutionEventV4 };

function safeParseArr(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function rowToEvolutionEvent(r: Record<string, unknown>): ThesisEvolutionEventV4 {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    thesisId: String(r.thesis_id),
    sourceCategory: String(r.source_category),
    whatWeBelieved: String(r.what_we_believed),
    whatWeLearned: String(r.what_we_learned),
    whatChanged: String(r.what_changed),
    whyItChanged: String(r.why_it_changed),
    decisionImplication: String(r.decision_implication),
    materiality: String(r.materiality || 'medium') as ThesisEvolutionEventV4['materiality'],
    affectedClaimIds: safeParseArr(r.affected_claim_ids_json),
    createdAt: String(r.created_at),
  };
}

/**
 * Seeds a thesis's core hypotheses, compiled financial model inputs, and recommendation
 * into `evidence_graph_nodes` & `evidence_graph_edges` so future monitoring signals can
 * propagate incrementally through real dependency edges.
 */
export async function seedThesisEvidenceGraph(
  principal: RequestPrincipal,
  thesis: ThesisDocument
): Promise<{
  thesisId: string;
  recommendationNodeId: string;
  hypothesisNodeIds: string[];
  modelInputNodeIds: string[];
  edgesCreated: number;
}> {
  const recNode = await upsertEvidenceGraphNode(principal, {
    id: `egn_rec_${thesis.id}`,
    entityScopeId: thesis.id,
    nodeType: 'recommendation',
    label: `Thesis Recommendation (${thesis.industry})`,
    content: thesis.executiveSummary.revisedAnswer.slice(0, 450),
    epistemicClass: 'analytical_inference',
    reliabilityScore: 75,
    metadata: {
      version: thesis.version,
      investabilityVerdict: thesis.investabilityVerdict ?? 'investable_conditional',
    },
  });

  const modelInputNodeIds: string[] = [];
  const hypothesisNodeIds: string[] = [];
  let edgesCreated = 0;

  // Seed compiled model input nodes in parallel
  const inputsToSeed = (thesis.v4CompiledModel?.inputs ?? []).slice(0, 10);
  const seededInputNodes = await Promise.all(
    inputsToSeed.map((inp) =>
      upsertEvidenceGraphNode(principal, {
        id: `egn_in_${thesis.id}_${inp.variableName}`,
        entityScopeId: thesis.id,
        nodeType: 'financial_input',
        label: `${inp.label} (${inp.variableName})`,
        content:
          inp.numericValue !== null
            ? `${inp.variableName} = ${inp.numericValue} ${inp.unit} (${inp.assumptionStatus}, source: ${inp.source})`
            : `${inp.variableName} = UNKNOWN (${inp.source})`,
        epistemicClass: inp.epistemicClass,
        reliabilityScore: inp.confidence,
        metadata: {
          variableName: inp.variableName,
          numericValue: inp.numericValue,
          assumptionStatus: inp.assumptionStatus,
        },
      })
    )
  );
  modelInputNodeIds.push(...seededInputNodes.map((n) => n.id));

  // Seed core hypotheses in parallel
  const hyps = thesis.v4ResearchPlan?.initialHypotheses ?? [
    {
      id: 'hyp_core',
      statement: thesis.centralThesis.nonConsensusView.headline,
      falsificationCondition: thesis.centralThesis.falsificationConditions[0] || 'Falsified if unit economics fail.',
      requiredEvidence: 'Primary diligence',
    },
  ];
  const seededHypNodes = await Promise.all(
    hyps.map((h) =>
      upsertEvidenceGraphNode(principal, {
        id: `egn_hyp_${thesis.id}_${h.id}`,
        entityScopeId: thesis.id,
        nodeType: 'hypothesis',
        label: `Hypothesis ${h.id}: ${h.statement.slice(0, 90)}`,
        content: `${h.statement} | Falsification: ${h.falsificationCondition}`,
        epistemicClass: 'analytical_inference',
        reliabilityScore: 60,
        metadata: { hypothesisId: h.id, falsificationCondition: h.falsificationCondition },
      })
    )
  );
  hypothesisNodeIds.push(...seededHypNodes.map((n) => n.id));

  // Create dependency & support edges in bounded parallel batches
  const edgeTasks: Array<() => Promise<unknown>> = [];
  for (let i = 0; i < seededInputNodes.length; i++) {
    const inpNode = seededInputNodes[i];
    const inp = inputsToSeed[i];
    edgeTasks.push(() =>
      linkEvidenceGraphNodes(principal, {
        fromNodeId: recNode.id,
        toNodeId: inpNode.id,
        edgeType: 'depends_on',
        rationale: `Thesis financial model & conviction depend on ${inp.variableName}.`,
      })
    );
  }
  for (const hypNode of seededHypNodes) {
    edgeTasks.push(() =>
      linkEvidenceGraphNodes(principal, {
        fromNodeId: hypNode.id,
        toNodeId: recNode.id,
        edgeType: 'supports',
        rationale: 'Core investment thesis pillar supporting recommendation.',
      })
    );
    for (const inputId of modelInputNodeIds.slice(0, 4)) {
      edgeTasks.push(() =>
        linkEvidenceGraphNodes(principal, {
          fromNodeId: hypNode.id,
          toNodeId: inputId,
          edgeType: 'depends_on',
          rationale: 'Hypothesis quantitative validation depends on compiled model input.',
        })
      );
    }
  }
  for (let i = 0; i < edgeTasks.length; i += 8) {
    await Promise.all(edgeTasks.slice(i, i + 8).map((fn) => fn()));
  }
  edgesCreated = edgeTasks.length;

  return {
    thesisId: thesis.id,
    recommendationNodeId: recNode.id,
    hypothesisNodeIds,
    modelInputNodeIds,
    edgesCreated,
  };
}

/**
 * Records a new monitoring signal / external development against a living thesis,
 * links it into the Evidence Graph, triggers incremental dependency propagation via
 * `evidenceGraph.propagateEvidenceChange`, and persists the 5-part Thesis Evolution event.
 */
export async function recordThesisEvolutionSignal(
  principal: RequestPrincipal,
  input: {
    thesisId: string;
    sourceCategory: SourceCategoryIdV4 | string;
    signalTitle: string;
    whatWeBelieved: string;
    whatWeLearned: string;
    whyItChanged: string;
    epistemicClass: EpistemicClassV4;
    sourceUrl?: string;
    sourceDate?: string;
    impactType: 'supports' | 'contradicts' | 'challenges' | 'supersedes';
    targetNodeIds?: string[];
    supersedesNodeId?: string;
    materiality?: ThesisEvolutionEventV4['materiality'];
    beforeSnapshot?: Record<string, unknown>;
    proposedAfter?: Record<string, unknown>;
  }
): Promise<{
  event: ThesisEvolutionEventV4;
  triggerNodeId: string;
  proposal: RevisionProposal;
  affectedNodeCount: number;
  affectedModels: string[];
  affectedHypotheses: string[];
}> {
  const now = new Date().toISOString();

  // 1. Ensure we know which existing graph nodes in this thesis scope to link against
  const existingGraph = await queryEvidenceGraph(principal, {
    entityScopeId: input.thesisId,
  });

  const triggerNode = await upsertEvidenceGraphNode(principal, {
    entityScopeId: input.thesisId,
    nodeType: 'claim',
    label: input.signalTitle.trim().slice(0, 140),
    content: input.whatWeLearned.trim(),
    epistemicClass: input.epistemicClass,
    sourceDate: input.sourceDate || now.slice(0, 10),
    reliabilityScore:
      input.epistemicClass === 'independently_verified_fact'
        ? 94
        : input.epistemicClass === 'primary_source_statement'
          ? 84
          : 65,
    supersedesNodeId: input.supersedesNodeId,
    metadata: {
      sourceCategory: input.sourceCategory,
      sourceUrl: input.sourceUrl,
      whatWeBelieved: input.whatWeBelieved,
    },
  });

  const edgeType: EvidenceGraphEdgeType =
    input.impactType === 'supersedes' ? 'challenges' : input.impactType;

  // Link trigger node to explicitly supplied target nodes OR matching financial/hypothesis nodes in scope
  const targets =
    input.targetNodeIds && input.targetNodeIds.length > 0
      ? input.targetNodeIds
      : existingGraph.nodes
          .filter(
            (n) =>
              n.id !== triggerNode.id &&
              (n.nodeType === 'financial_input' || n.nodeType === 'hypothesis' || n.nodeType === 'recommendation')
          )
          .slice(0, 5)
          .map((n) => n.id);

  for (const targetId of targets) {
    await linkEvidenceGraphNodes(principal, {
      fromNodeId: triggerNode.id,
      toNodeId: targetId,
      edgeType,
      rationale: input.whyItChanged,
    });
  }

  // 2. Execute incremental dependency propagation (NEVER blindly regenerating whole thesis!)
  const propagation = await propagateEvidenceChange(principal, {
    entityScopeId: input.thesisId,
    triggerNodeId: triggerNode.id,
    changeDescription: `${input.signalTitle}: ${input.whatWeLearned.slice(0, 180)}`,
    beforeSnapshot: input.beforeSnapshot ?? { priorBelief: input.whatWeBelieved },
    proposedAfter: input.proposedAfter ?? { newLearning: input.whatWeLearned },
    materiality: input.materiality,
  });

  const affectedIds = propagation.affectedNodes.map((n) => n.id);
  const whatChanged =
    propagation.affectedNodes.length > 0
      ? `Incrementally impacted ${propagation.affectedNodes.length} graph node(s), including ${propagation.proposal.affectedModels.length} financial model input(s) and ${propagation.proposal.affectedHypotheses.length} hypothesis/recommendation node(s); revision proposal ${propagation.proposal.id} queued for review.`
      : `Logged new ${input.sourceCategory} signal (${triggerNode.id}) and queued revision proposal ${propagation.proposal.id}.`;

  const decisionImplication =
    input.impactType === 'contradicts'
      ? `CONVICTIONS CHALLENGED (${propagation.proposal.materiality.toUpperCase()}): Re-evaluate affected hypotheses (${propagation.proposal.affectedHypotheses.slice(0, 2).join('; ') || 'thesis recommendation'}) and review Revision Proposal ${propagation.proposal.id} before committing further diligence or capital.`
      : input.impactType === 'challenges'
        ? `RISK ELEVATED (${propagation.proposal.materiality.toUpperCase()}): Re-run financial downside stress and review Revision Proposal ${propagation.proposal.id}.`
        : `EVIDENCE UPDATED (${propagation.proposal.materiality.toUpperCase()}): Review Revision Proposal ${propagation.proposal.id} to incorporate updated inputs into next thesis version.`;

  const event: ThesisEvolutionEventV4 = {
    id: `tme_${crypto.randomBytes(6).toString('hex')}`,
    orgId: principal.orgId,
    thesisId: input.thesisId,
    sourceCategory: input.sourceCategory,
    whatWeBelieved: input.whatWeBelieved.trim(),
    whatWeLearned: input.whatWeLearned.trim(),
    whatChanged,
    whyItChanged: input.whyItChanged.trim(),
    decisionImplication,
    materiality: propagation.proposal.materiality,
    affectedClaimIds: affectedIds,
    revisionProposalId: propagation.proposal.id,
    createdAt: now,
  };

  const db = await getRelationalDb();
  await db.query(
    `INSERT INTO thesis_monitoring_events (
      id, org_id, thesis_id, source_category, what_we_believed, what_we_learned,
      what_changed, why_it_changed, decision_implication, materiality,
      affected_claim_ids_json, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      event.id,
      event.orgId,
      event.thesisId,
      event.sourceCategory,
      event.whatWeBelieved,
      event.whatWeLearned,
      event.whatChanged,
      event.whyItChanged,
      event.decisionImplication,
      event.materiality,
      JSON.stringify(event.affectedClaimIds),
      event.createdAt,
    ]
  );

  return {
    event,
    triggerNodeId: triggerNode.id,
    proposal: propagation.proposal,
    affectedNodeCount: propagation.affectedNodes.length,
    affectedModels: propagation.proposal.affectedModels,
    affectedHypotheses: propagation.proposal.affectedHypotheses,
  };
}

export async function listThesisEvolutionEvents(
  principal: RequestPrincipal,
  thesisId?: string
): Promise<{
  events: ThesisEvolutionEventV4[];
  pendingProposals: RevisionProposal[];
}> {
  const db = await getRelationalDb();
  const params: unknown[] = [principal.orgId];
  let sql = 'SELECT * FROM thesis_monitoring_events WHERE org_id = $1';
  if (thesisId) {
    params.push(thesisId);
    sql += ` AND thesis_id = $${params.length}`;
  }
  sql += ' ORDER BY created_at DESC LIMIT 100';

  const res = await db.query(sql, params);
  const events = res.rows.map((r) => rowToEvolutionEvent(r));

  const graph = await queryEvidenceGraph(principal, {
    entityScopeId: thesisId,
  });
  const pendingProposals = graph.proposals.filter((p) => p.status === 'pending_review');

  return { events, pendingProposals };
}
