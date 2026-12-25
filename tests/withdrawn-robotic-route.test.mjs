// A page that was withdrawn is not the same thing as a path that is gone.
//
// Robotic surgery was unpublished on 22 December 2026 and the build stopped writing the page, but
// /robotic/ kept answering 200 from an edge cache entry written before the removal, so a stranger
// could still read it as if it were a product. Cloudflare Pages does not support a 404 status in
// _redirects ("Rewrites (other status codes) ❌"), so the path is closed in the middleware, in
// front of everything else. These tests fail if the guard is removed, if it stops covering the
// Arabic tree, or if it starts refusing a path it has no business refusing.

import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/_middleware.js';

const call = (path, method = 'GET') => onRequest({
  request: new Request('https://atlasworkbench.pages.dev' + path, { method }),
  next: async () => new Response('the site', { status: 200, headers: { 'content-type': 'text/html' } }),
  env: {},
});

const WITHDRAWN = ['/robotic/', '/robotic', '/robotic/index.html', '/robotic/anything/', '/ar/robotic/', '/ar/robotic/index.html'];
const KEPT = ['/', '/procad/', '/ar/', '/robotics/', '/procad/robotic-model/', '/robotic-surgery-notes.html'];

test('a withdrawn page answers 404 with the refusal page, not the old page', async () => {
  for (const path of WITHDRAWN) {
    const response = await call(path);
    assert.equal(response.status, 404, `${path} must be 404, not a served page`);
    const body = await response.text();
    assert.match(body, /not here/i, `${path} must say it is not here`);
    assert.match(body, /مش موجودة/, `${path} must say it in Arabic too`);
    assert.equal(response.headers.get('cache-control'), 'no-store', 'a cached refusal is the same bug in reverse');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex', 'a withdrawn page must not be indexed');
    assert.equal(response.headers.get('x-frame-options'), 'DENY', 'the refusal carries the security headers too');
  }
});

test('HEAD is refused the same way and carries no body', async () => {
  const response = await call('/robotic/', 'HEAD');
  assert.equal(response.status, 404);
  assert.equal(await response.text(), '');
});

test('a path that merely starts with the same letters is still served', async () => {
  for (const path of KEPT) {
    const response = await call(path);
    assert.equal(response.status, 200, `${path} must not be caught by the withdrawal rule`);
  }
});
