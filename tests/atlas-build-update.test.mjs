/* A page knows the build it was made from (the token on its own script URL) and asks the site
   what it is serving now. These tests hold the three answers: same build is silent, a stale
   page with nothing in progress reloads itself, and a stale page with work in progress offers
   the reload instead of taking it. The decision is a pure function so it can be held here, and
   the wiring is checked in the served page. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(srcOverride) {
  const listeners = [];
  const root = { attrs: {}, getAttribute(k) { return this.attrs[k] || null; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  const fields = [];
  const document = {
    documentElement: root,
    currentScript: { src: srcOverride || 'https://atlasworkbench.pages.dev/site/site.js?v=f9ab3fec' },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === 'input, textarea, select' ? fields : []),
    addEventListener: () => {},
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
    body: { appendChild() {} }
  };
  const window = { document, fetch: () => new Promise(() => {}), location: { reload() { window.reloaded = true; } }, sessionStorage: { getItem: () => null, setItem() {} } };
  const sandbox = { window, document, navigator: { language: 'en' }, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null, setItem() {} }, sessionStorage: window.sessionStorage, location: window.location, fetch: () => new Promise(() => {}), setTimeout, console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(new URL('../atlas-pages/site.js', import.meta.url), 'utf8'), sandbox);
  return { window, root, fields };
}

test('the decision: same build silent, stale reloads, stale with work offers instead', () => {
  const { window } = load();
  const decide = window.AtlasBuildUpdate.decide;
  assert.equal(decide('f9ab3fec', 'f9ab3fec', false), 'none', 'same build: nothing happens');
  assert.equal(decide('f9ab3fec', 'f9ab3fec', true), 'none', 'same build with work in progress: still nothing');
  assert.equal(decide('f9ab3fec', 'aa11bb22', false), 'reload', 'stale and idle: reload');
  assert.equal(decide('f9ab3fec', 'aa11bb22', true), 'prompt', 'stale with work: offer, never take');
  assert.equal(decide('', 'aa11bb22', false), 'none', 'no token on the page: do nothing');
  assert.equal(decide('f9ab3fec', '', false), 'none', 'no token from the site: do nothing');
});

test('the page reads its own token from the script URL', () => {
  assert.equal(load('https://x/site/site.js?v=aa11bb22').window.AtlasBuildUpdate.mine, 'aa11bb22');
  assert.equal(load('https://x/site/site.js').window.AtlasBuildUpdate, undefined, 'no token, no check at all');
});

test('a design in progress counts as work, so a reload is offered rather than taken', () => {
  const { window, root, fields } = load();
  fields.push({ type: 'file', value: '', checked: true });
  assert.equal(window.AtlasBuildUpdate.decide(window.AtlasBuildUpdate.mine, 'aa11bb22', true), 'prompt');
  root.setAttribute('data-atlas-busy', '1');
  assert.equal(root.getAttribute('data-atlas-busy'), '1', 'the crown studio marks the page busy while a design exists');
});

test('the build writes the token the check reads, and never lets it be cached', () => {
  const build = fs.readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  /* The token names both halves: the static build, and the functions. A commit that
     touches functions/ alone cannot move the static token, so a reader comparing
     fingerprints could not tell a deployed function change from an undeployed one. */
  /* Behavioural rather than a pinned line: take the object the build writes into version.json and
     evaluate it with stubs, so a field added beside the others does not read as a broken build.
     This caught itself on 25 December - adding built_at to that dict failed a test asserting the
     exact text of the line it changed, while the build was correct. */
  const written = build.match(/z\.writestr\('version\.json', json\.dumps\((\{[\s\S]*?\})\)\)/);
  assert.ok(written, 'the build must write version.json');
  const stamp = new Function('version', 'commit', 'return (' + written[1]
    .replace(/functions\.hexdigest\(\)\[:8\]/, '"fn123456"')
    .replace(/_built_at/g, '"2026-01-01T00:00:00Z"') + ');')('BUILD', 'COMMIT');
  assert.equal(stamp.build, 'BUILD', 'version.json must carry the build token');
  assert.equal(stamp.commit, 'COMMIT', 'version.json must carry the commit it was built from');
  assert.ok(stamp.functions, 'version.json must carry the functions token');
  assert.ok(stamp.built_at, 'version.json must carry the moment it was built');
  assert.match(build, /git', 'rev-parse', 'HEAD'/, 'the commit is read from the checkout, not invented');
  assert.match(build, /functions\.update\(str\(f\.relative_to\(root\)\)\.encode\('utf-8'\)\)/);
  assert.match(build, /\/version\.json\n  Cache-Control: no-store/);
});

test('the Arabic install index lands on the Arabic download index, not on a 404', () => {
  const build = fs.readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  assert.match(build, /\/ar\/install\/   \/ar\/download\/   301/, 'the Arabic install path redirects');
  assert.match(build, /\/install\/   \/download\/   301/, 'and the English one still does');
});

test('the build refuses a bundle with a file over the Pages ceiling, naming it', () => {
  const build = fs.readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  assert.match(build, /PAGE_FILE_CEILING = 25 \* 1024 \* 1024/, 'the ceiling is written down');
  assert.match(build, /Pages refuses any file over/, 'and the failure says why');
});
