import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crossrefUrl, openAlexUrl, searchPapers } from '../functions/_lib/innovator-papers.mjs';

const route = readFileSync(new URL('../functions/api/innovator/papers.js', import.meta.url), 'utf8');

const base = { query: 'solar panel soiling', page: 1, perPage: 10, sort: 'rel', type: '' };
const reply = (body) => ({
  ok: true, status: 200,
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  clone() { return reply(body); },
});

/* Two things were deleted from this file by a patch cut against an older copy, and the
   suite stayed green both times: the retraction fields in the Crossref select, and the
   OpenAlex key. A field that is never asked for cannot be read however good the reader
   is, so the request itself is the thing to hold still. */
test('Crossref is asked for the fields a retraction or correction is stated in', () => {
  const select = crossrefUrl(base).searchParams.get('select');
  assert.ok(select, 'Crossref request has no select list');
  for (const field of ['update-to', 'relation']) {
    assert.ok(select.split(',').includes(field), 'the Crossref select no longer asks for ' + field);
  }
});

test('OpenAlex is asked for the retraction flag', () => {
  const select = openAlexUrl(base).searchParams.get('select');
  assert.ok(select, 'OpenAlex request has no select list');
  assert.ok(select.split(',').includes('is_retracted'), 'the OpenAlex select no longer asks for is_retracted');
});

test('the OpenAlex key is sent when the deployment has one, and never when it has none', () => {
  assert.equal(openAlexUrl(base).searchParams.has('api_key'), false, 'a keyless deployment must send no api_key');
  assert.equal(openAlexUrl({ ...base, openAlexKey: 'KEY-123' }).searchParams.get('api_key'), 'KEY-123');
});

test('a real search puts the deployment key on the OpenAlex request it makes', async () => {
  const urls = [];
  const fetcher = async (url) => {
    const href = String(url);
    urls.push(href);
    if (href.includes('api.crossref.org')) return reply({ status: 'ok', message: { items: [], 'total-results': 0 } });
    if (href.includes('api.openalex.org')) return reply({ results: [], meta: { count: 0 } });
    if (href.includes('export.arxiv.org')) return reply('<feed><totalResults>0</totalResults></feed>');
    return reply({});
  };
  await searchPapers({ ...base, openAlexKey: 'KEY-123' }, fetcher, { totalBudgetMs: 3000, fallbackBudgetMs: 500 });
  const asked = urls.filter((u) => u.includes('api.openalex.org'));
  assert.ok(asked.length >= 1, 'no OpenAlex request was made at all');
  for (const href of asked) {
    assert.equal(new URL(href).searchParams.get('api_key'), 'KEY-123', 'an OpenAlex request went out without the key: ' + href);
  }
});

test('the route reads the key from the deployment and hands it to the search', () => {
  assert.match(route, /env\?\.OPENALEX_API_KEY/, 'the papers route no longer reads OPENALEX_API_KEY');
  assert.match(route, /openAlexKey \? \{ openAlexKey \} : \{\}/, 'the papers route no longer passes the key into searchPapers');
});
