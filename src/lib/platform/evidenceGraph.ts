// Project Ascension V4 — Shared Evidence & Claim Graph + Incremental Intelligence Engine
// Implements Section 4.3 (9-Tier Epistemic Taxonomy + Source/Claim/Model/Decision Graph)
// and Section 4.4 (Incremental Dependency Propagation & Version-Preserving Revision Proposals).

import crypto from 'node:crypto';
import { getRelationalDb } from './db';
import type { RequestPrincipal } from './types';

/* -------------------------------------------------------------------------- */
/* Section 4.3 — Strict 9-Tier Epistemic Separation                           */
/* -------------------------------------------------------------------------- */

export type EpistemicClassV4 =
  | 'independently_verified_fact'
  | 'primary_source_statement'
  | 'company_reported_information'
  | 'founder_reported_information'
  | 'secondary_estimate'
  | 'analytical_inference'
  | 'user_provided_assumption'
  | 'hypothetical_scenario'
  | 'unknown_information';

export type ExtractionAccuracy = 'high' | 'medium' | 'low' | 'not_applicable';

export type VerificationStatus =
  | 'independently_verified'
  | 'corroborated_multiple_primary'
  | 'unverified_extracted'
  | 'self_reported_unverified'
  | 'disputed_contradicted'
  | 'unknown';

export type EvidenceGraphNodeType =
  | 'source'
  | 'document'
  | 'claim'
  | 'company'
  | 'founder'
  | 'market'
  | 'financial_input'
  | 'calculation'
  | 'assumption'
  | 'hypothesis'
  | 'risk'
  | 'recommendation'
  | 'decision'
  | 'outcome';

export type EvidenceGraphEdgeType =
  | 'supports'
  | 'contradicts'
  | 'derives_from'
  | 'depends_on'
  | 'supersedes'
  | 'challenges'
  | 'validates'
  | 'triggers_condition'
  | 'monitors';

