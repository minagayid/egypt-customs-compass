// The account card asked the server whether this browser was already signed in, then painted the
// signed-out form while it waited and swapped it a moment later. On a slow connection that moment
// was four seconds, and a signed-in person glancing once saw a password field - the page inviting
// them to type their password into a page that was about to say they were already in.
//
// The fix is a held card: nothing that the answer might take back is drawn until the answer is in.
// These tests run the real script against a small document stub and drive the session answer by
// hand, so both directions are proven: held while waiting, released when signed out, and the forms
// never shown to someone who is signed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;

function element(id) {
  const el = {
    id, hidden: false, textContent: '', className: '', value: '', style: {}, dataset: {},
    children: [], parentNode: null, attributes: {},
    setAttribute(name, value) { el.attributes[name] = String(value); },
    removeAttribute(name) { delete el.attributes[name]; },
    getAttribute(name) { return el.attributes[name]; },
    hasAttribute(name) { return name in el.attributes; },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    listeners: {}, focus() {}, appendChild() {}, insertBefore() {},
    querySelector(sel) { return el.queries && el.queries[sel] ? el.queries[sel] : null; },
    querySelectorAll() { return []; },
    classList: {add() {}, remove() {}, toggle() {}, contains() { return false; }},
  };
  return el;
}

function boot(meAnswer) {
  const ids = ['acc-config', 'acc-in', 'acc-up', 'acc-tab-in', 'acc-tab-up', 'acc-signin-card',
    'acc-error', 'acc-status', 'acc-google', 'acc-google-button', 'in-email', 'in-pass', 'up-name', 'up-email', 'up-org', 'up-pass'];
  const nodes = new Map(ids.map((id) => [id, element(id)]));
  const body = element('body');
  for (const node of nodes.values()) node.parentNode = body;
  /* What the served markup says before any script runs: the sign-up form and the Google slot are
   * hidden, the sign-in form is not. */
  nodes.get('acc-up').hidden = true;
  nodes.get('acc-google').hidden = true;
  /* The divider between the Google button and the email form, as the served markup has it. */
  const divider = element('acc-or');
  nodes.get('acc-signin-card').queries = {'.acc-or': divider};
  nodes.get('acc-config').dataset.config = JSON.stringify({
    tenant: 'genopedia', lang: 'en', pass_min: 12, back: '/genopedia/',
    strings: {err_generic: 'That did not work.', in_go: 'Sign in', working: 'Working...',
      signed_in: 'You are signed in to this project.', unavailable: 'Not available.'},
  });
  const document = {
    body, documentElement: {lang: 'en', setAttribute() {}},
    getElementById: (id) => nodes.get(id) || null,
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    createElement: () => element('p'),
    head: element('head'),
  };
  const location = {href: 'https://atlasworkbench.pages.dev/genopedia/account/', search: '', hash: '',
    pathname: '/genopedia/account/', origin: 'https://atlasworkbench.pages.dev', assign() {}, replace() {}};
  const window = {location, history: {replaceState() {}}, addEventListener() {},
    google: {accounts: {id: {initialize() {}, renderButton() {}}}}};
  const fetchStub = (url) => {
    const target = String(url);
    if (target.indexOf('/api/auth/me') === 0) return meAnswer;
    /* Google is available on this site, so the button's loader resolves at once and the only thing
     * that can hold it is the session answer - which is what these tests vary. */
    if (target.indexOf('/api/auth/setup') === 0) {
      return Promise.resolve({ok: true, status: 200,
        json: async () => ({google: true, google_client_id: 'test-client.apps.googleusercontent.com'})});
    }
    return Promise.resolve({ok: false, status: 500, json: async () => ({})});
  };
  const source = readFileSync(ROOT + 'atlas-pages/account.js', 'utf8');
  new Function('document', 'window', 'location', 'fetch', 'setTimeout', source)(
    document, window, location, fetchStub, (fn) => { /* the safety net is not fired in these tests */ });
  return nodes;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const signedIn = {ok: true, status: 200, json: async () => ({signed_in: true, email: 'a@b.example', member: true})};
const signedOut = {ok: true, status: 200, json: async () => ({signed_in: false})};

test('the sign-in form is not drawn while the session answer is still coming', () => {
  const nodes = boot(new Promise(() => {}));
  assert.equal(nodes.get('acc-in').hidden, true, 'a password field was offered before the answer arrived');
  assert.equal(nodes.get('acc-signin-card').getAttribute('aria-busy'), 'true', 'the card says it is busy');
  assert.equal(nodes.get('acc-signin-card').queries['.acc-or'].hidden, true,
    'the divider must be held with the form, or the card shows a rule with nothing under it');
});

test('the Google button is not drawn while the session answer is still coming', async () => {
  const nodes = boot(new Promise(() => {}));
  await settle();
  assert.equal(nodes.get('acc-google').hidden, true, 'a Google sign-in button was offered before the answer arrived');
});

test('a signed-out answer draws the Google button once', async () => {
  const nodes = boot(Promise.resolve(signedOut));
  await settle();
  assert.equal(nodes.get('acc-google').hidden, false, 'the button is drawn after the answer says signed out');
});

test('a signed-in answer never draws the Google button', async () => {
  const nodes = boot(Promise.resolve(signedIn));
  await settle();
  assert.equal(nodes.get('acc-google').hidden, true, 'the button must not offer to sign in someone already signed in');
});

test('a signed-in answer keeps the form away and says the person is signed in', async () => {
  const nodes = boot(Promise.resolve(signedIn));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(nodes.get('acc-in').hidden, true, 'the form must never appear for a signed-in person');
  assert.equal(nodes.get('acc-signin-card').hasAttribute('aria-busy'), false, 'the card stops saying it is busy');
});

test('a signed-out answer releases the form', async () => {
  const nodes = boot(Promise.resolve(signedOut));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(nodes.get('acc-in').hidden, false, 'the form has to be reachable once the answer is in');
  assert.equal(nodes.get('acc-signin-card').hasAttribute('aria-busy'), false);
  assert.equal(nodes.get('acc-signin-card').queries['.acc-or'].hidden, false, 'and the divider comes back with it');
});

test('a failed session answer releases the form rather than holding the card forever', async () => {
  const nodes = boot(Promise.reject(new Error('offline')));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(nodes.get('acc-in').hidden, false, 'a broken session check must not lock the form away');
});
