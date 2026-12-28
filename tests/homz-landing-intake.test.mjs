// Mina, 19:59, through main: the page he lands on must take an input and return an
// output without hunting. /homzdoctor/ is that page, and it had no input at all.
//
// These hold the two halves that can go quietly wrong: the landing form has to exist
// in both languages the case service speaks, and the demonstration has to be able to
// build a case from the sentence alone without inventing a value nobody chose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { demoIntakeFill } from '../functions/api/homz/_lib.mjs';
import { readStory } from '../functions/api/homz/story-parse.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');

/* The landing page as a person gets it, rendered by the generator, rather than a slice of the
   generator's source between two `def` lines. The slice broke on a rename or a moved function
   while the page was correct; this asks the page itself. */
const PAGES = (() => {
  const script = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('bap', 'scripts/build-atlas-pages.py')
m = importlib.util.module_from_spec(spec)
sys.path.insert(0, 'scripts')
spec.loader.exec_module(m)
m.V = 'NORM'
proj = [p for p in m.PROJECTS if p['key'] == 'homzdoctor'][0]
print(json.dumps({lang: m.project_page(lang, proj) for lang in ('en', 'ar')}))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
})();

test('the public landing has no symptom intake or output in either language', () => {
  for (const lang of ['en', 'ar']) {
    const page = PAGES[lang]; assert.match(page, /data-standing-help="1"/);
    assert.match(page, /data-homz-nonassessment="1"/);
    assert.doesNotMatch(page, /id="hd-one(?:-go|-out|-age|-dur|-sev)?"/);
    assert.doesNotMatch(page, /src="\/site\/homzdoctor.js/);
  }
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

test('standing help and research link are labelled in both languages', () => {
  const help = page => (page.match(/data-standing-help="1">([^<]+)</) || [])[1] || '';
  const research = page => (page.match(/href="(?:\/ar)?\/homzdoctor\/model-lab\/">([^<]+)</) || [])[1] || '';
  for (const lang of ['en', 'ar']) {
    assert.ok(help(PAGES[lang]).trim().length > 2); assert.ok(research(PAGES[lang]).trim().length > 2);
  }
  assert.notEqual(help(PAGES.en), help(PAGES.ar)); assert.match(help(PAGES.ar), /[؀-ۿ]/);
  assert.match(research(PAGES.ar), /[؀-ۿ]/);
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