export interface EvidenceGraphNode {
  id: string;
  orgId: string;
  entityScopeId?: string;
  restrictedRoomId?: string;
  nodeType: EvidenceGraphNodeType;
  label: string;
  content: string;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  sourceId?: string;
  documentLocation?: string;
  sourceDate?: string;
  retrievedAt: string;
  reliabilityScore: number;
  version: number;
  supersededBy?: string;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceGraphEdge {
  id: string;
  orgId: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: EvidenceGraphEdgeType;
  weight: number;
  rationale: string;
  createdBy: string;
  createdAt: string;
}

export interface RevisionProposal {
  id: string;
  orgId: string;
  entityScopeId: string;
  triggerNodeId: string;
  affectedNodeIds: string[];
  affectedModels: string[];
  affectedHypotheses: string[];
  materiality: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  beforeSnapshot: Record<string, unknown>;
  proposedAfter: Record<string, unknown>;
  status: 'pending_review' | 'accepted' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export const EPISTEMIC_CLASS_META: Record<
  EpistemicClassV4,
  { tier: number; shortCode: string; label: string; independentlyVerified: boolean }
> = {
  independently_verified_fact: {
    tier: 1,
    shortCode: 'IVF',
    label: 'Independently Verified Fact (Audited / Registry / Bank)',
    independentlyVerified: true,
  },
  primary_source_statement: {
    tier: 2,
    shortCode: 'PSS',
    label: 'Primary-Source Statement (Customer / Regulator / Filing)',
    independentlyVerified: false,
  },
  company_reported_information: {
    tier: 3,
    shortCode: 'CRI',
    label: 'Company-Reported Information (Management Accounts / Deck / Website)',
    independentlyVerified: false,
  },
  founder_reported_information: {
    tier: 4,
    shortCode: 'FRI',
    label: 'Founder-Reported Information (Founder Spreadsheet / Call / Memo)',
    independentlyVerified: false,
  },
  secondary_estimate: {
    tier: 5,
    shortCode: 'SEC',
    label: 'Secondary Estimate (Industry Report / Press / Analyst)',
    independentlyVerified: false,
  },
  analytical_inference: {
    tier: 6,
    shortCode: 'INF',
    label: 'Analytical Inference (Derived From Cited Inputs)',
    independentlyVerified: false,
  },
  user_provided_assumption: {
    tier: 7,
    shortCode: 'UPA',
    label: 'User-Provided Assumption (Explicitly Entered)',
    independentlyVerified: false,
  },
  hypothetical_scenario: {
    tier: 8,
    shortCode: 'HYP',
    label: 'Hypothetical Scenario (Sensitivity / Stress Case)',
    independentlyVerified: false,
  },
  unknown_information: {
    tier: 9,
    shortCode: 'UNK',
    label: 'Unknown Information (Not Verified / Missing)',
    independentlyVerified: false,
  },
};

/**
 * Enforces Section 4.3 & Section 19 epistemic discipline:
 * A figure accurately extracted from a founder's spreadsheet or management account is NEVER
 * automatically classified as an independently verified fact.
 */
export function classifyExtractedDocumentEvidence(params: {
  documentOrigin:
    | 'audited_statutory_filing'
    | 'bank_statement_or_tax_registry'
    | 'third_party_customer_evidence'
    | 'management_accounts_pnl'
    | 'founder_spreadsheet'
    | 'pitch_deck'
    | 'market_research_report'
    | 'user_assumption';
  extractionConfidence?: number;
  hasThirdPartyCorroboration?: boolean;
}): {
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  explanation: string;
} {
  const conf = params.extractionConfidence ?? 0.9;
  const extractionAccuracy: ExtractionAccuracy =
    conf >= 0.85 ? 'high' : conf >= 0.6 ? 'medium' : 'low';

  if (
    params.documentOrigin === 'audited_statutory_filing' ||
    params.documentOrigin === 'bank_statement_or_tax_registry'
  ) {
    return {
      epistemicClass: 'independently_verified_fact',
      extractionAccuracy,
      verificationStatus: 'independently_verified',
      explanation: 'Backed by third-party audited statutory or bank/tax registry record.',
    };
  }
  if (params.documentOrigin === 'third_party_customer_evidence') {
    return {
      epistemicClass: 'primary_source_statement',
      extractionAccuracy,
      verificationStatus: params.hasThirdPartyCorroboration
        ? 'corroborated_multiple_primary'
        : 'unverified_extracted',
      explanation: 'Direct primary-source customer or counterparty statement.',
    };
  }
  if (params.documentOrigin === 'management_accounts_pnl') {
    return {
      epistemicClass: 'company_reported_information',
      extractionAccuracy,
      verificationStatus: 'self_reported_unverified',
      explanation:
        'Extracted accurately from company management accounts; remains company-reported until reconciled against audited filings or bank statements.',
    };
  }
  if (params.documentOrigin === 'founder_spreadsheet' || params.documentOrigin === 'pitch_deck') {
    return {
      epistemicClass: 'founder_reported_information',
      extractionAccuracy,
      verificationStatus: 'self_reported_unverified',
      explanation:
        'Extracted from founder-supplied spreadsheet or deck; extraction accuracy does not equal independent verification.',
    };
  }
  if (params.documentOrigin === 'market_research_report') {
    return {
      epistemicClass: 'secondary_estimate',
      extractionAccuracy,
      verificationStatus: 'unverified_extracted',
      explanation: 'Secondary market estimate; requires primary or bottom-up triangulation.',
    };
  }
  return {
    epistemicClass: 'user_provided_assumption',
    extractionAccuracy: 'not_applicable',
    verificationStatus: 'unknown',
    explanation: 'Explicit user-supplied modelling assumption.',
  };
}

function canReadRoom(principal: RequestPrincipal, roomId?: string | null): boolean {
  if (!roomId) return true;
  if (principal.role === 'admin' || principal.role === 'partner') return true;
  return principal.restrictedRoomIds.includes(roomId);
}

function rowToNode(r: Record<string, unknown>): EvidenceGraphNode {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    entityScopeId: r.entity_scope_id ? String(r.entity_scope_id) : undefined,
    restrictedRoomId: r.restricted_room_id ? String(r.restricted_room_id) : undefined,
    nodeType: String(r.node_type) as EvidenceGraphNodeType,
    label: String(r.label),
    content: String(r.content),
    epistemicClass: String(r.epistemic_class) as EpistemicClassV4,
    extractionAccuracy: String(r.extraction_accuracy || 'not_applicable') as ExtractionAccuracy,
    verificationStatus: String(r.verification_status || 'unverified') as VerificationStatus,
    sourceId: r.source_id ? String(r.source_id) : undefined,
    documentLocation: r.document_location ? String(r.document_location) : undefined,
    sourceDate: r.source_date ? String(r.source_date) : undefined,
    retrievedAt: String(r.retrieved_at),
    reliabilityScore: Number(r.reliability_score ?? 50),
    version: Number(r.version ?? 1),
    supersededBy: r.superseded_by ? String(r.superseded_by) : undefined,
    metadata: safeParseObj(r.metadata_json),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToEdge(r: Record<string, unknown>): EvidenceGraphEdge {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    fromNodeId: String(r.from_node_id),
    toNodeId: String(r.to_node_id),
    edgeType: String(r.edge_type) as EvidenceGraphEdgeType,
    weight: Number(r.weight ?? 1),
    rationale: String(r.rationale ?? ''),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  };
}

function rowToProposal(r: Record<string, unknown>): RevisionProposal {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    entityScopeId: String(r.entity_scope_id),
    triggerNodeId: String(r.trigger_node_id),
    affectedNodeIds: safeParseArr(r.affected_node_ids_json),
    affectedModels: safeParseArr(r.affected_models_json),
    affectedHypotheses: safeParseArr(r.affected_hypotheses_json),
    materiality: String(r.materiality || 'medium') as RevisionProposal['materiality'],
    summary: String(r.summary),
    beforeSnapshot: safeParseObj(r.before_snapshot_json),
    proposedAfter: safeParseObj(r.proposed_after_json),
    status: String(r.status || 'pending_review') as RevisionProposal['status'],
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : undefined,
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : undefined,
    createdAt: String(r.created_at),
  };
}

function safeParseObj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'string') return {};
  try {
    const parsed = JSON.parse(v);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function safeParseArr(v: unknown): string[] {
  if (typeof v !== 'string') return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/* Graph CRUD & Traversal (Tenant-Isolated, Room-ACL Enforced)                */
/* -------------------------------------------------------------------------- */

export async function upsertEvidenceGraphNode(
  principal: RequestPrincipal,
  input: {
    id?: string;
    entityScopeId?: string;
    restrictedRoomId?: string;
    nodeType: EvidenceGraphNodeType;
    label: string;
    content: string;
    epistemicClass: EpistemicClassV4;
    extractionAccuracy?: ExtractionAccuracy;
    verificationStatus?: VerificationStatus;
    sourceId?: string;
    documentLocation?: string;
    sourceDate?: string;
    reliabilityScore?: number;
    metadata?: Record<string, unknown>;
    supersedesNodeId?: string;
  }
): Promise<EvidenceGraphNode> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const id = input.id?.trim() || `egn_${crypto.randomBytes(6).toString('hex')}`;

  // Preserve historical version when superseding an existing node
  let nextVersion = 1;
  if (input.supersedesNodeId) {
    const prev = await db.query<{ version: number }>(
      'SELECT version FROM evidence_graph_nodes WHERE org_id = $1 AND id = $2',
      [principal.orgId, input.supersedesNodeId]
    );
    if (prev.rows[0]) {
      nextVersion = Number(prev.rows[0].version || 1) + 1;
      await db.query(
        'UPDATE evidence_graph_nodes SET superseded_by = $1, updated_at = $2 WHERE org_id = $3 AND id = $4',
        [id, now, principal.orgId, input.supersedesNodeId]
      );
    }
  }

  const node: EvidenceGraphNode = {
    id,
    orgId: principal.orgId,
    entityScopeId: input.entityScopeId,
    restrictedRoomId: input.restrictedRoomId,
    nodeType: input.nodeType,
    label: input.label.trim(),
    content: input.content.trim(),
    epistemicClass: input.epistemicClass,
    extractionAccuracy: input.extractionAccuracy ?? 'not_applicable',
    verificationStatus:
      input.verificationStatus ??
      (input.epistemicClass === 'independently_verified_fact'
        ? 'independently_verified'
        : input.epistemicClass === 'unknown_information'
          ? 'unknown'
          : 'unverified_extracted'),
    sourceId: input.sourceId,
    documentLocation: input.documentLocation,
    sourceDate: input.sourceDate,
    retrievedAt: now,
    reliabilityScore: Math.max(0, Math.min(100, Math.round(input.reliabilityScore ?? 60))),
    version: nextVersion,
    metadata: input.metadata ?? {},
    createdBy: principal.email,
    createdAt: now,
    updatedAt: now,
  };

  await db.query(
    `INSERT INTO evidence_graph_nodes (
      id, org_id, entity_scope_id, restricted_room_id, node_type, label, content,
      epistemic_class, extraction_accuracy, verification_status, source_id,
      document_location, source_date, retrieved_at, reliability_score, version,
      superseded_by, metadata_json, created_by, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
    ON CONFLICT (id) DO UPDATE SET
      label = excluded.label,
      content = excluded.content,
      epistemic_class = excluded.epistemic_class,
      extraction_accuracy = excluded.extraction_accuracy,
      verification_status = excluded.verification_status,
      document_location = excluded.document_location,
      reliability_score = excluded.reliability_score,
      metadata_json = excluded.metadata_json,
      updated_at = excluded.updated_at`,
    [
      node.id,
      node.orgId,
      node.entityScopeId ?? null,
      node.restrictedRoomId ?? null,
      node.nodeType,
      node.label,
      node.content,
      node.epistemicClass,
      node.extractionAccuracy,
      node.verificationStatus,
      node.sourceId ?? null,
      node.documentLocation ?? null,
      node.sourceDate ?? null,
      node.retrievedAt,
      node.reliabilityScore,
      node.version,
      null,
      JSON.stringify(node.metadata),
      node.createdBy,
      node.createdAt,
      node.updatedAt,
    ]
  );

  if (input.supersedesNodeId) {
    await linkEvidenceGraphNodes(principal, {
      fromNodeId: node.id,
      toNodeId: input.supersedesNodeId,
      edgeType: 'supersedes',
      rationale: `Version ${nextVersion} supersedes historical node ${input.supersedesNodeId}.`,
    });
  }

  return node;
}

export async function linkEvidenceGraphNodes(
  principal: RequestPrincipal,
  input: {
    fromNodeId: string;
    toNodeId: string;
    edgeType: EvidenceGraphEdgeType;
    weight?: number;
    rationale?: string;
  }
): Promise<EvidenceGraphEdge> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const id = `ege_${crypto.randomBytes(6).toString('hex')}`;
  await db.query(
    `INSERT INTO evidence_graph_edges (
      id, org_id, from_node_id, to_node_id, edge_type, weight, rationale, created_by, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (org_id, from_node_id, to_node_id, edge_type) DO UPDATE SET
      weight = excluded.weight,
      rationale = excluded.rationale`,
    [
      id,
      principal.orgId,
      input.fromNodeId,
      input.toNodeId,
      input.edgeType,
      input.weight ?? 1.0,
      input.rationale ?? '',
      principal.email,
      now,
    ]
  );
  return {
    id,
    orgId: principal.orgId,
    fromNodeId: input.fromNodeId,
    toNodeId: input.toNodeId,
    edgeType: input.edgeType,
    weight: input.weight ?? 1.0,
    rationale: input.rationale ?? '',
    createdBy: principal.email,
    createdAt: now,
  };
}

