// A published description is text. The UK schedule prints its own line breaks as <br>
// inside the wording, so a description arrived on the page reading "more than 0,365 mm,
// and<br> <br><br><br> coated with a gold layer" - four literal tags in the middle of
// the sentence a reader uses to decide what their goods are. The tariff's own wording
// is cleaned before it is rendered, and whatever a publisher sends, no markup reaches
// the page from a description.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

/* The page ships as a browser script, so the function is taken from the source that is
   served rather than from a copy: a test against a re-implementation would pass while
   the page printed tags. */
function loadTariffText() {
  const start = page.indexOf('function tariffText(');
  assert.ok(start > -1, 'the page carries tariffText');
  let depth = 0;
  let i = page.indexOf('{', start);
  const from = i;
  for (; i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    else if (page[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  const body = page.slice(start, i + 1);
  // eslint-disable-next-line no-new-func
  return new Function(`return (${body.replace('function tariffText(', 'function (')})`)();
}

const clean = loadTariffText();

test('a line break the schedule prints becomes a space, not a tag', () => {
  const out = clean('Poly(ethylene) film in rolls:<br> <br><br><br>- with a thickness of 0,335 mm');
  assert.ok(!/<|>/.test(out), `no tags survive: ${out}`);
  assert.match(out, /rolls: - with a thickness of 0,335 mm/);
});

test('entities the tariff uses are decoded, and their markup does not come back', () => {
  assert.equal(clean('Cotton &amp; polyester'), 'Cotton & polyester');
  assert.equal(clean('10&nbsp;mm'), '10 mm');
  assert.equal(clean('a &lt;br&gt; b'), 'a b', 'a tag written as an entity is still a tag');
  assert.equal(clean('caf&#233;'), 'café');
});

test('a tag nobody expects is dropped rather than rendered', () => {
  const out = clean('<script>alert(1)</script>Stainless steel flask<img src=x onerror=alert(1)>');
  assert.ok(!/<|>/.test(out), `no markup: ${out}`);
  assert.match(out, /Stainless steel flask/);
  assert.ok(!/alert/.test(out) || !/<script/.test(out));
});

test('stripping does not leave doubled spaces or a trailing blank', () => {
  assert.equal(clean('  Men&#39;s   overcoats <br/>  knitted  '), "Men's overcoats knitted");
});

test('the description, the note and the worksheet CSV all pass through it', () => {
  assert.match(page, /var descText = tariffText\(row\.label_en \|\| ''\)/);
  assert.match(page, /desc\.textContent = tariffText\(line\.description_ar \|\| ''\)/);
  assert.match(page, /function label\(r\) \{ return tariffText\(/, 'the note and the exports read the cleaned wording');
  assert.match(page, /csvCell\(tariffText\(row\.en\)\)/);
});
