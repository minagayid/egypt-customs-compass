// Three things that made a broken database read as a broken password, and the checks that hold
// them fixed:
//   1. the limiter must never be able to break sign-in - a missing table, a bad binding or a full
//      disk has to let the attempt through and say so, not answer 500 to everyone;
//   2. the account routes answer in their own words, never in the case service's;
//   3. the recovery hint belongs to a refused credential, not to a server fault.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const lib = await import(ROOT + 'functions/api/auth/_lib.mjs');

test('the limiter lets an attempt through when its own store is broken', async () => {
  const env = {
    ATLAS_ACCOUNTS_DB: {
      prepare() { throw new Error('D1_ERROR: no such table: auth_limits'); },
    },
  };
  const request = new Request('https://atlasworkbench.pages.dev/api/auth/signin', {method: 'POST'});
  const attempt = await lib.takeAttempt(env, request, 'signin', 'homzdoctor');
  assert.equal(attempt.allowed, true, 'a broken limiter must not refuse a person');
  assert.equal(attempt.limiter, 'unavailable', 'and it must say that is what happened');
});

test('a broken limiter does not turn a sign-in into a 500', async () => {
  const env = { ATLAS_ACCOUNTS_DB: { prepare() { throw new Error('D1_ERROR'); } } };
  const request = new Request('https://atlasworkbench.pages.dev/api/auth/signin', {method: 'POST'});
  let failed = null;
  try { await lib.takeAttempt(env, request, 'signin', 'customs'); } catch (error) { failed = error; }
  assert.equal(failed, null, 'takeAttempt threw, which is how it reached the catch-all and 500ed');
});

test('an unexpected account error answers in the account service\'s words', async () => {
  const response = lib.guard(new Error('something broke'));
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.match(body.message, /account service/i, 'the account routes must not borrow the case service sentence');
  assert.doesNotMatch(body.message, /case service/i);
  assert.ok(body.reference && body.reference.startsWith('AC-'), 'a reference a person can quote');
});

/* The behaviour, not the expression: run the page with a 500 whose body carries a recovery-shaped
 * sentence, submit the sign-in form, and read what the page actually says. The source assertion
 * below holds the shape of the branch; this holds what a person sees. */
function stubElement(id) {
  const el = {
    id, hidden: false, textContent: '', className: '', value: '', style: {}, dataset: {},
    children: [], parentNode: null,
    setAttribute() {}, removeAttribute() {}, focus() {},
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    listeners: {},
    appendChild() {}, insertBefore() {},
    querySelector() { return {disabled: false, textContent: ''}; },
    querySelectorAll() { return []; },
    classList: {add() {}, remove() {}, toggle() {}, contains() { return false; }},
  };
  return el;
}

async function signInAgainst(responseBody, status) {
  const ids = ['acc-config', 'acc-in', 'acc-up', 'acc-tab-in', 'acc-tab-up', 'in-email', 'in-pass',
    'acc-error', 'acc-status', 'up-name', 'up-email', 'up-org', 'up-pass'];
  const nodes = new Map(ids.map((id) => [id, stubElement(id)]));
  const body = stubElement('body');
  for (const node of nodes.values()) node.parentNode = body;
  nodes.get('acc-config').dataset.config = JSON.stringify({
    tenant: 'homzdoctor', lang: 'ar', pass_min: 12, back: '/homzdoctor/',
    strings: {err_generic: 'مش اشتغل.', err_email: 'اكتب إيميل.', in_go: 'دخول', working: 'لحظة',
      unavailable: 'الخدمة مش متاحة دلوقتي.', in_recovery: 'SENTENCE FROM THE COPY TABLE'},
  });
  nodes.get('in-email').value = 'someone@example.invalid';
  nodes.get('in-pass').value = 'a-wrong-password';
  const document = {
    body, documentElement: {lang: 'ar', setAttribute() {}},
    getElementById: (id) => nodes.get(id) || null,
    createElement: () => stubElement('p'),
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  const location = {href: 'https://atlasworkbench.pages.dev/ar/homzdoctor/account/', search: '',
    hash: '', pathname: '/ar/homzdoctor/account/', origin: 'https://atlasworkbench.pages.dev',
    assign() {}, replace() {}};
  const window = {location, history: {replaceState() {}}, addEventListener() {}, google: null};
  const fetchStub = async () => ({ok: false, status, json: async () => responseBody});
  const source = readFileSync(ROOT + 'atlas-pages/account.js', 'utf8');
  new Function('document', 'window', 'location', 'fetch', source)(document, window, location, fetchStub);
  const form = nodes.get('acc-in');
  const submit = form.listeners.submit[0];
  await submit.call(form, {preventDefault() {}});
  await new Promise((resolve) => setTimeout(resolve, 0));
  return nodes.get('acc-error').textContent;
}

test('a 500 that happens to carry a recovery-shaped sentence shows no hint', async () => {
  const said = await signInAgainst(
    {error: 'server_error', message: 'The account service could not finish this request. Nothing was changed.'}, 500);
  assert.match(said, /could not finish this request/, 'the server sentence is shown');
  assert.doesNotMatch(said, /SENTENCE FROM THE COPY TABLE/, 'the recovery hint must not be bolted onto a server fault');
  assert.doesNotMatch(said, /recovery link|استرجاع/, 'nor any other form of the hint');
});

test('a refused credential still gets the hint', async () => {
  const said = await signInAgainst({error: 'bad_credentials', message: 'That email and password do not match an account.'}, 401);
  assert.match(said, /do not match an account/, 'the refusal is shown');
  assert.match(said, /SENTENCE FROM THE COPY TABLE/, 'and the way out is offered with it');
});

test('the recovery hint is offered to a refused credential and to nothing else', () => {
  const page = readFileSync(ROOT + 'atlas-pages/account.js', 'utf8');
  /* A source check rather than a rendered one: the branch is inside a submit handler, and the
   * property that matters is that the hint is reached only through `rejected`, which is set from a
   * 401. If this assertion ever has to change, the sentence is being offered somewhere new. */
  assert.match(page, /rejected \? \(result\.data\.message \|\| S\.err_generic\) \+ ' ' \+ recovery/,
    'the recovery hint must hang off the 401 branch');
  assert.doesNotMatch(page, /: \(result\.data\.message \|\| S\.err_generic\) \+ ' ' \+ recovery\)/,
    'the hint must not be the answer to every failure');
});
