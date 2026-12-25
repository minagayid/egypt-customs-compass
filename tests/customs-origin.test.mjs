// The exporter's question: does the destination's line carry a rate for my origin?
//
// The rule: a preference is never asserted from an origin typed into a box. The coverage file
// decides, and anything unknown is `cannot_say` with a reason rather than a rate nobody checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { originAnswer } from '../lib/customs/origin.mjs';
import { onRequestPost, onRequestGet } from '../functions/api/customs/origin.js';

const line = (rows) => ({
  code: '8504.40.90', description_ar: 'أجهزة أخرى', citation: 'tariff', effective_from: '2022-01-01',
  components: rows,
});
const dutyRow = (rate, scope = null) => ({ component: 'duty', rate_text: rate, rate_percent: 5, origin_scope: scope });
const answer = (rows, extra = {}) => ({
  ok: true, jurisdiction: 'GB', line: line(rows), as_of: '2022-01-01',
  agreements: [], duty_choice: null, ...extra,
});

const post = (body, type = 'application/json') => new Request('https://atlasworkbench.pages.dev/api/customs/origin', {
  method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('a preference the coverage file lists is a qualifies, with the agreement named', () => {
  const got = originAnswer(answer([dutyRow('5%'), dutyRow('0%', 'EU')], {
    agreements: [{ agreement: 'EU Association Agreement', state: 'applied', why: 'listed for EG' }],
    duty_choice: { verdict: 'preferential', why: 'the agreement rate is lower' },
  }), { origin: 'EG' });
  assert.equal(got.verdict, 'qualifies');
  assert.equal(got.origin, 'EG');
  assert.equal(got.agreements[0].agreement, 'EU Association Agreement');
  assert.equal(got.rates.length, 2, 'both printed duty rows travel with the answer');
  assert.match(got.note, /not an origin ruling/);
});

test('an origin the line does not list does not qualify, and the reason is the coverage file\'s', () => {
  const got = originAnswer(answer([dutyRow('5%'), dutyRow('0%', 'EU')], {
    agreements: [{ agreement: 'EU', state: 'not_party', why: 'CN is not an origin the coverage file lists for EU' }],
  }), { origin: 'CN' });
  assert.equal(got.verdict, 'does_not_qualify');
  assert.match(got.message, /CN/);
});

test('a line that prints no preference says so, rather than staying silent', () => {
  const got = originAnswer(answer([dutyRow('5%')]), { origin: 'EG' });
  assert.equal(got.verdict, 'no_preference_printed');
  assert.match(got.message, /one rate and no agreement row/);
});

test('a staged or unverified agreement is not a preference', () => {
  const got = originAnswer(answer([dutyRow('5%')], {
    agreements: [{ agreement: 'UK', state: 'staged', why: 'the preference is staged, not one flat rate' }],
  }), { origin: 'EG' });
  assert.equal(got.verdict, 'does_not_qualify');
  assert.match(got.message, /staged/);
});

test('a line that could not be read, or several that fit, is cannot_say', () => {
  assert.equal(originAnswer({ ok: false, error: { code: 'no_match', message: 'nothing matches' } }).verdict, 'cannot_say');
  const choice = originAnswer({ ok: true, needs_choice: true, candidates: [{ code: '1' }] });
  assert.equal(choice.why, 'needs_choice');
  assert.equal(choice.candidates.length, 1);
});

test('an ordinary row\'s scope is not a preference, and the walk is why this test exists', () => {
  /* On the served build a plain Egyptian line answered cannot_say for both origins because its
   * ordinary duty row carries origin_scope "as-published", which the first cut read as a
   * preference it could not settle. A line with no agreement rows prints no preference. */
  const got = originAnswer(answer([dutyRow('صفر', 'as-published')]), { origin: 'EG' });
  assert.equal(got.verdict, 'no_preference_printed');
  assert.match(got.message, /one rate and no agreement row/);
});

test('the route refuses an answer that would be about nothing in particular', async () => {
  const noOrigin = await onRequestPost({ request: post({ input: '8504.40', jurisdiction: 'GB' }), env: {} });
  assert.equal(noOrigin.status, 400);
  assert.equal((await noOrigin.json()).error.code, 'origin_required');

  const short = await onRequestPost({ request: post({ input: '8504.40', origin: 'E' }), env: {} });
  assert.equal(short.status, 400);

  const noInput = await onRequestPost({ request: post({ origin: 'EG' }), env: {} });
  assert.equal(noInput.status, 400);
  assert.equal((await noInput.json()).error.code, 'input_required');

  const wrongType = await onRequestPost({ request: post({ input: 'x', origin: 'EG' }, 'text/plain'), env: {} });
  assert.equal(wrongType.status, 415);

  const get = await onRequestGet();
  assert.equal(get.status, 405);
});
