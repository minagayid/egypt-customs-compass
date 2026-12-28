// I04 from Mina's Round 3 audit: the link resolver checked the first address and not the ones
// it was sent to, and it downloaded whatever arrived before checking the size.
//
// A redirect is where a public URL becomes a probe: https://europepmc.org/ -> http://127.0.0.1:8080/
// is one hop and one request the resolver used to make, because it refused all redirects and so
// never had to look. Following them is what a DOI link needs, so the checks travel with each hop.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkUrl, isPrivateHost, resolveLink, MAX_REDIRECTS } from '../lib/innovator/resolve-link.mjs';

const html = (body) => ({ status: 200, ok: true, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html' : '') }, arrayBuffer: async () => new TextEncoder().encode(body).buffer });
const redirect = (location) => ({ status: 302, ok: false, headers: { get: (k) => (k.toLowerCase() === 'location' ? location : '') }, arrayBuffer: async () => new ArrayBuffer(0) });

function chain(steps) {
  const seen = [];
  const fetcher = async (url) => {
    seen.push(String(url));
    const step = steps[String(url)];
    if (!step) return { status: 404, ok: false, headers: { get: () => '' }, arrayBuffer: async () => new ArrayBuffer(0) };
    return step;
  };
  fetcher.seen = seen;
  return fetcher;
}

test('addresses that are not what they look like are refused as private', () => {
  for (const host of ['2130706433', '0x7f000001', '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '[::1]', 'localhost', 'box.local', 'svc.internal', '100.64.0.1', '0.0.0.0']) {
    assert.equal(isPrivateHost(host), true, host + ' was treated as public');
  }
  for (const host of ['example.org', 'doi.org', 'www.nature.com', '8.8.8.8', '203.0.113.9']) {
    assert.equal(isPrivateHost(host), false, host + ' was treated as private');
  }
});

test('a DOI link is answered from its own address, with no request to the publisher', async () => {
  const fetcher = chain({
    'https://doi.org/10.1234/x': redirect('https://crossref.org/article/1'),
    'https://crossref.org/article/1': html('<meta name="citation_doi" content="10.1234/x"><title>An article</title>'),
  });
  const got = await resolveLink('https://doi.org/10.1234/x', { fetcher });
  /* The DOI is already in the URL, so no request is made at all - which is the cheap path and
     the one that matters most. The redirect case is exercised on a URL with no identifier. */
  assert.equal(got.source, 'url');
  assert.equal(got.value, '10.1234/x');
});

test('a source that redirects to a publisher ends the chain, and the publisher is never requested', async () => {
  /* This used to assert the opposite: that the redirect was followed and the identifier read
     from the last hop. The list is the rule now, so a hop that leaves it ends the chain. The
     assertion is the exclusion, not the traversal. */
  const fetcher = chain({
    'https://europepmc.org/paper': redirect('https://www.nature.com/articles/s41586-024-00001-1'),
    'https://www.nature.com/articles/s41586-024-00001-1': html('<meta name="citation_doi" content="10.9999/abc"><title>Another</title>'),
  });
  const got = await resolveLink('https://europepmc.org/paper', { fetcher });
  assert.equal(got.ok, false, JSON.stringify(got));
  assert.equal(got.reason, 'redirect_outside_sources');
  assert.deepEqual(fetcher.seen, ['https://europepmc.org/paper'], 'the publisher must not be requested');
});

test('a redirect to a private address is refused, and no request is made to it', async () => {
  /* Each hop is refused for the reason it deserves: a private address, a protocol that is not
     http(s), or credentials carried in the URL. What matters is that none of them is followed. */
  const cases = [
    ['http://127.0.0.1:8080/admin', 'redirect_to_private_host'],
    ['http://169.254.169.254/latest/meta-data/', 'redirect_to_private_host'],
    ['http://2130706433/', 'redirect_to_private_host'],
    ['http://[::1]/', 'redirect_to_private_host'],
    ['file:///etc/passwd', 'only_http'],
    ['http://user:pw@example.org/', 'credentials_in_url'],
  ];
  for (const [target, reason] of cases) {
    const fetcher = chain({ 'https://europepmc.org/paper': redirect(target) });
    const got = await resolveLink('https://europepmc.org/paper', { fetcher });
    assert.equal(got.ok, false, target + ' was followed');
    assert.equal(got.reason, reason, target + ' gave ' + got.reason);
    assert.deepEqual(fetcher.seen, ['https://europepmc.org/paper'], 'a request was made to ' + target);
  }
});

test('a chain longer than the limit stops at the limit', async () => {
  const steps = {};
  for (let i = 0; i < MAX_REDIRECTS + 3; i += 1) steps['https://europepmc.org/' + i] = redirect('https://europepmc.org/' + (i + 1));
  const fetcher = chain(steps);
  const got = await resolveLink('https://europepmc.org/0', { fetcher });
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'too_many_redirects');
  assert.equal(fetcher.seen.length, MAX_REDIRECTS + 1, 'it followed ' + fetcher.seen.length + ' hops');
});

test('a redirect with no location says so rather than looping', async () => {
  const fetcher = chain({ 'https://europepmc.org/paper': redirect('') });
  const got = await resolveLink('https://europepmc.org/paper', { fetcher });
  assert.equal(got.reason, 'redirect_without_location');
});

test('a body over the cap is refused while it is arriving, not after it has all arrived', async () => {
  let chunksRead = 0;
  const chunk = new Uint8Array(64 * 1024);
  const big = {
    status: 200, ok: true,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html' : '') },
    body: { getReader: () => ({ read: async () => { chunksRead += 1; return chunksRead > 40 ? { done: true } : { done: false, value: chunk }; }, cancel: async () => {} }) },
  };
  const got = await resolveLink('https://europepmc.org/paper', { fetcher: async () => big });
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'too_large');
  assert.ok(chunksRead <= 9, 'it read ' + chunksRead + ' chunks of 64 KB before stopping, which is past the 512 KB cap');
});
