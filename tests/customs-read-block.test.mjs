import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

/* The read block is the only place a reader is told what was read from a link.
   The API returns the title, the brand, the price or its absence, the rung that
   read the page and the time; before this block existed all of it was discarded
   and a reader who pasted a link was shown a tariff line with no account of
   where it came from.

   These tests run the renderer out of the shipped source, so what is tested is
   the code the page runs. */

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'atlas-pages', 'customs.js'), 'utf8');

function extract(name) {
  const start = source.indexOf('function ' + name);
  assert.notEqual(start, -1, name + ' is not in the page source');
  let depth = 0;
  let i = source.indexOf('{', start);
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) { i += 1; break; }
    }
  }
  return source.slice(start, i);
}

const rungTable = (source.match(/var READ_RUNG = \{[\s\S]*?\};/) || ['var READ_RUNG = {};'])[0];

const STRINGS = {
  read_title: 'What was read from the page',
  read_brand: 'Brand on the page: {brand}',
  read_price: 'The page printed {price}, used as the invoice value.',
  read_price_other: 'The page printed {price}, which is not in EGP, so no customs value was taken from it.',
  read_price_none: 'The page printed no price, so no customs value was taken from it.',
  read_source_plain: 'Read from the page itself by this site, not from a search result.',
  read_source_reader: 'The page would not open directly, so it was read through a text reader.',
  read_source_browser: 'The page needed a browser to render, so it was read that way.',
  read_when: 'Read {when}.',
  read_check: 'This is what the line was worked out from. If the title is not your item, paste the title from the page and it will be read again.',
  read_url: 'The page itself',
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (tpl, v) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? String(v[k]) : m));
const L = (k, d) => (STRINGS[k] == null || STRINGS[k] === '' ? d : STRINGS[k]);

const factory = new Function('esc', 'fmt', 'L', 'LANG',
  rungTable + '\n' + extract('readSheetBlock') + '\nreturn readSheetBlock;');
const readSheetBlock = factory(esc, fmt, L, 'en');

const linkRead = {
  kind: 'link',
  at: '2026-12-21T11:37:00.000Z',
  source: 'read from the page by a plain fetch',
  url: 'https://www.uniqlo.com/us/en/products/E455365-000/00',
  title: 'Unisex SUPIMA® Cotton T-Shirt | UNIQLO US',
  brand: 'UNIQLO',
  price: null,
  missing: ['the page prints no price'],
  tried: [{ rung: 'plain', outcome: 'read' }],
};

test('a link read prints the title, the brand, the source and the time', () => {
  const html = readSheetBlock(linkRead);
  assert.match(html, /What was read from the page/);
  assert.match(html, /Unisex SUPIMA® Cotton T-Shirt/);
  assert.match(html, /Brand on the page: UNIQLO/);
  assert.match(html, /Read from the page itself by this site/);
  assert.match(html, /Read \d/);
  assert.match(html, /https:\/\/www\.uniqlo\.com\/us\/en\/products\/E455365-000\/00/);
});

test('a page that printed no price says so instead of showing nothing', () => {
  const html = readSheetBlock(linkRead);
  assert.match(html, /The page printed no price, so no customs value was taken from it\./);
});

test('a printed price is shown, and a price in another currency is refused in words', () => {
  const egp = readSheetBlock({ ...linkRead, price: { as_printed: 'EGP 1,250.00', amount: 1250, currency: 'EGP' } });
  assert.match(egp, /The page printed EGP 1,250\.00, used as the invoice value\./);
  const usd = readSheetBlock({ ...linkRead, price: { as_printed: '$39.90', amount: 39.9, currency: 'USD' } });
  assert.match(usd, /The page printed \$39\.90, which is not in EGP/);
});

test('the rung that read the page is named, not guessed', () => {
  assert.match(readSheetBlock({ ...linkRead, tried: [{ rung: 'reader', outcome: 'read' }] }), /text reader/);
  assert.match(readSheetBlock({ ...linkRead, tried: [{ rung: 'browser', outcome: 'read' }] }), /needed a browser/);
});

test('a code, a description or a photo read prints no read block', () => {
  assert.equal(readSheetBlock({ kind: 'code' }), '');
  assert.equal(readSheetBlock({ kind: 'text' }), '');
  assert.equal(readSheetBlock(null), '');
  assert.equal(readSheetBlock({ kind: 'link' }), '');
});
