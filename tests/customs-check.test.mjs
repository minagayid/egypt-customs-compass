// The inspector's check: a declared amount against the published rate, and a verdict.
//
// The rule the whole file holds: a check that compares nothing says so. Every branch that cannot
// produce a number is `cannot_check` with a reason, never a pass, and the tolerance that decided a
// match is written into the answer so the page can print the number it used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDeclaration, declaredDutyFrom, verdictOf, TOLERANCE } from '../lib/customs/check.mjs';
import { onRequestPost, onRequestGet } from '../functions/api/customs/check.js';

const answer = (components, extra = {}) => ({
  ok: true,
  line: { code: '8504.40.90', description_ar: 'أجهزة أخرى', citation: 'gazette 2022', effective_from: '2022-01-01' },
  estimate: {
    currency: 'EGP',
    customs_value: 10000,
    components,
    missing: [],
    ...extra,
  },
});

const duty = (amount, status = 'applied') => ({ component: 'duty', name: 'Import duty', rate_text: '5%', base: 10000, amount, status });
const vat = (amount) => ({ component: 'vat', name: 'VAT', rate_text: '14%', base: 10500, amount, status: 'applied' });

const post = (body, type = 'application/json') => new Request('https://atlasworkbench.pages.dev/api/customs/check', {
  method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('the published duty is the duty components the engine worked out, and nothing else', () => {
  const got = declaredDutyFrom(answer([duty(500), vat(1470)]));
  assert.equal(got.ok, true);
  assert.equal(got.amount, 500, 'VAT is not duty');
  assert.equal(got.currency, 'EGP');
  assert.equal(got.customs_value, 10000);
  assert.deepEqual(got.parts.map((p) => p.amount), [500]);
});

test('a rate that was not applied is not a number to check against', () => {
  const got = declaredDutyFrom(answer([duty(0, 'not_applied')]));
  assert.equal(got.ok, false);
  assert.equal(got.why, 'no_duty');
});

test('a market with no total says so instead of comparing', () => {
  const got = declaredDutyFrom({ ok: true, line: {}, estimate: null });
  assert.equal(got.ok, false);
  assert.equal(got.why, 'no_total');
});

test('a line that needs something the declaration did not give says what it needs', () => {
  const got = declaredDutyFrom(answer([], { missing: [{ needs: 'a quantity' }] }));
  assert.equal(got.ok, false);
  assert.match(got.message, /quantity/);
});

test('within the stated tolerance is a match, and the tolerance travels with it', () => {
  const v = verdictOf({ expected: 500, declared: 505, currency: 'EGP' });
  assert.equal(v.verdict, 'match');
  assert.equal(v.difference, 5);
  assert.equal(v.tolerance.percent, TOLERANCE.percent);
  assert.equal(v.tolerance.absolute, TOLERANCE.absolute);
  assert.equal(v.tolerance.amount, 5, '1% of 500 is 5, and that is the number the verdict used');
  assert.match(v.message, /within 5 EGP/);
});

test('outside the tolerance differs, and says which way', () => {
  const over = verdictOf({ expected: 500, declared: 900, currency: 'EGP' });
  assert.equal(over.verdict, 'differs');
  assert.equal(over.direction, 'over');
  assert.equal(over.difference, 400);
  const under = verdictOf({ expected: 500, declared: 100, currency: 'EGP' });
  assert.equal(under.direction, 'under');
  assert.match(under.message, /below/);
});

test('the absolute floor stops small change from reading as a discrepancy', () => {
  // 1% of 40 is 0.40, and one unit is larger, so a 0.75 difference on a small amount is a match.
  const v = verdictOf({ expected: 40, declared: 40.75, currency: 'EGP' });
  assert.equal(v.verdict, 'match');
  assert.equal(v.tolerance.amount, 1);
});

test('a number that is not a number, or a negative, is not a check', () => {
  assert.equal(verdictOf({ expected: 500, declared: null }).verdict, 'cannot_check');
  assert.equal(verdictOf({ expected: 500, declared: -1 }).why, 'negative');
  assert.equal(verdictOf({ expected: NaN, declared: 500 }).why, 'not_a_number');
});

test('the whole answer names the line it checked and the parts it added up', () => {
  const got = checkDeclaration(answer([duty(500), vat(1470)]), 500);
  assert.equal(got.verdict, 'match');
  assert.equal(got.expected, 500);
  assert.equal(got.declared, 500);
  assert.deepEqual(got.expected_parts.map((p) => p.name), ['Import duty']);
  const refused = checkDeclaration({ ok: true, estimate: null }, 500);
  assert.equal(refused.verdict, 'cannot_check');
  assert.equal(refused.why, 'no_total');
});

test('the route refuses a check with nothing to check, before it reads any tariff', async () => {
  const noDuty = await onRequestPost({ request: post({ input: '8504.40', value: { invoice: 100 } }), env: {} });
  assert.equal(noDuty.status, 400);
  assert.equal((await noDuty.json()).error.code, 'declared_duty_required');

  const negative = await onRequestPost({ request: post({ input: '8504.40', declared: { duty: -5 } }), env: {} });
  assert.equal(negative.status, 400);

  const noInput = await onRequestPost({ request: post({ declared: { duty: 5 } }), env: {} });
  assert.equal(noInput.status, 400);
  assert.equal((await noInput.json()).error.code, 'input_required');

  const wrongType = await onRequestPost({ request: post({ input: 'x', declared: { duty: 5 } }, 'text/plain'), env: {} });
  assert.equal(wrongType.status, 415);

  const notJson = await onRequestPost({ request: post('{nope'), env: {} });
  assert.equal(notJson.status, 400);

  const get = await onRequestGet();
  assert.equal(get.status, 405);
});
