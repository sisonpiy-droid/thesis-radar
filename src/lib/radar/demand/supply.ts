// Supply scan: who already serves a pocket? The research engine's company list only covers physical brands, so apps and
// AI tools would always look "unserved". This runs a dedicated search per pocket and keeps only products or companies
// that a source names as serving that need, each with a verbatim quote checked against the source text.
import { askJson, hostOf, norm, pool, quoteOk, tavily } from '../sectorBrief';

export interface SupplyItem { name: string; makes: string; quote: string; url: string; host: string; title: string }
export type SupplyMap = Record<string, SupplyItem[]>; // hypothesis id -> verified serving products

export async function scanSupply(pockets: Array<{ id: string; title: string; statement: string }>, context = ''): Promise<SupplyMap> {
  const out: SupplyMap = {};
  await pool(pockets, 3, async (p) => {
    // Pocket titles read like hypotheses, so also ask for queries that name the user need itself.
    const w = await askJson(`Topic: ${context || 'general'}. Unmet need: "${p.title}" (${p.statement}). Write 2 short web search queries (max 9 words each) that would find existing apps, tools or products people in India use for this need. Name the need, not the hypothesis. Return JSON {"queries":["",""]}.`, 'fast', 200, 15000);
    const wq = (Array.isArray(w?.queries) ? (w!.queries as unknown[]) : []).map((x) => String(x).trim().slice(0, 100)).filter((x) => x.length > 5).slice(0, 2);
    const hits = (await Promise.all([
      tavily(`${p.title} India existing apps tools startups already offering`),
      tavily(`best alternatives for ${p.title} in India`),
      ...wq.map((q) => tavily(q)),
    ])).flat();
    const seen = new Set<string>(); const srcs: Array<{ id: string; title: string; url: string; text: string; raw: string }> = [];
    for (const r of hits) {
      const k = r.url.replace(/[#?].*$/, '').toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      srcs.push({ id: `P${srcs.length + 1}`, title: r.title, url: r.url, text: norm(`${r.title} ${r.content}`), raw: r.content });
    }
    if (srcs.length < 3) { out[p.id] = []; return; }
    const j = await askJson([
      `A student wants to build a product for this unmet need in India: "${p.title}" (${p.statement}).`,
      'From the excerpts below, list products, apps, tools or companies that ALREADY address this need (or a close part of it) in India or are available to Indian users.',
      'Include a name only if an excerpt itself names it as doing this. Do not use outside knowledge. Skip generic advice, lists of categories, and large general platforms that merely happen to exist.',
      'Return JSON {"items":[{"name":"","makes":"max 18 words on what it does","quote":"a verbatim passage from the excerpt that names it","sourceId":"P1"}]}. At most 12 items.',
      '', ...srcs.map((s) => `[${s.id}] ${s.title}\n${s.raw}`),
    ].join('\n'), 'fast', 2500);
    const items: SupplyItem[] = []; const names = new Set<string>();
    for (const x of Array.isArray(j?.items) ? (j!.items as Array<Record<string, unknown>>) : []) {
      const s = srcs.find((y) => y.id === String(x.sourceId)); const name = String(x.name ?? '').trim().slice(0, 60); const quote = String(x.quote ?? '').trim();
      if (!s || !name || names.has(name.toLowerCase()) || !quoteOk(s, quote) || !norm(quote).includes(norm(name).split(' ')[0])) continue;
      names.add(name.toLowerCase());
      items.push({ name, makes: String(x.makes ?? '').trim().slice(0, 140), quote: quote.slice(0, 400), url: s.url, host: hostOf(s.url), title: s.title.slice(0, 120) });
    }
    out[p.id] = items;
  });
  return out;
}
