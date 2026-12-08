-- Project Ascension V4 — Institutional Venture Intelligence Normalized PostgreSQL Schema (Neon-Ready)
-- Compatible with PostgreSQL 15+ / Neon Serverless Postgres & mirrored in local SQLite for dev/tests.
-- Extends 0002_ascension_v3_normalized.sql with dedicated normalized institutional VC tables.

CREATE TABLE IF NOT EXISTS funds (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  unit_label TEXT NOT NULL DEFAULT 'cr',
  fund_size NUMERIC,
  stage_focus TEXT NOT NULL DEFAULT 'Seed',
  geography_focus TEXT NOT NULL DEFAULT 'India',
  target_check_min NUMERIC,
  target_check_max NUMERIC,
  target_ownership_pct NUMERIC,
  reserve_ratio_pct NUMERIC,
  horizon_years INTEGER DEFAULT 8,
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fund_mandates (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  fund_id TEXT REFERENCES funds(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  philosophy TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ,
  dna_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rubrics (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  mandate_id TEXT REFERENCES fund_mandates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sector_override TEXT,
  active_version INTEGER NOT NULL DEFAULT 1,
  criteria_json TEXT NOT NULL DEFAULT '[]',
  gates_json TEXT NOT NULL DEFAULT '[]',
  exclusions_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rubric_versions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  rubric_id TEXT NOT NULL REFERENCES rubrics(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  diff_summary TEXT NOT NULL DEFAULT '',
  approved_by TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rubric_id, version)
);

CREATE TABLE IF NOT EXISTS research_projects (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  mandate_id TEXT REFERENCES fund_mandates(id) ON DELETE SET NULL,
  rubric_id TEXT REFERENCES rubrics(id) ON DELETE SET NULL,
  rubric_version INTEGER DEFAULT 1,
  industry TEXT NOT NULL,
  geography TEXT NOT NULL,
  research_mode TEXT NOT NULL DEFAULT 'deep_research',
  status TEXT NOT NULL DEFAULT 'planned',
  plan_json TEXT NOT NULL DEFAULT '{}',
  latest_run_id TEXT,
  thesis_version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT,
  publisher TEXT,
  syndication_group_id TEXT,
  published_date TEXT,
  retrieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reliability_score INTEGER NOT NULL DEFAULT 50,
  access_status TEXT NOT NULL DEFAULT 'retrieved',
  content_hash TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS evidence_graph_nodes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  entity_scope_id TEXT,
  restricted_room_id TEXT,
  node_type TEXT NOT NULL,
  label TEXT NOT NULL,
  content TEXT NOT NULL,
  epistemic_class TEXT NOT NULL,
  extraction_accuracy TEXT NOT NULL DEFAULT 'not_applicable',
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  source_id TEXT,
  document_location TEXT,
  source_date TEXT,
  retrieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reliability_score INTEGER NOT NULL DEFAULT 50,
  version INTEGER NOT NULL DEFAULT 1,
  superseded_by TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evidence_graph_edges (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  from_node_id TEXT NOT NULL REFERENCES evidence_graph_nodes(id) ON DELETE CASCADE,
  to_node_id TEXT NOT NULL REFERENCES evidence_graph_nodes(id) ON DELETE CASCADE,
  edge_type TEXT NOT NULL,
  weight NUMERIC NOT NULL DEFAULT 1.0,
  rationale TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, from_node_id, to_node_id, edge_type)
);

CREATE TABLE IF NOT EXISTS revision_proposals (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  entity_scope_id TEXT NOT NULL,
  trigger_node_id TEXT NOT NULL,
  affected_node_ids_json TEXT NOT NULL DEFAULT '[]',
  affected_models_json TEXT NOT NULL DEFAULT '[]',
  affected_hypotheses_json TEXT NOT NULL DEFAULT '[]',
  materiality TEXT NOT NULL DEFAULT 'medium',
  summary TEXT NOT NULL,
  before_snapshot_json TEXT NOT NULL DEFAULT '{}',
  proposed_after_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending_review',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_profiles (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  canonical_key TEXT NOT NULL,
  company_name TEXT NOT NULL,
  website_url TEXT,
  sector TEXT NOT NULL,
  geography TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT '',
  watchlist_status TEXT NOT NULL DEFAULT 'active',
  profile_json TEXT NOT NULL DEFAULT '{}',
  history_json TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, canonical_key)
);

CREATE TABLE IF NOT EXISTS financial_observations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  company_id TEXT,
  research_project_id TEXT,
  variable_name TEXT NOT NULL,
  numeric_value NUMERIC,
  range_low NUMERIC,
  range_high NUMERIC,
  unit TEXT NOT NULL,
  currency TEXT NOT NULL,
  period_label TEXT NOT NULL,
  geography TEXT NOT NULL DEFAULT '',
  epistemic_class TEXT NOT NULL,
  extraction_accuracy TEXT NOT NULL DEFAULT 'medium',
  verification_status TEXT NOT NULL DEFAULT 'unverified_extracted',
  source_ref TEXT NOT NULL,
  document_location TEXT,
  fx_assumption_json TEXT,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS financial_models (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  entity_scope_id TEXT NOT NULL,
  model_type TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  compiled_inputs_json TEXT NOT NULL DEFAULT '[]',
  outputs_json TEXT NOT NULL DEFAULT '{}',
  unknown_inputs_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS startup_rankings (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  research_project_id TEXT NOT NULL,
  rubric_id TEXT NOT NULL,
  rubric_version INTEGER NOT NULL,
  company_id TEXT NOT NULL,
  opportunity_quality NUMERIC,
  evidence_confidence NUMERIC,
  fund_fit NUMERIC,
  research_completeness NUMERIC,
  investment_actionability NUMERIC,
  score_band_low NUMERIC,
  score_band_high NUMERIC,
  criterion_evaluations_json TEXT NOT NULL DEFAULT '[]',
  overrides_json TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investment_hypotheses (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  entity_scope_id TEXT NOT NULL,
  restricted_room_id TEXT,
  statement TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  conviction TEXT NOT NULL DEFAULT 'unrated',
  falsification_condition TEXT NOT NULL DEFAULT '',
  supporting_node_ids_json TEXT NOT NULL DEFAULT '[]',
  counter_node_ids_json TEXT NOT NULL DEFAULT '[]',
  conditions_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  restricted_room_id TEXT,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  doc_category TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'investor_only',
  current_version INTEGER NOT NULL DEFAULT 1,
  sha256_hash TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  extracted_json TEXT NOT NULL DEFAULT '{}',
  uploaded_by TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, version)
);

CREATE TABLE IF NOT EXISTS diligence_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  linked_contradiction_id TEXT,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'requested',
  founder_response TEXT,
  submitted_document_ids_json TEXT NOT NULL DEFAULT '[]',
  triggered_workflow_ids_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS founder_portal_invites (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  founder_email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  allowed_request_ids_json TEXT NOT NULL DEFAULT '[]',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS founder_submissions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  invite_id TEXT NOT NULL REFERENCES founder_portal_invites(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  request_id TEXT REFERENCES diligence_requests(id) ON DELETE SET NULL,
  submission_type TEXT NOT NULL,
  filename TEXT,
  answer_text TEXT,
  payload_hash TEXT NOT NULL,
  submitted_by_email TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investment_memos (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  restricted_room_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  template_name TEXT NOT NULL DEFAULT 'Institutional Seed/Series A Memo',
  sections_json TEXT NOT NULL DEFAULT '[]',
  comments_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS committee_reviews (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  restricted_room_id TEXT,
  stage TEXT NOT NULL DEFAULT 'analyst_draft',
  quorum_required INTEGER NOT NULL DEFAULT 2,
  approval_threshold_pct INTEGER NOT NULL DEFAULT 67,
  ai_autonomous_approval_permitted BOOLEAN NOT NULL DEFAULT FALSE,
  conflicts_json TEXT NOT NULL DEFAULT '[]',
  checklist_json TEXT NOT NULL DEFAULT '[]',
  conditions_json TEXT NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ic_votes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  review_id TEXT NOT NULL REFERENCES committee_reviews(id) ON DELETE CASCADE,
  voter_user_id TEXT NOT NULL,
  voter_email TEXT NOT NULL,
  voter_role TEXT NOT NULL,
  vote_value TEXT NOT NULL,
  recused BOOLEAN NOT NULL DEFAULT FALSE,
  rationale TEXT NOT NULL DEFAULT '',
  conditions_json TEXT NOT NULL DEFAULT '[]',
  cast_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (review_id, voter_user_id)
);

CREATE TABLE IF NOT EXISTS investment_decisions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT NOT NULL,
  review_id TEXT REFERENCES committee_reviews(id) ON DELETE SET NULL,
  decision TEXT NOT NULL,
  rubric_version_used INTEGER,
  underwriting_snapshot_json TEXT NOT NULL DEFAULT '{}',
  rationale TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portfolio_companies (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  deal_room_id TEXT,
  company_name TEXT NOT NULL,
  sector TEXT NOT NULL,
  stage TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  invested_amount NUMERIC NOT NULL DEFAULT 0,
  ownership_pct NUMERIC NOT NULL DEFAULT 0,
  underwriting_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portfolio_metrics (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  portfolio_company_id TEXT NOT NULL REFERENCES portfolio_companies(id) ON DELETE CASCADE,
  period_label TEXT NOT NULL,
  metrics_json TEXT NOT NULL DEFAULT '{}',
  source_type TEXT NOT NULL DEFAULT 'founder_update',
  reporting_status TEXT NOT NULL DEFAULT 'submitted',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (portfolio_company_id, period_label)
);

CREATE TABLE IF NOT EXISTS portfolio_interventions (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  portfolio_company_id TEXT NOT NULL REFERENCES portfolio_companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  rationale TEXT NOT NULL,
  responsible_partner TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed',
  approved_by TEXT,
  observed_outcome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS thesis_monitoring_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  thesis_id TEXT NOT NULL,
  source_category TEXT NOT NULL,
  what_we_believed TEXT NOT NULL,
  what_we_learned TEXT NOT NULL,
  what_changed TEXT NOT NULL,
  why_it_changed TEXT NOT NULL,
  decision_implication TEXT NOT NULL,
  materiality TEXT NOT NULL DEFAULT 'medium',
  affected_claim_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_configurations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  provider_key TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unconnected',
  encrypted_secret TEXT,
  config_json TEXT NOT NULL DEFAULT '{}',
  last_checked_at TIMESTAMPTZ,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, provider_key)
);

CREATE INDEX IF NOT EXISTS idx_eg_nodes_org_scope ON evidence_graph_nodes(org_id, entity_scope_id, node_type);
CREATE INDEX IF NOT EXISTS idx_eg_edges_from ON evidence_graph_edges(org_id, from_node_id);
CREATE INDEX IF NOT EXISTS idx_eg_edges_to ON evidence_graph_edges(org_id, to_node_id);
CREATE INDEX IF NOT EXISTS idx_rev_prop_org ON revision_proposals(org_id, entity_scope_id, status);
CREATE INDEX IF NOT EXISTS idx_fin_obs_org ON financial_observations(org_id, company_id, variable_name);
CREATE INDEX IF NOT EXISTS idx_dil_req_room ON diligence_requests(org_id, deal_room_id, status);
CREATE INDEX IF NOT EXISTS idx_founder_inv_room ON founder_portal_invites(org_id, deal_room_id);
CREATE INDEX IF NOT EXISTS idx_port_met_co ON portfolio_metrics(org_id, portfolio_company_id);
CREATE INDEX IF NOT EXISTS idx_mon_ev_thesis ON thesis_monitoring_events(org_id, thesis_id);
CREATE INDEX IF NOT EXISTS idx_company_profiles_org_updated ON company_profiles(org_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_company_profiles_org_watchlist ON company_profiles(org_id, watchlist_status);

INSERT INTO ascension_schema_migrations (version)
VALUES ('0003_ascension_v4_intelligence')
ON CONFLICT (version) DO NOTHING;
