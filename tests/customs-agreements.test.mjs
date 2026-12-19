// The coverage file decides who an agreement rate is for. These tests hold that
// line: an origin the file does not list gets no preference, a staged or partial
// preference is never quoted as one flat rate, the lower of the two rates wins,
// and the agreement's own Arabic name and its wording basis survive the trip.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createAgreements } from '../lib/customs/agreements.mjs';
import { quote } from '../lib/customs/calc.mjs';

const json = JSON.parse(fs.readFileSync(new URL('../data/customs/agreements.json', import.meta.url), 'utf8'));
const ag = createAgreements(json);

function lineWith(prefBps, ordinaryBps, scope) {
  return {
    code: '8703000000',
    ar: '',
    components: [
      { component: 'duty', rate_bps: ordinaryBps, raw: `${ordinaryBps / 100}%`, origin_scope: 'as-published', method: 'ad_valorem', selector: { by: 'default' } },
      { component: 'duty', rate_bps: prefBps, raw: `${prefBps / 100}%`, regime: 'preferential', origin_scope: scope, method: 'ad_valorem', selector: { by: 'origin', scope } },
    ],
  };
}

const applied = (q) => q.components.filter((c) => c.status === 'applied' && c.category_en === 'Import duty');

test('a GB origin gets the UK agreement rate when it is the lower one', () => {
  const q = quote(lineWith(2000, 4000, 'اتفاقيه بريطانيا'), { invoice: 1000, origin: 'GB', agreements: ag });
  const duty = applied(q);
  assert.equal(duty.length, 1);
  assert.equal(duty[0].rate_bps, 2000);
  assert.equal(q.duty_choice.verdict, 'preference');
});

test('the ordinary rate wins when it is lower than the preferential one', () => {
  const q = quote(lineWith(5000, 4000, 'اتفاقيه بريطانيا'), { invoice: 1000, origin: 'GB', agreements: ag });
  const duty = applied(q);
  assert.equal(duty.length, 1);
  assert.equal(duty[0].rate_bps, 4000);
  assert.equal(q.duty_choice.verdict, 'ordinary');
  assert.match(q.duty_choice.why, /ordinary rate is lower/);
});

test('an origin the coverage file does not list under the agreement gets no preference', () => {
  const q = quote(lineWith(2000, 4000, 'اتفاقيه بريطانيا'), { invoice: 1000, origin: 'DE', agreements: ag });
  assert.equal(applied(q)[0].rate_bps, 4000);
  assert.equal(q.duty_choice, null);
  const v = q.agreement_verdicts.find((x) => x.state === 'not_party');
  assert.ok(v, 'the answer says the origin is not a party');
  assert.match(v.why, /DE is not an origin the coverage file lists/);
});

test('a staged preference is not quoted as a flat rate', () => {
  const q = quote(lineWith(2000, 4000, 'حره افريقيه ب'), { invoice: 1000, origin: 'MA', agreements: ag });
  assert.equal(applied(q)[0].rate_bps, 4000);
  const v = q.agreement_verdicts.find((x) => x.state === 'staged');
  assert.ok(v, 'the answer says the preference is staged');
  assert.equal(v.preference, 'staged');
});

test('a partial preference is not quoted as a flat rate either', () => {
  const v = ag.verdictFor({ origin_scope: 'comesa' }, 'ET');
  assert.equal(v.state, 'partial');
  assert.equal(v.preference, 'partial');
  const q = quote(lineWith(1000, 4000, 'comesa'), { invoice: 1000, origin: 'ET', agreements: ag });
  assert.equal(applied(q)[0].rate_bps, 4000);
  assert.ok(q.agreement_verdicts.some((x) => x.state === 'partial'));
});

test('GSTP offers no preference and is not invented into coverage', () => {
  const q = quote(lineWith(1000, 4000, 'GSTP'), { invoice: 1000, origin: 'IN', agreements: ag });
  assert.equal(applied(q)[0].rate_bps, 4000);
  const v = q.agreement_verdicts.find((x) => x.state === 'unverified_agreement');
  assert.ok(v, 'GSTP is named as unverified, not turned into coverage');
  assert.equal(v.agreement, 'gstp');
});

test('the agreement name and its wording basis survive into the answer', () => {
  const q = quote(lineWith(2000, 4000, 'اتفاقيه بريطانيا'), { invoice: 1000, origin: 'GB', agreements: ag });
  const v = q.agreement_verdicts.find((x) => x.agreement === 'uk-egypt-association');
  assert.ok(v);
  assert.match(v.name_ar, /المملكة المتحدة/);
  assert.match(v.name_ar_basis, /Translation/);
  assert.equal(v.unverified_wording, true);
});

test('MERCOSUR does not cover Venezuela', () => {
  const q = quote(lineWith(1000, 4000, 'اتفاقية أمريكا اللاتينية الميركسور'), { invoice: 1000, origin: 'VE', agreements: ag });
  assert.equal(applied(q)[0].rate_bps, 4000);
  assert.ok(q.agreement_verdicts.some((x) => x.state === 'not_party'));
});

test('the agreement conditions are carried in the file words', () => {
  const v = ag.verdictFor({ origin_scope: 'اتفاقيه تركيا' }, 'TR');
  assert.equal(v.state, 'full');
  assert.ok(Array.isArray(v.conditions) && v.conditions.length > 0);
});
