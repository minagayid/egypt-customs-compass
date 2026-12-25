// An amount is a number the reader typed, or the answer refuses.
//
// The audit found Number() doing the reading: true became 1, [5] became 5, "-100" became a
// negative invoice that was priced as if it were 100, and "abc" became NaN and travelled
// into a total. A malformed amount silently becoming zero is the same class of defect as a
// page that repaints a number the engine gave it: the reader sees a figure nobody computed.

import test from 'node:test';
import assert from 'node:assert/strict';

import { depsFor } from '../scripts/customs-benchmark.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const ask = (value) => handleEstimate({
  input: '8517140010', kind: 'code', jurisdiction: 'EG', value,
}, depsFor('EG'));

for (const [label, value] of [
  ['a boolean', { invoice: true }],
  ['an array', { invoice: [5] }],
  ['a negative amount', { invoice: -100 }],
  ['a negative amount as text', { invoice: '-100' }],
  ['a word', { invoice: 'abc' }],
  ['a number past the bound', { invoice: 1000000001 }],
]) {
  test(`the answer refuses ${label}`, async () => {
    const a = await ask(value);
    assert.equal(a.ok, false);
    assert.equal(a.error.code, 'bad_amount');
    assert.equal(a.error.field, 'invoice');
  });
}

test('a plain amount as text is still an amount', async () => {
  const a = await ask({ invoice: '1000', freight: '100', insurance: '10', currency: 'EGP' });
  assert.equal(a.ok, true);
  assert.equal(a.estimate.customs_value, 1110);
  assert.equal(a.estimate.total_charges, 351.54);
});

test('a price read off a page is suggested, never invoiced', async () => {
  const deps = depsFor('EG');
  const withLink = {
    ...deps,
    readLink: async () => ({
      ok: true,
      tried: ['fetch'],
      page: { text: 'هواتف اخرى لشبكات التليفون المحمول', price: { amount: 999, currency: 'EGP', as_printed: '999.00 EGP' } },
    }),
  };
  const a = await handleEstimate({ input: 'https://example.com/p/1', kind: 'link', jurisdiction: 'EG' }, withLink);
  assert.equal(a.ok, true);
  assert.equal(a.value.kind, 'page_suggested');
  assert.equal(a.value.amount, 999);
  assert.equal(a.estimate, null, 'a page price is not an invoice, so nothing is priced from it');
});
