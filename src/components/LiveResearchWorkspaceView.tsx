'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Cpu,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  EpistemicClassV4,
  EvidenceGraphEdge,
  EvidenceGraphNode,
  RevisionProposal,
} from '@/lib/platform/evidenceGraph';
import type { AgentRunRecord } from '@/lib/platform/types';
import type {
  CompiledFinancialModelBundleV4,
  DynamicResearchPlanV4,
  ResearchExecutionResultV4,
  ResearchModeV4,
} from '@/lib/radar/v4Types';

const EPISTEMIC_BADGE_MAP: Record<EpistemicClassV4, { code: string; style: string }> = {
  independently_verified_fact: { code: 'IVF', style: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/40' },
  primary_source_statement: { code: 'PSS', style: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/35' },
  company_reported_information: { code: 'CRI', style: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/40' },
  founder_reported_information: { code: 'FRI', style: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/35' },
  secondary_estimate: { code: 'SEC', style: 'bg-[#D93A0F]/15 text-[#D93A0F] border-[#D93A0F]/40' },
  analytical_inference: { code: 'INF', style: 'bg-[#D93A0F]/15 text-[#D93A0F] border-[#D93A0F]/35' },
  user_provided_assumption: { code: 'UPA', style: 'bg-[#626A66]/20 text-[#14171A] border-[#626A66]/40' },
  hypothetical_scenario: { code: 'HYP', style: 'bg-[#626A66]/20 text-[#3F4542] border-[#626A66]/40' },
  unknown_information: { code: 'UNK', style: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/40' },
};

const RESEARCH_MODES: Array<{ id: ResearchModeV4; label: string; summary: string }> = [
  { id: 'quick_scan', label: 'Quick Scan', summary: '1 iter · 4 queries · 500 MC' },
  { id: 'deep_research', label: 'Deep Research', summary: '3 iters · 10 queries · counter-evidence · 2k MC' },
  { id: 'ic_grade', label: 'IC Grade', summary: '5 iters · 18 queries · triangulation · 5k MC' },
];

export function LiveResearchWorkspaceView() {
  const [industry, setIndustry] = useState('Indian Pet Nutrition');
  const [subSector, setSubSector] = useState('Clean-label dog & cat nutrition and functional supplements');
  const [geography, setGeography] = useState('India');
  const [researchMode, setResearchMode] = useState<ResearchModeV4>('deep_research');
  const [enableLiveNetwork, setEnableLiveNetwork] = useState(true);
  const [targetUrlsText, setTargetUrlsText] = useState('');
  const [primaryNotes, setPrimaryNotes] = useState('');

  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [plan, setPlan] = useState<DynamicResearchPlanV4 | null>(null);
  const [execution, setExecution] = useState<ResearchExecutionResultV4 | null>(null);
  const [compiledModel, setCompiledModel] = useState<CompiledFinancialModelBundleV4 | null>(null);

  const [runs, setRuns] = useState<AgentRunRecord[]>([]);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [graphNodes, setGraphNodes] = useState<EvidenceGraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<EvidenceGraphEdge[]>([]);
  const [proposals, setProposals] = useState<RevisionProposal[]>([]);
  const [refreshingState, setRefreshingState] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshBackendState = useCallback(async () => {
    setRefreshingState(true);
    try {
      const [runsRes, graphRes] = await Promise.all([
        fetch('/api/control-plane/runs', { cache: 'no-store' }),
        fetch('/api/evidence-graph', { cache: 'no-store' }),
      ]);
      if (runsRes.ok) {
        const rd = await runsRes.json();
        setRuns(Array.isArray(rd.runs) ? (rd.runs as AgentRunRecord[]) : []);
      }
      if (graphRes.ok) {
        const gd = await graphRes.json();
        setGraphNodes(Array.isArray(gd.nodes) ? (gd.nodes as EvidenceGraphNode[]) : []);
        setGraphEdges(Array.isArray(gd.edges) ? (gd.edges as EvidenceGraphEdge[]) : []);
        setProposals(Array.isArray(gd.proposals) ? (gd.proposals as RevisionProposal[]) : []);
      }
    } catch {
      setErrorMsg('Network error loading research control plane and evidence graph.');
    } finally {
      setRefreshingState(false);
    }
  }, []);

  useEffect(() => {
    void refreshBackendState();
  }, [refreshBackendState]);

  async function handlePlanOrExecute(execute: boolean) {
    if (!industry.trim()) {
      setErrorMsg('Enter an industry name to build a dynamic research plan.');
      return;
    }
    setErrorMsg(null);
    if (execute) setExecuting(true);
    else setPlanning(true);
    try {
      const targetUrls = targetUrlsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/research/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          industry: industry.trim(),
          subSector: subSector.trim() || undefined,
          geography: geography.trim() || 'India',
          researchMode,
          execute,
          enableLiveNetwork,
          targetUrls: targetUrls.length > 0 ? targetUrls : undefined,
          primaryContextNotes: primaryNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Research plan/execution failed.');
      }
      setPlan(data.plan as DynamicResearchPlanV4);
      if (data.execution) setExecution(data.execution as ResearchExecutionResultV4);
      if (data.compiledModel) setCompiledModel(data.compiledModel as CompiledFinancialModelBundleV4);
      await refreshBackendState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Research request failed.');
    } finally {
      setPlanning(false);
      setExecuting(false);
    }
  }

  async function handleReviewProposal(proposalId: string, decision: 'accepted' | 'rejected') {
    setReviewingId(proposalId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/evidence-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review_proposal',
          proposalId,
          decision,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || 'Could not update revision proposal.');
        return;
      }
      await refreshBackendState();
    } catch {
      setErrorMsg('Network error updating revision proposal.');
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Real Research Launcher */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#17694A]">
              Research Engine 2.0 · Bounded Control Plane &amp; Evidence Graph
            </span>
            <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
              Live Research Workspace
            </h1>
            <p className="text-xs text-[#3F4542] mt-1 max-w-3xl">
              Inspect industry-native dynamic plans, 23-category source routing, real backend workflow steps, retrieved sources, compiled model gaps, and persisted 9-tier evidence nodes. Zero synthetic progress bars or decorative graphs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshBackendState()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#14171A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingState ? 'animate-spin' : ''}`} />
            Refresh Live Runs &amp; Graph
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="block font-mono text-[10px] uppercase text-[#626A66]">Target Industry *</span>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g., Indian Pet Nutrition, Lab-Grown Jewellery, B2B Vertical SaaS"
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
            />
          </label>
          <label className="space-y-1">
            <span className="block font-mono text-[10px] uppercase text-[#626A66]">Sub-Sector / Wedge</span>
            <input
              type="text"
              value={subSector}
              onChange={(e) => setSubSector(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
            />
          </label>
          <label className="space-y-1">
            <span className="block font-mono text-[10px] uppercase text-[#626A66]">Geography</span>
            <input
              type="text"
              value={geography}
              onChange={(e) => setGeography(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
            />
          </label>
        </div>

        {/* 3 Real Research Modes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {RESEARCH_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setResearchMode(m.id)}
              className={`p-3 rounded-xl border text-left transition ${
                researchMode === m.id
                  ? 'bg-[#D7E1DC] border-[#D93A0F] text-[#14171A]'
                  : 'bg-[#F6F4EE] border-[#D7E1DC] text-[#3F4542] hover:border-[#A5B9AF]'
              }`}
            >
              <div className="text-xs font-semibold text-[#14171A]">{m.label}</div>
              <div className="font-mono text-[10px] text-[#8A5A12] mt-0.5">{m.summary}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <textarea
            rows={2}
            value={targetUrlsText}
            onChange={(e) => setTargetUrlsText(e.target.value)}
            placeholder="Optional permitted public URLs to harvest (one per line, SSRF-guarded)..."
            className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
          />
          <textarea
            rows={2}
            value={primaryNotes}
            onChange={(e) => setPrimaryNotes(e.target.value)}
            placeholder="Optional primary fieldwork notes or observed benchmark figures..."
            className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[#3F4542] cursor-pointer">
            <input
              type="checkbox"
              checked={enableLiveNetwork}
              onChange={(e) => setEnableLiveNetwork(e.target.checked)}
              className="accent-[#17694A]"
            />
            Enable live public network adapters (OpenAlex, CrossRef, SEC EDGAR, RSS, SSRF-guarded URLs)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={planning || executing}
              onClick={() => void handlePlanOrExecute(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] disabled:opacity-60"
            >
              {planning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5 text-[#8A5A12]" />}
              Build Dynamic Plan Only
            </button>
            <button
              type="button"
              disabled={planning || executing}
              onClick={() => void handlePlanOrExecute(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
            >
              {executing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Execute Bounded Research Loop
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#B3122A]/15 border border-[#B3122A]/40 text-xs text-[#14171A]">
            {errorMsg}
          </div>
        )}
      </section>

      {/* DYNAMIC RESEARCH PLAN PANEL */}
      {plan && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BECEC6] pb-3">
            <div>
              <span className="font-mono text-[10px] uppercase text-[#8A5A12]">
                Dynamic Research Plan · {plan.planId}
              </span>
              <h2 className="font-display text-lg font-bold text-[#14171A]">
                {plan.industry} ({plan.geography}) — Vertical: {plan.vertical.replace(/_/g, ' ')}
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              <span className="px-2 py-0.5 rounded bg-[#17694A]/15 text-[#17694A]">
                hardcodedFactualDefaults: {plan.hardcodedFactualDefaultsCount}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#DFE6E2] border border-[#B3C6BC] text-[#8A5A12]">
                Max Iters: {plan.modeBudget.maxIterations} · Max Queries: {plan.modeBudget.maxQueries}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#DFE6E2] border border-[#B3C6BC] text-[#3F4542]">
                Tech Vertical: {plan.sourcePlan.isTechVertical ? 'Yes' : 'No (GitHub/HN Excluded)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#17694A]">
                Primary Source Categories ({plan.sourcePlan.primaryCategories.length})
              </div>
              <div className="flex flex-wrap gap-1">
                {plan.sourcePlan.primaryCategories.map((c) => (
                  <span key={c} className="px-2 py-0.5 rounded bg-[#17694A]/10 border border-[#17694A]/30 font-mono text-[10px] text-[#17694A]">
                    {c.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
              <div className="font-mono text-[10px] uppercase text-[#B3122A] pt-1">
                Explicitly Excluded Categories ({plan.sourcePlan.excludedCategories.length})
              </div>
              {plan.sourcePlan.excludedCategories.map((ex) => (
                <div key={ex.category} className="text-[11px] text-[#3F4542]">
                  <span className="font-mono text-[#B3122A]">{ex.category}:</span> {ex.reason}
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                Regulatory &amp; Operating Metrics
              </div>
              <div className="font-semibold text-[#14171A]">{plan.regulatoryMap.title}</div>
              <div className="text-[11px] text-[#3F4542]">
                Bodies: {plan.regulatoryMap.governingBodies.join(', ')}
              </div>
              <div className="space-y-1 pt-1">
                {plan.operatingMetrics.slice(0, 4).map((m) => (
                  <div key={m.key} className="text-[11px] text-[#353A38]">
                    <strong className="text-[#14171A]">{m.label}</strong> ({m.unit}):{' '}
                    <code className="font-mono text-[10px] text-[#8A5A12]">{m.formula}</code>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#D93A0F]">
                Initial Falsifiable Hypotheses ({plan.initialHypotheses.length})
              </div>
              {plan.initialHypotheses.map((h) => (
                <div key={h.id} className="border-b border-[#D7E1DC] pb-1.5 last:border-0 text-[11px] space-y-0.5">
                  <div className="text-[#14171A] font-medium">{h.statement}</div>
                  <div className="text-[#B3122A]">Falsified if: {h.falsificationCondition}</div>
                </div>
              ))}
            </div>
          </div>

          {plan.sourcePlan.unconnectedLicensedProviders.length > 0 && (
            <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#8A5A12]/35 text-xs space-y-1">
              <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                Unconnected Licensed Providers Honestly Disclosed ({plan.sourcePlan.unconnectedLicensedProviders.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {plan.sourcePlan.unconnectedLicensedProviders.map((u) => (
                  <span key={u.providerKey} className="px-2 py-1 rounded bg-[#DFE6E2] border border-[#B3C6BC] font-mono text-[10px] text-[#3F4542]">
                    {u.providerKey} (missing: {u.missingEnvVars.join(', ')})
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* REAL EXECUTION TRACE, RETRIEVED SOURCES, ADAPTER LOGS & GAPS */}
      {execution && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BECEC6] pb-3">
            <div>
              <span className="font-mono text-[10px] uppercase text-[#17694A]">
                Actual Bounded Loop Execution Result
              </span>
              <h2 className="font-display text-lg font-bold text-[#14171A]">
                Stop Reason: {execution.stopReason.replace(/_/g, ' ')} ({execution.iterationsRun} iteration{execution.iterationsRun === 1 ? '' : 's'})
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-[#17694A]">
                Independent Sources: {execution.independentSourceCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-[#8A5A12]">
                Syndicated Dupes Collapsed: {execution.deduplication.collapsedDuplicateCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-[#D93A0F]">
                Remaining Gaps: {execution.evidenceGaps.length}
              </span>
            </div>
          </div>

          {/* Adapter Logs */}
          <div className="overflow-x-auto border border-[#BECEC6] rounded-xl">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#E3EAE6] text-[#626A66] text-[10px] uppercase">
                <tr>
                  <th className="px-3 py-2">Adapter</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Items</th>
                  <th className="px-3 py-2">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BECEC6]">
                {execution.adapterLogs.map((log, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 text-[#14171A]">{log.adapter}</td>
                    <td className="px-3 py-2 text-[#3F4542]">{log.category}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] uppercase ${
                          log.status === 'ok'
                            ? 'bg-[#17694A]/15 text-[#17694A]'
                            : log.status === 'unconnected' || log.status === 'skipped_irrelevant_vertical'
                              ? 'bg-[#8A5A12]/15 text-[#8A5A12]'
                              : 'bg-[#B3122A]/15 text-[#B3122A]'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#14171A]">{log.itemsCount}</td>
                    <td className="px-3 py-2 font-sans text-[#3F4542]">{log.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Retrieved Canonical Sources */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#17694A]">
                Retrieved Canonical Sources ({execution.deduplication.canonicalItems.length})
              </div>
              {execution.deduplication.canonicalItems.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs text-[#626A66]">
                  0 external sources retrieved in this run (enable live network or configure Tavily/Exa in Providers Center).
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {execution.deduplication.canonicalItems.map((src) => {
                    const badge = EPISTEMIC_BADGE_MAP[src.epistemicClass] ?? EPISTEMIC_BADGE_MAP.unknown_information;
                    return (
                      <div key={src.id} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#14171A] truncate">{src.title}</span>
                          <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${badge.style}`}>
                            {badge.code}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-[#626A66]">
                          {src.publisher} · {src.adapterKey} · {src.publishedDate || 'date n/a'}
                        </div>
                        <p className="text-[11px] text-[#3F4542] line-clamp-2">{src.excerpt}</p>
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-[#17694A] hover:underline"
                          >
                            Source URL <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Evidence Gaps, Remaining Questions & Compiled Model Readiness */}
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1.5 text-xs">
                <div className="font-mono text-[10px] uppercase text-[#D93A0F] flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Evidence Gaps &amp; Unanswered Questions ({execution.unansweredQuestions.length})
                </div>
                {execution.evidenceGaps.slice(0, 5).map((g, i) => (
                  <div key={i} className="text-[11px] text-[#3F4542]">• {g}</div>
                ))}
                {execution.unansweredQuestions.slice(0, 4).map((q) => (
                  <div key={q.id} className="text-[11px] text-[#8A5A12]">
                    [{q.priority.toUpperCase()}] {q.question}
                  </div>
                ))}
              </div>

              {compiledModel && (
                <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-1.5 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#17694A]">
                    Evidence-to-Model Compiler (Zero Hardcoded Defaults)
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-center text-[11px]">
                    <div className="p-2 rounded bg-[#EAEFEC]">
                      <div className="text-[9px] text-[#626A66]">Researched</div>
                      <div className="font-bold text-[#17694A]">{compiledModel.researchedVariablesCount}</div>
                    </div>
                    <div className="p-2 rounded bg-[#EAEFEC]">
                      <div className="text-[9px] text-[#626A66]">User Input</div>
                      <div className="font-bold text-[#8A5A12]">{compiledModel.userProvidedVariablesCount}</div>
                    </div>
                    <div className="p-2 rounded bg-[#EAEFEC]">
                      <div className="text-[9px] text-[#626A66]">Explicit Unknown</div>
                      <div className="font-bold text-[#B3122A]">{compiledModel.unknownVariablesCount}</div>
                    </div>
                  </div>
                  {compiledModel.unknownVariables.length > 0 && (
                    <div className="text-[11px] text-[#626A66]">
                      Remaining unknown variables: <code className="font-mono text-[#D93A0F]">{compiledModel.unknownVariables.slice(0, 6).join(', ')}</code>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* REAL BACKEND CONTROL-PLANE WORKFLOW RUNS (/api/control-plane/runs) */}
      <section className="espresso-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#D93A0F]" />
            Real Backend Workflow Runs ({runs.length})
          </h2>
          <span className="font-mono text-[10px] text-[#626A66]">GET /api/control-plane/runs</span>
        </div>

        {runs.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F6F4EE] border border-dashed border-[#B3C6BC] text-xs text-[#626A66]">
            No backend workflow runs executed in this workspace yet. Generate an autonomous thesis or execute a research loop above.
          </div>
        ) : (
          <div className="space-y-2">
            {runs.slice(0, 12).map((run) => {
              const expanded = expandedRunId === run.id;
              return (
                <div key={run.id} className="rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedRunId(expanded ? null : run.id)}
                    className="w-full p-3.5 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-[#EAEFEC] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                            run.state === 'completed'
                              ? 'bg-[#17694A]/15 text-[#17694A]'
                              : run.state === 'running' || run.state === 'queued'
                                ? 'bg-[#8A5A12]/15 text-[#8A5A12]'
                                : 'bg-[#B3122A]/15 text-[#B3122A]'
                          }`}
                        >
                          {run.state}
                        </span>
                        <span className="font-semibold text-xs text-[#14171A] truncate">{run.objective || run.workflowType}</span>
                      </div>
                      <div className="font-mono text-[10px] text-[#626A66] mt-0.5">
                        {run.id} · {run.loopType} · {run.steps.length} steps · {run.resourceUsage.elapsedMs}ms · telemetry: {run.resourceUsage.telemetrySource}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-[#8A5A12]">
                      {expanded ? 'Hide Steps ▲' : 'Inspect Steps ▼'}
                    </span>
                  </button>

                  {expanded && (
                    <div className="border-t border-[#D7E1DC] p-3 space-y-1.5 bg-[#E4EAE7]">
                      {run.steps.map((st) => (
                        <div
                          key={st.stepId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#EAEFEC] border border-[#D7E1DC] text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#14171A] flex items-center gap-1.5">
                              {st.status === 'completed' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#17694A] shrink-0" />
                              ) : st.status === 'failed' || st.status === 'blocked' ? (
                                <ShieldAlert className="h-3.5 w-3.5 text-[#B3122A] shrink-0" />
                              ) : (
                                <Activity className="h-3.5 w-3.5 text-[#8A5A12] shrink-0" />
                              )}
                              <span>{st.name}</span>
                              <span className="font-mono text-[10px] text-[#626A66]">({st.handlerKey})</span>
                            </div>
                            {st.summary && <div className="text-[11px] text-[#3F4542] mt-0.5">{st.summary}</div>}
                            {st.error && <div className="text-[11px] text-[#B3122A] mt-0.5">{st.error}</div>}
                          </div>
                          <span className="font-mono text-[10px] text-[#626A66] shrink-0">
                            {st.status} · {st.durationMs}ms
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PERSISTED EVIDENCE GRAPH & PENDING REVISION PROPOSALS (/api/evidence-graph) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="espresso-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#17694A]" />
              Evidence &amp; Claim Graph ({graphNodes.length} nodes · {graphEdges.length} edges)
            </h2>
          </div>
          {graphNodes.length === 0 ? (
            <p className="text-xs text-[#626A66]">No evidence graph nodes persisted yet. Execute research or seed from an open thesis.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {graphNodes.slice(0, 20).map((n) => {
                const badge = EPISTEMIC_BADGE_MAP[n.epistemicClass] ?? EPISTEMIC_BADGE_MAP.unknown_information;
                return (
                  <div key={n.id} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#14171A] truncate">{n.label}</span>
                      <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] shrink-0 ${badge.style}`}>
                        {badge.code}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#3F4542] line-clamp-2">{n.content}</div>
                    <div className="font-mono text-[10px] text-[#626A66]">
                      {n.nodeType} · {n.verificationStatus} · v{n.version}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="espresso-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#8A5A12]" />
            Incremental Revision Proposals ({proposals.length})
          </h2>
          {proposals.length === 0 ? (
            <p className="text-xs text-[#626A66]">No incremental revision proposals queued yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {proposals.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#D93A0F]">
                      {p.materiality} materiality · {p.status}
                    </span>
                    <span className="font-mono text-[10px] text-[#626A66]">
                      {p.affectedNodeIds.length} affected node(s)
                    </span>
                  </div>
                  <div className="text-[#14171A]">{p.summary}</div>
                  {p.status === 'pending_review' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={reviewingId === p.id}
                        onClick={() => void handleReviewProposal(p.id, 'accepted')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#17694A] text-[#E4EAE7] font-semibold text-[11px]"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Accept Revision
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === p.id}
                        onClick={() => void handleReviewProposal(p.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] text-[#B3122A] text-[11px]"
                      >
                        <XCircle className="h-3 w-3" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
