// Mina, 19:59, through main: the page he lands on must take an input and return an
// output without hunting. /homzdoctor/ is that page, and it had no input at all.
//
// These hold the two halves that can go quietly wrong: the landing form has to exist
// in both languages the case service speaks, and the demonstration has to be able to
// build a case from the sentence alone without inventing a value nobody chose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { demoIntakeFill } from '../functions/api/homz/_lib.mjs';
import { readStory } from '../functions/api/homz/story-parse.mjs';

const GEN = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
const JS = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');

test('the landing page has a field, a button and somewhere for the answer', () => {
  const body = GEN.slice(GEN.indexOf('def demo_homzdoctor'), GEN.indexOf('def demo_procad'));
  assert.match(body, /<textarea id="hd-one"/, 'no input on the landing page');
  assert.match(body, /id="hd-one-go"/, 'no button to prepare the case');
  assert.match(body, /id="hd-one-out"/, 'nowhere for the output to land');
  assert.ok(!/lang not in \('en', 'ar'\)/.test(body), 'every language must carry the same form, or the id parity check fails');
  assert.match(body, /id="hd-one-age"/, 'the age band control is missing');
  assert.match(body, /id="hd-one-dur"/, 'the duration control is missing');
  assert.match(body, /id="hd-one-sev"/, 'the severity control is missing');
});

test('the landing page renders the case it gets back', () => {
  assert.match(JS, /fetch\('\/api\/homz\/cases'/, 'the landing must use the same create request as the case page');
  assert.match(JS, /import\('\/homzdoctor\/render\.js'\)/, 'the landing must render with the same renderer as the case page');
  assert.match(JS, /renderCase\(data\.case/, 'the answer must be rendered from the response');
  assert.match(JS, /sev\.dataset\.touched/, 'an untouched severity slider must not answer 0');
  // The one mention allowed is the request option that defers the lookup; nothing on
  // this page may write a drug name or a dose into the case.
  const code = JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/medicines: 'defer',/g, '');
  assert.ok(!/medicine|dose/i.test(code), 'the landing must not write a medicine or a dose');
});

test('the form and its button exist in both languages', () => {
  for (const lang of ['en', 'ar']) {
    const marker = "I18N['homzdoctor']['" + lang + "'].update(dict(";
    const blocks = [];
    let at = GEN.indexOf(marker);
    while (at !== -1) {
      const close = GEN.indexOf('))', at);
      blocks.push(GEN.slice(at, close));
      at = GEN.indexOf(marker, close);
    }
    const joined = blocks.join('\n');
    for (const key of ['one_label', 'one_ph', 'one_go']) {
      assert.ok(joined.includes(key + '='), 'missing in ' + lang + ': ' + key);
    }
  }
});

test('a sentence alone is enough to build a demonstration case', () => {
  const story = 'sore throat and fever for three days, worse when swallowing, I am 45';
  const filled = demoIntakeFill({ story }, readStory(story));
  assert.equal(filled.age, '18-64');
  assert.equal(filled.duration, 'd2');
  assert.equal(filled.story, story, 'the words themselves must survive');
});

test('an Arabic sentence is read the same way', () => {
  const story = 'عندي ٤٥ سنة، وجع في الركبة بقاله أسبوعين، ٧ من ١٠';
  const filled = demoIntakeFill({ story }, readStory(story));
  assert.equal(filled.age, '18-64');
  assert.equal(filled.duration, 'd3', 'two weeks is 1-4 weeks, not 1-7 days');
  assert.equal(filled.severity, 7);
});

test('what the person stated is never overwritten', () => {
  const filled = demoIntakeFill({ story: 'fever for three days', age: '65+', duration: 'd4', severity: 2 }, readStory('fever for three days, 9/10'));
  assert.equal(filled.age, '65+');
  assert.equal(filled.duration, 'd4');
  assert.equal(filled.severity, 2);
});

test('a sentence with nothing to read stays empty rather than inventing a value', () => {
  const filled = demoIntakeFill({ story: 'it hurts' }, readStory('it hurts'));
  assert.equal(filled.age, undefined);
  assert.equal(filled.duration, undefined);
  assert.equal(filled.severity, undefined);
});
