// The credential screen is one page in two states, and both of them are read here.
//
// Five defects a stranger met in the first minute came from one habit: a sentence about
// the signed-out state printed on the signed-in page ("Sign in to your project account"
// above "You are signed in"), a finished sign-up that landed on the project page with no
// word, and a sign-out that put the form back in silence. Reading the markup cannot catch
// any of them, because the page decides its state in its own script.
//
// So this runs the page's real script twice - once against a session that is signed out
// and once against a session that is signed in - and reads what the screen says in each.
// The rule it holds is the markup's own: everything marked data-when="out" is a sentence
// about signing in, and it must be gone when the page is signed in. A part added later is
// covered by marking it, not by remembering to add a test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = readFileSync(join(root, 'atlas-pages/account.js'), 'utf8');
const SITES = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];

function render(lang, site) {
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('account_pages', 'scripts/account_pages.py')
m = importlib.util.module_from_spec(spec); sys.path.insert(0, 'scripts'); spec.loader.exec_module(m)
print(m.account_body(${JSON.stringify(lang)}, ${JSON.stringify(site)}, 'Atlas Workbench', ('/' + ${JSON.stringify(lang)} + '/${site}/account/') if ${JSON.stringify(lang)} != 'en' else '/${site}/account/').replace('{{V}}', '1'))
`;
  return execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8' });
}

/* A stub of the few things the page's script touches. Elements are made on demand, and an
   element the markup already carries starts with the text the markup gives it, so a
   sentence the page leaves alone is read exactly as a person would see it. */
function makePage(html, { signedIn, search = '', google = false }) {
  const byId = new Map();
  const marked = [];
  const created = [];
  const assigned = [];
  const listeners = new Map();

  function textFor(attrs, id) {
    const byIdMatch = id && html.match(new RegExp(`<[a-z0-9]+[^>]*\\bid="${id}"[^>]*>([^<]*)`));
    if (byIdMatch) return byIdMatch[1];
    return '';
  }

  function el(tag, id) {
    const node = {
      tagName: (tag || 'div').toUpperCase(),
      id: id || '',
      className: '',
      hidden: false,
      disabled: false,
      required: false,
      value: '',
      type: '',
      dataset: {},
      children: [],
      attributes: {},
      textContent: '',
      innerHTML: '',
      getAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attributes, n) ? this.attributes[n] : null; },
      setAttribute(n, v) { this.attributes[n] = String(v); if (n === 'aria-label') this.ariaLabel = String(v); },
      removeAttribute(n) { delete this.attributes[n]; },
      appendChild(child) { this.children.push(child); return child; },
      insertBefore(child) { this.children.push(child); return child; },
      addEventListener(kind, fn) { if (!listeners.has(this)) listeners.set(this, {}); listeners.get(this)[kind] = fn; },
      removeEventListener() {},
      focus() {},
      /* The page asks its own form for the submit button, to disable it while a request
         is in flight. A form always has one, so the stub always has one. */
      querySelector(sel) {
        if (!/button/.test(String(sel))) return null;
        if (!this.submitButton) this.submitButton = el('button');
        return this.submitButton;
      },
      querySelectorAll() { return []; },
      classList: { add() {}, remove() {}, toggle() {} },
      get isConnected() { return true; },
    };
    return node;
  }

  const ids = [...new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))];
  for (const id of ids) {
    const node = el('div', id);
    node.textContent = textFor(null, id);
    byId.set(id, node);
  }
  for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*\bdata-when="([^"]+)"[^>]*)>([^<]*)/g)) {
    const node = el(m[1]);
    node.setAttribute('data-when', m[3]);
    node.textContent = m[4];
    node.hidden = /(^|\s)hidden(\s|$|=)/.test(m[2]);
    marked.push(node);
  }
  const config = (() => {
    const m = html.match(/id="acc-config" data-config="([^"]*)"/);
    return m ? m[1] : '';
  })();

  const document = {
    getElementById(id) {
      if (id === 'acc-config') {
        const node = byId.get('acc-config') || el('div', 'acc-config');
        node.dataset.config = config
          .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
        byId.set('acc-config', node);
        return node;
      }
      return byId.get(id) || null;
    },
    querySelector(sel) {
      const m = sel.match(/^\.([\w-]+)$/);
      if (!m) return null;
      const found = html.match(new RegExp(`<[a-z0-9]+[^>]*class="[^"]*\\b${m[1]}\\b[^"]*"[^>]*>([^<]*)`));
      if (!found) return null;
      const node = el('div');
      node.textContent = found[1];
      node.className = m[1];
      return node;
    },
    querySelectorAll(sel) {
      if (sel === '[data-when]') return marked;
      if (sel === '[data-tab]') return [];
      return [];
    },
    createElement(tag) {
      const node = el(tag);
      created.push(node);
      return node;
    },
    head: { appendChild(node) { created.push(node); if (node.onload) setTimeout(() => node.onload(), 0); } },
    documentElement: { lang: 'en' },
  };

  const answers = {
    '/api/auth/setup': { storage: true, signup: true, accounts: true, google, google_client_id: google ? 'client-id.apps.googleusercontent.com' : undefined },
    '/api/auth/me': { signed_in: Boolean(signedIn), email: 'visitor@example.com' },
    '/api/auth/signin': { ok: true },
    '/api/auth/signup': { ok: true, status: 'active' },
    '/api/auth/signout': { signed_out: true },
  };
  const calls = [];
  const fetch = async (url) => {
    calls.push(String(url));
    const path = String(url).split('?')[0];
    if (!(path in answers)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => answers[path] };
  };

  const location = {
    href: 'https://atlas.example/genopedia/account/' + search,
    search, pathname: '/genopedia/account/',
    assign(url) { assigned.push(url); },
    reload() { assigned.push('reload'); },
  };
  const window = {
    location,
    history: { replaceState(_s, _t, url) { location.href = 'https://atlas.example' + url; location.search = url.includes('?') ? '?' + url.split('?')[1] : ''; } },
    addEventListener() {},
    open() { return { closed: true }; },
  };
  const context = {
    window, document, fetch, location, history: window.history,
    URL, URLSearchParams, JSON, Promise, Math, String, Number, Boolean, Array, Object, RegExp,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    atob, escape, decodeURIComponent, encodeURIComponent, console,
  };
  context.globalThis = context;
  return { calls, context, byId, marked, created, assigned, listeners, el };
}

async function run(state) {
  const page = makePage(render('en', 'genopedia'), state);
  vm.createContext(page.context);
  vm.runInContext(SCRIPT, page.context, { filename: 'account.js' });
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
  return page;
}

const visible = (node) => (node && node.hidden ? '' : (node.textContent || '').trim());

test('signed out, the page still says what the account is for', async () => {
  const page = await run({ signedIn: false });
  const purpose = page.marked.find((n) => n.getAttribute('data-when') === 'out');
  assert.ok(purpose, 'the purpose line is marked as belonging to the signed-out state');
  assert.equal(purpose.hidden, false, 'and it is on the page when nobody is signed in');
  assert.match(visible(purpose), /Sign in to your GenoPedia project account\./);
});

test('signed in, no sentence about signing in is left on the page', async () => {
  const page = await run({ signedIn: true });
  /* The rule, applied to every part of the page that carries it - not to the one sentence
     that was wrong when this was written. */
  const out = page.marked.filter((n) => n.getAttribute('data-when') === 'out');
  assert.ok(out.length >= 1, 'the page marks the parts that belong to the signed-out state');
  for (const node of out) {
    assert.equal(node.hidden, true, 'a signed-out sentence is still visible on the signed-in page: ' + JSON.stringify(node.textContent));
  }
  /* And the page says what is true instead: the session, and the way out of it. */
  const said = page.created.map((n) => (n.hidden ? '' : (n.textContent || '').trim())).filter(Boolean);
  assert.ok(said.includes('You are signed in to this project.'), 'the signed-in page states the session: ' + JSON.stringify(said));
  assert.ok(said.includes('Sign out of this project'), 'and offers the way out: ' + JSON.stringify(said));
});

test('a sign-up that worked leaves for the project page with the reason, and a sign-in says so too', async () => {
  const up = await run({ signedIn: false });
  const formUp = up.byId.get('acc-up');
  const handlerUp = up.listeners.get(formUp) && up.listeners.get(formUp).submit;
  assert.ok(handlerUp, 'the create-account form has its handler');
  up.byId.get('up-name').value = 'A Visitor';
  up.byId.get('up-email').value = 'visitor@example.com';
  up.byId.get('up-pass').value = 'a-long-enough-password';
  await handlerUp.call(formUp, { preventDefault() {} });
  assert.deepEqual(up.assigned, ['/genopedia/?welcome=created'],
    'a finished sign-up lands on the project page saying the account was created');

  const inPage = await run({ signedIn: false });
  const formIn = inPage.byId.get('acc-in');
  const handlerIn = inPage.listeners.get(formIn).submit;
  inPage.byId.get('in-email').value = 'visitor@example.com';
  inPage.byId.get('in-pass').value = 'a-long-enough-password';
  await handlerIn.call(formIn, { preventDefault() {} });
  assert.deepEqual(inPage.assigned, ['/genopedia/?welcome=in'],
    'a finished sign-in lands on the project page saying so');
});

test('signing out is confirmed, on a page that comes back without the form saying nothing', async () => {
  const page = await run({ signedIn: true });
  const signout = page.created.find((n) => (n.textContent || '').trim() === 'Sign out of this project');
  assert.ok(signout, 'the signed-in page has a sign-out control');
  const handler = page.listeners.get(signout).click;
  await handler();
  assert.deepEqual(page.assigned, ['/genopedia/account/?signedout=1'],
    'the reload carries the reason, because a message written before it would not survive it');

  const back = await run({ signedIn: false, search: '?signedout=1' });
  const status = back.byId.get('acc-status');
  assert.ok(status, 'the page has a status line of its own');
  assert.equal(status.hidden, false, 'and the confirmation is shown after the reload');
  assert.match(status.textContent, /You are signed out/);
});

test('Google is asked for the page\'s own language, and its frame is read afterwards', async () => {
  const en = await run({ signedIn: false, google: true });
  const script = en.created.find((n) => n.tagName === 'SCRIPT');
  assert.ok(script, "Google's script is created when the deployment has a configuration");
  assert.match(script.src, /[?&]hl=en\b/, 'an English page asks Google for English: ' + script.src);
});

test('one public setup request per account page even with Google enabled', async () => {
  for (const signedIn of [true, false]) {
    const page = await run({ signedIn, google: true });
    const calls = page.calls.filter((url) => url.startsWith('/api/auth/setup?'));
    assert.equal(calls.length, 1);
    assert.match(calls[0], /tenant=genopedia&view=entry/);
  }
});
