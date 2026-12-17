// The page reads every amount with one parser. These tests run the parser out of
// the shipped source, so the rule that is tested is the rule the page runs: junk
// and negatives are refused rather than becoming zero, Arabic-Indic digits and
// thousands separators are read, and every amount is rounded the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'atlas-pages', 'customs.js'), 'utf8');

function extract(name) {
  const start = source.indexOf('function ' + name);
  assert.notEqual(start, -1, name + ' is not in the page source');
  let depth = 0;
  let i = source.indexOf('{', start);
  const from = i;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) { i += 1; break; }
    }
  }
  return source.slice(start, i);
}

const maxLine = (source.match(/var MAX_AMOUNT = [^;]+;/) || ['var MAX_AMOUNT = 1e12;'])[0];
const factory = new Function(
  maxLine + '\n' + extract('round2') + '\n' + extract('parseAmount') +
  '\nreturn { parseAmount, round2 };'
);
const { parseAmount, round2 } = factory();

test('empty is zero and not an error', () => {
  assert.deepEqual(parseAmount(''), { ok: true, value: 0, empty: true });
  assert.deepEqual(parseAmount('   '), { ok: true, value: 0, empty: true });
  assert.deepEqual(parseAmount(null), { ok: true, value: 0, empty: true });
});

test('zero is a number', () => {
  assert.equal(parseAmount('0').ok, true);
  assert.equal(parseAmount('0').value, 0);
  assert.equal(parseAmount('0.00').value, 0);
});

test('plain amounts, decimals and thousands separators', () => {
  assert.equal(parseAmount('10000').value, 10000);
  assert.equal(parseAmount('10,000').value, 10000);
  assert.equal(parseAmount('1,234,567.89').value, 1234567.89);
  assert.equal(parseAmount(' 12.5 ').value, 12.5);
});

test('Arabic-Indic and extended Arabic-Indic digits are read', () => {
  assert.equal(parseAmount('١٢٣٤').value, 1234);
  assert.equal(parseAmount('۱۲۳۴').value, 1234);
  assert.equal(parseAmount('١٠٠٠٠').value, 10000);
});

test('a negative is refused, not turned into zero', () => {
  const p = parseAmount('-5');
  assert.equal(p.ok, false);
  assert.equal(p.code, 'invalid');
});

test('junk is refused', () => {
  for (const bad of ['abc', '12abc', '1.2.3', '--5', '1,2,3.4.5', '1e5', 'NaN', 'Infinity']) {
    assert.equal(parseAmount(bad).ok, false, bad + ' should be refused');
  }
});

test('a very large amount is refused rather than losing precision', () => {
  assert.equal(parseAmount('1000000000000000000').ok, false);
  assert.equal(parseAmount('1000000000000000000').code, 'too_large');
  assert.equal(parseAmount('1000000000000').ok, true);
});

test('one rounding rule: half up, two decimals', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(parseAmount('1.005').value, 1.01);
  assert.equal(parseAmount('1.004').value, 1);
});

test('a missing csv cell is empty, never the word undefined', () => {
  const { csvCell } = new Function(extract('csvCell') + '\nreturn { csvCell };')();
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell('EG'), 'EG');
  assert.equal(csvCell(0), '0');
});

test('a comma that is not a thousands group is refused, never read as a bigger number', () => {
  assert.equal(parseAmount('1,2').ok, false);
  assert.equal(parseAmount('12,5').ok, false);
  assert.equal(parseAmount('1,23').ok, false);
  assert.equal(parseAmount('1,234').value, 1234);
  assert.equal(parseAmount('1,234.56').value, 1234.56);
});

test('the Arabic decimal and thousands separators are read', () => {
  assert.equal(parseAmount('١٢٫٥٠').value, 12.5);
  assert.equal(parseAmount('١٬٢٣٤').value, 1234);
  assert.equal(parseAmount('١٢٫٥').value, 12.5);
});


// Money rounds half up on the decimal that was typed. The float route printed
// 10.07 for 10.075 because 10.075 is 10.074999999999999289 in binary, and a
// broker adding a hundred lines finds that difference.
test('a half-piastre rounds up on the typed decimal', () => {
  assert.equal(parseAmount('10.075').value, 10.08);
  assert.equal(parseAmount('10.074').value, 10.07);
  assert.equal(parseAmount('1.005').value, 1.01);
  assert.equal(parseAmount('2.675').value, 2.68);
  assert.equal(parseAmount('0.005').value, 0.01);
  assert.equal(parseAmount('0.004').value, 0.00);
  assert.equal(parseAmount('12.505').value, 12.51);
});

test('round2 is the same rule for a computed amount', () => {
  assert.equal(round2(10.075), 10.08);
  assert.equal(round2(10.074), 10.07);
  assert.equal(round2(1007.4999), 1007.5);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(round2(-10.075), -10.08);
});
