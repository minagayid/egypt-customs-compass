// Mounts the Denta Lab page the way the browser does and counts what it draws.
//
// On 24 Dec 2026 a panel added to this page took the whole page down: the served
// /dentaloop/lab/ showed the crown studio and nothing else, no heading, no
// converter, no chart, no order, in both languages. The unit tests passed,
// because none of them ran the page. The cause was a single line that is a
// syntax error in a classic script, and a syntax error means the page's script
// never runs at all: #app keeps whatever was there and the rest of the page is
// simply absent.
//
// So this test runs numbering.js, i18n.js and denta.js in one context with a
// small DOM, and asserts the body the page builds. A script that does not parse,
// or that throws on the way through render(), leaves #app empty and fails here.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function element(tag = 'div') {
  return {
    tagName: String(tag).toUpperCase(),
    children: [],
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    files: null,
    style: {},
    dataset: {},
    attrs: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; },
    removeAttribute(name) { delete this.attrs[name]; },
    appendChild(child) { this.children.push(child); return child; },
    insertBefore(child) { this.children.push(child); return child; },
    removeChild(child) { const at = this.children.indexOf(child); if (at >= 0) this.children.splice(at, 1); return child; },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    click() {},
    remove() {},
    querySelector() { return element('div'); },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
    contains() { return false; },
  };
}

/* The number of nodes the page puts directly inside #app. A healthy page is in
   the twenties; a page whose script never ran is zero. */
export function topLevelCount(html) {
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  const voidTags = new Set(['br', 'input', 'img', 'meta', 'link', 'hr', 'source', 'wbr', 'area', 'base', 'col', 'embed', 'param', 'track']);
  let depth = 0;
  let count = 0;
  let m;
  while ((m = tag.exec(html))) {
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    const selfClosing = /\/\s*$/.test(m[3]);
    if (closing) { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) count += 1;
    if (!voidTags.has(name) && !selfClosing) depth += 1;
  }
  return count;
}

function mount({ lang = 'en', search = '', pathname = '/dentaloop/lab/', source = null } = {}) {
  const byId = new Map();
  const document = {
    title: '',
    documentElement: {
      lang,
      dir: 'ltr',
      getAttribute(name) { return name === 'lang' ? lang : null; },
      setAttribute() {},
    },
    body: element('body'),
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, element('div'));
      return byId.get(id);
    },
    querySelector() { return element('div'); },
    querySelectorAll() { return []; },
    createElement(tag) { return element(tag); },
    addEventListener() {},
  };
  const storage = new Map();
  const context = {
    document,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: (k) => { storage.delete(k); },
    },
    // Nothing is fetched: the lab list is not published with the page, and the
    // anatomy library is an addition that loads after the page is drawn.
    fetch: () => Promise.reject(new Error('offline in this harness')),
    navigator: { languages: [lang] },
    location: { search, pathname, href: `https://example.test${pathname}${search}` },
    URL,
    URLSearchParams,
    Promise,
    setTimeout,
    clearTimeout,
    console,
    Math,
    JSON,
    Date,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Error,
    isNaN,
    parseInt,
    parseFloat,
  };
  // In a browser `self` is the window, and the page's scripts hang their API on it.
  context.window = context;
  context.self = context;
  context.globalThis = context;
  // What a window carries that these scripts touch, and nothing more.
  context.addEventListener = () => {};
  context.removeEventListener = () => {};
  context.dispatchEvent = () => true;
  context.scrollTo = () => {};
  context.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  context.cancelAnimationFrame = (id) => clearTimeout(id);
  context.innerWidth = 1024;
  context.innerHeight = 768;
  context.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  vm.createContext(context);
  // The page's own scripts, in the order the HTML loads them, then the page.
  const FILES = ['numbering.js', 'stl-check.js', 'practice-transfer.js', 'i18n.js',
    'lab-order-i18n.js', 'lab-order-parse.js', 'lab-order.js', 'denta.js'];
  const page = source || FILES.map((name) => read(`../atlas-dentaloop/lab/${name}`)).join('\n');
  // The radiograph module is loaded through the browser's own import(), which a
  // vm context does not have. The panel is not what this test is about, and the
  // page already treats a failed load as "no comparison yet".
  const script = page.replace("import('/lib/dental/radiograph.mjs')", "Promise.reject(new Error('module loader stubbed in this harness'))");
  vm.runInContext(script, context, { filename: 'denta.js' });
  return byId.get('app').innerHTML;
}

test('the lab page renders its whole body in English', () => {
  const html = mount();
  assert.ok(html.length > 2000, `the page rendered ${html.length} characters`);
  const count = topLevelCount(html);
  assert.ok(count >= 20, `the page rendered ${count} top-level blocks, not a whole page`);
  for (const id of ['sys', 'q', 'cp', 'cl', 'rx-file', 'rx-mm', 'rx-canvas']) {
    assert.ok(html.includes(`id="${id}"`), `the page is missing #${id}`);
  }
  assert.match(html, /<h1/, 'the page has no heading');
});

test('the lab page renders its whole body in Arabic', () => {
  const html = mount({ lang: 'ar', search: '?lang=ar', pathname: '/ar/dentaloop/lab/' });
  assert.ok(html.length > 2000, `the Arabic page rendered ${html.length} characters`);
  assert.ok(topLevelCount(html) >= 20, 'the Arabic page is not a whole page');
  assert.ok(html.includes('id="rx-canvas"'), 'the Arabic page is missing the radiograph panel');
});

test('a page whose script does not parse renders nothing, and this test sees it', () => {
  // The exact line that took the served page down: `typeof import` is a syntax
  // error in a classic script, and a syntax error stops the whole file.
  const broken = read('../atlas-dentaloop/lab/denta.js')
    .replace("try{import('/lib/dental/radiograph.mjs')", "if(typeof import==='function'){import('/lib/dental/radiograph.mjs')");
  assert.throws(() => mount({ source: broken }), /SyntaxError|import statement/);
});
