// #158's surface, a separate defect found while closing #157: the panel rounded every volume and
// area to a whole number, so a mesh in normalized coordinates - the reconstruction page's own
// output, extents around 0.4 - printed "Mesh volume 0" and "Surface area 1" on the card while the
// measurements download for the same mesh said 0.1 and 1.1. A rounded number is a claim, and "0"
// beside "0.1" is the page contradicting its own download.
//
// The rule is one rule: a decimal while the number is small enough for one to matter, a whole
// number once it is not. This holds both directions, because a fix that shows decimals everywhere
// would turn 8,000 into 8,000.0 and make the large meshes worse.
//
// The three formatters are read out of the shipped page and evaluated as they are written there,
// rather than re-implemented here: a test that re-implements the rule cannot fail when the page
// stops following it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../atlas-pages/procad.js', import.meta.url), 'utf8');

const nSmart = (() => {
  const start = SRC.indexOf('function n1(v)');
  const end = SRC.indexOf('\n', SRC.indexOf('function nSmart(v)'));
  assert.ok(start > 0 && end > start, 'the number formatters are not where they were');
  const body = SRC.slice(start, end);
  return new Function('LOC', body + '\nreturn nSmart;')('en-US');
})();

test('a small mesh shows a number, not a zero', () => {
  assert.equal(nSmart(0.1), '0.1', 'a normalized mesh volume still reads as zero');
  assert.equal(nSmart(1.1), '1.1');
  assert.equal(nSmart(0.40625), '0.4');
});

test('a large mesh keeps the whole number it had', () => {
  assert.equal(nSmart(8000), '8,000');
  assert.equal(nSmart(2400), '2,400');
  assert.equal(nSmart(425), '425');
  assert.equal(nSmart(10), '10');
});

test('the panel uses that rule for volume and area', () => {
  /* This assertion used to hold nSmart here, and nSmart is what turned a 0.3-unit cube's volume
     into "0.0" (#246). The rule it was protecting - a small number must not print as a whole
     number - is still the rule; the formatter that keeps it is nMeasure, which goes one decimal
     deeper below one unit so 0.027 prints as itself. */
  assert.match(SRC, /put\('pc-vol', integ\.valid \? nMeasure\(m\.vol\)/, 'volume is rounded to a whole number again');
  assert.match(SRC, /put\('pc-area', integ\.valid \? nMeasure\(m\.area\)/, 'area is rounded to a whole number again');
});
