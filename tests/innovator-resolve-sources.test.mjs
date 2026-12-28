// A pasted link is read only when it belongs to a source this site already searches.
//
// The resolver used to fetch any public address a reader put in the box. The guards made that
// narrow rather than open, but the destination was still chosen by whoever wrote the link. The
// rule now is a list: a host on it is read, a host off it is answered with an explanation and
// no request at all, and a redirect that leaves the list ends the chain.

import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLink, isSourceHost, SOURCE_HOSTS } from '../lib/innovator/resolve-link.mjs';

const html = (body) => ({ status: 200, ok: true, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html' : '') }, arrayBuffer: async () => new TextEncoder().encode(body).buffer });
const redirect = (location) => ({ status: 302, ok: false, headers: { get: (k) => (k.toLowerCase() === 'location' ? location : '') }, arrayBuffer: async () => new ArrayBuffer(0) });

function counting(step) {
  const seen = [];
  const fetcher = async (url) => { seen.push(String(url)); return step; };
  fetcher.seen = seen;
  return fetcher;
}

test('the list is the sources the site searches, and a subdomain of one is inside it', () => {
  for (const host of ['europepmc.org', 'www.europepmc.org', 'api.crossref.org', 'export.arxiv.org', 'data.epo.org', 'doi.org', 'api.uspto.gov']) {
    assert.equal(isSourceHost(host), true, host + ' should be a source');
  }
  for (const host of ['', 'nature.com', 'sciencedirect.com', 'evil-arxiv.org', 'arxiv.org.evil.example', 'notcrossref.org']) {
    assert.equal(isSourceHost(host), false, host + ' should not be a source');
  }
  assert.ok(SOURCE_HOSTS.length >= 11);
});

test('a link from a source is read, and one from anywhere else is not requested at all', async () => {
  const fetcher = counting(html('<meta name="citation_doi" content="10.1000/xyz123">'));
  const outside = await resolveLink('https://www.nature.com/articles/s41586-024-00001-1', { fetcher });
  assert.equal(outside.ok, false);
  assert.equal(outside.reason, 'source_not_supported');
  assert.deepEqual(fetcher.seen, [], 'no request may be made for a host outside the sources');

  const inside = await resolveLink('https://europepmc.org/article/MED/12345678', { fetcher });
  assert.equal(inside.ok, true);
  assert.equal(inside.value, '10.1000/xyz123');
  assert.equal(fetcher.seen.length, 1);
});

test('a link that already carries an identifier is answered with no request and no list check', async () => {
  const fetcher = counting(html(''));
  const doi = await resolveLink('https://doi.org/10.1016/j.buildenv.2024.111111', { fetcher });
  assert.equal(doi.ok, true);
  assert.equal(doi.kind, 'doi');
  const arxiv = await resolveLink('https://arxiv.org/abs/2401.01234', { fetcher });
  assert.equal(arxiv.ok, true);
  assert.equal(arxiv.kind, 'arxiv');
  assert.deepEqual(fetcher.seen, []);
});
