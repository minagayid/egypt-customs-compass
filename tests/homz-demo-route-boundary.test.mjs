// Run actual handlers with a counting in-memory binding; no live requests or patient records.
//
// Two clinic routes are not in the list below any more: clinic/cases and clinic/case. They used to
// refuse everything on a demonstration, and that left the clinician page empty on arrival — a
// doctor with nothing to read or see. They now answer with one demonstration case the pipeline
// builds from a fixed fictional sentence, and they still touch no storage and no session. The test
// after the list holds that narrower promise.
//
// clinic/review is still in the list, and it is back for a reason: it briefly accepted a note and
// returned a review it kept nowhere, which meant the note travelled to a server while the page
// said the review was shown there only. A demonstration has no review endpoint now; the page
// builds the review itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const routes = [
  ['case', 'Get'], ['image', 'Get'], ['assess', 'Get'],
  ['clinic/image', 'Get'],
  ['clinic/login', 'Post'], ['clinic/reset', 'Post'],
  ['clinic/setup', 'Get'], ['clinic/setup', 'Post'],
  ['clinic/review', 'Post'], ['clinic/prescription', 'Post'],
  ['clinic/source-review','Get'], ['clinic/source-review','Post'],
];
for (const [path, method] of routes) {
  test(`demo denies ${method} ${path} before storage, identity or response data`, async () => {
    const handler = (await import(`../functions/api/homz/${path}.js`))[`onRequest${method}`];
    for (const mode of [undefined, 'demo', 'unexpected']) {
      const attempted = [];
      const storage = new Proxy({}, {get: (_, key) => (...args) => {
        attempted.push(key); throw Error('Unexpected demo storage call');
      }});
      const url = 'https://example.test/api/homz/' + path;
      const request = new Request(url, {method: method.toUpperCase(), headers: {origin: 'https://example.test'}});
      const r = await handler({request, env: {HOMZ_MODE: mode, HOMZ_KV: storage}});
      assert.equal(r.status, 403);
      assert.match(r.headers.get('cache-control') ?? '', /no-store/);
      const data = await r.json();
      assert.equal(data.error, 'demo_read_only');
      assert.equal(data.case, undefined);
      assert.equal(r.headers.get('set-cookie'), null);
      assert.deepEqual(attempted, []);
    }
  });
}

// The demonstration case is the one thing a demonstration clinic route answers, and the old
// promise still holds around it: no storage call, no session, no cookie, no patient data.
const DEMO = 'd3c0a000-0000-4000-8000-000000000001';
function noStore() {
  const attempted = [];
  const storage = new Proxy({}, { get: (_, key) => (...args) => { attempted.push(key); throw Error('Unexpected demo storage call'); } });
  return { attempted, storage };
}

test('the demonstration clinic routes answer with one fictional case and nothing else', async () => {
  const { attempted, storage } = noStore();
  const env = { HOMZ_MODE: 'demo', HOMZ_KV: storage };
  const headers = { origin: 'https://example.test' };
  const base = 'https://example.test/api/homz/clinic/';
  const { onRequestGet: queue } = await import('../functions/api/homz/clinic/cases.js');
  const { onRequestGet: one } = await import('../functions/api/homz/clinic/case.js');
  const { onRequestPost: review } = await import('../functions/api/homz/clinic/review.js');

  const queued = await queue({ request: new Request(base + 'cases', { headers }), env });
  assert.equal(queued.status, 200);
  assert.match(queued.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(queued.headers.get('set-cookie'), null);
  const list = await queued.json();
  assert.equal(list.demo, true);
  assert.equal(list.cases.length, 1, 'a demonstration shows exactly one case');
  assert.equal(list.cases[0].id, DEMO);

  // Every other id is not in this queue, and the answer carries no case.
  const missing = await one({ request: new Request(base + 'case?id=aaaaaaaa-0000-4000-8000-00000000000a', { headers }), env });
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).case, undefined);

  // No review is accepted on a demonstration, for the demonstration case or any other id: a note
  // written on that page is never sent to this deployment.
  const reviewed = await review({ request: new Request(base + 'review', { method: 'POST', headers, body: JSON.stringify({ id: DEMO, decision: 'corrections', note: 'x', corrections: [{ field: 'main', text: 'y' }] }) }), env });
  assert.equal(reviewed.status, 403);
  assert.equal((await reviewed.json()).error, 'demo_read_only');
  assert.deepEqual(attempted, [], 'no demonstration clinic route touched storage');
});
