// Mounts the Denta Lab page the way the browser does and drives it.
//
// On 24 Dec 2026 a panel added to this page took the whole page down: the served
// /dentaloop/lab/ showed the crown studio and nothing else. The unit tests passed
// because none of them ran the page. A syntax error in a classic script stops the
// whole file, so #app kept whatever was there.
//
// So this harness runs the page's own scripts in one context with a small DOM and
// asserts what it draws, and it can click: the tooth buttons and the radiograph
// canvas are real stubs, so a selection change and a measurement go through the
// page's own handlers.
//
// What it cannot see: layout, painting, and anything the browser does with a real
// canvas. It counts nodes and reads text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as RX_MODULE from '../lib/dental/radiograph.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const canvasContext = {
  clearRect() {}, drawImage() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
  moveTo() {}, lineTo() {}, save() {}, restore() {}, setTransform() {},
  fillStyle: '', strokeStyle: '', lineWidth: 0,
};

function element(tag = 'div') {
  const node = {
    tagName: String(tag).toUpperCase(),
    children: [],
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    files: null,
    width: 0,
    height: 0,
    style: {},
    dataset: {},
    attrs: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    getContext() { return canvasContext; },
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
    getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 800 }; },
    contains() { return false; },
  };
  return node;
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

function nodeFromTag(attrs) {
  const node = element('button');
  const dataset = {};
  for (const m of attrs.matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
    dataset[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = m[2];
  }
  node.dataset = dataset;
  const aria = /aria-pressed="([^"]*)"/.exec(attrs);
  if (aria) node.setAttribute('aria-pressed', aria[1]);
  return node;
}

const LIBRARY = { teeth: [{ fdi: '16', id: 'UR6', dimensions_mm: { crown_length: 9.3, root_length: 21 } }] };

function mountPage({ lang = 'en', search = '', pathname = '/dentaloop/lab/', source = null } = {}) {
  const byId = new Map();
  const cache = new Map();
  let rendered = '';

  const app = element('div');
  Object.defineProperty(app, 'innerHTML', {
    get() { return rendered; },
    set(value) { rendered = String(value); cache.clear(); },
  });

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
      if (id === 'app') return app;
      if (!byId.has(id)) byId.set(id, element('div'));
      return byId.get(id);
    },
    querySelector() { return element('div'); },
    querySelectorAll(selector) {
      if (!selector.startsWith('.')) return [];
      if (cache.has(selector)) return cache.get(selector);
      const cls = selector.slice(1);
      const found = [];
      for (const m of rendered.matchAll(/<button\b([^>]*)>/g)) {
        const classAttr = /class="([^"]*)"/.exec(m[1]);
        if (!classAttr || !classAttr[1].split(/\s+/).includes(cls)) continue;
        found.push(nodeFromTag(m[1]));
      }
      cache.set(selector, found);
      return found;
    },
    createElement(tag) { return element(tag); },
    addEventListener() {},
  };

  const storage = new Map();
  const URLShim = function (u, base) { return new URL(u, base); };
  URLShim.createObjectURL = () => 'blob:harness';
  URLShim.revokeObjectURL = () => {};

  class FakeImage {
    constructor() { this.naturalWidth = 1000; this.naturalHeight = 800; this.width = 1000; this.height = 800; }
    set src(value) { this._src = value; if (this.onload) this.onload(); }
    get src() { return this._src; }
  }

  const context = {
    document,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: (k) => { storage.delete(k); },
    },
    // The anatomy library is an addition that loads after the page is drawn.
    fetch: (url) => (String(url).includes('teeth.json')
      ? Promise.resolve({ ok: true, json: () => Promise.resolve(LIBRARY) })
      : Promise.reject(new Error('offline in this harness'))),
    navigator: { languages: [lang] },
    location: { search, pathname, href: `https://example.test${pathname}${search}` },
    URL: URLShim,
    URLSearchParams,
    Image: FakeImage,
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
    __rxModule: RX_MODULE,
  };
  // In a browser `self` is the window, and the page's scripts hang their API on it.
  context.window = context;
  context.self = context;
  context.globalThis = context;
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
  const FILES = ['numbering.js', 'stl-check.js', 'practice-transfer.js', 'i18n.js',
    'lab-order-i18n.js', 'lab-order-parse.js', 'lab-order.js', 'denta.js'];
  const page = source || FILES.map((name) => read(`../atlas-dentaloop/lab/${name}`)).join('\n');
  // The browser loads the radiograph module with import(), which a vm context does
  // not have. The harness hands the page the real module instead, so the panel's
  // arithmetic is the shipped arithmetic.
  const script = page.replace("import('/lib/dental/radiograph.mjs')", 'Promise.resolve(__rxModule)');
  vm.runInContext(script, context, { filename: 'denta.js' });
  return { app, byId, document };
}


/* The line as the page printed it in its own HTML, which is what a re-render
   produces: render() rebuilds the markup rather than writing into the old node. */
