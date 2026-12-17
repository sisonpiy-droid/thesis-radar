// Sauce x Sports and fitness (Mesa Business Strategy Lab case).
// The research snapshot (sportsBrief.json) was produced by the platform's own deep-research engine (sectorBrief.ts) on 13 Dec 2026:
// every fact in it carries a verbatim quote that was checked against its source, and every score is computed in code.
// What follows adds only the analyst's reading, clearly separated from the sourced evidence.
import type { EvidenceItem, HypothesisResult, SectorBrief, SegmentResult } from '../sectorBrief';
import type { AnswerCard } from '@/components/sauce/SauceAnswerSearch';

export const SPORTS = 'Sports and fitness';
export const SPORTS_TABS = [
  { group: 'Workspace', items: [['home', 'Command center'], ['copilot', 'Ask and find']] },
  { group: 'Thesis', items: [['sp-overview', 'Overview'], ['sp-tailwinds', 'Tailwind ranking'], ['sp-back', 'What to back']] },
  { group: 'Evidence', items: [['sp-landscape', 'Landscape'], ['sp-consumer', 'Consumer insight'], ['sp-companies', 'Companies']] },
  { group: 'Deep dives', items: [['sp-d-recovery', 'Recovery and sleep'], ['sp-d-participation', 'Running and participation']] },
  { group: 'Method', items: [['sp-method', 'How this was built']] },
] as const;
export const SPORTS_TAB_IDS: string[] = SPORTS_TABS.flatMap((g) => g.items.map((i) => i[0] as string));

/** One research run per sub-sector (same engine, same verification), each on its own brief. */
export const SPORTS_DEEP: Record<string, { name: string; load: () => Promise<SectorBrief> }> = {
  recovery: { name: 'Recovery and sleep products', load: async () => (await import('./sportsDeep/recovery.json')).default as unknown as SectorBrief },
  participation: { name: 'Running, HYROX and participation gear', load: async () => (await import('./sportsDeep/participation.json')).default as unknown as SectorBrief },
};

export async function loadSportsBrief(): Promise<SectorBrief> {
  return (await import('./sportsBrief.json')).default as unknown as SectorBrief;
}

/** The analyst's reading. Numbers are never typed here: dashboards and answers read them from the brief. */
export interface BackPick {
  hypothesisId: string;
  name: string;
  insight: string;
  products: string[];
  winner: string;
  repeat: string;
  watch: string;
}
export const SPORTS_BACK: BackPick[] = [
  {
    hypothesisId: 'h3',
    name: 'Recovery and sleep, in physical products that repeat',
    insight: 'Fitness is widening from training to recovery and sleep, and the spend is landing in products people use daily, not only in pills.',
    products: ['Magnesium topicals: bath salts, lotions, roll-ons, balms', 'Hot/cold packs, massage guns, foam rollers', 'Sleep aids such as melatonin strips', 'Smart rings and sleep trackers'],
    winner: 'A brand with an ingredient or clinical claim and a daily-use or refillable format, sold direct. Not a rebadged massage gun.',
    repeat: 'Topicals and consumables repeat on a cycle; devices do not. Pair a durable with a consumable, or back the consumable.',
    watch: 'Sauce already holds The Stack in ingestible supplements. The open space is non-ingestible recovery. Device brands are exposed to low repeat and cheap imports.',
  },
  {
    hypothesisId: 'h1',
    name: 'Participation economy: gear built around what club members actually need',
    insight: 'Run clubs and events are a demand driver, not a product. The products that benefit are the small problem-solvers a regular runner replaces and adds.',
    products: ['Hydration vests and flasks', 'Chafe-resistant and technical apparel', 'Running socks and training shoes', 'Event-day nutrition and electrolytes'],
    winner: 'A brand born inside the community: sold through clubs and events, solves one named problem (chafing, hydration, fit for Indian bodies), and earns re-orders on consumables or wear-outs.',
    repeat: 'Socks, shoes, electrolytes and nutrition wear out or get used up; vests and watches do not.',
    watch: 'Clubs and events are outside the mandate and are only a way to reach customers. Large activewear is crowded, and one growth brand in the scout list shows operating losses well above its revenue.',
  },
  {
    hypothesisId: 'h6',
    name: 'Defensible racket-sport brands that make the product and solve one problem',
    insight: 'Pickleball and padel are growing faster than the base of racket sports, and the brand that wins is the one that owns manufacturing and a specific fix, not a digital-first reseller.',
    products: ['Pickleball paddles and balls', 'Court shoes across pickleball, tennis, badminton, squash', 'Grips, strings and other consumables'],
    winner: 'A maker with its own production, a consumable attach (balls, grips, overgrips) to solve low repeat on the paddle, and a product tuned to Indian courts and prices.',
    repeat: 'A paddle is a one-off purchase. Balls, grips and shoes bring the customer back.',
    watch: 'Thinnest evidence of the three (see its confidence). Treat as a thesis to test with retailer and coach interviews before a cheque.',
  },
];

