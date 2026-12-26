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

test('the still-reading line promises nothing, because the answer cannot be kept', async () => {
  const { readFileSync } = await import('node:fs');
  /* Measured on the served build on 25 December: the register needs 48 seconds for a wording
     it has never read, the platform keeps background work alive for about thirty, so the scan
     is cut before it can be stored. A line that says the answer will be kept is false on every
     visit. The line says what is true and what to do instead. */
  const dicts = ['../scripts/build-atlas-pages.py', '../scripts/atlas_de.py', '../scripts/atlas_es.py',
    '../scripts/atlas_fr.py', '../scripts/atlas_hi.py', '../scripts/atlas_ru.py', '../scripts/atlas_zh.py'];
  for (const rel of dicts) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    const m = src.match(/iv_index_pending='([^']*)'/);
    assert.ok(m, rel + ' has no still-reading sentence');
    assert.ok(!/kept when it lands|conservée dès qu|gespeichert, sobald|se guarda cuando|сохранён, когда|结果到达后会保存|सहेजा जाएगा/.test(m[1]),
      rel + ' still promises to keep an answer that cannot be kept: ' + m[1]);
  }
  const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  assert.ok(!page.includes('the answer is kept when it lands'), 'the page fallback still promises to keep the answer');
});

test('the warm job warms exactly the fields the page suggests', async () => {
  /* The three chips and the three warmed topics are one list in two files, and they drifted:
     'passive cooling buildings' was warmed for a field that could never be stored, so every
     reader who pressed it waited and got nothing. This is the guard for the day someone
     replaces the replacement: change a chip and the job's list must change with it. */
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  /* Only the Innovator chips: the same build script also writes GenoPedia's examples, which
     are proteins and have no business in a patent warm list. */
  const block = page.slice(page.indexOf('id="iv-examples"'), page.indexOf('</div>', page.indexOf('id="iv-examples"')));
  const chips = [...block.matchAll(/data-q="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(chips.length, 3, 'the page suggests ' + chips.length + ' fields, not three: ' + chips.join(' | '));
  const workflow = readFileSync(new URL('../.github/workflows/patent-index-warm.yml', import.meta.url), 'utf8');
  const line = workflow.split('\n').find((l) => l.includes('for q in'));
  const warmed = [...line.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(warmed.slice().sort(), chips.slice().sort(),
    'the warmed topics and the page\'s chips are not the same three: ' + warmed.join(' | ') + ' vs ' + chips.join(' | '));
  /* The one that could not be warmed is gone from both. */
  assert.ok(!warmed.includes('passive cooling buildings'), 'the un-warmable field is back in the warm list');
});

test('the warm job reads the index age before it touches the register', async () => {
  /* Hourly cadence needs a floor, or a cold topic means twenty-four register scans a day.
     The age comes from the index, not from the search endpoint: asking search on a cold
     topic is what starts a scan, which is the cost the floor exists to avoid. */
  const { readFileSync } = await import('node:fs');
  const workflow = readFileSync(new URL('../.github/workflows/patent-index-warm.yml', import.meta.url), 'utf8');
  assert.match(workflow, /cron: '17 \* \* \* \*'/, 'the job is not hourly');
  assert.match(workflow, /index=age/, 'the job does not ask the index for its age');
  assert.match(workflow, /steps\.fresh\.outputs\.skip/, 'the warm step does not honour the freshness check');
  assert.ok(workflow.indexOf('index=age') < workflow.indexOf('for q in'), 'the age check must come before the warming');
  assert.match(workflow, /21600000/, 'there is no six-hour floor');
});

test('the age is read from the index and never starts a scan', async () => {
  const { patentIndexAge } = await import('../functions/_lib/innovator-lib.mjs');
  const route = (await import('node:fs')).readFileSync(new URL('../functions/api/patent.js', import.meta.url), 'utf8');
  assert.match(route, /index'\) === 'age'/, 'the route has no age branch');
  assert.match(route, /patentIndexAge\(q, context\.env\)/, 'the age branch does not read the index');

  /* A store with nothing kept says so, and a kept answer carries its age. No fetch happens:
     the fake env has no binding that could reach a register, and a scan would throw. */
  const empty = { get: async () => null, put: async () => {} };
  const cold = await patentIndexAge('hydrogen storage tank', { ATLAS_ACCOUNTS_KV: empty });
  assert.equal(cold.indexed, false);
  assert.equal(cold.ageMs, null);

  const now = Date.parse('2026-12-26T07:00:00Z');
  const fiveHoursAgo = new Date(now - 5 * 3600 * 1000).toISOString();
  const kept = { get: async () => ({ at: fiveHoursAgo, rows: [{}, {}] }), put: async () => {} };
  const warm = await patentIndexAge('hydrogen storage tank', { ATLAS_ACCOUNTS_KV: kept }, now);
  assert.equal(warm.indexed, true);
  assert.equal(warm.rows, 2);
  assert.ok(Math.abs(warm.ageMs - 5 * 3600 * 1000) < 1000, 'the age is ' + warm.ageMs);
});

test('the warm job also runs when the patent files move, and says why', async () => {
  /* The scheduled runs are not being honoured: one run ever, 26 minutes late, and the first
     hourly slot produced nothing. The push trigger keeps the chips warm until that is
     understood, and the age check makes a run on fresh topics free. The comment is part of
     the test because a trigger that looks redundant gets removed by the next person. */
  const { readFileSync } = await import('node:fs');
  const workflow = readFileSync(new URL('../.github/workflows/patent-index-warm.yml', import.meta.url), 'utf8');
  const { load } = await import('node:fs');
  assert.match(workflow, /push:\n    paths:/, 'there is no push trigger');
  assert.match(workflow, /functions\/api\/patent\.js/, 'the push trigger does not cover the patent route');
  assert.match(workflow, /scheduled runs are not being honoured/, 'nothing says why the push trigger exists');
  assert.ok(workflow.indexOf('index=age') > workflow.indexOf('push:'), 'the age check must stay after the triggers and before the warming');
});
