import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { onRequestPost } from '../functions/api/customs/estimate.js';

/* The agreement coverage file decides whether a preferential row belongs to the
   origin at all, so the answer is not allowed to reach a reader without it.

   On the edge the route runs where fetch has no document to resolve a path
   against: a path-only URL throws "Invalid URL" and every answer then carries
   "No agreement rate was checked for this answer". This test drives the real
   route module with the worker's rule in place - a relative URL is an error -
   so the fixture fails on a build that leaves the origin out and passes only
   when the file is read from the site's own origin. */

const ORIGIN = 'https://customs.test';
const ROOT = process.cwd();

function workerFetch() {
  const calls = [];
  const impl = async (input) => {
    const url = String(input && input.url ? input.url : input);
    calls.push(url);
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new TypeError(`Invalid URL: ${url}`);
    }
    const path = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
    let body;
    try {
      body = await readFile(join(ROOT, path), 'utf8');
    } catch {
      return new Response('not found', { status: 404 });
    }
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  };
  impl.calls = calls;
  return impl;
}

test('the estimate route reads the agreement coverage file from its own origin', async () => {
  const original = globalThis.fetch;
  const fetchImpl = workerFetch();
  globalThis.fetch = fetchImpl;
  try {
    const request = new Request(`${ORIGIN}/api/customs/estimate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: '8517130000', value: { invoice: 1000, currency: 'EGP' } }),
    });
    const response = await onRequestPost({ request, env: {} });
    const body = await response.json();

    assert.equal(response.status, 200, `the route answered HTTP ${response.status}`);
    assert.equal(
      body.agreements_unavailable,
      undefined,
      `the answer still reports the coverage file as unreadable: ${body.agreements_unavailable}`,
    );
    for (const note of body.notes || []) {
      assert.doesNotMatch(String(note), /No agreement rate was checked/);
    }
    assert.ok(
      fetchImpl.calls.includes(`${ORIGIN}/data/customs/agreements.json`),
      `the coverage file was never asked for from the origin: ${fetchImpl.calls.join(', ')}`,
    );
    for (const url of fetchImpl.calls) {
      assert.match(url, /^https?:\/\//, `a path-only URL reached fetch: ${url}`);
    }
  } finally {
    globalThis.fetch = original;
  }
});
