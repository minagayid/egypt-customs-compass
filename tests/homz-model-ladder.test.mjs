// The provider ladder: a spent rung is skipped, visitors keep their share, and no provider's words
// reach a visitor.
//
// The free Workers AI allowance ran out on 25 December before a measurement could make its first
// call, because it belongs to the whole Cloudflare account. The fix is not a bigger allowance, it
// is a ladder whose ceilings this code knows: Workers AI first, then the free Groq key, then the
// free OpenRouter route, each with a daily limit, each skipped once it is spent, and a visitor's
// slice protected from measurements.
import test from 'node:test';
import assert from 'node:assert/strict';

import { RUNGS, ladderFor, markExhausted, noteUse, budgetReport, share, reserve } from '../functions/api/homz/ladder.mjs';
import { failureBody, ModelError } from '../functions/api/homz/model.mjs';

function fakeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    _store: store,
  };
}

const ALL = { AI: { run: async () => ({}) }, GROQ_API_KEY: 'g'.repeat(40), OPENROUTER_API_KEY: 'o'.repeat(40) };

test('the ladder is ordered cheapest first and each rung has a known ceiling', () => {
  assert.deepEqual(RUNGS.map((r) => r.name), ['workers-ai', 'groq', 'openrouter']);
  for (const rung of RUNGS) assert.ok(rung.ceiling > 0, rung.name + ' has no ceiling');
});

test('a rung that is spent for the day is skipped before it is called', async () => {
  const kv = fakeKv();
  const before = await ladderFor(ALL, kv, 'case');
  assert.deepEqual(before.map((r) => r.name), ['workers-ai', 'groq', 'openrouter']);
  await markExhausted(kv, 'workers-ai');
  const after = await ladderFor(ALL, kv, 'case');
  assert.deepEqual(after.map((r) => r.name), ['groq', 'openrouter']);
});

test('a measurement gets a slice, and the visitors keep the rest', async () => {
  const kv = fakeKv();
  const workers = RUNGS.find((r) => r.name === 'workers-ai');
  assert.ok(share(workers, 'measurement') < share(workers, 'case'));
  // Spend the measurement's slice of the Workers AI rung: a measurement may not use it, a case may.
  const slice = share(workers, 'measurement');
  await noteUse(kv, 'workers-ai', 'case');
  await kv.put('model_use:workers-ai:' + new Date().toISOString().slice(0, 10), String(slice));
  const forMeasurement = await ladderFor(ALL, kv, 'measurement');
  const forCase = await ladderFor(ALL, kv, 'case');
  assert.ok(!forMeasurement.some((r) => r.name === 'workers-ai'));
  assert.ok(forCase.some((r) => r.name === 'workers-ai'));
});

test('with every rung spent the ladder is empty, and the caller falls back to the floor', async () => {
  const kv = fakeKv();
  for (const rung of RUNGS) await markExhausted(kv, rung.name);
  assert.deepEqual(await ladderFor(ALL, kv, 'case'), []);
});

test('the report says what is left, in numbers, and names no provider text', async () => {
  const kv = fakeKv();
  const rows = await budgetReport(ALL, kv);
  assert.equal(rows.length, RUNGS.length);
  for (const row of rows) {
    assert.equal(typeof row.ceiling, 'number');
    assert.equal(typeof row.used, 'number');
    assert.ok(!('detail' in row));
  }
});

test('a visitor never sees the provider talking to us', () => {
  const failure = failureBody(new ModelError('quota', 'you have used up your daily free allocation of 10,000 neurons, please upgrade to Workers Paid'));
  assert.equal(failure.status, 429);
  assert.equal(failure.body.error, 'quota_exhausted');
  assert.ok(!('detail' in failure.body), 'the provider detail must not travel in the body');
  assert.ok(!/neurons|Cloudflare|upgrade/i.test(failure.body.message), 'the message is ours, not theirs');
  assert.ok(/allowance/i.test(failure.body.message));
});

test('the cost is reserved before the call, so two in flight cannot both pass the same check', async () => {
  const kv = fakeKv();
  const workers = RUNGS.find((r) => r.name === 'workers-ai');
  // Fill the measurement slice exactly, by reservation rather than by a completed call.
  const calls = Math.floor(share(workers, 'measurement') / workers.perCall);
  for (let i = 0; i < calls; i++) await reserve(kv, 'workers-ai');
  const forMeasurement = await ladderFor(ALL, kv, 'measurement');
  assert.ok(!forMeasurement.some((r) => r.name === 'workers-ai'), 'a reserved slice is not available to a second measurement');
  // A failed call keeps its reservation on purpose: over-counting makes the ladder more
  // conservative, and a refund is a second racing write on a counter with no atomic increment.
  assert.ok(!(await ladderFor(ALL, kv, 'measurement')).some((r) => r.name === 'workers-ai'));
});