export interface BatchEvidenceGraphNodeInput {
  id?: string;
  entityScopeId?: string;
  restrictedRoomId?: string;
  nodeType: EvidenceGraphNodeType;
  label: string;
  content: string;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy?: ExtractionAccuracy;
  verificationStatus?: VerificationStatus;
  sourceId?: string;
  documentLocation?: string;
  sourceDate?: string;
  reliabilityScore?: number;
  metadata?: Record<string, unknown>;
}

export interface BatchEvidenceGraphEdgeInput {
  fromNodeId: string;
  toNodeId: string;
  edgeType: EvidenceGraphEdgeType;
  weight?: number;
  rationale?: string;
}

export async function upsertEvidenceGraphBatch(
  principal: RequestPrincipal,
  nodes: BatchEvidenceGraphNodeInput[],
  edges: BatchEvidenceGraphEdgeInput[]
): Promise<{ nodes: EvidenceGraphNode[]; edgesCreated: number }> {
  const now = new Date().toISOString();

  // Deduplicate nodes by id (keep last) using identical defaults as upsertEvidenceGraphNode
  const dedupedNodeMap = new Map<string, EvidenceGraphNode>();
  for (const input of nodes) {
    const id = input.id?.trim() || `egn_${crypto.randomBytes(6).toString('hex')}`;
    const node: EvidenceGraphNode = {
      id,
      orgId: principal.orgId,
      entityScopeId: input.entityScopeId,
      restrictedRoomId: input.restrictedRoomId,
      nodeType: input.nodeType,
      label: input.label.trim(),
      content: input.content.trim(),
      epistemicClass: input.epistemicClass,
      extractionAccuracy: input.extractionAccuracy ?? 'not_applicable',
      verificationStatus:
        input.verificationStatus ??
        (input.epistemicClass === 'independently_verified_fact'
          ? 'independently_verified'
          : input.epistemicClass === 'unknown_information'
            ? 'unknown'
            : 'unverified_extracted'),
      sourceId: input.sourceId,
      documentLocation: input.documentLocation,
      sourceDate: input.sourceDate,
      retrievedAt: now,
      reliabilityScore: Math.max(0, Math.min(100, Math.round(input.reliabilityScore ?? 60))),
      version: 1,
      metadata: input.metadata ?? {},
      createdBy: principal.email,
      createdAt: now,
      updatedAt: now,
    };
    dedupedNodeMap.set(node.id, node);
  }
  const dedupedNodes = Array.from(dedupedNodeMap.values());

  // Deduplicate edges by (fromNodeId, toNodeId, edgeType) (keep last)
  const dedupedEdgeMap = new Map<string, BatchEvidenceGraphEdgeInput>();
  for (const edge of edges) {
    const key = `${edge.fromNodeId}::${edge.toNodeId}::${edge.edgeType}`;
    dedupedEdgeMap.set(key, edge);
  }
  const dedupedEdges = Array.from(dedupedEdgeMap.values());

  if (dedupedNodes.length === 0 && dedupedEdges.length === 0) {
    return { nodes: [], edgesCreated: 0 };
  }

  const db = await getRelationalDb();
  const NODE_CHUNK_SIZE = 40; // 40 * 21 = 840 params (safe for both PostgreSQL & SQLite)
  const EDGE_CHUNK_SIZE = 60; // 60 * 9 = 540 params (safe for both PostgreSQL & SQLite)

  await db.transaction(async (tx) => {
    for (let i = 0; i < dedupedNodes.length; i += NODE_CHUNK_SIZE) {
      const chunk = dedupedNodes.slice(i, i + NODE_CHUNK_SIZE);
      const values: unknown[] = [];
      const placeholders: string[] = [];
      for (let rowIdx = 0; rowIdx < chunk.length; rowIdx++) {
        const node = chunk[rowIdx];
        const base = rowIdx * 21;
        placeholders.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15},$${base + 16},$${base + 17},$${base + 18},$${base + 19},$${base + 20},$${base + 21})`
        );
        values.push(
          node.id,
          node.orgId,
          node.entityScopeId ?? null,
          node.restrictedRoomId ?? null,
          node.nodeType,
          node.label,
          node.content,
          node.epistemicClass,
          node.extractionAccuracy,
          node.verificationStatus,
          node.sourceId ?? null,
          node.documentLocation ?? null,
          node.sourceDate ?? null,
          node.retrievedAt,
          node.reliabilityScore,
          node.version,
          null,
          JSON.stringify(node.metadata),
          node.createdBy,
          node.createdAt,
          node.updatedAt
        );
      }
      await tx.query(
        `INSERT INTO evidence_graph_nodes (
          id, org_id, entity_scope_id, restricted_room_id, node_type, label, content,
          epistemic_class, extraction_accuracy, verification_status, source_id,
          document_location, source_date, retrieved_at, reliability_score, version,
          superseded_by, metadata_json, created_by, created_at, updated_at
        ) VALUES ${placeholders.join(', ')}
        ON CONFLICT (id) DO UPDATE SET
          label = excluded.label,
          content = excluded.content,
          epistemic_class = excluded.epistemic_class,
          extraction_accuracy = excluded.extraction_accuracy,
          verification_status = excluded.verification_status,
          document_location = excluded.document_location,
          reliability_score = excluded.reliability_score,
          metadata_json = excluded.metadata_json,
          updated_at = excluded.updated_at`,
        values
      );
    }

    for (let i = 0; i < dedupedEdges.length; i += EDGE_CHUNK_SIZE) {
      const chunk = dedupedEdges.slice(i, i + EDGE_CHUNK_SIZE);
      const values: unknown[] = [];
      const placeholders: string[] = [];
      for (let rowIdx = 0; rowIdx < chunk.length; rowIdx++) {
        const edge = chunk[rowIdx];
        const base = rowIdx * 9;
        placeholders.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9})`
        );
        values.push(
          `ege_${crypto.randomBytes(6).toString('hex')}`,
          principal.orgId,
          edge.fromNodeId,
          edge.toNodeId,
          edge.edgeType,
          edge.weight ?? 1.0,
          edge.rationale ?? '',
          principal.email,
          now
        );
      }
      await tx.query(
        `INSERT INTO evidence_graph_edges (
          id, org_id, from_node_id, to_node_id, edge_type, weight, rationale, created_by, created_at
        ) VALUES ${placeholders.join(', ')}
        ON CONFLICT (org_id, from_node_id, to_node_id, edge_type) DO UPDATE SET
          weight = excluded.weight,
          rationale = excluded.rationale`,
        values
      );
    }
  });

  return {
    nodes: dedupedNodes,
    edgesCreated: dedupedEdges.length,
  };
}

