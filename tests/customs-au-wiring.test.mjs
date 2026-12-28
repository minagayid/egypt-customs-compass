// Australia through the same route as Egypt: the handler takes the country, the
// store loads that country's chapters, and the answer is built from that
// country's components. The tests here are about the wiring, so the classifier
// is a stub that hands back the store's own line for a code.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { handleEstimate } from '../lib/customs/handler.mjs';
import { createLocalStore } from '../lib/customs/store-local.mjs';

const auHeadings = JSON.parse(fs.readFileSync(new URL('../data/customs/headings-au.json', import.meta.url))).headings;
const auStore = createLocalStore({ egDir: new URL('../data/tariffs/au/chapters', import.meta.url).pathname, headings: auHeadings });

function depsFor(jurisdiction = 'AU', extra = {}) {
  const store = jurisdiction === 'AU' ? auStore : null;
  const classifier = {
    async byCode(code) {
      const data = await store(code.slice(0, 2));
      const lines = data.lines.filter((l) => l.code === code);
      return lines.length ? { status: 'code', lines } : { status: 'no_line', lines: [] };
    },
    async byText() { return { status: 'no_match', candidates: [] }; },
  };
  return { classifier, getChapterFor: () => store, env: {}, ...extra };
}

const money = (n) => Math.round(n * 100) / 100;

test('an Australian code is priced in AUD with GST and the processing charge named', async () => {
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 20000, freight: 500, insurance: 100, currency: 'AUD' } },
    depsFor(),
  );
  assert.equal(answer.ok, true);
  assert.equal(answer.jurisdiction, 'AU');
  const estimate = answer.estimate;
  assert.ok(estimate, 'a total is computed');
  assert.equal(estimate.currency, 'AUD');
  const byName = Object.fromEntries(estimate.components.map((c) => [c.component, c]));
  assert.equal(byName.duty.amount, money(20000 * 0.05));
  assert.equal(byName.vat.amount, money((20600 + byName.duty.amount) * 0.10));
  assert.equal(byName.fixed_charge.amount, 152, 'over A$10,000 pays A$152');
  assert.equal(estimate.total_charges, money(byName.duty.amount + byName.vat.amount + 152));
  assert.equal(estimate.customs_value,20000);
  assert.equal(estimate.complete,false);
  assert.equal(estimate.landed_total,null);
  assert.equal(estimate.partial_landed_total, money(20600 + estimate.total_charges));
  assert.match(answer.headline,/subtotal.*Not a full landed total/i);
  assert.match(answer.excludes.join(' '),/A\$48 air or A\$71 sea/);
  assert.match(answer.excludes.join(' '),/A\$90 or A\$192/);
  assert.match(answer.assumptions.join(' '),/customs value.*overseas freight/);
});

test('the GST and the processing charge carry their own sources and dates', async () => {
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 20000, currency: 'AUD' } },
    depsFor(),
  );
  const byName = Object.fromEntries(answer.sources.map((c) => [c.component, c]));
  assert.equal(byName.vat.name_en, 'Goods and services tax');
  assert.match(byName.vat.citation, /Goods and Services Tax\) Act 1999/);
  assert.match(byName.vat.citation, /14 September 2026/);
  assert.equal(byName.fixed_charge.amount, 152);
  assert.match(byName.fixed_charge.citation, /Import Processing Charge/);
  assert.match(byName.duty.citation, /Customs Tariff Act 1995/);
});

test('the answer says WET and luxury car tax are not computed, and why', async () => {
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 20000, currency: 'AUD' } },
    depsFor(),
  );
  const text = answer.excludes.join(' | ');
  assert.match(text, /wine equalisation tax/i);
  assert.match(text, /luxury car tax/i);
  assert.match(text, /anti-dumping/i);
  assert.ok(answer.notes.some((n) => /not an assessment/i.test(n)), 'provisional is stated');
});

test('a wine line refuses a total and names the tax', async () => {
  const answer = await handleEstimate(
    { input: '2204102121', kind: 'code', jurisdiction: 'AU', value: { invoice: 1200, currency: 'AUD' } },
    depsFor(),
  );
  assert.equal(answer.ok, true);
  assert.equal(answer.estimate, null, 'no total for wine');
  assert.ok(answer.notes.some((n) => /wine equalisation tax at 29%/.test(n)), 'the refusal names the tax and its rate');
});

test('a value in EGP is converted to AUD and the rate travels back', async () => {
  const resolveFx = async (base, quote) => ({ ok: true, rate: 0.05, as_of: '2026-12-21', source: { name: 'test' } });
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 200000, currency: 'EGP' } },
    depsFor('AU', { resolveFx }),
  );
  assert.equal(answer.ok, true);
  assert.equal(answer.fx.base, 'EGP');
  assert.equal(answer.fx.quote, 'AUD');
  assert.equal(answer.fx.converted.invoice, 10000);
  assert.equal(answer.estimate.currency, 'AUD');
});

test('a value already in AUD is used as given, with no conversion', async () => {
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 5000, currency: 'AUD' } },
    depsFor(),
  );
  assert.equal(answer.fx, null);
  assert.equal(answer.estimate.customs_value, 5000);
});

test('a small consignment refuses a misleading border total', async () => {
  const answer = await handleEstimate(
    { input: '8501100032', kind: 'code', jurisdiction: 'AU', value: { invoice: 900, currency: 'AUD' } },
    depsFor(),
  );
  assert.equal(answer.estimate,null);
  assert.match(answer.notes.join(' '),/A\$1,000 or less.*vendor GST/i);
  assert.match(answer.headline,/No total/);
});

test('an unsupported country still says only two countries price a line', async () => {
  const answer = await handleEstimate({ input: '8501100032', kind: 'code', jurisdiction: 'US' }, depsFor());
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'jurisdiction_not_ready');
  assert.match(answer.error.message, /Egypt and Australia/);
});

test('IPC threshold uses customs value, not freight and insurance', async () => {
  const low = await handleEstimate({ input: '8501100032', kind: 'code', jurisdiction:'AU', value:{invoice:1000,freight:200,insurance:10,currency:'AUD'} }, depsFor());
  assert.equal(low.estimate,null);
  const high = await handleEstimate({ input: '8501100032', kind: 'code', jurisdiction:'AU', value:{invoice:9900,freight:200,insurance:10,currency:'AUD'} }, depsFor());
  assert.equal(high.estimate.components.find(c=>c.component==='fixed_charge').amount,50);
  const exact = await handleEstimate({ input: '8501100032', kind: 'code', jurisdiction:'AU', value:{invoice:10000,freight:200,currency:'AUD'} }, depsFor());
  assert.equal(exact.estimate.components.find(c=>c.component==='fixed_charge').amount,152);
});
test('freight alone is not a declared customs value', async () => {
  const answer = await handleEstimate({input:'8501100032',kind:'code',jurisdiction:'AU',value:{invoice:0,freight:1200,currency:'AUD'}},depsFor());
  assert.equal(answer.estimate,null);
  assert.match(answer.notes.join(' '),/not freight or insurance alone/);
});
