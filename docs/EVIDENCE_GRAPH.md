# ThesisRadar — Evidence & Claim Graph Specification (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/platform/evidenceGraph.ts`, `src/lib/radar/thesisEvolutionV4.ts`, `src/app/api/evidence-graph/route.ts`, `src/app/api/monitoring/evolution/route.ts`, `src/components/ThesisReaderV3View.tsx` (Evidence Graph Side Panel), `src/components/LiveResearchWorkspaceView.tsx`  
**Section 42 Status:** **Implemented and locally verified** (persisted in `evidence_graph_nodes`, `evidence_graph_edges`, `revision_proposals`, and `thesis_monitoring_events`; verified in `V4-9` and `V4-11`).

---

## 1. Strict 9-Tier Epistemic Taxonomy (`EpistemicClassV4`)

Extraction accuracy (`high | medium | low`) is strictly separated from independent verification (`VerificationStatus`). Accurately extracting a number from a founder's pitch deck or management spreadsheet NEVER promotes it to Tier 1.

| Tier | Code | Epistemic Class | Independently Verified? | Examples |
|---:|---|---|---|---|
| 1 | `IVF` | `independently_verified_fact` | **Yes** | Audited financial statements, statutory MCA21/SEC filings, bank statements |
| 2 | `PSS` | `primary_source_statement` | No | Direct customer survey, regulator circular, channel distributor interview |
| 3 | `CRI` | `company_reported_information` | No | Management accounts, company website claims, investor decks |
| 4 | `FRI` | `founder_reported_information` | No | Founder spreadsheet, call notes, email update |
| 5 | `SEC` | `secondary_estimate` | No | Industry market-research reports, press articles, analyst notes |
| 6 | `INF` | `analytical_inference` | No | Derived calculations or comparative inferences from cited inputs |
| 7 | `UPA` | `user_provided_assumption` | No | Explicitly entered analyst input in wizard or financial lab |
| 8 | `HYP` | `hypothetical_scenario` | No | Stress case, sensitivity grid scenario, bear/bull case |
| 9 | `UNK` | `unknown_information` | No | Unverified or unretrieved data point (kept explicitly unknown) |

---

## 2. Graph Entity & Relationship Model

- **14 Node Types (`EvidenceGraphNodeType`):** `source`, `document`, `claim`, `company`, `founder`, `market`, `financial_input`, `calculation`, `assumption`, `hypothesis`, `risk`, `recommendation`, `decision`, `outcome`.
- **9 Edge Types (`EvidenceGraphEdgeType`):** `supports`, `contradicts`, `derives_from`, `depends_on`, `supersedes`, `challenges`, `validates`, `triggers_condition`, `monitors`.
- **Version-Preserving Lineage:** Every node tracks `version` and optional `supersededBy` so historical claims are never overwritten silently.

---

## 3. Incremental Dependency Propagation & Revision Proposals

When a new monitoring signal, primary fieldwork upload, or contradiction arrives via `POST /api/monitoring/evolution` or `POST /api/evidence-graph` (`action: 'propagate_change'`):
1. `propagateEvidenceChange()` traverses outgoing/incoming dependency edges (`depends_on`, `derives_from`, `supports`, `challenges`, `contradicts`) from the trigger node to locate every affected claim, financial model input, and hypothesis.
2. Persists a structured `ThesisEvolutionEventV4` (`whatWeBelieved`, `whatWeLearned`, `whatChanged`, `whyItChanged`, `decisionImplication`, `materiality`).
3. Queues a `RevisionProposal` (`status: 'pending_review'`) with `beforeSnapshot` and `proposedAfter`.
4. Analysts review and explicitly **Accept** or **Reject** revisions via `POST /api/evidence-graph` (`action: 'review_proposal'`) inside `ThesisReaderV3View` or `LiveResearchWorkspaceView`.
