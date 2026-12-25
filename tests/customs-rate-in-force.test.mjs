// One scope prints one rate. A schedule republishes a rate when it changes, and a
// staged agreement adds a row per year, so a line can carry several rows for the
// same component and scope. Two rates for one question is the shape that made the
// page print 6% and 0% as MFN on the same line. The rule, stated so it can be
// tested rather than interpreted: the rate in force is the row with the latest
// effective_from on or before today; a row dated after today is not in force and
// is never the answer; a row an in-force row supersedes is history, shown with the
// date that ended it and never applied; a scope with no row on or before today has
// no rate today and says so.

import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, rateSummary } from '../lib/customs/calc.mjs';

const row = (over) => ({
  component: 'duty', method: 'ad_valorem', origin_scope: 'most-favoured-nation',
  direction: 'import', ...over,
});
const line = (components) => ({ code: '3920621905', en: 'Plates of polymers of ethylene', ar: '', components });

test('two rows in the past: the later one is the rate, the earlier is history', () => {
  const l = line([
    row({ rate_bps: 0, raw_rate_text: '0%', effective_from: '2021-01-01' }),
    row({ rate_bps: 600, raw_rate_text: '6%', effective_from: '2025-06-21' }),
  ]);
  const q = quote(l, { invoice: 1000, today: '2026-12-25' });
  const duty = q.components.filter((c) => c.component === 'duty');
  assert.equal(duty.length, 1, 'one duty row is priced');
  assert.equal(duty[0].percent, 6, 'the rate in force is the later one');
  assert.equal(q.total_charges, 60);
  assert.equal(q.superseded.length, 1, 'the earlier rate is kept as history');
  assert.equal(q.superseded[0].rate_text, '0%');
  assert.equal(q.superseded[0].effective_from, '2021-01-01');
  assert.equal(q.superseded[0].superseded_on, '2025-06-21');

  const summary = rateSummary(l, { today: '2026-12-25' });
  const applied = summary.parts.filter((p) => p.applied);
  assert.deepEqual(applied.map((p) => p.rate_text), ['6%'], 'one applied rate for one question');
  const hist = summary.parts.find((p) => !p.applied);
  assert.ok(hist, 'the earlier rate is still visible');
  assert.match(hist.reason, /superseded on 2025-06-21/);
});

test('two rows, the later one future-dated: today\'s rate answers and the future one is not in force', () => {
  const l = line([
    row({ rate_bps: 600, raw_rate_text: '6%', effective_from: '2025-06-21' }),
    row({ rate_bps: 1250, raw_rate_text: '12.5%', effective_from: '2027-01-01' }),
  ]);
  const q = quote(l, { invoice: 1000, today: '2026-12-25' });
  const duty = q.components.filter((c) => c.component === 'duty');
  assert.equal(duty.length, 1);
  assert.equal(duty[0].percent, 6, 'the rate in force today, not the one dated ahead');
  assert.equal(q.total_charges, 60);

  const summary = rateSummary(l, { today: '2026-12-25' });
  const applied = summary.parts.filter((p) => p.applied);
  assert.deepEqual(applied.map((p) => p.rate_text), ['6%']);
  const future = summary.parts.find((p) => p.in_force_from === '2027-01-01');
  assert.ok(future, 'the future row is carried, so the reader can see it coming');
  assert.equal(future.applied, false, 'and it is not presented as in force');
  assert.match(future.reason, /not in force until 2027-01-01/);
});

test('a scope whose only row is dated ahead has no rate today, and says so', () => {
  const l = line([row({ rate_bps: 1250, raw_rate_text: '12.5%', effective_from: '2027-01-01' })]);
  const q = quote(l, { invoice: 1000, today: '2026-12-25' });
  assert.equal(q.total_charges, 0, 'nothing is priced from a rate that is not in force');
  assert.ok(q.missing.some((m) => /starts on 2027-01-01 and is not in force today/.test(m)), JSON.stringify(q.missing));
  assert.ok(q.missing.some((m) => /no rate on this line is in force today/.test(m)), JSON.stringify(q.missing));
});

test('two rows on the same date: the one that states a rate wins, the empty duplicate does not', () => {
  // Egypt's VAT row for some tobacco lines is stored twice on the same date, once
  // with the rate and once with nothing. Picking the empty one takes the charge off
  // the price, so the tie goes to the row that states a rate.
  const l = line([
    { component: 'vat', method: 'ad_valorem', origin_scope: 'as-published', effective_from: '2026-12-17', rate_bps: null, raw_rate_text: null },
    { component: 'vat', method: 'ad_valorem', origin_scope: 'as-published', effective_from: '2026-12-17', rate_bps: 10000, raw_rate_text: '100%' },
  ]);
  const q = quote(l, { invoice: 100, today: '2026-12-25' });
  const vat = q.components.filter((c) => c.component === 'vat');
  assert.equal(vat.length, 1);
  assert.equal(vat[0].percent, 100);
});