export function lineFromHtml(html) {
  const m = /<p class="d-meta" id="rx-line"[^>]*>([\s\S]*?)<\/p>/.exec(html);
  if (!m) return '';
  return m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/* A film, calibrated at 104 screen pixels for 10 mm, then a tooth measured at 115
   screen pixels. The canvas is drawn at 0.52 of the image, so those are 200 and
   221 image pixels: 10 mm and 11.1 mm, which is the pair the deploy owner
   measured on the served page. */
function measureFilm(mount, { knownMm = '10' } = {}) {
  const fileInput = mount.byId.get('rx-file');
  fileInput.files = [{ name: 'film.jpg', type: 'image/jpeg' }];
  fileInput.onchange.call(fileInput);

  const mm = mount.byId.get('rx-mm');
  mm.value = knownMm;
  mm.oninput.call(mm);

  const canvas = mount.byId.get('rx-canvas');
  const click = (x, y) => canvas.onclick.call(canvas, { clientX: x, clientY: y, currentTarget: canvas });
  click(0, 0);
  click(104, 0);
  click(0, 100);
  click(115, 100);
}

test('the lab page renders its whole body in English', async () => {
  const mount = mountPage();
  await tick();
  const html = mount.app.innerHTML;
  assert.ok(html.length > 2000, `the page rendered ${html.length} characters`);
  const count = topLevelCount(html);
  assert.ok(count >= 20, `the page rendered ${count} top-level blocks, not a whole page`);
  for (const id of ['sys', 'q', 'cp', 'cl', 'rx-file', 'rx-mm', 'rx-canvas']) {
    assert.ok(html.includes(`id="${id}"`), `the page is missing #${id}`);
  }
  assert.match(html, /<h1/, 'the page has no heading');
});

test('the lab page renders its whole body in Arabic', async () => {
  const mount = mountPage({ lang: 'ar', search: '?lang=ar', pathname: '/ar/dentaloop/lab/' });
  await tick();
  assert.ok(mount.app.innerHTML.length > 2000, 'the Arabic page rendered almost nothing');
  assert.ok(topLevelCount(mount.app.innerHTML) >= 20, 'the Arabic page is not a whole page');
  assert.ok(mount.app.innerHTML.includes('id="rx-canvas"'), 'the Arabic page is missing the radiograph panel');
});

test('a page whose script does not parse renders nothing, and this test sees it', () => {
  const broken = read('../atlas-dentaloop/lab/denta.js')
    .replace("try{import('/lib/dental/radiograph.mjs')", "if(typeof import==='function'){import('/lib/dental/radiograph.mjs')");
  assert.throws(() => mountPage({ source: broken }), /SyntaxError|import statement/);
});

test('one tooth selected shows the comparison, not the prompt', async () => {
  const mount = mountPage();
  await tick();
  measureFilm(mount);
  const teeth = mount.document.querySelectorAll('.d-t');
  assert.ok(teeth.length > 0, 'the chart rendered no teeth');
  const tooth16 = teeth.find((t) => t.dataset.f === '16') || teeth[0];
  tooth16.onclick.call(tooth16);
  const line = mount.byId.get('rx-line').textContent;
  assert.doesNotMatch(line, /Select one tooth/i, `the line still asks for a tooth: ${line}`);
  assert.match(line, /11\.1 mm/, `the reading is missing from the line: ${line}`);
  assert.match(line, /9\.3/, `the published figure is missing from the line: ${line}`);
  assert.match(line, /longer|shorter|within/i, `the comparison is missing from the line: ${line}`);
});

test('two teeth selected shows the prompt instead of a comparison', async () => {
  const mount = mountPage();
  await tick();
  measureFilm(mount);
  const teeth = mount.document.querySelectorAll('.d-t');
  const first = teeth[0];
  const second = teeth[1];
  first.onclick.call(first);
  second.onclick.call(second);
  const line = mount.byId.get('rx-line').textContent;
  assert.match(line, /Select one tooth/i, `two teeth selected still shows a comparison: ${line}`);
});

test('selecting a tooth repaints the line without a full render', async () => {
  const mount = mountPage();
  await tick();
  measureFilm(mount);
  const teeth = mount.document.querySelectorAll('.d-t');
  const before = mount.byId.get('rx-line').textContent;
  const tooth = teeth.find((t) => t.dataset.f === '16') || teeth[0];
  tooth.onclick.call(tooth);
  const after = mount.byId.get('rx-line').textContent;
  assert.notEqual(after, before, 'the line did not change when the selection did');
});

test('a full re-render keeps the comparison', async () => {
  const mount = mountPage();
  await tick();
  measureFilm(mount);
  const teeth = mount.document.querySelectorAll('.d-t');
  const tooth = teeth.find((t) => t.dataset.f === '16') || teeth[0];
  tooth.onclick.call(tooth);
  // A language switch is a full render: the markup is rebuilt from the state.
  const lang = mount.document.getElementById('lang');
  lang.value = 'ar';
  lang.onchange.call(lang);
  const line = lineFromHtml(mount.app.innerHTML);
  assert.match(line, /9\.3/, `the re-rendered line lost the published figure: ${line}`);
  assert.match(line, /11\.1/, `the re-rendered line lost the reading: ${line}`);
  assert.doesNotMatch(line, /Select one tooth/i, `the re-rendered line asks for a tooth: ${line}`);
});
