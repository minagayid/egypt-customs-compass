// A page that prints its price only in its own markup still yields a price, and
// a struck-through "was" price never wins over the one being charged. When the
// markup offers several different prices and none is marked as the item's, the
// price is left null and the read block says so, rather than guessing.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readPage } from '../lib/customs/extract.mjs';
import { normalizePrice, readBlock } from '../lib/customs/ladder.mjs';

const page = (corePrice) => `<!doctype html><html><head><title>Example item</title>
<meta property="og:title" content="Example item, 500 ml"><meta property="og:description" content="A stainless steel bottle"></head>
<body>${corePrice}</body></html>`;

const LIST_AND_PAY = `<div id="corePrice_feature_div">
  <span class="a-price a-text-price"><span class="a-offscreen">$39.99</span></span>
  <span class="a-price apex-pricetopay-value"><span class="a-offscreen">$24.50</span></span>
</div>`;

const TWO_EQUAL = `<div id="corePrice_feature_div">
  <span class="a-price"><span class="a-offscreen">$24.50</span></span>
  <span class="a-price"><span class="a-offscreen">$24.50</span></span>
</div>`;

const TWO_DIFFERENT = `<div id="corePrice_feature_div">
  <span class="a-price"><span class="a-offscreen">$24.50</span></span>
  <span class="a-price"><span class="a-offscreen">$31.00</span></span>
</div>`;

test('the price the page presents wins over a struck-through one', () => {
  const p = normalizePrice(readPage(page(LIST_AND_PAY), 'https://www.amazon.com/dp/X'));
  assert.equal(p.price.amount, 24.5);
  assert.equal(p.price.as_printed, '$24.50');
  assert.equal(p.price.currency, 'USD');
  assert.match(p.price.basis, /apex-pricetopay-value/);
});

test('the same price twice is one price', () => {
  const p = normalizePrice(readPage(page(TWO_EQUAL), 'https://www.amazon.com/dp/X'));
  assert.equal(p.price.amount, 24.5);
  assert.match(p.price.basis, /a-price/);
});

test('two different prices and nothing marking the item price leaves it null', () => {
  const p = normalizePrice(readPage(page(TWO_DIFFERENT), 'https://www.amazon.com/dp/X'));
  assert.equal(p.price, null);
  assert.equal(p.price_ambiguous.count, 2);
  const block = readBlock({ kind: 'link', page: { ...p, via: 'plain' }, tried: [], url: 'https://www.amazon.com/dp/X' });
  assert.ok(block.missing.some((m) => /prints 2 different prices/.test(m)), JSON.stringify(block.missing));
});

test('a page with no price markup yields no price and says so', () => {
  const p = normalizePrice(readPage(page(''), 'https://shop.example/i/1'));
  assert.equal(p.price, null);
  const block = readBlock({ kind: 'link', page: { ...p, via: 'plain' }, tried: [], url: 'https://shop.example/i/1' });
  assert.ok(block.missing.includes('the page prints no price'), JSON.stringify(block.missing));
});
