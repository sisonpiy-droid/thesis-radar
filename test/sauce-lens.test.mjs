// Sauce lens: calculators must reproduce the figures printed in the Sauce documents.
import assert from 'node:assert/strict';
import test from 'node:test';

const L = await import('../src/lib/radar/sauce/lens.ts');
const T = await import('../src/lib/radar/sauce/toysCase.ts');

const PDF_TOTALS = {
  lillbud: 80, 'pandas-box': 76, gubbachhi: 73, smartivity: 72, wippi: 68, jackinthebox: 64, playto: 63, ariro: 63,
  shumee: 62, snooplay: 61, elefant: 58, 'magic-crate': 55, jammbo: 54, toyflix: 54, classmonitor: 54,
  'legend-of-toys': 53, wiingy: 52, 'desi-toys': 50, varnam: 46, butterfly: 44, 'bombay-toy': 43,
};

test('weights sum to 100 and every startup total matches the document', () => {
  assert.equal(L.SCREEN_CRITERIA.reduce((a, c) => a + c.weight, 0), 100);
  assert.equal(T.TOY_STARTUPS.length, 21);
  for (const s of T.TOY_STARTUPS) assert.equal(L.weightedScore(s.scores, L.defaultWeights()), PDF_TOTALS[s.id], s.name);
});

test('custom weights re-rank; all-zero weights do not divide by zero', () => {
  const w = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 100 };
  const lill = T.TOY_STARTUPS.find((s) => s.id === 'lillbud');
  assert.equal(L.weightedScore(lill.scores, w), 60);
  assert.equal(L.weightedScore(lill.scores, { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }), 0);
});

test('market headroom, share and CAGR match the thesis', () => {
  assert.ok(Math.abs(L.projectMarketCr(19000, 9.5, 8) - 39000) < 600);
  assert.equal(L.shareNeededPct(500, 39000), 1.28);
  assert.equal(L.shareNeededPct(1000, 39000), 2.56);
  assert.ok(Math.abs(L.requiredCagrPct(52.7, 500, 8) - 32.5) < 0.6); // "about 33% a year"
  assert.equal(L.ltvToCac(900, 40, 1, 500), 0.72);
  assert.equal(L.ltvToCac(900, 40, 3, 500), 2.16);
});

test('returns model: Rs 5 cr at Rs 60 cr post, 40% dilution', () => {
  const r = L.returnsModel({ chequeCr: 5, postMoneyCr: 60, dilutionPct: 40, exitRevenueCr: 500, exitMultiple: 1.5 });
  assert.equal(r.entryPct, 8.33);
  assert.equal(r.exitPct, 5);
  assert.equal(r.moic, 7.5);
  assert.equal(L.returnsModel({ chequeCr: 5, postMoneyCr: 60, dilutionPct: 40, exitRevenueCr: 1000, exitMultiple: 1.5 }).moic, 15);
  assert.equal(L.returnsModel({ chequeCr: 0, postMoneyCr: 0, dilutionPct: 0, exitRevenueCr: 1, exitMultiple: 1 }).moic, 0);
});

test('PLAY scorecard: thresholds and gates', () => {
  const all = (n) => Object.fromEntries(L.PLAY_TESTS.map((t) => [t.key, n]));
  assert.equal(L.playResult({ hero: 2 }, {}).verdict, 'incomplete');
  assert.equal(L.playResult(all(2), { marginAndPayback: true, mostlyIndia: true }).verdict, 'advance');
  assert.equal(L.playResult(all(2), {}).verdict, 'diligence'); // gates unanswered cannot advance
  assert.equal(L.playResult(all(2), { marginAndPayback: false, mostlyIndia: true }).verdict, 'watchlist');
  assert.equal(L.playResult(all(1), { marginAndPayback: true, mostlyIndia: true }).verdict, 'diligence'); // 6
  assert.equal(L.playResult(all(0), {}).verdict, 'watchlist');
});

test('kill criteria stay unknown until data is entered', () => {
  assert.ok(L.killFlags({}).every((f) => f.state === 'unknown'));
  const f = L.killFlags({ recallPct: 12, ordersPerCustomer12m: 1.8, paybackMonths: 20, mostlyTrading: false, valuationCr: 120, repeatProven: false });
  assert.deepEqual(f.map((x) => x.state), ['tripped', 'clear', 'tripped', 'clear', 'tripped']);
});

test('workspace actions validate input and never store malformed data', async () => {
  const W = await import('../src/lib/radar/sauce/workspace.ts');
  const ws = W.emptyWorkspace();
  assert.throws(() => W.applyWorkspaceAction(ws, { action: 'set_firm', firm: 'other' }), /Unknown firm/);
  assert.throws(() => W.applyWorkspaceAction(ws, { action: 'set_weights', weights: { A: 10 } }), /Weight B/);
  assert.throws(() => W.applyWorkspaceAction(ws, { action: 'set_play', company: 'X', scores: { hero: 5 }, gates: {} }), /0, 1 or 2/);
  assert.throws(() => W.applyWorkspaceAction(ws, { action: 'set_play', company: '<script>', scores: {}, gates: {} }), /Invalid company/);
  const ok = W.applyWorkspaceAction(ws, { action: 'set_kill', company: "Panda's Box", inputs: { recallPct: 150, ordersPerCustomer12m: 1.8, bogus: 1 } });
  assert.equal(ok.kill["Panda's Box"].recallPct, undefined); // out of range dropped
  assert.equal(ok.kill["Panda's Box"].ordersPerCustomer12m, 1.8);
  assert.equal('bogus' in ok.kill["Panda's Box"], false);
  assert.equal(W.applyWorkspaceAction(ws, { action: 'set_firm', firm: 'sauce' }).firm, 'sauce');
});

test('V3: scenarios reproduce the printed expected multiple; superseded figures are gone', async () => {
  const V = await import('../src/lib/radar/sauce/toysV3.ts');
  assert.equal(V.V3_SCENARIOS.reduce((a, r) => a + r.chance, 0), 100);
  const exp = V.V3_SCENARIOS.reduce((a, r) => a + (r.chance / 100) * r.multiple, 0);
  assert.ok(Math.abs(exp - 2.0) < 0.05);
  assert.equal(V.V3_WEIGHTS.reduce((a, w) => a + w.w, 0), 100);
  assert.equal(V.FUNNEL[0].in - V.FUNNEL.reduce((a, f) => a + f.out, 0), 5); // 32 screened, 5 kept
  const text = JSON.stringify(T);
  assert.ok(!/scale (Rs 659 cr)|implies roughly Rs 130 cr|about Rs 130 cr on|Call Panda/.test(text));
  assert.ok(V.sauceMethodNotes().includes('Kill the deal if'));
});

test('V1 charts: priority weights 30/30/20/20 reproduce the printed index; return grid matches the thesis', () => {
  const rows = [[76, 8, 7, 5, 74.5], [72, 8, 10, 2, 66.3], [73, 6, 7, 4, 64.6], [80, 5, 8, 2, 57.8], [68, 3, 3, 3, 44.9]];
  for (const [f, e, m, t, p] of rows) assert.ok(Math.abs(f * 0.3 + (e / 12) * 30 + (m / 12) * 20 + (t / 5) * 20 - p) < 0.2);
  const r = (rev, mult) => L.returnsModel({ chequeCr: 5, postMoneyCr: 60, dilutionPct: 40, exitRevenueCr: rev, exitMultiple: mult }).moic;
  assert.deepEqual([r(1000, 1.5), r(1000, 2), r(700, 1.5), r(1500, 2)], [15, 20, 10.5, 30]);
});
