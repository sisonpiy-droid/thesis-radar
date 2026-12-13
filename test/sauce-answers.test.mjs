import test from 'node:test';
import assert from 'node:assert/strict';
import { TOYS_ANSWERS, TOPICS } from '../src/lib/radar/sauce/toysAnswers.ts';
import { searchAnswers } from '../src/lib/radar/sauce/answerSearch.ts';

test('every toys answer points at real pages and slides and has the three explanations', () => {
  const ids = new Set();
  for (const e of TOYS_ANSWERS) {
    assert.ok(!ids.has(e.id), `duplicate id ${e.id}`);
    ids.add(e.id);
    assert.ok(TOPICS.includes(e.topic), e.id);
    assert.ok(e.pages.length > 0 && e.pages.every((p) => p >= 1 && p <= 22), `${e.id} pages`);
    assert.ok(e.slides.length > 0 && e.slides.every((s) => s >= 1 && s <= 13), `${e.id} slides`);
    assert.ok(e.answer && e.research && e.why, e.id);
  }
});

test('search finds the right entry for how a partner would actually ask', () => {
  const top = (q) => searchAnswers(TOYS_ANSWERS, q)[0]?.entry.id;
  assert.equal(top('Why didn’t we pick Smartivity?'), 'smartivity');
  assert.equal(top('why is kalakaram number one'), 'kalakaram');
  assert.equal(top('how do you get 10x returns'), 'return-bridge');
  assert.equal(top('what is the expected moic'), 'expected-moic');
  assert.equal(top('how big is the toy market'), 'market-size');
  assert.equal(top('why cap firstcry'), 'firstcry');
  assert.deepEqual(searchAnswers(TOYS_ANSWERS, 'quantum blockchain pizza'), []);
});

test('the arithmetic quoted in the answers is reproducible', () => {
  const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= Math.abs(b) * tol, `${a} vs ${b}`);
  near(18900 * 1.0953 ** 8, 39150);
  near(30 * 0.8 * 3900 / 10, 9360); // M households x kids x rupees -> crore
  near(9360 * 0.35 * 0.8 * 0.52, 1363);
  near(378 * 3 / 450, 2.52);
  near(0.25 * 0.6 + 0.22 * 4.5 + 0.14 * 17.5 + 0.04 * 30, 4.79);
  near(999 * 18 / 118 - 999 * 5 / 105, 104.8, 0.02);
  near(1000 / 39150 * 100, 2.55);
  near(2.88 * 92.55 * 1.98, 527.8);
});

import fs from 'node:fs';
import { buildSportsAnswers, SPORTS_BACK, SPORTS_DONT, SPORTS_TAB_IDS, ranked } from '../src/lib/radar/sauce/sportsCase.ts';

const sports = JSON.parse(fs.readFileSync(new URL('../src/lib/radar/sauce/sportsBrief.json', import.meta.url), 'utf8'));

test('sports answers are built from the snapshot and point at real tabs and sources', () => {
  const answers = buildSportsAnswers(sports);
  assert.ok(answers.length >= 20);
  const urls = new Set(sports.sources.map((s) => s.url));
  const ids = new Set();
  for (const a of answers) {
    assert.ok(!ids.has(a.id), `duplicate ${a.id}`);
    ids.add(a.id);
    assert.ok(a.answer && a.research && a.why, a.id);
    for (const j of a.jumps ?? []) assert.ok(SPORTS_TAB_IDS.includes(j.tab) || j.tab === 'copilot', `${a.id} -> ${j.tab}`);
    for (const s of a.sources ?? []) assert.ok(urls.has(s.url), `${a.id} unknown source ${s.url}`);
  }
  assert.equal(searchAnswers(answers, 'which tailwind should we back first')[0]?.entry.id, 'call');
  assert.equal(searchAnswers(answers, 'why not digital first equipment')[0]?.entry.id, 'why-not-digital');
});

test('the recommendation refers to real hypotheses and every quoted score recomputes', () => {
  const ids = new Set(sports.hypotheses.map((h) => h.id));
  for (const p of [...SPORTS_BACK, ...SPORTS_DONT]) assert.ok(ids.has(p.hypothesisId), p.hypothesisId);
  for (const h of sports.hypotheses) {
    for (const d of ['strength', 'durability', 'breadth']) {
      const { score, supports, contradicts } = h.scores[d];
      if (score !== null) assert.equal(score, Math.round((100 * (supports + 1)) / (supports + contradicts + 2)), `${h.id} ${d}`);
    }
  }
  const r = ranked(sports);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].composite >= r[i].composite);
  assert.equal(SPORTS_BACK[0].hypothesisId, r[0].id, 'first pick is the top-ranked tailwind');
});
