import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveRate, createFxResolver, CURRENCIES } from '../lib/customs/fx.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';
import { handleFx } from '../functions/api/customs/fx.js';

/* The rule these tests hold: a rate comes from a source that names itself, or
   there is no rate. Nothing in the money path may fall back to a number someone
   typed in, and a foreign value may never be converted at a rate the answer
   cannot show. */

const cbeBody = [{ date: '2026-12-17', base: 'USD', quote: 'EGP', rate: 54.15305 }];

function fakeFetch(plan) {
  const calls = [];
  const impl = async (url) => {
    calls.push(String(url));
    const step = plan.shift();
    if (!step) throw new Error('no more answers planned');
    if (step instanceof Error) throw step;
    if (typeof step === 'number') return new Response('nope', { status: step });
    return new Response(JSON.stringify(step), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  impl.calls = calls;
  return impl;
}

test('the Central Bank of Egypt quote is read first, with its date and publisher', async () => {
  const fetchImpl = fakeFetch([cbeBody]);
  const got = await resolveRate('USD', 'EGP', { fetchImpl });
  assert.equal(got.ok, true);
  assert.equal(got.rate, 54.15305);
  assert.equal(got.as_of, '2026-12-17');
  assert.equal(got.source.id, 'frankfurter-cbe');
  assert.equal(got.fallback, false);
  assert.match(fetchImpl.calls[0], /providers=cbe/);
});

test('a currency the Central Bank of Egypt does not quote falls through to the blend, not to a guess', async () => {
  const fetchImpl = fakeFetch([[], [{ date: '2026-12-17', base: 'AUD', quote: 'EGP', rate: 34.7 }]]);
  const got = await resolveRate('AUD', 'EGP', { fetchImpl });
  assert.equal(got.ok, true);
  assert.equal(got.rate, 34.7);
  assert.equal(got.source.id, 'frankfurter-blend');
  assert.equal(got.fallback, true);
  assert.deepEqual(got.tried, ['frankfurter-cbe: no rate for AUD/EGP']);
});

test('when the first source is down the second open access source answers, with its attribution', async () => {
  const fetchImpl = fakeFetch([
    503,
    [],
    { result: 'success', base_code: 'EUR', time_last_update_utc: 'Thu, 17 Dec 2026 00:02:32 +0000', rates: { EGP: 57.9 } },
  ]);
  const got = await resolveRate('EUR', 'EGP', { fetchImpl });
  assert.equal(got.ok, true);
  assert.equal(got.rate, 57.9);
  assert.equal(got.as_of, '2026-12-17');
  assert.equal(got.source.id, 'er-api');
  assert.equal(got.source.attribution.text, 'Rates By Exchange Rate API');
});

test('no source answering means no rate at all, and the failure says what was tried', async () => {
  const fetchImpl = fakeFetch([new Error('socket hang up'), 500, { result: 'error' }]);
  const got = await resolveRate('USD', 'EGP', { fetchImpl });
  assert.equal(got.ok, false);
  assert.equal(got.error.code, 'fx_unavailable');
  assert.equal(got.error.tried.length, 3);
});

test('the pair and the currency are checked before anything is fetched', async () => {
  const fetchImpl = fakeFetch([]);
  assert.equal((await resolveRate('EGP', 'EGP', { fetchImpl })).error.code, 'fx_bad_pair');
  assert.equal((await resolveRate('XYZ', 'EGP', { fetchImpl })).error.code, 'fx_currency_not_supported');
  assert.equal((await resolveRate('USD', 'GBP', { fetchImpl })).error.code, 'fx_quote_not_supported');
  assert.equal(fetchImpl.calls.length, 0);
  assert.ok(CURRENCIES.includes('USD') && CURRENCIES.includes('CNY'));
});

test('the resolver answers from the edge cache on the second ask, and only caches an answer', async () => {
  const store = new Map();
  const cacheStore = {
    async match(key) { const hit = store.get(key.url); return hit ? new Response(hit, { headers: { 'content-type': 'application/json' } }) : undefined; },
    async put(key, res) { store.set(key.url, await res.text()); },
  };
  const fetchImpl = fakeFetch([cbeBody]);
  const resolve = createFxResolver({ cacheStore, fetchImpl });
  const first = await resolve('USD', 'EGP');
  const second = await resolve('USD', 'EGP');
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  assert.equal(second.rate, first.rate);
  assert.equal(fetchImpl.calls.length, 1);

  const empty = new Map();
  const failing = createFxResolver({
    cacheStore: {
      async match(key) { const hit = empty.get(key.url); return hit ? new Response(hit) : undefined; },
      async put(key, res) { empty.set(key.url, await res.text()); },
    },
    fetchImpl: fakeFetch([500, 500, 500]),
  });
  const bad = await failing('EUR', 'EGP');
  assert.equal(bad.ok, false);
  assert.equal(empty.size, 0, 'a failure is never cached as if it were a rate');
});

test('the rate route answers with the currency list and refuses a pair it does not convert', async () => {
  const list = await handleFx(new Request('https://example.test/api/customs/fx'), async () => { throw new Error('should not be called'); });
  const listed = await list.json();
  assert.equal(listed.ok, true);
  assert.ok(listed.currencies.includes('USD'));

  const bad = await handleFx(new Request('https://example.test/api/customs/fx?base=USD&quote=GBP'), async () => ({ ok: false, error: { code: 'fx_quote_not_supported' } }));
  assert.equal(bad.status, 400);

  const down = await handleFx(new Request('https://example.test/api/customs/fx?base=USD&quote=EGP'), async () => ({ ok: false, error: { code: 'fx_unavailable' } }));
  assert.equal(down.status, 503);

  const ok = await handleFx(new Request('https://example.test/api/customs/fx?base=USD&quote=EGP'), async () => ({
    ok: true, base: 'USD', quote: 'EGP', rate: 54.15, as_of: '2026-12-17', source: { name: 'Central Bank of Egypt (Frankfurter)' },
  }));
  const body = await ok.json();
  assert.equal(body.rate, 54.15);
  assert.equal(body.cache_seconds, 3600);
});

// ---- the money path -------------------------------------------------------

const line = {
  code: '8518.30.00',
  ar: 'سماعات أذن',
  en: 'Headphones',
  citation: 'Egyptian customs tariff, chapter 85',
  effective_from: '2026-01-01',
  components: [
    { component: 'duty', method: 'ad_valorem', rate_bps: 1000, raw: '10%' },
    { component: 'vat', method: 'ad_valorem', rate_bps: 1400, raw: '14% من القيمة + ر.ض' },
  ],
};

const classifier = {
  async byCode() { return { status: 'code', lines: [line] }; },
  async byText() { return { status: 'text', candidates: [{ code: line.code, ar: line.ar, score: 1 }] }; },
};

const chapter = { lines: [line] };
const getChapter = async () => chapter;

test('the citation the page prints is a code the box can read back', async () => {
  const seen = [];
  const recorder = {
    async byCode(code) { seen.push(code); return { status: 'code', lines: [line] }; },
    async byText() { return { status: 'text', candidates: [] }; },
  };
  const answer = await handleEstimate(
    { input: '39/26/90/90/15', kind: 'text' },
    { classifier: recorder, getChapter, resolveFx: async () => ({ ok: true, rate: 1 }) },
  );
  assert.deepEqual(seen, ['39/26/90/90/15'], 'the authority grouping reaches the code reader');
  assert.equal(answer.ok, true);
});

test('a code typed with its dots and spaces is read as a code, not as words', async () => {
  const answer = await handleEstimate(
    { input: '8518.30.00', kind: 'text' },
    { classifier, getChapter, resolveFx: async () => ({ ok: true, rate: 1 }) },
  );
  assert.equal(answer.ok, true);
  assert.equal(answer.line.code, '8518.30.00', 'the box posts kind=text for whatever is typed');
});

test('a value in dollars is converted at the live rate, and the answer carries the rate it used', async () => {
  const answer = await handleEstimate(
    { input: '8518.30.00', value: { invoice: 100, freight: 20, insurance: 0, currency: 'USD' } },
    {
      classifier,
      getChapter,
      resolveFx: async () => ({ ok: true, base: 'USD', quote: 'EGP', rate: 50, as_of: '2026-12-17', source: { name: 'Central Bank of Egypt (Frankfurter)', url: 'https://api.frankfurter.dev/v2/rates', licence: 'open' } }),
    },
  );
  assert.equal(answer.ok, true);
  assert.equal(answer.fx.base, 'USD');
  assert.equal(answer.fx.rate, 50);
  assert.equal(answer.fx.given.invoice, 100);
  assert.equal(answer.fx.converted.invoice, 5000);
  assert.equal(answer.estimate.customs_value, 6000);
  assert.equal(answer.estimate.components.find((c) => c.component === 'duty').amount, 600);
  // VAT is on the value plus duty: 14% of 6,600.
  assert.equal(answer.estimate.components.find((c) => c.component === 'vat').amount, 924);
  assert.equal(answer.estimate.total_charges, 1524);
  assert.ok(answer.assumptions.some((a) => /1 USD = 50 EGP/.test(a)), 'the rate is stated with the money');
  assert.ok(answer.assumptions.some((a) => /authority sets the rate/.test(a)), 'the declaration rate is not the reference rate');
});

test('a value in a foreign currency with no rate is not converted and no amount is shown', async () => {
  const answer = await handleEstimate(
    { input: '8518.30.00', value: { invoice: 100, currency: 'USD' } },
    { classifier, getChapter, resolveFx: async () => ({ ok: false, error: { code: 'fx_unavailable', tried: ['x'] } }) },
  );
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'fx_unavailable');
  assert.equal(answer.estimate, undefined);
});

test('a value already in EGP never asks for a rate', async () => {
  let asked = 0;
  const answer = await handleEstimate(
    { input: '8518.30.00', value: { invoice: 1000, currency: 'EGP' } },
    { classifier, getChapter, resolveFx: async () => { asked += 1; return { ok: true, rate: 1 }; } },
  );
  assert.equal(answer.ok, true);
  assert.equal(asked, 0);
  assert.equal(answer.fx, null);
  assert.equal(answer.estimate.customs_value, 1000);
});

// ---- an Arabic label inside an English sentence --------------------------

import { isolateArabic } from '../lib/customs/estimate.mjs';

test('an Arabic label keeps its own direction inside an English sentence', async () => {
  const line = 'Import duty — ضريبة الوارد: 30% on the customs value 3,357.49 EGP';
  const out = isolateArabic(line);
  // The label is one right-to-left run, and the colon and the rate stay outside it.
  assert.ok(out.includes('\u2067ضريبة الوارد\u2069:'), 'the label is isolated, the colon is not');
  assert.ok(out.startsWith('Import duty — '), 'the English order is untouched');
  assert.ok(out.endsWith('30% on the customs value 3,357.49 EGP'), 'the rate stays where it was written');
  // Nothing to isolate is left alone.
  assert.equal(isolateArabic('no arabic here 30%'), 'no arabic here 30%');
  // A bracket the publisher wrote stays inside the run, so it wraps the Arabic.
  const vat = isolateArabic('VAT: 14% (من القيمة + ر.ض.جمركية) on the value plus duty');
  assert.ok(vat.includes('\u2067(من القيمة + ر.ض.جمركية)\u2069'), vat);
});

test('the answer the page prints has its Arabic labels isolated', async () => {
  const answer = await handleEstimate(
    { input: '8518.30.00', value: { invoice: 1000, currency: 'EGP' } },
    { classifier, getChapter, resolveFx: async () => ({ ok: false }) },
  );
  assert.equal(answer.ok, true);
  const rows = answer.breakdown.join('\n');
  assert.ok(rows.includes('\u2067'), 'a breakdown row carries an isolated Arabic label');
  assert.ok(!/\u2067[^\u2069]*$/.test(rows), 'every isolate is closed');
});