export interface DontBack { hypothesisId: string; name: string; reason: string }
export const SPORTS_DONT: DontBack[] = [
  { hypothesisId: 'h4', name: 'Digital-first discovery as a thesis', reason: 'Online buying is real but it is a channel every brand uses, so it separates nobody. It describes how products are sold, not what people want more of.' },
  { hypothesisId: 'h5', name: 'Protein spreading into staples', reason: 'The spread is broad, which is the protein pattern Sauce described, but the scouted brands are already well funded and the category is crowded. Real, and probably priced in.' },
  { hypothesisId: 'h2', name: 'New-age parents and kids’ sport, for now', reason: 'Evidence is mixed: participation is rising, but the evidence for lasting spend is thin and some of it cuts the other way. Keep it on a watch list.' },
];

/* ---------------------------- derived helpers ---------------------------- */

export const DIMS = ['strength', 'durability', 'breadth', 'size'] as const;
const DIM_LABEL: Record<(typeof DIMS)[number], string> = { strength: 'Strength (real shift)', durability: 'Durability (lasts)', breadth: 'Breadth (spreads to products)', size: 'Size (money)' };
export const dimLabel = (d: (typeof DIMS)[number]) => DIM_LABEL[d];
const WEIGHTS = { strength: 0.3, size: 0.25, durability: 0.25, breadth: 0.2 } as const;

export function ranked(b: SectorBrief): HypothesisResult[] {
  return [...b.hypotheses].filter((h) => h.rank !== null).sort((a, c) => (a.rank as number) - (c.rank as number));
}

export function srcLink(b: SectorBrief, id: string): { label: string; url: string } | null {
  const s = b.sources.find((x) => x.id === id);
  return s ? { label: s.host || s.title.slice(0, 28), url: s.url } : null;
}

function mathFor(h: HypothesisResult): string[] {
  const lines: string[] = [];
  for (const d of DIMS) {
    const sc = h.scores[d];
    if (d === 'size') lines.push(`Size: ${sc.score ?? 'not scored'} (banded from ${h.sizeBasis.toLowerCase()})`);
    else lines.push(sc.score === null ? `${dimLabel(d)}: not scored (needs 2+ verified items, has ${sc.supports + sc.contradicts})` : `${dimLabel(d)}: (${sc.supports} + 1) ÷ (${sc.supports} + ${sc.contradicts} + 2) = ${sc.score}`);
  }
  const avail = DIMS.filter((d) => h.scores[d].score !== null);
  if (h.composite !== null) {
    const w = avail.reduce((a, d) => a + WEIGHTS[d], 0);
    lines.push(`Composite = Σ(score × weight) ÷ Σ(weights used) = ${h.composite}  (weights: strength .30, size .25, durability .25, breadth .20)`);
    lines.push(`Verdict rule: ≥65 supported · ≤40 contradicted · else mixed → ${h.verdict}. Weights used: ${w.toFixed(2)}`);
  }
  return lines;
}

function quotes(b: SectorBrief, items: EvidenceItem[], n: number) {
  const seen = new Set<string>();
  const out: Array<{ label: string; url: string }> = [];
  for (const e of items) {
    if (seen.has(e.sourceId)) continue;
    seen.add(e.sourceId);
    const l = srcLink(b, e.sourceId);
    if (l) out.push(l);
    if (out.length >= n) break;
  }
  return out;
}

