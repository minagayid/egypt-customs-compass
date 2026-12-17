import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function paintStoreBody() {
  const js = read('../atlas-pages/customs.js');
  const start = js.indexOf('function paintStore(');
  assert.ok(start > 0, 'paintStore must exist in atlas-pages/customs.js');
  const end = js.indexOf('\n  }\n', start);
  assert.ok(end > start, 'paintStore must end before the file does');
  return js.slice(start, end);
}

test('picking a store line shows the worksheet controls and selects that line', () => {
  /* The worksheet is advertised on the page in every language, so it has to be
     reachable in the mode the page opens in. paintStore() is that mode: it draws
     the published rate card. If it hides the actions block, or leaves `selected`
     empty, the add button and the CSV have nothing to work from and the feature
     exists on the page and cannot be used. That is how it shipped once. */
  const body = paintStoreBody();
  assert.match(body, /selected = \{/, 'paintStore must set the picked line for the worksheet');
  assert.match(body, /actions\.hidden = false/, 'paintStore must show the add and download controls');
  assert.doesNotMatch(body, /actions\.hidden = true/, 'paintStore must not hide the worksheet controls');
});

test('the picked store line carries what the worksheet prints', () => {
  const body = paintStoreBody();
  for (const field of ['national_code', 'label_en', 'label_ar', 'effective_from']) {
    assert.ok(body.includes(field), `paintStore must take ${field} from the store row`);
  }
  assert.match(body, /rateLabel: rateText\(row\)/, 'the worksheet prints the rate the card printed');
  const js = read('../atlas-pages/customs.js');
  assert.match(js, /rateLabel: selected\.rateLabel/, 'the added line keeps that rate label');
});

test('the description says whose words it prints, and the CSV says so too', () => {
  /* The Egyptian store carries the authority's Arabic descriptions word for
     word. Under a bare "Description" a reader takes them for this page's own
     words, and a spreadsheet outlives the page that explained them. */
  const js = read('../atlas-pages/customs.js');
  const body = paintStoreBody();
  assert.match(body, /descLabel\(descText\)/, 'the store path labels the description it prints');
  assert.match(js, /r_desc_store/, 'there is a string that names the publisher');
  assert.match(js, /description_as_published_in_source_language/,
    'the CSV header says the description is the source language, not ours');
  assert.doesNotMatch(js, /'code', 'description', 'published_rate_percent'/,
    'the CSV header no longer calls it a plain description');
});
