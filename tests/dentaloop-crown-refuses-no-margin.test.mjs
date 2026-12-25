// A design that cannot be fitted is not a design.
//
// A visitor loaded a scan with no margin ring. The page reported "no open margin ring in this
// scan" in its own numbers and then said "Crown designed." and handed over an eight-triangle STL:
// the download was gated on the mesh being a closed solid with volume, and a cube of eight
// triangles passes both. A crown with nothing to sit on cannot be milled, so the page refuses it
// and says what the scan needs, in the language the page is in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const JS = readFileSync(new URL('../atlas-dentaloop/assets/crown-studio.js', import.meta.url), 'utf8');
const design = JS.slice(JS.indexOf('  function design() {'), JS.indexOf('  function loadScan('));

test('a scan with no margin ring designs nothing and offers no download', () => {
  assert.match(design, /if \(!crownData\.loops\.length\) \{[\s\S]*?status\.textContent = tx\('noMarginScan'\)[\s\S]*?dl\.disabled = true[\s\S]*?return;/,
    'the margin ring is not checked before the headline and the download');
  /* The order is the point: a refusal that runs after the download is enabled is not a refusal. */
  const refuse = design.indexOf('!crownData.loops.length');
  const enable = design.indexOf('dl.disabled = false');
  assert.ok(refuse !== -1 && enable !== -1 && refuse < enable, 'the download is enabled before the margin is checked');
  assert.doesNotMatch(design.slice(0, refuse), /status\.textContent = (draws\(\) \? t\.ready|t\.ready)/,
    'the page claims a design before it has checked for a margin');
});

test('the refusal says what the scan needs, in every language the page is written in', () => {
  const LANGS = ['en', 'ar', 'de', 'fr', 'es', 'ru', 'hi', 'zh-hans'];
  for (const lang of LANGS) {
    assert.ok(JS.includes('noMarginScan'), lang + ': the refusal has no sentence');
  }
  const said = [...JS.matchAll(/noMarginScan:\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
  assert.equal(new Set(said).size, LANGS.length, 'two languages share one sentence, so one of them is untranslated');
  for (const sentence of said) {
    assert.ok(sentence.length > 60, 'a refusal too short to say what the scan needs: ' + sentence);
    assert.match(sentence, /margin|حافة|Rand|cervicale|margen|края|मार्जिन|边缘/i, 'the refusal does not name the margin: ' + sentence);
  }
});
