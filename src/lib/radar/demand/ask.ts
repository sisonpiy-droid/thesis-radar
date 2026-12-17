// Grounded Q&A over the verified Demand Gaps evidence. No model memory is used as a source:
// retrieval picks verified items, the model may only rephrase them, and the answer is rejected
// unless it cites items that were actually retrieved. With no relevant evidence it abstains.
import type { SectorBrief } from '../sectorBrief';
import type { SupplyMap } from './supply';

export interface EvidenceRef {
  n: number; kind: 'evidence' | 'company' | 'signal'; vertical: string; pocket: string; stance?: string;
  summary: string; quote: string; url: string; host: string; run: string; date: string;
}

const STOP = new Set('a an the and or of to in on for is are was were be been it its this that with as at by from how what which who why do does can i we you my our there their about into than then not no any some more most'.split(' '));
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w);
const tok = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);

export function buildCorpus(runs: Array<{ vertical: string; run: string; brief: SectorBrief; supply?: SupplyMap }>): EvidenceRef[] {
  const out: Omit<EvidenceRef, 'n'>[] = [];
  for (const { vertical, run, brief, supply } of runs) {
    const src = new Map(brief.sources.map((s) => [s.id, s]));
    const date = brief.generatedAt.slice(0, 10);
    const add = (kind: EvidenceRef['kind'], pocket: string, summary: string, quote: string, sourceId: string, stance?: string) => {
      const s = src.get(sourceId); if (!s || !quote) return;
      out.push({ kind, vertical, pocket, stance, summary, quote, url: s.url, host: s.host, run, date });
    };
    for (const h of brief.hypotheses) for (const e of h.evidence) add('evidence', h.title, e.summary, e.quote, e.sourceId, e.stance);
    for (const c of brief.companies) if (c.class !== 'excluded') for (const q of c.evidence.slice(0, 1)) add('company', c.category || 'Companies', `${c.name}: ${c.makes}${c.traction ? ` (${c.traction})` : ''}`, q.quote, q.sourceId);
    for (const h of brief.hypotheses) for (const i of supply?.[h.id] ?? []) out.push({ kind: 'company', vertical, pocket: h.title, summary: `Already serving this need: ${i.name}, ${i.makes}`, quote: i.quote, url: i.url, host: i.host, run, date });
    for (const g of brief.consumer.signals) add('signal', g.group || 'Consumer signal', g.summary, g.quote, g.sourceId);
  }
  return out.map((o, i) => ({ ...o, n: i + 1 }));
}

/** BM25-lite over summary + quote + pocket; returns the best items above a relevance floor. */
/** `related` holds synonyms from a model: they help rank evidence that words an idea differently, but only the question's own words decide whether anything is relevant at all. */
export function retrieve(corpus: EvidenceRef[], question: string, vertical: string | null, k = 10, related = ''): EvidenceRef[] {
  const own = tok(question);
  const q = [...own, ...tok(related)];
  if (!q.length) return [];
  const docs = corpus.filter((d) => !vertical || d.vertical === vertical).map((d) => ({ d, t: tok(`${d.pocket} ${d.summary} ${d.quote}`) }));
  const df = new Map<string, number>();
  for (const { t } of docs) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  const N = docs.length || 1;
  const avg = docs.reduce((a, x) => a + x.t.length, 0) / N || 1;
  const terms = [...new Set(q)];
  const ownSet = new Set(own);
  const ownN = ownSet.size;
  const need = ownN < 2 ? 1 : Math.max(2, Math.ceil(ownN * 0.25)); // a lone shared word is not relevance
  const scored = docs.map(({ d, t }) => {
    let s = 0; const tf = new Map<string, number>(); let hit = 0;
    for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1);
    for (const w of new Set(q)) {
      const f = tf.get(w); if (!f) continue;
      if (ownSet.has(w)) hit++;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (t.length / avg))));
    }
    return { d, s: hit >= need ? s : 0 };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const floor = Math.max(0.3, (scored[0]?.s ?? 0) * 0.35);
  return scored.filter((x) => x.s >= floor).slice(0, k).map((x) => x.d);
}

export function buildPrompt(question: string, items: EvidenceRef[], history: string): string {
  return [
    'You help students find real, underserved opportunities in India. Answer ONLY from the numbered evidence below.',
    'Rules: 1) Every sentence must end with the evidence numbers it relies on, like [3] or [2][5]. 2) Do not add facts, numbers or company names that are not in the evidence. 3) If the evidence only partly answers the question, say exactly what it does not show. 4) Plain, friendly language, at most 120 words, no filler.',
    '', 'EVIDENCE:', ...items.map((e, i) => `[${i + 1}] (${e.pocket}${e.stance ? `, ${e.stance}` : ''}) ${e.summary} Quote: "${e.quote.slice(0, 300)}" (${e.host}, ${e.date})`),
    history ? `\nEARLIER IN THIS CHAT:\n${history}` : '', `\nStudent question: ${question}`, 'Answer:',
  ].join('\n');
}

/** Keeps the answer only if every citation points at a retrieved item and at least one exists. */
export function checkCitations(answer: string, count: number): number[] | null {
  const ids = [...answer.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1]));
  if (!ids.length || ids.some((n) => n < 1 || n > count)) return null;
  return [...new Set(ids)];
}
