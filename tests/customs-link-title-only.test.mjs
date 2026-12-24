// A page that comes back with only its title is not a read. The ladder moves on
// to the next rung, and when no rung does better the answer asks for the words
// instead of classifying the site name.
//
// This is the Wikipedia case seen on the served site on 24 Dec 2026: the plain
// fetch returned "Headphones - Wikipedia" and nothing else, and the answer said
// nothing in the published tariff is described as "wikipedia".

import test from 'node:test';
import assert from 'node:assert/strict';
import { createLadder, thinRead, readBlock } from '../lib/customs/ladder.mjs';
import { readPage } from '../lib/customs/extract.mjs';

const url = 'https://example.org/item';

test('a title-only plain read falls through to the reader', async () => {
  const plain = async () => ({ ok: true, page: { title: 'Headphones - Wikipedia', text: 'Headphones - Wikipedia', description: '', price: null } });
  const reader = async () => ({ ok: true, page: { title: 'Wireless earbuds', text: 'Wireless earbuds. brand: Acme. Bluetooth earbuds in a charging case.', description: 'Bluetooth earbuds in a charging case', price: null } });
  const read = createLadder({ plain, reader });
  const got = await read(url);
  assert.equal(got.ok, true);
  assert.equal(got.page.via, 'reader');
  assert.equal(got.page.title, 'Wireless earbuds');
  assert.equal(got.tried[0].rung, 'plain');
  assert.equal(got.tried[0].outcome, 'title_only');
});

test('when every rung returns a title only, nothing is classified', async () => {
  const plain = async () => ({ ok: true, page: { title: 'Headphones - Wikipedia', text: 'Headphones - Wikipedia', description: '', price: null } });
  const reader = async () => ({ ok: true, page: { title: 'Headphones - Wikipedia', text: 'Headphones - Wikipedia', description: '', price: null } });
  const read = createLadder({ plain, reader, browser: null });
  const got = await read(url);
  assert.equal(got.ok, false);
  assert.equal(got.error.code, 'link_not_read');
  assert.deepEqual(got.tried.filter((t) => t.outcome === 'title_only').map((t) => t.rung), ['plain', 'reader']);
});

test('a page with a price but no description is still a read', async () => {
  const plain = async () => ({ ok: true, page: { title: 'Stainless bottle', text: 'Stainless bottle', description: '', price: '24.50' } });
  const read = createLadder({ plain, reader: async () => { throw new Error('the reader must not be asked'); } });
  const got = await read(url);
  assert.equal(got.ok, true);
  assert.equal(got.page.via, 'plain');
});

test('a page with a real description is a read', async () => {
  const plain = async () => ({ ok: true, page: { title: 'Stainless bottle', text: 'Stainless bottle. brand: Acme. A 500 ml steel bottle.', description: 'A 500 ml steel bottle', price: null } });
  const read = createLadder({ plain, reader: async () => { throw new Error('the reader must not be asked'); } });
  const got = await read(url);
  assert.equal(got.ok, true);
  assert.equal(got.page.via, 'plain');
});

test('readPage does not call a title-only page readable', () => {
  const html = '<!doctype html><html><head><title>Headphones - Wikipedia</title></head><body><p>An article about headphones.</p></body></html>';
  const page = readPage(html, url);
  assert.equal(page.title, 'Headphones - Wikipedia');
  assert.equal(page.description, '');
  assert.equal(page.readable, false);
});

test('readPage still calls a page with a description readable', () => {
  const html = '<!doctype html><html><head><title>Stainless bottle</title><meta name="description" content="A 500 ml steel bottle"></head></html>';
  const page = readPage(html, url);
  assert.equal(page.readable, true);
});

test('thinRead treats a missing page as thin', () => {
  assert.equal(thinRead(null), true);
  assert.equal(thinRead({ title: 'x', text: 'x', price: null }), true);
  assert.equal(thinRead({ title: 'x', text: 'x', price: '9.99' }), false);
});

test('the read block never shows a title-only page as the words used', () => {
  const block = readBlock({ kind: 'link', page: null, tried: [{ rung: 'plain', outcome: 'title_only' }], typed: 'wireless earbuds', url });
  assert.equal(block.words_used, 'wireless earbuds');
  assert.equal(block.title, null);
});
