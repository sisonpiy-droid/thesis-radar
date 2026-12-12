'use client';

// Sauce sector report: any generated thesis laid out in the same nine-section shape as the Sauce x Toys
// benchmark report (verdict, market, policy, cost and margin, consumers and channels, buyer evidence,
// peers, funnel and picks, returns, tests). Every cell is read from the generated thesis; a section with
// nothing behind it says so instead of being filled in.

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, CircleDot, Printer } from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import { card, h2, muted } from './SauceTools';

const PLUM = '#5F1138';
const PINE = '#233E39';
const ORANGE = '#5F1138';
const n0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-IN') : 'n/a');

function Grow({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className="origin-left h-full motion-reduce:!transition-none" style={{ transform: on ? 'scaleX(1)' : 'scaleX(0)', transition: `transform 900ms cubic-bezier(0.22,1,0.36,1) ${delay}ms` }}>
      {children}
    </div>
  );
}

function Bars({ rows, unit = '' }: { rows: Array<{ label: string; value: number; note?: string }>; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={r.label}>
          <div className="flex justify-between gap-3 text-xs"><span className="font-medium text-[#111318]">{r.label}</span><span className="font-mono tabular-nums text-[#3F3F46]">{n0(r.value)}{unit}</span></div>
          <div className="mt-1.5 h-2.5 rounded-full bg-[#ECEAE3] overflow-hidden"><Grow delay={i * 80}><div className="h-full rounded-full" style={{ width: `${(Math.abs(r.value) / max) * 100}%`, background: r.value < 0 ? ORANGE : PLUM }} /></Grow></div>
          {r.note && <div className="mt-1 text-[10.5px] text-[#71717A] line-clamp-2">{r.note}</div>}
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-xs">
        <thead><tr>{head.map((h) => <th key={h} className="py-2 pr-4 text-left font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A] border-b border-[#E6E4DE]">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#EFECE4]">
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`py-2 pr-4 align-top ${j === 0 ? 'font-semibold text-[#111318]' : 'text-[#3F3F46]'}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Unknown({ what }: { what: string }) {
  return <p className="flex items-start gap-2 rounded-lg border border-dashed border-[#D6D3CC] bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#52525B]"><CircleDot className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#B45309]" />{what} not established: the engine found no verified figure and does not guess. Supply market evidence or a scenario assumption to fill this.</p>;
}

function Empty({ what }: { what: string }) {
  return <p className="flex items-start gap-2 rounded-lg border border-dashed border-[#D6D3CC] bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#52525B]"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#B45309]" />No source found for {what} in this thesis. Add primary research or re-run with deeper research.</p>;
}

function Section({ no, title, lede, children }: { no: string; title: string; lede?: string; children: React.ReactNode }) {
  return (
    <section id={`sauce-sec-${no}`} className={`${card} space-y-4 scroll-mt-6`}>
      <div>
        <div className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: ORANGE }}>Section {no}</div>
        <h2 className={`${h2} !text-lg mt-0.5`}>{title}</h2>
        {lede && <p className={`${muted} mt-1 max-w-3xl`}>{lede}</p>}
      </div>
      {children}
    </section>
  );
}

export function SauceSectorReport({ doc, industry, onAskCopilot }: { doc: ThesisDocument | null; industry: string; onAskCopilot?: () => void }) {
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => animateStaggerEntrance(root.current, ':scope > *', { y: 14, stagger: 0.06 }), [doc?.id]);

  if (!doc) {
    return <section className={card}><h2 className={h2}>{industry}: Sauce sector report</h2><p className={`${muted} mt-2`}>Generate the thesis first. The report fills the same nine sections as the Sauce x Toys report from that research.</p></section>;
  }

  const sc = doc.marketSizing.scenarios;
  const ue = doc.unitEconomics;
  const vr = doc.ventureReturns;
  const top = [...doc.companies].sort((a, b) => b.centreScore - a.centreScore).slice(0, 5);

  const researched = (doc.v4CompiledModel?.inputs ?? []).filter((x) => x.assumptionStatus === 'researched' && x.numericValue !== null);
  type Status = 'filled' | 'partial' | 'empty';
  const st = (has: boolean, real: boolean): Status => (!has ? 'empty' : real ? 'filled' : 'partial');
  const marketReal = sc.some((x) => x.tamHorizonRetail > 0);
  const costReal = ue.contributionMarginPct > 0 || ue.ltvToPaidCac > 0;
  const chanReal = doc.distribution.channelWaterfalls.some((c) => c.contributionBeforeMarketingPct !== 0);
  const buyerReal = doc.consumerEvidence.evidenceSourcesTable.some((e) => e.tag !== 'U' && !/Nothing collected/i.test(e.whatItTellsUs));
  const coverage: Array<[string, string, Status]> = [
    ['I', 'Market size and scenarios', st(sc.length > 0, marketReal)],
    ['II', 'Policy, regulation and shifts', st(doc.centralThesis.whatIsChanging.length > 0 || !!doc.defensibility.regulatoryAnalysis, !!doc.defensibility.regulatoryAnalysis)],
    ['III', 'Cost and margin structure', st(ue.waterfall.length > 0, costReal)],
    ['IV', 'Consumers and channels', st(doc.distribution.channelWaterfalls.length > 0 || doc.retentionAnalysis.repeatMechanismsTable.length > 0, chanReal)],
    ['V', 'Buyer and trade evidence', st(doc.consumerEvidence.evidenceSourcesTable.length > 0, buyerReal)],
    ['VI', 'Peers and benchmarks', st(doc.exitComparables.length > 0 || doc.defensibility.moatMatrix.length > 0, doc.exitComparables.length > 0)],
    ['VII', 'Funnel and picks', st(doc.screeningFunnel.stages.length > 0 && top.length > 0, top.some((c) => c.centreScore > 0))],
    ['VIII', 'Returns and exit', st(vr.entryPriceSensitivity.length > 0, vr.expectedMoic > 0)],
    ['IX', 'Tests, Q&A and sources', st(doc.primaryResearchPlan.fourWeekToolkit.length > 0 || doc.redTeamReview.questions.length > 0, doc.redTeamReview.questions.length > 0)],
  ];
  const filled = coverage.filter((c) => c[2] === 'filled').length;
  const partial = coverage.filter((c) => c[2] === 'partial').length;

  return (
    <div ref={root} className="space-y-6">
      {/* Verdict — Matches the 22-Page Sauce VC Investment Thesis Cover Aesthetic */}
      <section className="rounded-2xl text-white p-6 sm:p-8 border border-[#32544D]" style={{ background: `linear-gradient(135deg, ${PINE}, #162925)` }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#E0A526] font-semibold">Sauce.vc · 9-Section Sector Investment Thesis · {doc.preparedDate}</div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {onAskCopilot && (
              <button
                type="button"
                onClick={onAskCopilot}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E0A526] hover:bg-[#cf9620] text-[#14171A] px-3 py-1.5 text-xs font-semibold transition"
              >
                Ask Research Copilot
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-[#5F1138] hover:bg-[#4A0D2C] border border-white/15 px-3.5 py-1.5 text-xs font-semibold transition"><Printer className="h-3.5 w-3.5" /> Export / Print PDF Report</button>
          </div>
        </div>
        <h2 className="mt-3 font-display text-2xl sm:text-3xl font-semibold leading-tight max-w-4xl">{doc.title}</h2>
        <p className="mt-2 text-sm text-white/80 max-w-3xl">{doc.executiveSummary.revisedAnswer}</p>
        <div className="mt-3 inline-flex rounded-full bg-white/10 border border-white/20 px-3 py-1 font-mono text-[11px]">Conviction: {doc.executiveSummary.convictionLevel}</div>
        <dl className="mt-6 grid grid-cols-2 lg:grid-cols-3 gap-3">
          {doc.executiveSummary.headlineMetricSummary.slice(0, 6).map((m) => (
            <div key={m.label} className="rounded-xl bg-white/[0.08] border border-white/10 px-4 py-3">
              <dt className={`font-display font-semibold break-words ${m.value.length > 22 ? 'text-base' : 'text-2xl'}`}>{m.value}</dt>
              <dd className="mt-1 text-[11px] text-white/65">{m.label} · {m.tag}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Coverage */}
      <section className={card}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 className={h2}>Report coverage</h2><p className={`${muted} mt-1`}>Which of the nine benchmark sections this thesis can fill from verified evidence. Partial means the structure exists but the figures are not established yet.</p></div>
          <span className="font-mono text-sm font-semibold" style={{ color: PLUM }}>{filled} filled · {partial} partial · {coverage.length - filled - partial} empty</span>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {coverage.map(([no, label, ok]) => (
            <a
              key={no}
              href={`#sauce-sec-${no}`}
              className="flex items-center gap-2.5 rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] hover:border-[#233E39] hover:bg-[#F2EFE8] px-3 py-2 text-xs transition"
            >
              {ok === 'filled' ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#157363]" /> : ok === 'partial' ? <CircleDot className="h-4 w-4 shrink-0 text-[#B45309]" /> : <CircleDashed className="h-4 w-4 shrink-0 text-[#B4AEA3]" />}
              <span className="font-mono font-semibold text-[#5F1138]">{no}</span><span className="font-medium text-[#111318]">{label}</span>
            </a>
          ))}
        </div>
      </section>

      <Section no="I" title="Market size and scenarios" lede={marketReal ? doc.marketSizing.denominatorAuditWarning : undefined}>
        {researched.length > 0 && (
          <div className="mb-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A] mb-2">Figures found in sources</p>
            <Table head={['Figure', 'Value', 'Source', 'Tag']} rows={researched.map((r) => [r.label, `${r.numericValue?.toLocaleString('en-IN')} ${r.unit}`, r.source, r.epistemicClass === 'unknown_information' ? 'U' : 'S'])} />
          </div>
        )}
        {!marketReal ? (researched.length ? <p className="text-xs text-[#52525B]">Not enough verified inputs to compute scenarios; the sourced figures above are the evidence found so far.</p> : <Unknown what="Market size" />) : sc.length ? (
          <div className="grid gap-4 2xl:grid-cols-3">
            {sc.map((s) => (
              <div key={s.label} className="rounded-xl border border-[#E6E4DE] p-4">
                <div className="flex items-baseline justify-between"><span className="font-display font-semibold" style={{ color: PLUM }}>{s.label}</span><span className="font-mono text-[11px] text-[#71717A]">{s.cagrPct}% CAGR</span></div>
                <div className="mt-3"><Bars rows={[{ label: 'Total market', value: s.tamHorizonRetail }, { label: 'Reachable (SAM)', value: s.samHorizonRetail }, { label: 'Brand-net share (SOM)', value: s.somBrandNetRevenue }]} /></div>
              </div>
            ))}
          </div>
        ) : <Empty what="market scenarios" />}
        {marketReal && doc.marketSizing.demographicTiers.length > 0 && <Table head={['Tier', 'Share', 'Population (M)', 'Spend / unit', 'Total']} rows={doc.marketSizing.demographicTiers.map((t) => [t.tier, `${t.sharePct}%`, String(t.populationM), n0(t.spendPerUnit), n0(t.totalSpend)])} />}
      </Section>

      <Section no="II" title="Policy, regulation and what is changing">
        {doc.centralThesis.whatIsChanging.length ? <Table head={['Shift', 'Evidence', 'Tag']} rows={doc.centralThesis.whatIsChanging.map((w) => [w.shift, w.evidence, w.tag])} /> : <Empty what="structural shifts" />}
        {doc.defensibility.regulatoryAnalysis && <div><div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">{doc.defensibility.regulatoryTitle}</div><p className="mt-1 text-sm text-[#111318] max-w-4xl">{doc.defensibility.regulatoryAnalysis}</p></div>}
      </Section>

      <Section no="III" title="Cost and margin structure" lede={costReal ? `Per ${ue.input.unitName}: contribution ${ue.contributionMarginPct.toFixed(1)}% before marketing, LTV to paid CAC ${ue.ltvToPaidCac.toFixed(2)}x.` : undefined}>
        {!costReal ? <Unknown what="Unit economics" /> : ue.waterfall.length ? <Bars rows={ue.waterfall.map((w) => ({ label: w.line, value: w.amount, note: w.note }))} unit="" /> : <Empty what="a unit-cost waterfall" />}
      </Section>

      <Section no="IV" title="Consumers and channels">
        {!chanReal ? <Unknown what="Channel economics" /> : doc.distribution.channelWaterfalls.length ? <Bars rows={doc.distribution.channelWaterfalls.map((c) => ({ label: c.channel, value: c.contributionBeforeMarketingPct, note: c.costDetail }))} unit="%" /> : <Empty what="channel economics" />}
        {doc.retentionAnalysis.repeatMechanismsTable.length > 0 && <Table head={['Repeat mechanism', 'Findings', 'Verdict']} rows={doc.retentionAnalysis.repeatMechanismsTable.map((r) => [r.mechanism, r.findings, r.verdict])} />}
      </Section>

      <Section no="V" title="Buyer and trade evidence" lede={doc.consumerEvidence.primaryResearchStatusBanner}>
        {doc.consumerEvidence.evidenceSourcesTable.length ? <Table head={['Source', 'What it tells us', 'Tag']} rows={doc.consumerEvidence.evidenceSourcesTable.map((e) => [e.source, e.whatItTellsUs, e.tag])} /> : <Empty what="buyer evidence" />}
        {doc.consumerEvidence.unvalidatableWithoutPrimary.length > 0 && <ul className="list-disc pl-5 space-y-1 text-xs text-[#52525B]">{doc.consumerEvidence.unvalidatableWithoutPrimary.map((u) => <li key={u}>Needs primary research: {u}</li>)}</ul>}
      </Section>

      <Section no="VI" title="Peers, moats and exit comparables">
        {doc.exitComparables.length ? <Table head={['Transaction', 'Figure', 'Adjustment', 'Tag']} rows={doc.exitComparables.map((e) => [e.transaction, e.figure, e.adjustment, e.tag])} /> : <Empty what="exit comparables" />}
        {doc.defensibility.moatMatrix.length > 0 && <Table head={['Source of advantage', 'Copy time and cost', 'Defensibility']} rows={doc.defensibility.moatMatrix.map((m) => [m.sourceOfAdvantage, m.copyTimeAndCost, m.defensibility])} />}
      </Section>

      <Section no="VII" title="Screening funnel and top picks" lede={doc.screeningFunnel.funnelSummary}>
        {doc.screeningFunnel.stages.length ? <Bars rows={doc.screeningFunnel.stages.map((s) => ({ label: s.stage, value: s.count, note: s.rule }))} /> : <Empty what="the screening funnel" />}
        {top.length > 0 && <Table head={['Company', 'Stage', 'Centre score', 'Evidence known', 'Status']} rows={top.map((c) => [c.companyName, c.stage, `${Math.round(c.centreScore)}/100`, `${Math.round(c.knownWeightPct)}%`, c.funnelStatus.replace(/_/g, ' ')])} />}
        {doc.rankingAnalysis.safeBucket.length > 0 && <Table head={['Cut', 'Cut at', 'Bring back if']} rows={doc.rankingAnalysis.safeBucket.map((b) => [b.companyName, b.cutAt, b.bringBackTrigger])} />}
      </Section>

      <Section no="VIII" title="Returns and entry price" lede={`Expected MOIC ${vr.expectedMoic.toFixed(2)}x on a ${vr.input.checkSize} cheque at ${vr.input.entryPostMoney} post-money.`}>
        {vr.entryPriceSensitivity.length ? <Table head={['Entry post-money', 'Ownership', 'Expected proceeds', 'Expected MOIC']} rows={vr.entryPriceSensitivity.map((e) => [n0(e.entryPostMoney), `${e.initialOwnershipPct.toFixed(2)}%`, n0(e.expectedProceeds), `${e.expectedMoic.toFixed(2)}x`])} /> : <Empty what="entry-price sensitivity" />}
      </Section>

      <Section no="IX" title="What would prove it wrong, the 4-week plan and IC questions">
        {doc.centralThesis.falsificationConditions.length > 0 && <ul className="list-disc pl-5 space-y-1 text-sm text-[#111318]">{doc.centralThesis.falsificationConditions.map((f) => <li key={f}>{f}</li>)}</ul>}
        {doc.primaryResearchPlan.fourWeekToolkit.length ? <Table head={['Week', 'Workstream', 'Deliverable', 'Exit gate']} rows={doc.primaryResearchPlan.fourWeekToolkit.map((w) => [w.week, w.workstream, w.deliverable, w.exitGate])} /> : <Empty what="a diligence plan" />}
        {doc.redTeamReview.questions.length > 0 && <Table head={['Area', 'Question', 'Response', 'Uncertainty']} rows={doc.redTeamReview.questions.slice(0, 6).map((q) => [q.area, q.question, q.response, q.uncertainty])} />}
        <p className={muted}>{doc.provenanceDisclaimer}</p>
      </Section>
    </div>
  );
}