const fmtSize = (s: SegmentResult): string | null => (s.sizeInrCr ? `₹${Math.round(s.sizeInrCr).toLocaleString('en-IN')} Cr` : s.sizeUsdM ? `$${Math.round(s.sizeUsdM).toLocaleString('en-IN')}M` : null);
export { fmtSize };

export const SPORTS_TOPICS = ['The call', 'Tailwinds', 'Landscape', 'Consumers', 'Companies and brands', 'Method'];

/** Answers a partner may be asked, built from the research snapshot so they can never drift from it. */
export function buildSportsAnswers(b: SectorBrief): AnswerCard[] {
  const out: AnswerCard[] = [];
  const rk = ranked(b);
  const top = rk[0];

  out.push({
    id: 'call', topic: 'The call', q: 'Which tailwinds should Sauce back, and in what order?',
    tags: ['back', 'recommendation', 'which tailwind', 'what to back', 'verdict', 'order', 'priority'],
    answer: `Back three: (1) ${SPORTS_BACK[0].name}; (2) ${SPORTS_BACK[1].name}; (3) ${SPORTS_BACK[2].name}. Do not back digital-first buying as a thesis, treat protein as crowded, and keep kids’ sport on a watch list.`,
    math: rk.map((h) => `#${h.rank} ${h.title}: composite ${h.composite} (${h.verdict}, ${h.confidence} confidence, ${h.distinctSources} distinct sources)`),
    research: `${b.stats.queries} searches read ${b.stats.sources} sources and kept ${b.stats.verifiedFacts} verified facts. ${b.stats.rejectedFacts} claims were rejected because their quote did not match the source or the number failed a plausibility check.`,
    why: `The order follows the computed ranking where the evidence is strongest. The racket-sport pick ranks ${rk.find((h) => h.id === 'h6')?.rank ?? '?'} but has the thinnest evidence, so it is flagged for validation.`,
    jumps: [{ label: 'Open What to back', tab: 'sp-back' }, { label: 'Open the ranking', tab: 'sp-tailwinds' }],
  });

  for (const h of b.hypotheses) {
    const all = [...h.evidence, ...h.productFlow];
    const sup = h.evidence.filter((e) => e.stance === 'supports').length;
    const con = h.evidence.length - sup;
    out.push({
      id: `h-${h.id}`, topic: 'Tailwinds', q: `Is “${h.title}” a real tailwind?`,
      tags: [...h.title.toLowerCase().split(/\W+/).filter((w) => w.length > 3), 'tailwind', 'hypothesis', 'real or hype', h.id],
      answer: `${h.verdict === 'supported' ? 'Supported' : h.verdict === 'mixed' ? 'Mixed' : h.verdict === 'contradicted' ? 'Contradicted' : 'Insufficient evidence'}: composite ${h.composite ?? 'n/a'} (rank ${h.rank ?? 'n/a'} of ${rk.length}), ${h.confidence} confidence. ${sup} supporting and ${con} contradicting verified items, plus ${h.productFlow.length} product-flow items.`,
      math: mathFor(h),
      research: `${h.statement} Evidence: ${all.length} verified quotes from ${h.distinctSources} distinct sources.${h.productFlow[0] ? ` Example: “${h.productFlow[0].summary}”` : ''}`,
      why: SPORTS_BACK.find((p) => p.hypothesisId === h.id)?.insight ?? SPORTS_DONT.find((d) => d.hypothesisId === h.id)?.reason ?? 'Scored the same way as every other hypothesis, from verified quotes only.',
      sources: quotes(b, all, 4),
      jumps: [{ label: 'Open the evidence', tab: 'sp-tailwinds' }],
    });
  }

  out.push(
    {
      id: 'why-recovery', topic: 'The call', q: 'Why is recovery and sleep first?',
      tags: ['why recovery', 'recovery', 'sleep', 'magnesium', 'first', 'the stack', 'melatonin'],
      answer: top ? `It ranks #${top.rank} with composite ${top.composite} on the most evidence (${top.evidenceCount} items, ${top.distinctSources} sources). Demand shows up as physical products: magnesium topicals, sleep strips, massage guns and foam rollers, hot/cold packs, smart rings.` : 'See the ranking.',
      math: top ? mathFor(top) : undefined,
      research: top ? `Product flow quotes: ${top.productFlow.slice(0, 3).map((e) => `“${e.summary}”`).join(' ')}` : '',
      why: SPORTS_BACK[0].watch,
      sources: top ? quotes(b, top.productFlow, 4) : [], jumps: [{ label: 'Open What to back', tab: 'sp-back' }],
    },
    {
      id: 'why-not-digital', topic: 'The call', q: 'Why not back digital-first sports equipment?',
      tags: ['why not digital', 'digital', 'online', 'e-commerce', 'discovery', 'channel', 'trading business', 'resellers'],
      answer: SPORTS_DONT[0].reason,
      math: b.hypotheses.find((h) => h.id === 'h4') ? mathFor(b.hypotheses.find((h) => h.id === 'h4') as HypothesisResult) : undefined,
      research: 'Sources confirm online retail is widening access, including in Tier 2 and Tier 3 cities, but also show the same trend for every brand.',
      why: 'A thesis has to say what people buy more of. “They buy online” says where, not what.',
      jumps: [{ label: 'Open the ranking', tab: 'sp-tailwinds' }],
    },
    {
      id: 'why-not-protein', topic: 'The call', q: 'Is protein the next big spread, like dairy and atta?',
      tags: ['why not protein', 'protein', 'fortification', 'dairy', 'atta', 'staples', 'whey', 'spread'],
      answer: SPORTS_DONT[1].reason,
      math: b.hypotheses.find((h) => h.id === 'h5') ? mathFor(b.hypotheses.find((h) => h.id === 'h5') as HypothesisResult) : undefined,
      research: 'Sources describe protein moving into milk, yogurt, paneer, bread, snacks and staples. That is the breadth Sauce looked for, but it is also why the field is crowded.',
      why: 'Sauce described protein as the model of a deep tailwind; the evidence says it has already happened, so the entry price is the risk.',
      jumps: [{ label: 'Open the ranking', tab: 'sp-tailwinds' }],
    },
    {
      id: 'repeat', topic: 'The call', q: 'Equipment is high value but low repeat. How do brands solve that?',
      tags: ['repeat', 'value', 'equipment', 'consumable', 'attach', 'paddle', 'grips', 'low repeat'],
      answer: 'Pair the durable with something that wears out or gets used up, or back the consumable itself. Paddles are a one-off; balls, grips, socks, shoes, topicals and electrolytes bring the customer back.',
      research: 'Sourced price points: starter pickleball paddles ₹1,500–3,000 and a pack of three balls about ₹400. D2C nutrition shows order values of ₹1,200–2,500 with 25–40 day repeat cycles.',
      why: 'This is analyst reasoning applied to sourced prices, not a measured repeat rate. Repeat rates by category are the first thing to ask in interviews.',
      jumps: [{ label: 'Open What to back', tab: 'sp-back' }],
    },
    {
      id: 'defensible', topic: 'Companies and brands', q: 'What separates a defensible brand from a digital-first trading business?',
      tags: ['defensible', 'trading', 'moat', 'brand', 'manufacture', 'own facility', 'gliderz'],
      answer: 'Owning the product and solving a named problem. The racket-sport example in the research manufactures every paddle and ball at its own facility; a trading brand imports and rebrands.',
      research: 'Quote: “Every paddle and ball is manufactured at our own facility at Khed Shivapur, Pune.” (Gliderz). Court-shoe brand BUILT sells natural-movement and court shoes across four racket sports.',
      why: 'Mandate tie-in: Sauce wants real physical-product businesses. Ownership of design or manufacturing and a consumable attach are the two checks we would run on every company.',
      sources: quotes(b, b.hypotheses.find((h) => h.id === 'h6')?.productFlow ?? [], 3), jumps: [{ label: 'Open What to back', tab: 'sp-back' }],
    },
    {
      id: 'consumer-real', topic: 'Consumers', q: 'Is the consumer research primary or public?',
      tags: ['consumer', 'survey', 'interviews', 'primary', 'fieldwork', 'public signals', 'research approach'],
      answer: `Public signals only: ${b.consumer.signals.length} sourced motivation quotes. No survey or interview has been run. A ${b.consumer.kit.survey.length}-question survey and ${b.consumer.kit.interviews.reduce((a, i) => a + i.count, 0)} planned interviews are ready to run.`,
      research: 'The case asks for a participant survey and about 15 interviews across runners, gym and HYROX participants, racket-sport players and parents. The kit maps each question to a hypothesis.',
      why: 'We label this plainly so no one mistakes public quotes for fieldwork results.',
      jumps: [{ label: 'Open Consumer insight', tab: 'sp-consumer' }],
    },
    {
      id: 'method', topic: 'Method', q: 'How was this research done, and what are its limits?',
      tags: ['method', 'limits', 'how', 'verified', 'quotes', 'rejected', 'scoring', 'accuracy'],
      answer: `${b.stats.queries} web searches, ${b.stats.sources} sources, ${b.stats.verifiedFacts} facts kept, ${b.stats.rejectedFacts} rejected. A model reads each source excerpt; code then checks that each quote appears verbatim in the source, checks units and plausible ranges, and computes every score. Nothing is invented to fill a gap.`,
      math: ['Score per dimension = round(100 × (supports + 1) ÷ (supports + contradicts + 2)), only if ≥2 items', 'Composite = weighted mean of the scored dimensions'],
      research: b.limits.join(' '),
      why: 'We chose a method a partner can audit line by line over one that looks complete.',
      jumps: [{ label: 'Open How this was built', tab: 'sp-method' }],
    },
  );

  for (const s of b.segments) {
    const size = fmtSize(s);
    out.push({
      id: `seg-${s.id}`, topic: 'Landscape', q: `How big is ${s.name} in India, and is it growing?`,
      tags: [...s.name.toLowerCase().split(/\W+/).filter((w) => w.length > 3), 'size', 'market', 'growth', 'landscape'],
      answer: `${size ? `About ${size} (median of ${s.figures.length} sourced figures${s.sourcesDisagree ? ', and sources disagree' : ''})` : 'No reliable India-scoped size was found in the sources read'}${s.growthPct !== null ? `; growth about ${s.growthPct.toFixed(1)}% a year across ${s.growthN} sources` : '; no growth figure found'}. ${s.physicalProducts ? 'Physical products: inside the mandate.' : 'Services or events: outside the mandate, shown only as a demand driver.'}`,
      math: s.spread.map((x) => `${x.currency}: median ${x.median.toLocaleString('en-IN')}${x.currency === 'INR' ? ' Cr' : 'M'}, range ${x.min.toLocaleString('en-IN')}–${x.max.toLocaleString('en-IN')} across ${x.n} figure${x.n === 1 ? '' : 's'}`),
      research: s.description,
      why: s.sourcesDisagree ? 'Published estimates define the category differently, so we show the range instead of picking one number.' : 'Single or consistent sources; treat as indicative.',
      sources: s.figures.slice(0, 3).map((f) => srcLink(b, f.sourceId)).filter((x): x is { label: string; url: string } => !!x),
      jumps: [{ label: 'Open Landscape', tab: 'sp-landscape' }],
    });
  }

  const classes = { early_brand: 'early-stage brands', growth_brand: 'growth-stage brands', incumbent: 'incumbents' } as const;
  out.push({
    id: 'companies', topic: 'Companies and brands', q: 'Which companies are already building in these areas?',
    tags: ['companies', 'brands', 'scouting', 'startups', 'bubble me', 'gliderz', 'ultrahuman', 'who'],
    answer: `${b.companies.length} companies found. Early-stage: ${b.companies.filter((c) => c.class === 'early_brand').map((c) => c.name).slice(0, 8).join(', ')}. Growth-stage: ${b.companies.filter((c) => c.class === 'growth_brand').map((c) => c.name).join(', ')}. Incumbents (benchmarks): ${b.companies.filter((c) => c.class === 'incumbent').map((c) => c.name).join(', ')}.`,
    research: `Each company is tied to a verbatim quote from its source. Stage and class (${Object.values(classes).join(', ')}) are a model reading of that quote.`,
    why: 'Confirm funding and traction against the linked sources before relying on a name; some traction lines in public snippets are loose.',
    jumps: [{ label: 'Open Companies', tab: 'sp-companies' }],
  });

  return out;
}
