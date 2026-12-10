import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseMoney, scaleInQuote, scoreHypotheses } from '../src/lib/radar/sectorBrief.ts';

test('money is normalised in code and refuses nonsense', () => {
  assert.equal(normaliseMoney(83.68, 'billion', 'INR'), 8368); // crore
  assert.equal(normaliseMoney(2.5, 'billion', 'USD'), 2500); // million
  assert.equal(normaliseMoney(3, 'billion', 'N/A'), null);
  assert.equal(normaliseMoney(-1, 'million', 'USD'), null);
});

const plan = { segments: [{ id: 's1', name: 'A', description: '', physicalProducts: true, queries: [] }], hypotheses: [
  { id: 'h1', title: 'T1', statement: '', fromBrief: true, segmentIds: ['s1'], supportQueries: [], challengeQueries: [], scoutQueries: [] },
  { id: 'h2', title: 'T2', statement: '', fromBrief: false, segmentIds: [], supportQueries: [], challengeQueries: [], scoutQueries: [] } ], consumerQueries: [] };
const ev = (h, stance, dimension, i) => ({ hypothesisId: h, stance, dimension, summary: 's', sourceId: 'S' + i, quote: 'q' });

test('scores come from verified evidence; thin evidence stays unscored; ranking is by composite', () => {
  const seg = [{ ...plan.segments[0], figures: [], sizeInrCr: 50000, sizeUsdM: null, spread: [], sourcesDisagree: false, growthPct: null, growthN: 0 }];
  const evidence = [
    ...[1, 2, 3].map((i) => ev('h1', 'supports', 'strength', i)), ev('h1', 'contradicts', 'strength', 4),
    ev('h1', 'supports', 'breadth', 5), ev('h1', 'supports', 'breadth', 6),
    ev('h2', 'supports', 'strength', 7),
  ];
  const [h1, h2] = scoreHypotheses(plan, seg, evidence, []);
  assert.equal(h1.scores.strength.score, 67); // (3+1)/(3+1+2)
  assert.equal(h1.scores.durability.score, null); // no evidence, not invented
  assert.ok(h1.composite !== null && h1.rank === 1);
  assert.equal(h2.composite, null); // one item is not enough
  assert.equal(h2.verdict, 'insufficient');
  assert.equal(h2.rank, null);
});

test('claimed scale must be written in the quote', () => {
  assert.equal(scaleInQuote('billion', 'market valued at INR 83.68 Bn in FY 2024'), true);
  assert.equal(scaleInQuote('crore', 'market valued at INR 83.68 Bn in FY 2024'), false);
  assert.equal(scaleInQuote('none', 'any'), true);
});
