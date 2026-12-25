// The verdict on a line that really prints a preferential rate.
//
// The synthetic answers this page was tested with all used a state called "applied", which the
// coverage file never emits. The real states are full, partial, staged, none, not_party, unmapped
// and no_agreement, so every Egyptian line that prints a preference was announced as printing
// none - 598 rows telling an exporter the opposite of what the schedule says. These tests read the
// published chapter and the coverage file themselves, so the two cannot drift apart again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createAgreements } from '../lib/customs/agreements.mjs';
import { linesFromRows } from '../lib/customs/store.mjs';
import { quote } from '../lib/customs/calc.mjs';
import { buildAnswer } from '../lib/customs/estimate.mjs';
import { originAnswer } from '../lib/customs/origin.mjs';

const root = new URL('..', import.meta.url).pathname;
const agreements = createAgreements(JSON.parse(fs.readFileSync(root + 'data/customs/agreements.json', 'utf8')));
const chapter = (n) => linesFromRows(JSON.parse(fs.readFileSync(root + `data/tariffs/eg/chapters/ch-${n}.json`, 'utf8')));

function answerFor(line, origin) {
  const q = quote(line, { origin, agreements });
  return originAnswer({
    ok: true, jurisdiction: 'EG', line, as_of: line.effective_from,
    agreements: q.agreement_verdicts, duty_choice: q.duty_choice,
  }, { origin });
}

test('a Mercosur line qualifies for a Mercosur origin, and says which agreement', () => {
  const line = chapter('34').find((l) => l.code === '3401300010');
  assert.ok(line, 'the published line this test reads is still in chapter 34');
  for (const origin of ['BR', 'AR', 'PY', 'UY']) {
    const got = answerFor(line, origin);
    assert.equal(got.verdict, 'qualifies', `${origin} should qualify`);
    assert.equal(got.agreements[0].agreement, 'mercosur-egypt');
    assert.equal(got.agreements[0].state, 'full');
  }
});

test('an origin the agreement never covered does not qualify, in the coverage file\'s own words', () => {
  const line = chapter('34').find((l) => l.code === '3401300010');
  const got = answerFor(line, 'CN');
  assert.equal(got.verdict, 'does_not_qualify');
  assert.match(got.message, /CN is not an origin the coverage file lists/);
});

test('a line with no agreement row says it prints one rate, and never claims a preference', () => {
  const line = chapter('61').find((l) => l.code === '6109100000');
  assert.ok(line);
  const got = answerFor(line, 'CN');
  assert.equal(got.verdict, 'no_preference_printed');
  assert.match(got.message, /one rate and no agreement row/);
  assert.ok(got.coverage_sentence, 'the page needs a sentence where the list would be empty');
  assert.doesNotMatch(got.coverage_sentence, /^–$/);
});

test('no line that prints a preferential rate is ever answered as printing none', () => {
  let prefLines = 0;
  let qualifySomewhere = 0;
  const origins = ['BR', 'AR', 'PY', 'UY', 'DE', 'CN', 'TR', 'GB', 'SA', 'AE', 'US', 'IN'];
  for (const n of ['22', '34', '61', '85']) {
    for (const line of chapter(n)) {
      const pref = (line.components || []).filter((c) => c.component === 'duty'
        && c.origin_scope && !/^as-published$/i.test(String(c.origin_scope)));
      if (!pref.length) continue;
      prefLines += 1;
      const verdicts = origins.map((o) => answerFor(line, o).verdict);
      assert.ok(!verdicts.includes('no_preference_printed'),
        `${line.code} prints a preferential rate and was answered as printing none`);
      if (verdicts.includes('qualifies')) qualifySomewhere += 1;
    }
  }
  assert.ok(prefLines > 0, 'the chapters read carry preferential rows');
  assert.ok(qualifySomewhere > 0, 'at least one line qualifies for a real origin');
});

test('the exporter route, which prices nothing, still gets the agreement verdicts', () => {
  /* The page sends goods, destination and origin and no value, because an exporter is not the
   * one paying. The verdicts were read off the priced answer alone, so with no value they were
   * always empty and every origin came back "could not be settled" - on the served build too.
   * This is the route's own shape: buildAnswer with no values. */
  const line = chapter('34').find((l) => l.code === '3401300010');
  const br = buildAnswer({ line, values: {}, classification: { code: line.code }, read: { kind: 'code' }, jurisdiction: 'EG', origin: 'BR', agreements });
  assert.equal(br.agreements.length, 1, 'the agreement row is reported without a declared value');
  assert.equal(br.agreements[0].agreement, 'mercosur-egypt');
  assert.equal(br.agreements[0].state, 'full');
  assert.equal(originAnswer({ ...br, ok: true, as_of: line.effective_from }, { origin: 'BR' }).verdict, 'qualifies');
  const cn = buildAnswer({ line, values: {}, classification: { code: line.code }, read: { kind: 'code' }, jurisdiction: 'EG', origin: 'CN', agreements });
  assert.equal(originAnswer({ ...cn, ok: true, as_of: line.effective_from }, { origin: 'CN' }).verdict, 'does_not_qualify');
});
