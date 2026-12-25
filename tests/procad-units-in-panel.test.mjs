// The served page printed "400.0 mm²" and "80.0 mm" in its measurement panel four lines above a
// Units row saying "these are model units, not millimetres, unless the file declares them". A
// dental tool that labels a number in millimetres it has just said it cannot give in millimetres
// is worse than one that shows no unit at all: on a crown or a margin that is the difference
// between a fit and a remake.
//
// The rule the volume and area rows already followed is now the rule for the whole card: a unit
// lives in a span the page can hide, and the page hides every one of them when the file declares
// no unit. This test holds both halves, from the generator that writes the markup and the script
// that hides it, because the contradiction can be reintroduced in either place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const gen = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
const js = readFileSync(new URL('../atlas-pages/procad.js', import.meta.url), 'utf8');

/* The measurement panel only: from the disclosure's body to the section canvas that closes it. */
const start = gen.indexOf('<div class="adv-body">');
const end = gen.indexOf('id="pc-section-badge"');
assert.ok(start > 0 && end > start, 'the measurement panel is not where this test expects it');
const panel = gen.slice(start, end);

test('no unit in the measurement panel sits outside a span the page can hide', () => {
  /* Remove every span the page can hide - the dimension units and the -unit spans - then remove
     the tags themselves and read what a person would see. A millimetre sign left in that text is
     a unit that prints for a file which declares none. */
  const stripped = panel.replace(/<span id="pc-(?:mm-[a-z]|[a-z-]+-unit)">[^<]*<\/span>/g, '');
  const text = stripped.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /\bmm\b|mm\u00b2|mm\u00b3/,
    'a unit outside a hideable span prints mm for a file that declares none');
});

test('every unit span in the panel is in the list the page hides', () => {
  const ids = [...panel.matchAll(/id="(pc-[a-z-]+-unit)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 5, 'expected the volume, area and slice units, found ' + ids.length);
  const list = js.match(/for \(var id of \[([\s\S]*?)\]\) \{/);
  assert.ok(list, 'the hide list is not where this test expects it');
  for (const id of ids) {
    assert.ok(list[1].includes("'" + id + "'"), id + ' is not hidden when the file declares no units');
  }
});

test('a successful load opens the panel holding the numbers', () => {
  /* The upload happens because the person wants these numbers; making them find a disclosure
     first is the tool being coy about its own output. */
  assert.match(js, /var adv = document\.querySelector\('details\.adv'\);\s*\n\s*if \(adv\) adv\.open = true;/,
    'the measurement panel does not open after a load');
  const load = js.slice(js.indexOf('function load(file)'));
  const openAt = load.indexOf('adv.open = true');
  const catchAt = load.indexOf('} catch (e)');
  assert.ok(openAt > 0 && catchAt > openAt, 'the panel opens on the failure path, or not at all');
});
