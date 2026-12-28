// A link in the search box becomes an identifier, or it says it could not be read.
//
// The publisher URL used to be searched as its own slug words, which matches
// nothing. These tests pin what is taken from the URL without a request, what is
// read from a page, and every way the page is refused.

import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { identifierFromUrl, readCitation, checkUrl, resolveLink } from '../lib/innovator/resolve-link.mjs';
import { onRequest, onRequestPost } from '../functions/api/innovator/resolve.js';

test('an identifier already in the URL is taken without a request', () => {
  assert.deepEqual(identifierFromUrl('https://doi.org/10.1038/s41586-020-2649-2'), { kind: 'doi', value: '10.1038/s41586-020-2649-2' });
  assert.deepEqual(identifierFromUrl('https://dx.doi.org/10.1000/xyz123'), { kind: 'doi', value: '10.1000/xyz123' });
  assert.deepEqual(identifierFromUrl('https://arxiv.org/abs/2304.01234v2'), { kind: 'arxiv', value: '2304.01234' });
  assert.deepEqual(identifierFromUrl('https://arxiv.org/pdf/2304.01234'), { kind: 'arxiv', value: '2304.01234' });
  assert.equal(identifierFromUrl('https://europepmc.org/article/42'), null);
});

test('a DOI printed inside a publisher URL is found', () => {
  const got = identifierFromUrl('https://www.nature.com/articles/s41586-020-2649-2?utm=1#ref');
  assert.equal(got, null, 'a Nature path is not a DOI');
  const real = identifierFromUrl('https://onlinelibrary.wiley.com/doi/10.1002/advs.202304567');
  assert.equal(real.kind, 'doi');
  assert.equal(real.value, '10.1002/advs.202304567');
});

test('the page is read for the citation it declares', () => {
  const html = `<html><head>
    <meta name="citation_title" content="A study of things">
    <meta name="citation_doi" content="10.1234/abcd.5678">
  </head><body></body></html>`;
  assert.deepEqual(readCitation(html), { doi: '10.1234/abcd.5678', title: 'A study of things' });
});

test('a page that declares its DOI only as a link is still read', () => {
  const html = '<html><head><title>Paper</title></head><body><a href="https://doi.org/10.5555/xyz.1">doi</a></body></html>';
  assert.equal(readCitation(html).doi, '10.5555/xyz.1');
});

test('an arXiv id in the metadata is read, and a title alone is not an identifier', () => {
  assert.equal(readCitation('<meta name="citation_arxiv_id" content="2304.01234">').arxiv, '2304.01234');
  const onlyTitle = readCitation('<html><head><title>Some paper about cooling</title></head></html>');
  assert.equal(onlyTitle.doi, undefined);
  assert.match(onlyTitle.title, /Some paper/);
});

test('a private address, a bad scheme and credentials in the URL are refused', () => {
  assert.equal(checkUrl('http://127.0.0.1/x').reason, 'private_host');
  assert.equal(checkUrl('http://localhost/x').reason, 'private_host');
  assert.equal(checkUrl('http://192.168.1.4/x').reason, 'private_host');
  assert.equal(checkUrl('ftp://example.org/x').reason, 'only_http');
  assert.equal(checkUrl('https://user:pass@example.org/x').reason, 'credentials_in_url');
  assert.equal(checkUrl('not a url').reason, 'not_a_url');
  assert.equal(checkUrl('https://europepmc.org/x').ok, true);
});

function fetcherReturning(response) {
  return async () => response;
}

const htmlResponse = (body, { status = 200, type = 'text/html; charset=utf-8' } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name) => (name.toLowerCase() === 'content-type' ? type : null) },
  arrayBuffer: async () => new TextEncoder().encode(body).buffer,
});

test('a link whose URL carries a DOI makes no request at all', async () => {
  let called = false;
  const got = await resolveLink('https://doi.org/10.1038/s41586-020-2649-2', { fetcher: async () => { called = true; throw new Error('must not fetch'); } });
  assert.equal(got.ok, true);
  assert.equal(got.value, '10.1038/s41586-020-2649-2');
  assert.equal(called, false);
});

