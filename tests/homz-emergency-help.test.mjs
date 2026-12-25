// Mina, 13:46 today, through main: a page that decides someone's chest pain is an
// emergency and then says nothing about getting help is the worst thing we could ship.
// The demo case card printed the flag and the disposition and stopped there, so a person
// was told they were in an emergency and left with nothing to do about it.
//
// These run the help line the landing page actually ships, rather than looking for a
// sentence in the source: the map and the function are lifted out of the page script and
// called here, once per language, on an emergency case and on a routine one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const JS = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');

const LANGS = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];

// The page is a classic script in an IIFE, so the two declarations are evaluated on their
// own, exactly as written in the file that is served.
const emergencyHelp = (() => {
  const start = JS.indexOf('const EMERGENCY_HELP');
  const end = JS.indexOf('/* end emergency help */');
  assert.ok(start !== -1 && end > start, 'the emergency help block is not in the landing page');
  const src = JS.slice(start, end);
  return new Function(src + '\nreturn { emergencyHelp: emergencyHelp, EMERGENCY_HELP: EMERGENCY_HELP };')();
})();

const emergencyCase = { triage: { level: 'emergency', matches: [{ pattern: 'chest pain' }] } };
const routineCase = { triage: { level: 'routine' } };

test('an emergency case prints the help line, and a routine case does not', () => {
  for (const lang of LANGS) {
    const html = emergencyHelp.emergencyHelp(lang, emergencyCase);
    assert.match(html, /data-emergency-help="1"/, lang + ': no help line on an emergency case');
    assert.match(html, /hd-emergency-head/, lang + ': the help line has no heading');
    assert.equal(emergencyHelp.emergencyHelp(lang, routineCase), '', lang + ': a routine case must not print the help line');
    assert.equal(emergencyHelp.emergencyHelp(lang, {}), '', lang + ': a case with no screening must not print the help line');
  }
});

test('every language has its own words, and none of them is English by accident', () => {
  const heads = new Set();
  for (const lang of LANGS) {
    const help = emergencyHelp.EMERGENCY_HELP[lang];
    assert.ok(help && help.head && help.body, lang + ': the help line is missing');
    heads.add(help.head);
  }
  assert.equal(heads.size, LANGS.length, 'two languages share one heading: one of them was not written');
});

test('the help line carries no phone number, because the page does not know the country', () => {
  for (const lang of LANGS) {
    const help = emergencyHelp.EMERGENCY_HELP[lang];
    for (const text of [help.head, help.body]) {
      assert.doesNotMatch(text, /[0-9]/, lang + ': a digit in the help line is a number this page cannot know is right');
      assert.doesNotMatch(text, /[٠-٩۰-۹]/, lang + ': an Arabic-Indic or Persian digit in the help line');
    }
  }
});

test('a disposition that says emergency is enough, with no triage record on the case', () => {
  const html = emergencyHelp.emergencyHelp('en', { disposition: { level: 'emergency', code: 'pattern-emergency' } });
  assert.match(html, /data-emergency-help="1"/, 'a disposition-only emergency must still get the help line');
});

test('the help line is rendered before the case, not after it', () => {
  assert.match(JS, /out\.innerHTML = emergencyHelp\(lang, data\.case\) \+ line \+ renderCase\(/,
    'the help line must lead the answer, or the person reads the case before they read what to do');
});
