// A product data block that carries one offer per variant is a page with several
// prices, not a page with a price. Taking offers[0] and calling it the page's price
// is how duty gets priced on the smallest size or the cheapest pack with nothing on
// the screen saying so. The page is priced only when it prints one number: one
// offer, or variants that all print the same number.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readPage } from '../lib/customs/extract.mjs';
import { normalizePrice, readBlock } from '../lib/customs/ladder.mjs';

const page = (offers) => `<!doctype html><html><head><title>Cotton t-shirt</title>
<meta property="og:description" content="Men's cotton t-shirt"></head><body>
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Product', name: 'Cotton t-shirt',
  offers,
})}</script></body></html>`;

const offer = (price, currency = 'EGP') => ({ '@type': 'Offer', price, priceCurrency: currency });

test('one offer is the page price', () => {
  const p = normalizePrice(readPage(page(offer('450')), 'https://shop.example/i/1'));
  assert.equal(p.price.amount, 450);
  assert.equal(p.price.currency, 'EGP');
  assert.match(p.price.basis, /product data block/);
});

test('variants that print the same number are still one price', () => {
  const p = normalizePrice(readPage(page([offer('450'), offer('450')]), 'https://shop.example/i/1'));
  assert.equal(p.price.amount, 450);
  assert.match(p.price.basis, /all 2 variants print the same price/);
});

test('variants at different prices leave the price null, and the read says why', () => {
  const p = normalizePrice(readPage(page([offer('450'), offer('620'), offer('890')]), 'https://shop.example/i/1'));
  assert.equal(p.price, null, 'no single price is offered');
  assert.equal(p.price_ambiguous.count, 3);
  assert.deepEqual(p.price_ambiguous.prices, ['450', '620', '890']);
  const block = readBlock({ kind: 'link', page: { ...p, via: 'plain' }, tried: [], url: 'https://shop.example/i/1' });
  assert.ok(block.missing.some((m) => /prints 3 different prices/.test(m)), JSON.stringify(block.missing));
});

test('an ambiguous block is not rescued by a meta tag or by the markup', () => {
  // The variants disagree, so a single number elsewhere on the page cannot settle it either:
  // picking one of them would be the same guess with a different source.
  const html = `<!doctype html><html><head><title>Cotton t-shirt</title>
<meta property="og:description" content="Men's cotton t-shirt">
<meta property="product:price:amount" content="450"><meta property="product:price:currency" content="EGP"></head><body>
<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Cotton t-shirt', offers: [offer('450'), offer('620')] })}</script>
</body></html>`;
  const p = normalizePrice(readPage(html, 'https://shop.example/i/1'));
  assert.equal(p.price, null);
  assert.equal(p.price_ambiguous.count, 2);
});