test('a page gives up the DOI it declares', async () => {
  const page = '<html><head><meta name="citation_doi" content="10.1002/advs.202304567"><meta name="citation_title" content="Advanced study"></head></html>';
  const got = await resolveLink('https://europepmc.org/article/42', { fetcher: fetcherReturning(htmlResponse(page)) });
  assert.equal(got.ok, true);
  assert.equal(got.kind, 'doi');
  assert.equal(got.value, '10.1002/advs.202304567');
  assert.equal(got.source, 'page');
});

test('a page with no identifier falls back to its title, and a page with neither is refused', async () => {
  const titled = await resolveLink('https://europepmc.org/article', { fetcher: fetcherReturning(htmlResponse('<html><head><title>A long enough paper title</title></head></html>')) });
  assert.equal(titled.ok, true);
  assert.equal(titled.kind, 'title');
  assert.match(titled.value, /long enough/);

  const nothing = await resolveLink('https://europepmc.org/x', { fetcher: fetcherReturning(htmlResponse('<html><head><title>x</title></head></html>')) });
  assert.equal(nothing.ok, false);
  assert.equal(nothing.reason, 'no_identifier');
});

test('a redirect that never lands, a non-html answer and a failure each say which one it was', async () => {
  /* This fixture answers 302 to every request, so following it is a loop. The old code refused
     every redirect outright, which was safe and useless - doi.org redirects to the publisher on
     almost every DOI. Redirects are followed now, each hop checked, and a loop is named. */
  const redirect = await resolveLink('https://europepmc.org/x', { fetcher: fetcherReturning({ status: 302, ok: false, headers: { get: () => 'text/html' }, arrayBuffer: async () => new ArrayBuffer(0) }) });
  assert.equal(redirect.reason, 'too_many_redirects');

  const pdf = await resolveLink('https://europepmc.org/x.pdf', { fetcher: fetcherReturning(htmlResponse('x', { type: 'application/pdf' })) });
  assert.equal(pdf.reason, 'not_html');

  const broken = await resolveLink('https://europepmc.org/x', { fetcher: async () => { throw new Error('down'); } });
  assert.equal(broken.reason, 'unreachable');

  const slow = await resolveLink('https://europepmc.org/x', { fetcher: async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } });
  assert.equal(slow.reason, 'timeout');
});

test('the route refuses a private address and a body that is not JSON', async () => {
  const post = (body, type = 'application/json') => onRequestPost({
    request: new Request('https://atlasworkbench.pages.dev/api/innovator/resolve', {
      method: 'POST', headers: { 'content-type': type }, body,
    }),
  });
  const wrongType = await post('{"url":"https://europepmc.org"}', 'text/plain');
  assert.equal(wrongType.status, 415);

  const privateHost = await post('{"url":"http://127.0.0.1:8080/admin"}');
  assert.equal(privateHost.status, 400);
  assert.equal((await privateHost.json()).error, 'private_host');

  const empty = await post('{"url":""}');
  assert.equal(empty.status, 400);
});

test('the route answers GET with 405 and allows only POST', async () => {
  const res = await onRequest({ request: new Request('https://atlasworkbench.pages.dev/api/innovator/resolve') });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
});

test('the page calls the route and keeps a fallback that says it is a fallback', () => {
  const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  assert.match(page, /fetch\('\/api\/innovator\/resolve'/, 'the page never calls the resolver');
  assert.match(page, /iv_link_unread/, 'the page has no line for an unreadable link');
  assert.match(page, /plan\.value;[\s\S]{0,200}beginSearch/, 'the fallback does not continue the search');
});


test('a resolved link says the identifier it searched, not the words in the URL', async () => {
  const js = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  /* The line under the box is painted from the plan. A resolved link used to leave
     the plan built from the URL's own text in place, so the page printed the slug
     words beside a search that ran on the DOI (register #97). */
  const body = js.slice(js.indexOf('function readLink('), js.indexOf('q.addEventListener(\'input\''));
  assert.match(body, /explain\(/, 'the resolved identifier replaces the plan');
  assert.equal(body.includes('^10\\.\\d{4,9}\\/'), true, 'a DOI is named as a DOI');
  assert.match(body, /kind: 'topic', value: String\(data\.value\)/, 'an arXiv id is named as what was searched');
});
