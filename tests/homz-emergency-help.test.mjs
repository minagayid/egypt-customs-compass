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

test('the help lines are rendered before the case, not after it', () => {
  // The emergency line first, then the standing line that shows for everybody, then the case.
  assert.match(JS, /emergencyHelp\(lang, data\.case\) \+ standingHelp\(lang\) \+ line/,
    'the help lines must lead the answer, or the person reads the case before they read what to do');
  assert.match(JS, /\+ line\n\s+\+ renderCase\(data\.case, \{/, 'the case must come after both lines');
});

/* Mina, 14:13: the page must not reassure in a language it cannot read. Three states, not two,
   and the safety line shows for everybody rather than only when the page is confident. */
const pageHelpers = (() => {
  const start = JS.indexOf('const STANDING_HELP');
  const end = JS.indexOf('const emergencyHelp');
  assert.ok(start !== -1 && end > start, 'the standing help block is not in the landing page');
  return new Function(JS.slice(start, end) + '\nreturn { STANDING_HELP: STANDING_HELP, standingHelp: standingHelp, screened: screened };')();
})();

test('the standing safety line is there for every reader, in every language, with no phone number', () => {
  for (const lang of LANGS) {
    const html = pageHelpers.standingHelp(lang);
    assert.match(html, /data-standing-help="1"/, lang + ': no standing help line');
    const text = pageHelpers.STANDING_HELP[lang];
    assert.ok(text && text.length > 30, lang + ': the standing line is missing or a stub');
    assert.doesNotMatch(text, /[0-9٠-٩۰-۹]/, lang + ': a digit is a number this page cannot know is right');
  }
  assert.equal(new Set(LANGS.map((l) => pageHelpers.STANDING_HELP[l])).size, LANGS.length,
    'two languages share one standing line: one of them was not written');
});

test('a sentence the screen cannot read is not screened, and the page knows it', () => {
  const french = 'Douleur thoracique en montant les escaliers depuis trois jours, et elle irradie vers mon bras gauche.';
  assert.equal(pageHelpers.screened('fr', french), false, 'a French sentence must not be called screened');
  assert.equal(pageHelpers.screened('de', 'Brustschmerz seit drei Tagen, und es zieht in den linken Arm.'), false, 'German');
  assert.equal(pageHelpers.screened('en', 'Chest pain when I climb the stairs'), true, 'English is screened');
  assert.equal(pageHelpers.screened('ar', 'وجع في صدري من تلات أيام'), true, 'Arabic script is screened');
});

/* The page's language decides, and no word list overrules it. "Pain" is bread in French, so a
   French page whose sentence happens to hold English-looking words was telling the reader the
   check had run when it had not: the same false promise in a quieter voice, and worse than not
   screening, because the reader is told the check happened. */
test('a page in a language the screen cannot read is not screened, whatever the words look like', () => {
  assert.equal(pageHelpers.screened('fr', 'chest pain for three days'), false,
    'English-looking words on a French page were called screened: "pain" is bread there');
  assert.equal(pageHelpers.screened('fr', 'Douleur depuis trois jours, is it serious?'), false,
    'a French page was screened because the sentence held "is" and "it"');
  assert.equal(pageHelpers.screened('de', 'pain seit drei Tagen'), false, 'German page, English word');
  assert.equal(pageHelpers.screened('es', 'dolor de pecho, tiene fiebre'), false, 'Spanish page');
  assert.equal(pageHelpers.screened('fr', 'وجع في صدري من تلات أيام'), false,
    'the page language decides, not the script: a French page did not run the Arabic screen');
  assert.equal(pageHelpers.screened('en', 'وجع في صدري من تلات أيام'), true,
    'Arabic words on an English page are still words the screen can read');
  assert.equal(pageHelpers.screened('en', 'ok'), false,
    'an English page with nothing to read must not claim a screening either');
});

test('the not-screened state is passed to the renderer, and the renderer has a third state', () => {
  assert.match(JS, /screened: couldScreen/, 'the page must tell the renderer whether it could screen');
  const render = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
  assert.match(render, /options\.screened !== false/, 'the renderer must honour the not-screened state');
  assert.match(render, /triageNotScreened/, 'the card must have a label for it');
  assert.match(render, /data-not-screened/, 'the card must say it in a sentence, not only a label');
});
