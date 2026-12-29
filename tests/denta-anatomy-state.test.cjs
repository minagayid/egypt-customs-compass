/* The research-preview section must say which state it is in, and must not go back to saying
   "loading" once the studio has painted. The functions under test are sliced out of the shipped
   file rather than copied into the test, so the bytes exercised here are the bytes the page loads;
   if the markers move, the test fails loudly instead of quietly testing nothing. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', 'atlas-dentaloop', 'lab', 'denta.js');
const src = fs.readFileSync(FILE, 'utf8');

function slice(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  assert.notStrictEqual(a, -1, 'marker not found: ' + startMarker);
  const b = src.indexOf(endMarker, a);
  assert.notStrictEqual(b, -1, 'end marker not found: ' + endMarker);
  return src.slice(a, b);
}

function makeDom() {
  function el(tag) {
    const attrs = {};
    const node = {
      tagName: tag, children: [], parentNode: null,
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      removeAttribute: (k) => { delete attrs[k]; },
      querySelector: (sel) => {
        if (sel === 'canvas') return node.children.find((c) => c.tagName === 'canvas') || null;
        if (sel === '[data-denta-retry]') return node.children.find((c) => c.attrs && c.attrs['data-denta-retry'] !== undefined) || null;
        if (sel.charAt(0) === '#') return node.children.find((c) => c.attrs && c.attrs.id === sel.slice(1)) || null;
        return null;
      },
      insertBefore: (c) => { node.children.push(c); c.parentNode = node; return c; },
      appendChild: (c) => { node.children.push(c); c.parentNode = node; return c; },
      attrs,
    };
    return node;
  }
  return { el };
}

/* Runs the real state functions against a fake document holding one preview section. */
function load() {
  const { el } = makeDom();
  const body = el('body');
  const section = el('section');
  section.setAttribute('id', 'denta-anatomy');
  body.appendChild(section);
  const status = el('p');
  status.setAttribute('id', 'denta-studio-state');
  section.appendChild(status);

  const observers = [];
  const listeners = {};
  const sandbox = {
    document: {
      body,
      getElementById: (id) => (id === 'denta-anatomy' ? section : null),
      createElement: (t) => el(t),
    },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe(target) { this.target = target; }
      fire() { this.cb([], this); }
    },
    window: { addEventListener: (t, fn, capture) => { (listeners[t] = listeners[t] || []).push({ fn, capture }); } },
    st: { lang: 'en' },
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    slice('var STUDIO_STATE_COPY=', 'function ensureStudioFooter(') +
      '\nthis.__apply=applyStudioState;this.__set=setStudioState;this.__watch=studioWatch;this.__copy=studioStateCopy;',
    sandbox
  );
  sandbox.__watch();
  sandbox.__apply();   // what ensureStudioFooter does once the section exists

  return {
    state: () => section.getAttribute('data-denta-state'),
    busy: () => section.getAttribute('aria-busy'),
    text: () => status.textContent,
    retry: () => !!section.querySelector('[data-denta-retry]'),
    copy: () => sandbox.__copy(),
    paintCanvas: () => { section.appendChild(el('canvas')); observers.forEach((o) => o.fire()); },
    rerender: () => { sandbox.__apply(); observers.forEach((o) => o.fire()); },  // what ensureStudioFooter does on every render
    fireScriptError: (u) => (listeners.error || []).forEach(({ fn }) => fn({ target: { tagName: 'SCRIPT', src: u } })),
    observedTarget: () => observers.map((o) => o.target)[0],
  };
}

test('the section carries a state and the page words from the moment it exists', () => {
  const t = load();
  assert.strictEqual(t.state(), 'loading');
  assert.strictEqual(t.busy(), 'true');
  assert.strictEqual(t.text(), t.copy()[0]);
});

test('a painted canvas moves the section to loaded', () => {
  const t = load();
  t.paintCanvas();
  assert.strictEqual(t.state(), 'loaded');
  assert.strictEqual(t.busy(), 'false');
});

test('loaded survives the render that re-applies the state', () => {
  const t = load();
  t.paintCanvas();
  assert.strictEqual(t.state(), 'loaded');
  t.rerender();                       // a language switch or a file choice
  assert.strictEqual(t.state(), 'loaded', 'the section still says loaded after a render');
  assert.notStrictEqual(t.text(), t.copy()[0], 'and it does not go back to the loading words');
});

test('the observer watches the document, so a replaced or filled section is still followed', () => {
  const t = load();
  assert.ok(t.observedTarget(), 'an observer was registered');
  assert.strictEqual(t.observedTarget().tagName, 'body');
});

test('a crown-studio.js that never loads moves the section to failed, with words and a retry', () => {
  const t = load();
  t.fireScriptError('https://example.test/dentaloop/assets/crown-studio.js');
  assert.strictEqual(t.state(), 'failed');
  assert.strictEqual(t.text(), t.copy()[1]);
  assert.strictEqual(t.busy(), 'false');
  assert.ok(t.retry(), 'a retry control is offered');
});

test('an unrelated script error is not reported as the preview failing', () => {
  const t = load();
  t.fireScriptError('https://example.test/site/other.js');
  assert.strictEqual(t.state(), 'loading');
});

test('every language the page serves has the three strings', () => {
  const t = load();
  const langs = ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];
  const table = slice('var STUDIO_STATE_COPY=', 'var studioState=');
  for (const l of langs) assert.ok(table.includes('"' + l + '"'), 'missing locale ' + l);
  assert.strictEqual(t.copy().length, 3);
});
