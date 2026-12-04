// Thesis Tracker: status derivation and action validation. Pure logic, no database.
import assert from 'node:assert/strict';
import test from 'node:test';

const { deriveThesisStatus, applyAction, emptyTracker, conditionKey, buildTrackerMarkdown } = await import(
  '../src/lib/radar/thesisTracker.ts'
);

const NOW = new Date('2026-12-03T00:00:00Z');
const CONDITIONS = ['Repeat rate below 20% at month 6', 'Top-3 brands cut price by more than 15%'];

test('fresh thesis with untested conditions is holding, and says how many are untested', () => {
  const s = deriveThesisStatus({ conditions: CONDITIONS, record: emptyTracker(), events: [], preparedDate: '2026-11-20', now: NOW });
  assert.equal(s.state, 'holding');
  assert.match(s.reasons[0], /2 of 2/);
});

test('a triggered falsification condition breaks the thesis and names it', () => {
  const rec = applyAction(emptyTracker(), { action: 'set_condition', conditionText: CONDITIONS[0], status: 'triggered' }, CONDITIONS, NOW);
  const s = deriveThesisStatus({ conditions: CONDITIONS, record: rec, events: [], preparedDate: '2026-11-20', now: NOW });
  assert.equal(s.state, 'broken');
  assert.match(s.reasons[0], /Repeat rate/);
});

test('a high-materiality event inside 90 days challenges the thesis; an old one does not', () => {
  const recent = [{ createdAt: '2026-11-01T00:00:00Z', materiality: 'high', whatChanged: 'Largest brand cut prices' }];
  const old = [{ createdAt: '2026-05-01T00:00:00Z', materiality: 'critical', whatChanged: 'old' }];
  assert.equal(deriveThesisStatus({ conditions: CONDITIONS, record: emptyTracker(), events: recent, preparedDate: '2026-10-01', now: NOW }).state, 'challenged');
  assert.notEqual(deriveThesisStatus({ conditions: CONDITIONS, record: emptyTracker(), events: old, preparedDate: '2026-10-01', now: NOW }).state, 'challenged');
});

test('no activity for over 90 days is stale; marking reviewed clears it', () => {
  const stale = deriveThesisStatus({ conditions: CONDITIONS, record: emptyTracker(), events: [], preparedDate: '2026-06-01', now: NOW });
  assert.equal(stale.state, 'stale');
  const reviewed = applyAction(emptyTracker(), { action: 'mark_reviewed' }, CONDITIONS, NOW);
  assert.equal(deriveThesisStatus({ conditions: CONDITIONS, record: reviewed, events: [], preparedDate: '2026-06-01', now: NOW }).state, 'holding');
});

test('actions reject bad input instead of storing it', () => {
  assert.throws(() => applyAction(emptyTracker(), { action: 'set_condition', conditionText: 'made up', status: 'holding' }, CONDITIONS, NOW), /Unknown falsification/);
  assert.throws(() => applyAction(emptyTracker(), { action: 'add_catalyst', date: '12/03/2026', event: 'x', expectedImpact: 'unknown' }, CONDITIONS, NOW), /YYYY-MM-DD/);
  assert.throws(() => applyAction(emptyTracker(), { action: 'add_catalyst', date: '2026-13-45', event: 'x', expectedImpact: 'unknown' }, CONDITIONS, NOW), /YYYY-MM-DD/);
  assert.throws(() => applyAction(emptyTracker(), { action: 'log_conviction', conviction: 'High', note: '  ' }, CONDITIONS, NOW), /what drove/);
});

test('catalysts stay sorted by date and can be removed; markdown reflects the record', () => {
  let rec = applyAction(emptyTracker(), { action: 'add_catalyst', date: '2027-02-01', event: 'Q4 trade data', expectedImpact: 'supports' }, CONDITIONS, NOW);
  rec = applyAction(rec, { action: 'add_catalyst', date: '2026-12-15', event: 'Policy notice', expectedImpact: 'challenges' }, CONDITIONS, NOW);
  assert.deepEqual(rec.catalysts.map((c) => c.date), ['2026-12-15', '2027-02-01']);
  rec = applyAction(rec, { action: 'log_conviction', conviction: 'Medium', note: 'Pricing pressure' }, CONDITIONS, NOW);
  rec = applyAction(rec, { action: 'set_condition', conditionText: CONDITIONS[1], status: 'holding', note: 'checked Nov data' }, CONDITIONS, NOW);
  const md = buildTrackerMarkdown({
    title: 'Toys', version: 2, preparedDate: '2026-11-20', conditions: CONDITIONS, record: rec,
    status: deriveThesisStatus({ conditions: CONDITIONS, record: rec, events: [], preparedDate: '2026-11-20', now: NOW }),
    events: [], now: NOW,
  });
  assert.match(md, /Medium \(2026-12-03\): Pricing pressure/);
  assert.match(md, /holding \| checked Nov data/);
  assert.match(md, /2026-12-15 \| Policy notice \| challenges/);
  rec = applyAction(rec, { action: 'remove_catalyst', id: rec.catalysts[0].id }, CONDITIONS, NOW);
  assert.equal(rec.catalysts.length, 1);
  assert.equal(conditionKey(CONDITIONS[0]), conditionKey(`  ${CONDITIONS[0]}  `));
});
