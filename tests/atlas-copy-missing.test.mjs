// The fallbacks in the page scripts are a crash guard: if the copy blob does not arrive, the page
// shows the English literal instead of nothing. That is the right trade for a missing sentence and
// the wrong one for a missing blob, because it shows a reader of the Arabic page a whole form in
// English and looks like it worked. So the pages now stop and say so, in both languages.
//
// This runs the real scripts against a small document stub: no blob, and the page has to say so;
// blob present, and it must not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;

function element(id) {
  const el = {
    id, hidden: false, textContent: '', className: '', innerHTML: '', style: {},
    dataset: {}, children: [], firstChild: null, parentNode: null,
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, appendChild() {},
    insertBefore(child) { this.children.push(child); child.parentNode = this; },
    focus() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    classList: {add() {}, remove() {}, toggle() {}, contains() { return false; }},
  };
  return el;
}

/* A document just wide enough to run a page script: ids that exist, ids that do not, and a body. */
function stubDocument({ids = [], blobs = {}}) {
  const nodes = new Map();
  for (const id of ids) nodes.set(id, element(id));
  const body = element('body');
  body.firstChild = null;
  for (const node of nodes.values()) node.parentNode = body;
  const created = [];
  const document = {
    body,
    documentElement: {lang: 'ar', setAttribute() {}},
    getElementById(id) {
      if (Object.prototype.hasOwnProperty.call(blobs, id)) {
        const node = element(id);
        node.textContent = blobs[id];
        return node;
      }
      return nodes.get(id) || null;
    },
    createElement() { const node = element('p'); created.push(node); return node; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
  return {document, nodes, created, body};
}

function run(script, {ids, blobs, config}) {
  const stub = stubDocument({ids, blobs});
  const nodes = stub.nodes;
  if (config !== undefined && nodes.get('acc-config')) nodes.get('acc-config').dataset.config = config;
  const source = readFileSync(ROOT + 'atlas-pages/' + script, 'utf8');
  const location = {
    href: 'https://atlasworkbench.pages.dev/homz/account/', search: '', hash: '',
    pathname: '/homz/account/', origin: 'https://atlasworkbench.pages.dev', assign() {}, replace() {},
  };
  const window = {location, history: {replaceState() {}}, addEventListener() {}, google: null};
  new Function('document', 'window', 'location', 'fetch', source)(stub.document, window, location, async () => ({ok: false, json: async () => ({})}));
  return stub;
}

const BILINGUAL = /Reload it[\s\S]*تحديث/;

test('the account page says so when its copy does not arrive, in both languages', () => {
  const stub = run('account.js', {
    ids: ['acc-config', 'acc-in', 'acc-up', 'acc-tab-in', 'acc-tab-up', 'in-email', 'up-name'],
    config: JSON.stringify({tenant: 'homz', lang: 'ar', pass_min: 12}),
  });
  const note = stub.created.find((node) => node.className === 'copy-missing');
  assert.ok(note, 'the page inserted a note instead of showing the form');
  assert.match(note.textContent, BILINGUAL, 'the note is in both languages');
  assert.equal(note.getAttribute && note.getAttribute('role'), undefined, 'role is set through setAttribute');
  assert.equal(stub.nodes.get('acc-in').hidden, true, 'the form is not shown');
});

test('the account page does not say so when its copy arrives', () => {
  const stub = run('account.js', {
    ids: ['acc-config', 'acc-in', 'acc-up', 'acc-tab-in', 'acc-tab-up', 'in-email', 'up-name'],
    config: JSON.stringify({tenant: 'homz', lang: 'ar', pass_min: 12, strings: {err_generic: 'مش اشتغل.'}}),
  });
  assert.equal(stub.created.filter((node) => node.className === 'copy-missing').length, 0);
});

for (const [script, formId, blobId] of [
  ['customs-check.js', 'ck-form', 'ck-i18n'],
  ['customs-origin.js', 'og-form', 'og-i18n'],
]) {
  test(script + ' says so when its copy does not arrive, in both languages', () => {
    const stub = run(script, {ids: [formId, 'ck-out', 'og-out', 'ck-status', 'og-status', 'ck-go', 'og-go']});
    const note = stub.created.find((node) => node.className === 'copy-missing');
    assert.ok(note, script + ' inserted a note instead of showing the form');
    assert.match(note.textContent, BILINGUAL, 'the note is in both languages');
    assert.equal(stub.nodes.get(formId).hidden, true, 'the form is not shown');
  });

  test(script + ' does not say so when its copy arrives', () => {
    const stub = run(script, {
      ids: [formId, 'ck-out', 'og-out', 'ck-status', 'og-status', 'ck-go', 'og-go'],
      blobs: {[blobId]: JSON.stringify({err: 'The check could not be made.', working: 'Reading'})},
    });
    assert.equal(stub.created.filter((node) => node.className === 'copy-missing').length, 0);
  });
}