export async function queryEvidenceGraph(
  principal: RequestPrincipal,
  filter?: {
    entityScopeId?: string;
    nodeType?: EvidenceGraphNodeType;
    includeSuperseded?: boolean;
  }
): Promise<{
  nodes: EvidenceGraphNode[];
  edges: EvidenceGraphEdge[];
  proposals: RevisionProposal[];
  summary: {
    totalNodes: number;
    totalEdges: number;
    byEpistemicClass: Record<string, number>;
    contradictionsCount: number;
    pendingRevisionProposals: number;
  };
}> {
  const db = await getRelationalDb();
  const params: unknown[] = [principal.orgId];
  let sql = 'SELECT * FROM evidence_graph_nodes WHERE org_id = $1';
  if (filter?.entityScopeId) {
    params.push(filter.entityScopeId);
    sql += ` AND entity_scope_id = $${params.length}`;
  }
  if (filter?.nodeType) {
    params.push(filter.nodeType);
    sql += ` AND node_type = $${params.length}`;
  }
  if (!filter?.includeSuperseded) {
    sql += ' AND superseded_by IS NULL';
  }
  sql += ' ORDER BY created_at DESC LIMIT 500';

  const nodeRes = await db.query(sql, params);
  const nodes = nodeRes.rows
    .map((r) => rowToNode(r))
    .filter((n) => canReadRoom(principal, n.restrictedRoomId));
  const allowedIds = new Set(nodes.map((n) => n.id));

  const edgeRes = await db.query(
    'SELECT * FROM evidence_graph_edges WHERE org_id = $1 ORDER BY created_at DESC LIMIT 1000',
    [principal.orgId]
  );
  const edges = edgeRes.rows
    .map((r) => rowToEdge(r))
    .filter((e) => allowedIds.has(e.fromNodeId) && allowedIds.has(e.toNodeId));

  const propParams: unknown[] = [principal.orgId];
  let propSql = 'SELECT * FROM revision_proposals WHERE org_id = $1';
  if (filter?.entityScopeId) {
    propParams.push(filter.entityScopeId);
    propSql += ` AND entity_scope_id = $${propParams.length}`;
  }
  propSql += ' ORDER BY created_at DESC LIMIT 100';
  const propRes = await db.query(propSql, propParams);
  const proposals = propRes.rows.map((r) => rowToProposal(r));

  const byEpistemicClass: Record<string, number> = {};
  for (const n of nodes) {
    byEpistemicClass[n.epistemicClass] = (byEpistemicClass[n.epistemicClass] ?? 0) + 1;
  }

  return {
    nodes,
    edges,
    proposals,
    summary: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      byEpistemicClass,
      contradictionsCount: edges.filter((e) => e.edgeType === 'contradicts' || e.edgeType === 'challenges').length,
      pendingRevisionProposals: proposals.filter((p) => p.status === 'pending_review').length,
    },
  };
}

