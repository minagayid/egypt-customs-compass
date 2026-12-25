// A treatment the reader names has to reach the rate that is priced.
//
// The page has always listed the rates an agreement prints for a line, and never sent the
// agreement it was listing. So "origin not given" was structural rather than a missing
// country: the ordinary rate was the only answer the route could give, for every Canadian
// estimate since the market shipped. These tests hold the other end of it: the route accepts
// a treatment, prices that agreement's row, and leaves the ordinary rate alone when the
// agreement prints no row for the line or its shard cannot be read.

import test from 'node:test';
import assert from 'node:assert/strict';

import { depsFor } from '../scripts/customs-benchmark.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

/* The real United States Tariff row for 01051121 in chapter 1: free, against an ordinary
   rate of 0.86 cents each. The two differ, which is the whole point - a treatment that
   leaves the answer alone proves nothing. */
const PREF = {
  component: 'duty', regime: 'preferential', origin_scope: 'UST', method: 'exempt',
  rate_bps: null, raw_rate_text: 'Free', national_code: '01051121', jurisdiction: 'CA',
  valuation_base: 'customs-value', origin_evidence_required: 1, eligibility_note: null,
};

function stubFetch(rows) {
  const seen = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    seen.push(u);
    if (/\.pref-ust\.json$/.test(u)) return { ok: true, status: 200, json: async () => rows };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return seen;
}

const applied = (answer) => answer.rates.parts.find((p) => p.applied) || {};
const ask = (extra, deps) => handleEstimate({ input: '01051121', kind: 'code', jurisdiction: 'CA', ...extra }, deps);

test('a named treatment is the row that gets priced', async () => {
  const seen = stubFetch([PREF]);
  const deps = depsFor('CA');
  const plain = await ask({}, deps);
  const named = await ask({ treatment: 'UST' }, deps);

  assert.equal(plain.ok, true);
  assert.equal(named.ok, true);
  assert.equal(applied(plain).origin_scope, 'most-favoured-nation');
  assert.equal(String(applied(plain).rate_text), '0.86¢ each');
  assert.equal(applied(named).origin_scope, 'UST');
  assert.equal(String(applied(named).rate_text), 'Free');
  assert.notEqual(plain.headline, named.headline, 'the quote changes when the treatment changes');
  assert.ok(seen.some((u) => /ch-01\.pref-ust\.json$/.test(u)), 'the route asked for the treatment shard');
});

test('a treatment with no row for the line leaves the ordinary rate alone', async () => {
  stubFetch([]);
  const deps = depsFor('CA');
  const none = await ask({ treatment: 'MXT' }, deps);
  assert.equal(none.ok, true);
  assert.equal(applied(none).origin_scope, 'most-favoured-nation');
  assert.equal(String(applied(none).rate_text), '0.86¢ each');
  /* A right number beside a false sentence teaches the reader to trust the wrong half:
     the answer may not say the agreement's rate is the one shown when it is not. */
  const said = none.assumptions.join(' ');
  assert.doesNotMatch(said, /because you named MXT/);
  assert.match(said, /MXT prints no rate for this line, so the ordinary rate is the one shown/);
});

test('the answer says the agreement rate is shown only when it is', async () => {
  stubFetch([PREF]);
  const deps = depsFor('CA');
  const named = await ask({ treatment: 'UST' }, deps);
  const said = named.assumptions.join(' ');
  assert.match(said, /The UST rate is the one shown because you named UST/);
  assert.doesNotMatch(said, /prints no rate for this line/);
});

test('a treatment shard that cannot be read never invents a rate', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const deps = depsFor('CA');
  const a = await ask({ treatment: 'UST' }, deps);
  assert.equal(a.ok, true);
  assert.equal(applied(a).origin_scope, 'most-favoured-nation');
  assert.equal(String(applied(a).rate_text), '0.86¢ each');
});

test('a rate-only headline names the rate that applies, not every column', async () => {
  stubFetch([]);
  const deps = depsFor('CA');
  const a = await handleEstimate({ input: '01012100', kind: 'code', jurisdiction: 'CA' }, deps);
  assert.equal(a.ok, true);
  /* The line carries a General Tariff duty and an MFN duty; the answer is the MFN one,
     and printing both put 35% in front of a reader whose rate is Free. */
  assert.equal(a.headline, 'Line 01012100: Import duty Free.');
  assert.doesNotMatch(a.headline, /35%/);
});

test('a named agreement is the rate the rate-only headline names', async () => {
  stubFetch([PREF]);
  const deps = depsFor('CA');
  const a = await handleEstimate({ input: '01051121', kind: 'code', jurisdiction: 'CA', treatment: 'UST' }, deps);
  assert.equal(a.ok, true);
  assert.equal(a.headline, 'Line 01051121: Import duty Free under UST.');
});
