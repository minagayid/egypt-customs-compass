// The clinician door has two labels because it is two doors, and the page puts the right one on.
//
// Two visitors walking the sites as ordinary users pressed "Clinician sign-in" and arrived at a
// queue with no sign-in: on a deployment with no clinic store the page opens the queue the
// pipeline builds from one fictional sentence, because an empty page demonstrates nothing. The
// page said what it was; the label did not. A label and a surface that disagree is the whole
// finding, so this holds both halves: the landing carries both labels in every language, and the
// page's own script chooses between them by asking the clinic route which deployment it is on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIGNIN = readFileSync(join(root, 'atlas-pages/signin.js'), 'utf8');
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

test('every language carries both doors, and the two labels are not the same label', () => {
  for (const lang of LANGS) {
    const path = lang + 'homzdoctor/index.html';
    const html = PAGES[path];
    assert.ok(html, 'the landing is missing: ' + path);
    const link = html.match(/<a[^>]*id="homz-clinic-link"[^>]*>/);
    assert.ok(link, path + ' has no clinician link to relabel');
    const gated = (link[0].match(/data-gated="([^"]*)"/) || [])[1];
    const open = (link[0].match(/data-open="([^"]*)"/) || [])[1];
    assert.ok(gated && gated.trim(), path + ' carries no sign-in label');
    assert.ok(open && open.trim(), path + ' carries no queue label');
    assert.notEqual(gated, open, path + ' gives the two doors one label, so the label cannot follow the surface');
  }
});

test('the old invitation is gone from every language', () => {
  for (const lang of LANGS) {
    const html = PAGES[lang + 'homzdoctor/index.html'];
    const link = (html.match(/<a[^>]*id="homz-clinic-link"[^>]*>([^<]*)</) || [])[1] || '';
    assert.doesNotMatch(link, /^(clinician page|seite für ärztinnen und ärzte|صفحة الدكتور|page pour les soignants|página del médico|страница для врачей|चिकित्सकों के लिए पृष्ठ|医生页面)$/i,
      lang + ' still invites a stranger with ' + JSON.stringify(link));
  }
});

test('the label follows the deployment the page is actually on', () => {
  assert.match(SIGNIN, /getElementById\('homz-clinic-link'\)/, 'the script does not look for the door');
  assert.match(SIGNIN, /data-gated/, 'it does not read the sign-in label');
  assert.match(SIGNIN, /data-open/, 'it does not read the queue label');
  assert.match(SIGNIN, /\/api\/homz\/clinic\/setup/, 'it does not ask which deployment this is');
  assert.match(SIGNIN, /demo_read_only/, 'it does not recognise the answer that means there is no clinic store');
  assert.match(SIGNIN, /link\.textContent = open/, 'it never puts the queue label on');
});