/**
 * Section 4.4 — Incremental Intelligence Propagation:
 * Given a new or updated evidence/input node, traverses downstream dependency edges
 * (depends_on, derives_from, supports, contradicts, challenges) without regenerating
 * the entire thesis or diligence report, identifies every affected claim, financial
 * model, hypothesis, recommendation, and ranking, persists a RevisionProposal, and
 * emits a material change notification.
 */
export async function propagateEvidenceChange(
  principal: RequestPrincipal,
  params: {
    entityScopeId: string;
    triggerNodeId: string;
    changeDescription: string;
    beforeSnapshot?: Record<string, unknown>;
    proposedAfter?: Record<string, unknown>;
    materiality?: RevisionProposal['materiality'];
  }
): Promise<{
  proposal: RevisionProposal;
  affectedNodes: EvidenceGraphNode[];
  traversalDepth: number;
}> {
  const graph = await queryEvidenceGraph(principal, {
    entityScopeId: params.entityScopeId,
    includeSuperseded: true,
  });

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  // Build downstream adjacency:
  // - If A --supports/contradicts/challenges--> B, changing A impacts B.
  // - If B --depends_on/derives_from--> A, changing A impacts B.
  const downstream = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (e.edgeType === 'supports' || e.edgeType === 'contradicts' || e.edgeType === 'challenges' || e.edgeType === 'validates' || e.edgeType === 'triggers_condition') {
      const list = downstream.get(e.fromNodeId) ?? [];
      list.push(e.toNodeId);
      downstream.set(e.fromNodeId, list);
    } else if (e.edgeType === 'depends_on' || e.edgeType === 'derives_from') {
      const list = downstream.get(e.toNodeId) ?? [];
      list.push(e.fromNodeId);
      downstream.set(e.toNodeId, list);
    }
  }

  const visited = new Set<string>([params.triggerNodeId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: params.triggerNodeId, depth: 0 }];
  const affected: EvidenceGraphNode[] = [];
  let maxDepth = 0;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    maxDepth = Math.max(maxDepth, curr.depth);
    const nexts = downstream.get(curr.id) ?? [];
    for (const nxt of nexts) {
      if (visited.has(nxt)) continue;
      visited.add(nxt);
      const node = nodeMap.get(nxt);
      if (node) affected.push(node);
      queue.push({ id: nxt, depth: curr.depth + 1 });
    }
  }

  const affectedModels = affected
    .filter((n) => n.nodeType === 'calculation' || n.nodeType === 'financial_input' || n.nodeType === 'assumption')
    .map((n) => `${n.label} (${n.id})`);
  const affectedHypotheses = affected
    .filter((n) => n.nodeType === 'hypothesis' || n.nodeType === 'recommendation' || n.nodeType === 'decision')
    .map((n) => `${n.label} (${n.id})`);

  const computedMateriality: RevisionProposal['materiality'] =
    params.materiality ??
    (affectedHypotheses.length > 0 && affectedModels.length > 0
      ? 'high'
      : affected.length >= 3
        ? 'medium'
        : 'low');

  const now = new Date().toISOString();
  const proposal: RevisionProposal = {
    id: `revp_${crypto.randomBytes(6).toString('hex')}`,
    orgId: principal.orgId,
    entityScopeId: params.entityScopeId,
    triggerNodeId: params.triggerNodeId,
    affectedNodeIds: affected.map((n) => n.id),
    affectedModels,
    affectedHypotheses,
    materiality: computedMateriality,
    summary: `${params.changeDescription} — incrementally impacts ${affected.length} downstream node(s), ${affectedModels.length} model input/calculation(s), and ${affectedHypotheses.length} hypothesis/decision node(s).`,
    beforeSnapshot: params.beforeSnapshot ?? {},
    proposedAfter: params.proposedAfter ?? {},
    status: 'pending_review',
    createdAt: now,
  };

  const db = await getRelationalDb();
  await db.query(
    `INSERT INTO revision_proposals (
      id, org_id, entity_scope_id, trigger_node_id, affected_node_ids_json,
      affected_models_json, affected_hypotheses_json, materiality, summary,
      before_snapshot_json, proposed_after_json, status, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      proposal.id,
      proposal.orgId,
      proposal.entityScopeId,
      proposal.triggerNodeId,
      JSON.stringify(proposal.affectedNodeIds),
      JSON.stringify(proposal.affectedModels),
      JSON.stringify(proposal.affectedHypotheses),
      proposal.materiality,
      proposal.summary,
      JSON.stringify(proposal.beforeSnapshot),
      JSON.stringify(proposal.proposedAfter),
      proposal.status,
      proposal.createdAt,
    ]
  );

  const notifId = `ntf_${crypto.randomBytes(6).toString('hex')}`;
  await db.query(
    `INSERT INTO notifications (id, org_id, severity, title, body, entity_id, run_id, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      notifId,
      principal.orgId,
      computedMateriality === 'critical' || computedMateriality === 'high' ? 'warning' : 'info',
      `Incremental Revision Proposed (${computedMateriality.toUpperCase()})`,
      proposal.summary,
      params.entityScopeId,
      null,
      now,
    ]
  );

  const auditId = `aud_${crypto.randomBytes(6).toString('hex')}`;
  await db.query(
    `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      auditId,
      principal.orgId,
      principal.userId,
      principal.role,
      'evidence_graph.incremental_propagation',
      'revision_proposal',
      proposal.id,
      JSON.stringify({
        triggerNodeId: params.triggerNodeId,
        affectedCount: affected.length,
        affectedModelsCount: affectedModels.length,
        affectedHypothesesCount: affectedHypotheses.length,
      }),
      now,
    ]
  );

  return { proposal, affectedNodes: affected, traversalDepth: maxDepth };
}

export async function reviewRevisionProposal(
  principal: RequestPrincipal,
  proposalId: string,
  decision: 'accepted' | 'rejected'
): Promise<RevisionProposal> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const res = await db.query(
    'SELECT * FROM revision_proposals WHERE org_id = $1 AND id = $2',
    [principal.orgId, proposalId]
  );
  if (!res.rows[0]) {
    throw new Error(`Revision proposal ${proposalId} not found.`);
  }
  await db.query(
    'UPDATE revision_proposals SET status = $1, reviewed_by = $2, reviewed_at = $3 WHERE org_id = $4 AND id = $5',
    [decision, principal.email, now, principal.orgId, proposalId]
  );
  const updated = rowToProposal({
    ...res.rows[0],
    status: decision,
    reviewed_by: principal.email,
    reviewed_at: now,
  });
  return updated;
}
