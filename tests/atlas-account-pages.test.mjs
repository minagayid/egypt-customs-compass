// The credential screen is a template and a script that have to agree: the script looks up
// elements by id, and the template has to have them. This is the guard against a rename on
// one side leaving a dead form on the other, plus the statements the page must make.
//
// It renders the page rather than reading the template's source. The earlier version matched
// strings inside scripts/account_pages.py and scripts/build-atlas-pages.py, which meant a
// correct change to how the page is assembled - a rename of a local, a reordered block, a
// template built in a loop - failed a test that was not about behaviour. Rendering the page
// asks the question the test actually cares about: does the screen a person gets have the
// fields the script reaches for, say what it holds, and stay out of search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

const SITES = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];

/* Every credential screen, in both languages it is written in, rendered by the module that
   builds them. One python call, so the test does not pay for six imports. */
function renderedPages() {
  const script = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('account_pages', 'scripts/account_pages.py')
m = importlib.util.module_from_spec(spec)
sys.path.insert(0, 'scripts')
spec.loader.exec_module(m)
out = {}
for site in ${JSON.stringify(SITES)}:
    for lang in ('en', 'ar'):
        out[site + ':' + lang] = m.account_body(lang, site, 'Atlas Workbench', '/' + ('' if lang == 'en' else lang + '/') + site + '/account/')
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
}

const PAGES = renderedPages();

test('every id the script reaches for exists on the rendered screen', () => {
  const ids = [...new Set([...JS.matchAll(/\$\('([a-z-]+)'\)/g)].map((m) => m[1]))];
  assert.ok(ids.length >= 8, 'the script looks up its fields by id');
  // Only the sites with two sides ask which side the account is for, and only HomzDoctor asks
  // for a licence. Those ids are legitimately absent from the other screens.
  const onlyOn = {
    'up-role': ['dentaloop', 'homzdoctor'],
    'up-licence': ['homzdoctor'],
    'up-licence-no': ['homzdoctor'],
    'up-licence-country': ['homzdoctor'],
  };
  for (const [key, html] of Object.entries(PAGES)) {
    const site = key.split(':')[0];
    for (const id of ids) {
      if (onlyOn[id] && !onlyOn[id].includes(site)) continue;
      assert.match(html, new RegExp(`id="${id}"`), `${key} is missing #${id}`);
    }
  }
});

test('the screen says what the account holds and what it never holds, in both languages', () => {
  for (const site of SITES) {
    for (const [key, html] of Object.entries(PAGES).filter(([k]) => k.startsWith(site + ':'))) {
      const lang = key.split(':')[1];
      if (lang === 'en') {
        assert.match(html, /The account store holds the login record\. It holds no patient records/, `${key}: the never-holds line names its scope first`);
        assert.match(html, /Your email, your name, and your organisation/, `${key}: what the account is`);
        assert.match(html, /Signing in here signs you in to this site only/, `${key}: the scope statement`);
      } else {
        assert.match(html, /مخزن الحساب بيحتفظ بسجل الدخول\. ومش بيحتفظ بسجلات مرضى/, `${key}: the never-holds line names its scope first`);
      }
    }
  }
});

test('all six sites have a purpose line in both languages, on the page', () => {
  const english = new Map();
  for (const site of SITES) {
    const en = PAGES[site + ':en'];
    const ar = PAGES[site + ':ar'];
    assert.ok(en.includes('Sign in') || en.includes('Create account'), `${site}: no English screen`);
    assert.ok(/[\u0600-\u06ff]/.test(ar), `${site}: the Arabic screen carries no Arabic`);
    assert.ok(en.length > 500, `${site}: the English screen is too thin to be a credential page`);
    english.set(site, en);
  }
  // Each site's screen carries its own purpose line, so no two of them read the same.
  assert.equal(new Set(english.values()).size, SITES.length, 'two sites render the same credential screen');
});

test('the generator makes every credential screen noindex, in English and Arabic only', () => {
  /* This one stays a check on the generator, and it is the only one here that does: noindex is
     a property of the page shell the generator wraps the body in, so it exists nowhere in the
     rendered body this file can call. It asserts the call that decides it, not the shape of the
     code around it. */
  const GEN = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  const calls = [...GEN.matchAll(/account_body\([^)]*\)/g)].length;
  assert.ok(calls >= 1, 'the generator no longer builds credential screens');
  assert.match(GEN, /noindex=True, langs=\('en', 'ar'\)/,
    'the credential screens are noindex and switch only between the two languages they are written in');
});

test('the account script posts to the two endpoints that exist as routes', () => {
  for (const endpoint of ['/api/auth/signin', '/api/auth/signup']) {
    assert.ok(JS.includes(`'${endpoint}'`), `the script does not post to ${endpoint}`);
    const route = join(root, 'functions', endpoint.replace(/^\//, '') + '.js');
    assert.ok(existsSync(route), `${endpoint} has no route at ${route}`);
  }
  assert.match(JS, /credentials: 'same-origin'/);
});
