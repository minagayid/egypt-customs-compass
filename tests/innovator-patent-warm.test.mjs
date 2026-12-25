// The warm job and the reader share one question: is this topic already read? A topic
// whose scan found nothing used to be re-scanned for every reader, and a scan that
// outlived the reader's patience used to make them wait for it. Both are fixed here:
// an empty answer is kept for an hour, and a slow scan answers at five seconds and
// finishes behind the response.

import test from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../functions/_lib/innovator-lib.mjs';

const req = (q) => new Request('https://x.test/api/patent?q=' + encodeURIComponent(q));
const store = () => {
  const kept = new Map();
  return { kept, kv: {
    get: async (k) => (kept.has(k) ? JSON.parse(kept.get(k)) : null),
    put: async (k, v, opts) => { kept.set(k, v); kept.ttl = opts && opts.expirationTtl; },
  } };
};
const emptyEapo = (url) => String(url).includes('eapo.org');

test('a topic the register holds nothing for is not re-scanned for every reader', async () => {
  const { kv, kept } = store();
  let epoCalls = 0;
  const fetcher = async (url) => {
    if (emptyEapo(url)) return Response.json({ content: [] });
    epoCalls += 1;
    return Response.json({ results: { bindings: [] } });
  };
  const first = await (await search(req('recycled paper packaging'), 'patent', fetcher, 5000, { ATLAS_ACCOUNTS_KV: kv })).json();
  assert.equal(first.patents.length, 0);
  assert.match(first.indexFetchedAt || '', /^\d{4}-\d{2}-\d{2}T/, 'an empty answer still says when it was read');
  assert.equal(kept.size, 1, 'the empty answer was kept');
  assert.equal(kept.ttl, 60 * 60, 'kept for an hour, not for the month a full answer gets');

  const before = epoCalls;
  const second = await (await search(req('recycled paper packaging'), 'patent', fetcher, 5000, { ATLAS_ACCOUNTS_KV: kv })).json();
  assert.equal(epoCalls, before, 'the second reader did not ask the register again');
  assert.equal(second.indexFetchedAt, first.indexFetchedAt, 'the second answer carries the same checked-at time');
});

test('a scan past the deadline answers at once and finishes behind the response', async () => {
  const { kv, kept } = store();
  let release;
  const slow = new Promise((done) => { release = done; });
  const subject = 'http://data.epo.org/linked-data/data/publication/EP/7654321/A1/-';
  const fetcher = async (url) => {
    if (emptyEapo(url)) return Response.json({ content: [] });
    await slow;
    return Response.json(String(url).includes('VALUES')
      ? { results: { bindings: [{ s: { value: subject }, date: { value: '2021-05-06' } }] } }
      : { results: { bindings: [{ s: { value: subject }, title: { value: 'Solar panel cleaning brush' } }] } });
  };
  let background = null;
  const started = Date.now();
  const answer = await (await search(req('solar panel cleaning'), 'patent', fetcher, 5000, { ATLAS_ACCOUNTS_KV: kv }, (p) => { background = p; })).json();
  const took = Date.now() - started;
  assert.ok(took < 7000, 'the reader was not made to wait for the scan: ' + took + 'ms');
  assert.equal(answer.indexPending, true, 'the answer says the register is still reading');
  assert.equal(answer.patents.length, 0);
  assert.ok(background, 'the scan was handed to the platform to finish');
  release();
  await background;
  assert.equal(kept.size, 1, 'the scan that finished behind the response was kept');
});

test('the page says when an empty answer was read, and when a scan is still running', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  assert.match(page, /L\('iv_index_checked'/, 'the empty answer does not say when it was read');
  assert.match(page, /L\('iv_index_pending'/, 'a scan still running does not say so');
  assert.match(page, /res\.body\.indexPending/, 'the page ignores the pending flag');
  const dicts = ['../scripts/build-atlas-pages.py', '../scripts/atlas_de.py', '../scripts/atlas_es.py',
    '../scripts/atlas_fr.py', '../scripts/atlas_hi.py', '../scripts/atlas_ru.py', '../scripts/atlas_zh.py'];
  for (const rel of dicts) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(src.includes('iv_index_checked='), rel + ' has no checked-at sentence');
    assert.ok(src.includes('iv_index_pending='), rel + ' has no still-reading sentence');
  }
});
