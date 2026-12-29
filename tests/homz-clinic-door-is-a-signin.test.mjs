// The clinician door on the HomzDoctor landing page opens a sign-in, and the page it opens says so.
//
// A stranger read "Clinician sign-in", pressed it, and landed on a queue of cases headed with the
// owner's name and three buttons to act on them. The door promised a sign-in and delivered a queue;
// the first thing a visitor learned about the product was its owner's name over a case list. So:
// the served landing carries the sign-in wording and the queue wording only arrives from an answer
// that names the visitor as a signed-in reviewer; a deployment with no clinic store opens on the
// sign-in surface and says there is no sign-in on it; the demonstration queue it does have sits
// behind a link that calls itself a demonstration; and the queue carries that label at the top
// rather than below the fold; and the heading stops naming him.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const EN = read('atlas-homz/homzdoctor/clinic/index.html');
const AR = read('atlas-homz/ar/homzdoctor/clinic/index.html');
const JS = read('atlas-homz/homzdoctor/clinic.js');
const SIGNIN = read('atlas-pages/signin.js');
const SETUP = read('functions/api/homz/clinic/setup.js');
const LANGS = ['', 'ar/', 'de/', 'fr/', 'es/', 'ru/', 'hi/', 'zh-hans/'];

function landings() {
  const code = `
import importlib, json, sys, pathlib
sys.path.insert(0, 'scripts')
m = importlib.import_module('build-atlas-pages')
pages = m.make_pages(pathlib.Path('.'))
print(json.dumps({k: pages[k] for k in pages if k.endswith('homzdoctor/index.html')}))
`;
  return JSON.parse(execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
}

const PAGES = landings();

/* This test used to assert the clinician door's wording on the public landing. That landing no
   longer has a door: 129db5a replaced the HomzDoctor project page with the standing-help page that
   accepts nothing, and the door is not on it. The assertion was therefore about a surface nobody
   serves, which is why it failed on a clean main. What is true now is asserted instead: the landing
   says what it does not do, and offers only the fixed fictional research lab. */
test('the public landing says what it does not do and carries no clinician door, in every language', () => {
  for (const lang of LANGS) {
    const path = lang + 'homzdoctor/index.html';
    const html = PAGES[path];
    assert.ok(html, 'the landing is missing: ' + path);
    assert.ok(!/id="homz-clinic-link"/.test(html), path + ' still offers a clinician door');
    assert.match(html, /data-homz-nonassessment="1"/, path + ' does not state that nothing is assessed');
    assert.match(html, /data-standing-help="1"/, path + ' carries no standing help line');
    assert.match(html, /\/homzdoctor\/model-lab\//, path + ' does not offer the fixed fictional research lab');
  }
});

test('the server says who is asking, and the door relabels only on that answer', () => {
  assert.match(SETUP, /resolveClinician\(env, request\)/, 'the setup route does not check the caller the way every clinic route does');
  assert.match(SETUP, /signed_in: Boolean\(person\)/, 'the setup route does not say whether a reviewer is signed in');
  assert.match(SETUP, /isDemo\(env\) \? demoRefusal\(\)/, 'a demonstration answers the question it has no accounts for');
  assert.match(SIGNIN, /setup\.signed_in !== true/, 'the door puts the queue label on without that answer');
  assert.doesNotMatch(SIGNIN, /demo_read_only/, 'the door still relabels itself for a visitor with no account');
});

test('a demonstration deployment opens on the sign-in surface, not on the queue', () => {
  const boot = JS.slice(JS.indexOf('async function boot()'));
  const demo = boot.slice(boot.indexOf("error === 'demo_read_only'"), boot.indexOf('if (!setup.ok) {'));
  assert.ok(demo, 'the demonstration branch is gone');
  assert.match(demo, /if \(wantsDemo\) \{ await loadQueue\(\); return; \}/, 'the demonstration queue is not behind its own link');
  assert.match(demo, /showNoAccountHere\(\);/, 'arriving on a demonstration still opens the queue');
  assert.ok(demo.indexOf('wantsDemo') < demo.indexOf('loadQueue'), 'the queue is loaded before the link is read');
  assert.match(JS, /searchParams\.get\('demo'\) === '1'/, 'the page does not read the link that asks for the demonstration queue');
  assert.match(JS, /\$\('hd-signin-form'\)\.hidden = true/, 'the form a demonstration cannot serve is still offered');
  assert.match(JS, /\$\('hd-owner-note'\)\.hidden = true/, 'the sentence about who reviews here is kept where nobody reviews');
});

test('the demonstration queue is a link that says it is a demonstration', () => {
  const pages = [['en', EN, /demonstration queue/i], ['ar', AR, /العرض التوضيحي/]];
  for (const [name, html, words] of pages) {
    const tag = (html.match(/<a[^>]*id="hd-demo-link"[^>]*>/) || [])[0] || '';
    const text = (html.match(/<a[^>]*id="hd-demo-link"[^>]*>([^<]*)</) || [])[1] || '';
    assert.ok(tag, name + ': there is no way into the demonstration queue');
    assert.match(text, words, name + ': the link does not say it is a demonstration');
    assert.match(tag, /href="\?demo=1"/, name + ': the link does not ask for the demonstration queue');
    assert.match(html, /id="hd-demo-door"[^>]*hidden/, name + ': the link is offered before the page knows there is no sign-in');
  }
});

test('the queue carries the demonstration label above everything it shows', () => {
  for (const [name, html] of [['en', EN], ['ar', AR]]) {
    const view = html.slice(html.indexOf('id="hd-queue-view"'));
    const notice = view.indexOf('id="hd-demo-notice"');
    assert.ok(notice > 0, name + ': the queue has no demonstration label');
    for (const below of ['id="hd-decisions"', 'id="hd-counts"', 'id="hd-queue"']) {
      assert.ok(notice < view.indexOf(below), name + ': ' + below + ' is read above the demonstration label');
    }
  }
});

test('the heading says what the list is and does not name him', () => {
  for (const [name, html] of [['en', EN], ['ar', AR]]) {
    const h1 = (html.match(/<h1>([^<]*)<\/h1>/) || [])[1] || '';
    assert.ok(h1, name + ': the page has no heading');
    assert.doesNotMatch(h1, /Mina|مينا/, name + ': the heading still names him');
  }
  assert.match(EN, /<h1>Cases waiting for review<\/h1>/, 'the English heading does not say what the list is');
  assert.match(AR, /<h1>حالات مستنية المراجعة<\/h1>/, 'the Arabic heading does not say what the list is');
});
