// The DentaLoop lab and queue pages: the two strings in their heads, per locale.
//
// Both pages translate everything they show at runtime, except the title and the description in
// the head. The build copies the English shell into every locale, so those two strings have to be
// written per locale or six pages ship an English title. Each one comes from the page's own
// dictionary: the queue has a page name per locale, and the lab page has no name of its own (its
// h1 is "DentaLoop" in every language), so it uses the line under that h1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'ru', 'hi', 'zh-hans'];
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const QUEUE_JS = read('../atlas-dentaloop/lab/queue/queue.js');
const I18N = read('../atlas-dentaloop/lab/i18n.js');
const QUEUE_TITLES = JSON.parse(read('../atlas-dentaloop/lab/queue/page-titles.json'));
const LAB_TITLES = JSON.parse(read('../atlas-dentaloop/lab/page-titles.json'));
const BUILD = read('../scripts/build-atlas.py');

function queueDictionary() {
  const found = {};
  for (const m of QUEUE_JS.matchAll(/^\s{4}(?:'([a-z-]+)'|([a-z]+)): \{ h: '((?:[^'\\]|\\.)*)', sub: '((?:[^'\\]|\\.)*)'/gm)) {
    found[m[1] || m[2]] = { h: m[3].replace(/\\'/g, "'"), sub: m[4].replace(/\\'/g, "'") };
  }
  return found;
}

function labDictionary() {
  const found = {};
  for (const m of I18N.matchAll(/^  S(?:\.([a-z]+)|\.\('([a-z-]+)'\)|\['([a-z-]+)'\]) = \{ name:'[^']*', title:'[^']*', sub:'((?:[^'\\]|\\.)*)'/gm)) {
    found[m[1] || m[2] || m[3]] = m[4].replace(/\\'/g, "'");
  }
  return found;
}

test('the queue head says what the queue page itself says, in every locale', () => {
  assert.deepEqual(queueDictionary(), QUEUE_TITLES, 'the head and the page have drifted apart');
});

test('the lab head is the first clause of the line under the lab page h1', () => {
  const subs = labDictionary();
  assert.deepEqual(Object.keys(subs).sort(), [...LOCALES].sort(), 'a locale lost its subtitle');
  // The whole line is a sentence, and a sentence in a title is truncated in a tab and in a search
  // result, so the part that says which page this is goes missing exactly where it is needed. The
  // first clause is what distinguishes the page; the rest belongs in the description.
  const firstClause = (text) => {
    for (const sep of ['\u060c', '\u3001', ',', ';']) {
      if (text.includes(sep)) return text.split(sep)[0].trim();
    }
    return text.trim();
  };
  for (const code of LOCALES) {
    assert.equal(LAB_TITLES[code].sub, subs[code], `${code}: the description is not the page's own line`);
    assert.equal(LAB_TITLES[code].h, firstClause(subs[code]), `${code}: the lab head is not the first clause`);
    assert.ok(LAB_TITLES[code].h.length <= 32, `${code}: the lab head is too long for a title`);
  }
});

test('every locale has its own words, and only English has the English ones', () => {
  for (const code of LOCALES) {
    assert.ok(QUEUE_TITLES[code].h && QUEUE_TITLES[code].sub, `${code}: the queue head is incomplete`);
    if (code !== 'en') {
      assert.notEqual(QUEUE_TITLES[code].h, QUEUE_TITLES.en.h, `${code}: still the English queue name`);
      assert.notEqual(LAB_TITLES[code].h, LAB_TITLES.en.h, `${code}: still the English lab line`);
    }
  }
  assert.equal(new Set(LOCALES.map((c) => QUEUE_TITLES[c].h)).size, LOCALES.length,
    'two locales share one queue name');
});

test('the build writes both heads, and refuses to build a page without one', () => {
  assert.match(BUILD, /lab\/queue\/page-titles\.json/, 'the build does not read the queue head');
  assert.match(BUILD, /lab\/page-titles\.json/, 'the build does not read the lab head');
  assert.match(BUILD, /queue would ship an English title/, 'no refusal for a locale missing its queue head');
  assert.match(BUILD, /lab\/page-titles\.json has no line for/, 'no refusal for a locale missing its lab head');
});
