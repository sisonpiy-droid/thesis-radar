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
