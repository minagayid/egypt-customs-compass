// Run actual handlers with a counting in-memory binding; no live requests or patient records.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const routes = [
  ['case', 'Get'], ['image', 'Get'], ['assess', 'Get'],
  ['clinic/case', 'Get'], ['clinic/cases', 'Get'], ['clinic/image', 'Get'],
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
