import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('a saved theme is applied before the stylesheet, so no page flashes the wrong one', () => {
  assert.ok(existsSync(new URL('../atlas-pages/theme.js', import.meta.url)));
  const early = read('../atlas-pages/theme.js');
  assert.match(early, /localStorage\.getItem\('atlas\.theme'\)/);
  assert.match(early, /setAttribute\('data-theme'/);
  const build = read('../scripts/build-atlas-pages.py');
  const theme = build.indexOf('/site/theme.js');
  const css = build.indexOf('/site/site.css');
  assert.ok(theme > 0 && theme < css, 'theme.js must come before site.css in the head');
  assert.match(build.slice(theme - 40, theme), /<script src="[^>]*$/, 'theme.js must not be deferred');
});

test('every theme block that sets the accent also sets the colour that sits on it', () => {
  const css = read('../atlas-pages/site.css');
  const accents = css.match(/--accent:/g) || [];
  const onAccent = css.match(/--on-accent:/g) || [];
  assert.ok(accents.length >= 4, 'expected the four theme blocks');
  assert.equal(onAccent.length, accents.length);
  assert.match(css, /\.btn\{[^}]*color:var\(--on-accent\)/);
  assert.match(css, /\.skip\{[^}]*color:var\(--on-accent\)/);
  assert.doesNotMatch(css, /\.btn\.ghost\{[^}]*color:var\(--on-accent\)/);
});

test('the protein comparison reads a second record and lays the two out side by side', () => {
  const js = read('../atlas-pages/genopedia.js');
  assert.match(js, /gp-cmp-run/);
  assert.match(js, /gp-cmp-acc/);
  assert.match(js, /uniprotkb\/' \+ encodeURIComponent\(acc\)/);
  assert.match(js, /function compareHtml/);
  assert.match(js, /table class="cmp"/);
  assert.match(js, /does not align their sequences/);
});

test('the dossier leaves as RIS with one block per record', () => {
  const js = read('../atlas-pages/innovator.js');
  assert.match(js, /function risText/);
  for (const tag of ['TY  - ', 'TI  - ', 'AU  - ', 'PY  - ', 'DO  - ', 'ER  - ']) {
    assert.ok(js.includes(tag), 'RIS tag missing: ' + tag);
  }
  assert.match(js, /iv-ris/);
});

test('ProCAD keeps its own check of the maths against shapes with an exact answer', () => {
  const js = read('../atlas-pages/procad.js');
  assert.match(js, /function cubeMesh/);
  assert.match(js, /function sphereMesh/);
  assert.match(js, /pc-verify-list/);
  assert.match(js, /verify_vol/);
  assert.match(js, /verify_area/);
});
