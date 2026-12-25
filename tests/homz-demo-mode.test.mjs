// The public deployment is a demonstration and must not become a store of real
// people's words. These tests are the proof, not the intention: a KV stub counts every
// write, and a submission of fictional data has to leave the counter at zero.
//
// The mode is a switch, not a removal, so the clinic deployment is tested here too:
// with HOMZ_MODE=clinic the same request does store, exactly once.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const { renderCase } = await import('../atlas-homz/homzdoctor/render.js');
const { onRequestPost: createCase } = await import('../functions/api/homz/cases.js');
const { onRequestPatch: updateCase } = await import('../functions/api/homz/case.js');
const { homzMode, putCase, putImage, deleteCase, DemoReadOnly } = await import('../functions/api/homz/_lib.mjs');

function countingEnv(mode) {
  const ops = [];
  const store = new Map();
  const env = {
    HOMZ_KV: {
      get: async (key) => { ops.push(['get', key]); return store.has(key) ? store.get(key) : null; },
      put: async (key, value) => { ops.push(['put', key]); store.set(key, value); },
      delete: async (key) => { ops.push(['delete', key]); store.delete(key); },
      list: async () => ({ keys: [], list_complete: true, cursor: null }),
      getWithMetadata: async () => ({ value: null, metadata: null }),
    },
  };
  if (mode) env.HOMZ_MODE = mode;
  const writes = () => ops.filter(([kind]) => kind === 'put' || kind === 'delete');
  return { env, ops, writes, store };
}

const intake = {
  story: 'FICTIONAL: dry cough for three days, worse at night, no fever',
  age: '18-64', duration: 'd3', severity: 3, meds: '', allergies: 'none',
};

const post = (body, path = '/api/homz/cases', method = 'POST') => new Request('https://atlasworkbench.pages.dev' + path, {
  method,
  headers: { 'content-type': 'application/json', origin: 'https://atlasworkbench.pages.dev' },
  body: JSON.stringify(body),
});

test('a deployment that says nothing about its mode is a demonstration', () => {
  assert.equal(homzMode({}), 'demo');
  assert.equal(homzMode({ HOMZ_MODE: '' }), 'demo');
  assert.equal(homzMode({ HOMZ_MODE: 'production' }), 'demo', 'an unknown mode must not fall through to storing');
  assert.equal(homzMode({ HOMZ_MODE: 'clinic' }), 'clinic');
});

test('a submission is answered and nothing is written', async () => {
  const { env, writes, ops } = countingEnv();
  const response = await createCase({ request: post({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake, medicines: 'defer' }), env, waitUntil: () => {} });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.demo, true);
  assert.equal(data.persisted, false);
  assert.equal(data.id, undefined, 'a demo response must not hand out a case id');
  assert.equal(data.token, undefined, 'a demo response must not hand out a token');
  assert.match(String(data.notice), /nothing was stored/i);
  assert.equal(data.case.triage.level, 'routine');
  assert.ok(data.case.story_read && data.case.story_read.duration, 'the sentence was still read');
  assert.deepEqual(writes(), [], 'a write happened on a demonstration deployment');
  assert.ok(ops.length <= 1, 'the route touched storage at all: ' + JSON.stringify(ops));
});

test('an urgent sentence is still screened and still stored nowhere', async () => {
  const { env, writes } = countingEnv();
  const response = await createCase({
    request: post({ intake: { ...intake, story: 'وجع في صدري وضيق نفس وعرق بارد من امبارح' }, medicines: 'defer' }),
    env, waitUntil: () => {},
  });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.case.triage.level, 'emergency', 'the warning line must still appear in a demonstration');
  assert.deepEqual(writes(), []);
});

test('a photograph is refused by name, not dropped in silence', async () => {
  const { env, writes } = countingEnv();
  const png = { data: 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64'), name: 'fictional.png', mime: 'image/png' };
  const response = await createCase({ request: post({ intake, images: [png], medicines: 'defer' }), env, waitUntil: () => {} });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.error, 'attachments_refused');
  assert.match(String(data.message), /nothing was stored/i);
  assert.deepEqual(writes(), []);
});

test('a stale page that posts an update is refused, not served', async () => {
  const { env, writes } = countingEnv();
  const response = await updateCase({
    request: post({ id: '11111111-2222-3333-4444-555555555555', token: 'fictional', intake }, '/api/homz/case', 'PATCH'),
    env,
  });
  const data = await response.json();
  assert.equal(response.status, 403);
  assert.equal(data.error, 'demo_read_only');
  assert.match(String(data.message), /does not store cases/i);
  assert.deepEqual(writes(), []);
});

test('the storage choke point refuses every write on its own, whatever route asked', async () => {
  const { env, writes } = countingEnv();
  await assert.rejects(() => putCase(env, { id: '11111111-2222-3333-4444-555555555555' }), DemoReadOnly);
  await assert.rejects(() => putImage(env, '11111111-2222-3333-4444-555555555555', 0, new Uint8Array([1]), 'image/png'), DemoReadOnly);
  await assert.rejects(() => deleteCase(env, '11111111-2222-3333-4444-555555555555'), DemoReadOnly);
  assert.deepEqual(writes(), []);
});

test('the clinic deployment stores, exactly once, so the gate is a switch and not a removal', async () => {
  const { env, writes } = countingEnv('clinic');
  const response = await createCase({ request: post({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake, medicines: 'defer' }), env, waitUntil: () => {} });
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.equal(data.demo, undefined);
  assert.ok(data.id && data.token, 'the clinic deployment must hand back a case');
  const puts = writes().filter(([kind, key]) => kind === 'put' && key.startsWith('case:'));
  assert.equal(puts.length, 1, 'expected exactly one case write, saw ' + JSON.stringify(writes()));
});


test('the fictional case does not present a clinical assessment action or model claim', async () => {
  const { env } = countingEnv();
  const response = await createCase({ request: post({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake, medicines: 'defer' }), env, waitUntil: () => {} });
  const { case: record } = await response.json();
  assert.equal(record.status, 'demo');
  const demo = renderCase(record, { aiConfigured: true });
  assert.doesNotMatch(demo, /data-act="assess"|drafted by a model/i);
  assert.match(renderCase({ ...record, id: 'fixture', status: 'waiting' }, { aiConfigured: true }), /data-act="assess"/);
});
