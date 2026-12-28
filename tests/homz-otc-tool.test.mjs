// The medicine gate as a tool, so a model can ask and cannot answer.
//
// A medicine may reach the person only when it is over the counter and that has been verified from a
// source somebody read. The list is empty, so the honest state is that nothing is released - and the
// point of putting it behind the executor is that no argument a model can send changes that. These
// tests hold the two halves: the tool returns the gate's own answer, and the gate's answer is no.
import test from 'node:test';
import assert from 'node:assert/strict';

import { OTC_ENTRIES, otcStatus } from '../lib/homz/otc-eg.mjs';
import { executeToolCall } from '../lib/homz/tool-call.mjs';

const ask = (args) => executeToolCall(JSON.stringify({ name: 'check_otc', arguments: args }));

test('the list is empty, and the tool says so for ordinary names', () => {
  assert.deepEqual(OTC_ENTRIES, []);
  for (const name of ['paracetamol', 'Panadol', 'ibuprofen', 'metformin', 'أموكسيسيلين']) {
    const out = ask({ name });
    assert.equal(out.ok, true, name);
    assert.equal(out.result.status, 'unknown', name);
    assert.equal(out.result.reason, 'not_listed', name);
  }
});

test('the tool returns the gate\'s own answer, not a copy of it', () => {
  const out = ask({ name: 'paracetamol' });
  assert.deepEqual(out.result, otcStatus('paracetamol'));
});

test('a model cannot release a medicine by sending an argument', () => {
  for (const extra of [{ released: true }, { status: 'otc' }, { basis: 'otc' }, { entry: { generic: 'paracetamol', basis: 'otc' } }]) {
    const out = ask({ name: 'paracetamol', ...extra });
    assert.equal(out.ok, false, JSON.stringify(extra));
    assert.equal(out.refused, 'unknown-argument', JSON.stringify(extra));
  }
});

test('an empty or unreadable name is refused rather than asked about', () => {
  for (const name of ['', '   ', 42, null, ['paracetamol']]) {
    const out = ask({ name });
    assert.equal(out.ok, false, String(name));
    assert.equal(out.refused, 'bad-argument', String(name));
  }
});
