import test from 'node:test';
import assert from 'node:assert/strict';
import { pocketsFromBrief, DEMAND_BAR, SUPPLY_BAR } from '../src/lib/radar/demandGaps.ts';
import { buildCorpus, retrieve, checkCitations } from '../src/lib/radar/demand/ask.ts';

const h = (id, composite, confidence, companies = []) => ({ id, title: `Pocket ${id} for GST invoices`, statement: 's', evidence: [{ stance: 'supports', summary: 'Shop owners reconcile GST invoices by hand', quote: 'shop owners reconcile GST invoices by hand every month', sourceId: 'S1', hypothesisId: id, dimension: 'strength' }], composite, confidence, verdict: 'supported', distinctSources: 3, companies });
const brief = { generatedAt: '2026-12-17T00:00:00Z', sources: [{ id: 'S1', url: 'https://x.test/a', host: 'x.test', title: 't' }], hypotheses: [h('h1', 80, 'high'), h('h2', 80, 'high'), h('h3', 50, 'high'), h('h4', 90, 'low')], companies: [], consumer: { signals: [] } };
const item = (name) => ({ name, makes: 'm', quote: 'q', url: 'u', host: 'h', title: 't' });

test('underserved needs high demand, thin supply, and non-low confidence', () => {
  const p = Object.fromEntries(pocketsFromBrief(brief, 'smb-ai', 'run', { h1: [item('A')], h2: Array.from({ length: SUPPLY_BAR + 1 }, (_, i) => item(`C${i}`)), h3: [], h4: [] }).map((x) => [x.hypothesis.id, x]));
  assert.equal(p.h1.underserved, true);
  assert.equal(p.h2.underserved, false); // too many already serve it
  assert.equal(p.h3.underserved, false); // demand below DEMAND_BAR
  assert.equal(p.h4.underserved, false); // low confidence
  assert.ok(DEMAND_BAR === 65);
});

test('buddy retrieval abstains on off-topic questions and citations must be real', () => {
  const filler = Array.from({ length: 30 }, (_, i) => ({ ...h(`f${i}`, 50, 'high'), evidence: [{ stance: 'supports', summary: `Parents buy ${['crayons', 'prams', 'diapers', 'toys', 'books'][i % 5]} model ${i}`, quote: `parents buy product number ${i} for children`, sourceId: 'S1', hypothesisId: `f${i}`, dimension: 'strength' }] }));
  const corpus = buildCorpus([{ vertical: 'smb-ai', run: 'r', brief: { ...brief, hypotheses: [...brief.hypotheses, ...filler] } }]);
  assert.ok(retrieve(corpus, 'how do shop owners handle GST invoices', null).length > 0);
  assert.equal(retrieve(corpus, 'what is the population of Mars', null).length, 0);
  assert.deepEqual(checkCitations('Owners do it by hand [1][2].', 3), [1, 2]);
  assert.equal(checkCitations('Owners do it by hand [9].', 3), null); // invented source
  assert.equal(checkCitations('No citation at all.', 3), null);
});

test('forecast only compounds sourced figures and never invents a growth rate', async () => {
  const { marketRows } = await import('../src/lib/radar/demand/forecast.ts');
  const seg = (name, sizeUsdM, growthPct, growthN) => ({ name, sizeInrCr: null, sizeUsdM, growthPct, growthN, sourcesDisagree: false, figures: [] });
  const rows = marketRows({ segments: [seg('A', 100, 10, 2), seg('B', 50, null, 0), seg('C', null, 20, 1)] });
  assert.equal(rows.length, 2); // C has no sourced size, so no row
  const a = rows.find((r) => r.segment === 'A'); const b = rows.find((r) => r.segment === 'B');
  assert.equal(a.in3y, 133.1); assert.equal(a.in5y, 161.1);
  assert.equal(b.in3y, null); assert.equal(b.in5y, null); // no sourced growth, no forecast
});

test('trend series needs two dated sourced years and never mixes currencies', async () => {
  const { marketSeries } = await import('../src/lib/radar/demand/forecast.ts');
  const fig = (year, normalised, basis = 'current', currency = 'USD') => ({ metric: 'size', year, normalised, basis, currency, sourceId: 'S1' });
  const seg = (name, figures, inr = false) => ({ name, sizeInrCr: inr ? 1 : null, sizeUsdM: inr ? null : 1, growthPct: null, growthN: 0, sourcesDisagree: false, figures });
  const out = marketSeries({ segments: [seg('two', [fig(2024, 10), fig(2030, 30, 'forecast')]), seg('one', [fig(2024, 10)]), seg('mixed', [fig(2024, 10), fig(2030, 5, 'current', 'INR')]), seg('cagr', [fig(2024, 10), fig(2030, 99, 'cagr')])] });
  assert.deepEqual(out.map((s) => s.segment), ['two']);
});

test('related words help retrieval but never lower the bar for off-topic questions', async () => {
  const filler = Array.from({ length: 30 }, (_, i) => ({ ...h(`f${i}`, 50, 'high'), evidence: [{ stance: 'supports', summary: `Parents buy ${['crayons', 'prams', 'diapers', 'toys', 'books'][i % 5]} model ${i}`, quote: `parents buy product number ${i} for children`, sourceId: 'S1', hypothesisId: `f${i}`, dimension: 'strength' }] }));
  const corpus = buildCorpus([{ vertical: 'smb-ai', run: 'r', brief: { ...brief, hypotheses: [...brief.hypotheses, ...filler] } }]);
  assert.equal(retrieve(corpus, 'shop owners reconcile paperwork', null, 8, 'GST invoices').length > 0, true);
  assert.equal(retrieve(corpus, 'population of Mars', null, 8, 'GST invoices hand reconcile').length, 0); // related words alone never make evidence relevant
  assert.equal(retrieve(corpus, 'population of Mars', null, 8, 'planet space red martian').length, 0);
});

test('match me: crowded pockets and missing skills both lower the ranking, and it is deterministic', async () => {
  const { matchPockets, kindOf } = await import('../src/lib/radar/demand/match.ts');
  const mk = (id, vertical, crowding, demand = 80, confidence = 'high', title = 't') => ({ id, vertical, crowding, demand, confidence, title, statement: '' });
  const pockets = [mk('open', 'smb-ai', 'open'), mk('crowded', 'smb-ai', 'crowded'), mk('app', 'consumer-mobile', 'open')];
  const aiTeam = { skills: ['AI and LLM tools', 'Web development', 'Sales and marketing'], weeks: 6, teamSize: 2 };
  const r = matchPockets(pockets, aiTeam);
  assert.equal(r[0].p.id, 'open'); // right skills, open field
  assert.ok(r.find((x) => x.p.id === 'crowded').total < r[0].total);
  assert.ok(r.find((x) => x.p.id === 'app').f.score < r[0].f.score); // an app needs skills this team lacks
  assert.deepEqual(matchPockets(pockets, aiTeam), r);
  assert.equal(kindOf({ vertical: 'custom', title: 'Dating app fatigue', statement: '' }), 'mobile');
});
