import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const js = read('atlas-pages/innovator.js');
const py = ['scripts/build-atlas-pages.py', 'scripts/atlas_de.py', 'scripts/atlas_es.py', 'scripts/atlas_fr.py',
  'scripts/atlas_ru.py', 'scripts/atlas_zh.py', 'scripts/atlas_hi.py'].map(read).join('\n');
const fixture = JSON.parse(read('tests/fixtures/innovator-solar-soiling-rows.json'));

function grab(name) {
  const i = js.indexOf('function ' + name + '(');
  assert.ok(i > -1, 'missing ' + name);
  let depth = 0;
  const open = js.indexOf('{', i);
  for (let k = open; k < js.length; k++) {
    if (js[k] === '{') depth++;
    else if (js[k] === '}' && --depth === 0) return js.slice(i, k + 1);
  }
  throw new Error('unclosed ' + name);
}

const pageFns = 'var TEXT_MIN = 80;\n' + [grab('textState'), grab('readable'), grab('arxivIdOf'), grab('citeId'), grab('usable')].join('\n');
const api = runInNewContext(pageFns + '\n' + grab('orderPapers') + '\n({usable: usable, textState: textState, order: orderPapers});', {});

const rows = fixture.rows;
const label = (p) => (api.usable(p) ? (api.textState(p) === 'text' ? 'text' : 'unknown') : 'none');

test('the search QA called a dead end really does lead with records that cannot be used', () => {
  /* The payload is the served one, not a shape built to make the test pass. If
     this assertion ever stops holding the fixture is stale, and the ordering test
     below would be proving nothing about the real list. */
  assert.equal(rows.length, 85, 'fixture is the served payload for this query');
  const usable = rows.filter(api.usable).length;
  assert.ok(usable > 0 && usable < rows.length, 'the list has both kinds: ' + usable + ' of ' + rows.length);
  assert.ok(rows.slice(0, 3).every((p) => !api.usable(p)), 'the first three rows in register order cannot be used');
  assert.ok(rows.slice(0, 3).every((p) => p.source === 'Crossref'), 'and they are the Crossref metadata rows');
});

test('on relevance, the records this page can read come first', () => {
  /* Spread into a host array: a filter on a vm-realm array returns a vm-realm
     array, and deepStrictEqual compares prototypes. */
  const ordered = [...api.order(rows, 'rel')];
  assert.equal(ordered.length, rows.length, 'nothing is dropped or duplicated');
  assert.deepEqual(new Set(ordered.map((p) => p.id)), new Set(rows.map((p) => p.id)));
  assert.ok(ordered.slice(0, 3).every(api.usable), 'the first three rows a stranger ticks can all be used');
  /* Three tiers: text on the card, then an open copy whose text is unknown until
     sent, then a record with nothing to read. */
  const labels = ordered.map(label);
  const firstNone = labels.indexOf('none');
  const firstUnknown = labels.indexOf('unknown');
  if (firstNone > -1 && firstUnknown > -1) assert.ok(firstUnknown < firstNone, 'unknown before none');
  assert.equal(labels.indexOf('text'), 0, 'the readable records start the list');
  /* Each tier keeps the registers' own order, so relevance still means something. */
  for (const tier of ['text', 'unknown', 'none']) {
    const fromOrdered = ordered.filter((p) => label(p) === tier).map((p) => p.id);
    const fromPayload = rows.filter((p) => label(p) === tier).map((p) => p.id);
    assert.deepEqual(fromOrdered, fromPayload, 'the ' + tier + ' records keep their order');
  }
});

test('an explicit date sort stays the chronology the person asked for', () => {
  const old = [...api.order(rows, 'old')];
  assert.deepEqual(old.map((p) => p.id), [...api.order(rows, 'old')].map((p) => p.id), 'stable');
  const dated = old.filter((p) => /^\d{4}/.test(String(p.date || p.year || '')));
  assert.ok(dated.length > 5, 'the fixture carries dates');
  /* An unusable record with an early date must not be pushed behind a usable one
     with a late date: the date sort is left alone. */
  const firstUnusable = old.findIndex((p) => !api.usable(p));
  const usableAfter = old.slice(firstUnusable + 1).some(api.usable);
  assert.ok(firstUnusable > -1 && usableAfter, 'usable and unusable records are interleaved by date, not partitioned');
});

test('the status line counts what can be used, with the same predicate as the badge', () => {
  assert.match(js, /var usableCount = papers\.filter\(usable\)\.length;/, 'one count, from the one predicate');
  assert.match(js, /iv_usable/, 'the count is in the status line');
  assert.match(js, /fmt\(L\('results', '\{n\} records'\), \{ n: papers\.length \}\) \+ ' · ' \+[\s\S]{0,120}?iv_usable/,
    'the count sits next to the total');
  /* The zero case is said at the search, not left to the combine. */
  assert.match(js, /if \(!usableCount\) \{[\s\S]{0,400}?iv_none_usable/, 'nothing usable is said at the search');
  assert.match(js, /LN\('iv_none_usable', papers\.length/, 'and it counts what came back');
});

test('every language carries the count, the zero case and the ordering note', () => {
  for (const k of ['iv_usable', 'iv_none_usable_one', 'iv_none_usable_other', 'iv_order_note']) {
    const hits = py.split(k + '=').length - 1;
    assert.ok(hits >= 8, 'missing ' + k + ' in some language: ' + hits + ' of 8');
  }
});
