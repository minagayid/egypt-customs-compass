// #246 and #245, both reproduced on the served page.
//
// #246: a valid closed cube with 0.3-unit extents reported "Mesh volume 0.0" and "Surface area 0.0"
// where the values are 0.027 and 0.54. One decimal turns a real number into a denial, and on a
// measurement tool a denial is worse than no number: the person is told their file is empty.
//
// #245: "That file could not be read." and nothing else - no reason, no accepted formats, no next
// step. The parser knew why and the sentence threw it away.
//
// The page script needs a DOM, so the formatter is lifted out and driven directly, and the refusal
// is held on the code that builds it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../atlas-pages/procad.js', import.meta.url), 'utf8');

function grab(name) {
  const start = SRC.indexOf('function ' + name + '(');
  assert.ok(start > 0, name + ' is gone');
  let depth = 0, i = SRC.indexOf('{', start);
  for (let j = i; j < SRC.length; j++) {
    if (SRC[j] === '{') depth++;
    else if (SRC[j] === '}') { depth--; if (!depth) return SRC.slice(start, j + 1); }
  }
  throw new Error('unbalanced ' + name);
}

const LOC = 'en-US';
const n0 = (v) => Math.round(Number(v)).toLocaleString(LOC);
const n1 = (v) => Number(v).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nSmart = (v) => (Math.abs(Number(v)) >= 10 ? n0(v) : n1(v));
const nMeasure = new Function('LOC', 'n0', 'n1', 'nSmart', grab('nMeasure') + '\nreturn nMeasure;')(LOC, n0, n1, nSmart);

test('a 0.3-unit cube reports its real volume and surface area', () => {
  assert.equal(nMeasure(0.027), '0.027');
  assert.equal(nMeasure(0.54), '0.54');
});

test('a small number never collapses to zero, and a true zero still prints', () => {
  for (const v of [0.001, 0.0004, 0.0123, 0.99]) {
    assert.notEqual(nMeasure(v), '0.0', v + ' printed as zero');
    assert.notEqual(nMeasure(v), '0', v + ' printed as zero');
  }
  assert.equal(nMeasure(0), '0');
});

test('whole numbers stay whole, so the card does not gain decimals it never had', () => {
  assert.equal(nMeasure(2944), '2,944');
  assert.equal(nMeasure(9.3), '9.3');
});

test('the panel uses the measurement formatter for volume and area', () => {
  assert.match(SRC, /put\('pc-vol', integ\.valid \? nMeasure\(m\.vol\)/);
  assert.match(SRC, /put\('pc-area', integ\.valid \? nMeasure\(m\.area\)/);
});

test('a refusal carries the reason the parser gave, not a bare sentence', () => {
  const start = SRC.indexOf('function failLoad(');
  const body = SRC.slice(start, SRC.indexOf('\n  }', start));
  assert.match(body, /function failLoad\(reason, name\)/, 'failLoad no longer takes the reason');
  assert.match(body, /say\(failWords\(name, reason, shown\), true\)/, 'the reason is still thrown away');
  assert.ok(!/atlasProCAD\.example\(\)/.test(body), 'a refusal still falls back to the example');
  assert.ok(!/apply\(/.test(body), 'a refusal still rewrites the measurements');
  assert.match(SRC, /failLoad\(e && e\.message \? e\.message : '', file && file\.name\)/, 'the parser error does not reach the sentence');
});

test('the refusal reads from the copy table, in all eight languages', () => {
  const words = grab('failWords');
  assert.match(words, /word\('badfile'/, 'the sentence is built inline instead of from the copy table');
  assert.match(words, /word\('badfile_reason'/, 'the reason sentence is not in the copy table');
  assert.ok(!/indexOf\('ar'\)/.test(words), 'the refusal still branches on the language in code');
  /* The loader closure holds `t` and not L(); calling L() here once threw and reported a good
     file as unreadable, so this sentence must read the dictionary the way the closure does. */
  assert.ok(!/\bL\(/.test(words), 'the refusal calls L() from the loader closure');
  const langs = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'];
  const needed = ['badfile', 'badfile_reason', 'badfile_empty', 'badfile_big', 'badfile_ext'];
  for (const lang of langs) {
    const copy = JSON.parse(readFileSync(new URL('../atlas-copy/procad/' + lang + '.json', import.meta.url), 'utf8'));
    for (const key of needed) {
      assert.ok(copy[key] && copy[key].trim().length > 2, lang + ' has no ' + key);
    }
    for (const ph of ['{name}', '{mb}', '{shown}']) {
      assert.ok(copy.badfile.includes(ph), lang + ' badfile has no ' + ph);
    }
    assert.ok(copy.badfile_reason.includes('{why}'), lang + ' reason has no {why}');
    if (lang !== 'en') {
      assert.notEqual(copy.badfile, JSON.parse(readFileSync(new URL('../atlas-copy/procad/en.json', import.meta.url), 'utf8')).badfile, lang + ' still carries the English sentence');
    }
  }
});

test('every refusal path names its own reason', () => {
  assert.match(SRC, /failLoad\(word\('badfile_ext'/, 'the wrong-extension refusal has no reason');
  assert.match(SRC, /failLoad\(word\('badfile_empty'/, 'the empty-file refusal has no reason');
  assert.match(SRC, /failLoad\(fillCopy\(word\('badfile_big'/, 'the size refusal has no reason');
});
