// The plan card is gated, and the gate has to hold against a read that lands late.
//
// Dot's P0 on the draw path: a plan drawn without the gate, a generation counter taken after the
// short-text early return, and a 450 ms debounce that leaves a window. The page that answers it is
// the one in this repository, so these tests run the shipped source rather than a copy of its logic:
// atlas-pages/homzdoctor.js for the landing page, and the showTopics function lifted out of
// atlas-homz/homzdoctor/app.js for the case page.
//
// The only thing the harness changes is the module loader. Both pages load topic-cards.mjs and
// test-plan.mjs with a dynamic import, which a Node sandbox cannot resolve, so those two calls are
// replaced with functions the test resolves by hand. That is how a slow promise is produced: the
// import stays pending until the test says otherwise, which is the state the P0 is about.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

/* ---------- a small DOM, and a clock the test drives ---------- */

function makeDom(lang) {
  const nodes = new Map();
  const tree = [];
  const created = [];

  function node(id) {
    const el = {
      id: id || '', value: '', hidden: false, innerHTML: '', textContent: '', className: '',
      dataset: {}, style: {}, children: [], parentNode: null, nextSibling: null, handlers: {},
      addEventListener(kind, fn) { (this.handlers[kind] ||= []).push(fn); },
      fire(kind) { for (const fn of this.handlers[kind] || []) fn({ target: this }); },
      closest() { return this.field || null; },
      appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
      insertBefore(child, before) {
        child.parentNode = this;
        const at = this.children.indexOf(before);
        if (at < 0) this.children.push(child); else this.children.splice(at, 0, child);
        child.nextSibling = before || null;
        return child;
      },
      removeChild(child) {
        const at = this.children.indexOf(child);
        if (at >= 0) this.children.splice(at, 1);
        child.parentNode = null;
        return child;
      },
      setAttribute() {}, getAttribute() { return null; },
    };
    return el;
  }

  const get = (id) => {
    if (!nodes.has(id)) { const el = node(id); nodes.set(id, el); tree.push(el); }
    return nodes.get(id);
  };

  // The four the page refuses to run without.
  for (const id of ['hd-one', 'hd-one-go', 'hd-one-out', 'hd-one-status']) get(id);
  const box = get('hd-one');
  const field = node('field');
  const holder = node('holder');
  field.parentNode = holder;
  box.field = field;
  holder.appendChild(field);

  const document = {
    documentElement: { lang },
    getElementById: get,
    createElement: () => { const el = node(''); created.push(el); return el; },
    querySelector: () => null,
    addEventListener() {},
  };

  const timers = [];
  let nextId = 1;
  const setTimeoutFake = (fn, ms) => { const id = nextId++; timers.push({ id, fn, at: ms }); return id; };
  const clearTimeoutFake = (id) => { const t = timers.find((x) => x.id === id); if (t) t.cancelled = true; };
  const tick = async () => {
    for (const t of timers.splice(0)) if (!t.cancelled) t.fn();
    // Enough turns for a promise chain of the length these pages use, and for the timers those
    // chains set. The page nests .then twice before it paints, so three awaits is not enough.
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };

  // Microtasks only: no timer runs, which is how a read is made to land inside the debounce window.
  const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
  return { nodes, document, box, field, holder, tick, flush, setTimeout: setTimeoutFake, clearTimeout: clearTimeoutFake,
           all: () => [...nodes.values(), ...created] };
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

/* ---------- the landing page, run as shipped ---------- */

function loadLanding(lang) {
  const dom = makeDom(lang);
  const cardsCalls = [];
  const plan = deferred();
  const seen = { cardsRequested: 0, planRequested: 0 };

  let source = read('atlas-pages/homzdoctor.js');
  const before = source;
  source = source.replace("import('/homzdoctor/topic-cards.mjs')",
    "globalThis.__importCards()");
  source = source.replace("import('/homzdoctor/test-plan.mjs')",
    "globalThis.__importPlan()");
  assert.notEqual(source, before, 'the landing page no longer loads its cards with a dynamic import: this harness needs updating, and so does the reasoning about a late read');

  const sandbox = {
    document: dom.document,
    setTimeout: dom.setTimeout, clearTimeout: dom.clearTimeout,
    console,
    __importCards: () => {
      seen.cardsRequested += 1;
      const call = deferred();
      cardsCalls.push(call);
      return call.promise;
    },
    __importPlan: () => { seen.planRequested += 1; return plan.promise; },
    // A bare token rather than a sentence: tests/homz-sentence-corpus.test.mjs harvests sentences
    // out of the tree, and a stub message written as prose becomes a corpus entry nobody meant.
    fetch: async () => { throw new Error('offline'); },
    encodeURIComponent,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);

  // The card counts only while it is attached: clearCards() takes the element out of the page, and
  // a detached element still sitting in the harness's registry is exactly what this must not count.
  const topicsBox = () => {
    const walk = (parent) => {
      for (const child of parent.children) {
        if (child.id === 'hd-one-topics') return child;
        const deeper = walk(child);
        if (deeper) return deeper;
      }
      return null;
    };
    return walk(dom.holder);
  };
  return { dom, cardsCalls, plan, seen, topicsBox, box: dom.box };
}

const CARDS = {
  screenForEmergency: (text) => /chest pain|ambulance|can't breathe/i.test(text),
};
const PLAN = { planFor: () => ({}), planHtml: () => '<section class="hd-read">what this needs</section>' };

for (const lang of ['en', 'ar']) {
  test(`[${lang}] a gated page never asks for the plan, and draws nothing patient-level`, async () => {
    const page = loadLanding(lang);
    page.box.value = 'sore throat and fever for three days';
    page.box.fire('input');
    await page.dom.tick();
    page.cardsCalls[0].resolve(CARDS);
    await page.dom.tick();
    assert.equal(page.seen.cardsRequested, 1, 'the cards module was not loaded at all');
    assert.equal(page.seen.planRequested, 0, 'the plan module was requested while the gate is shut');
    assert.equal(page.topicsBox(), null, 'a card was created while the gate is shut');
  });

  test(`[${lang}] a plan that resolves after the field was cleared does not paint`, async () => {
    const page = loadLanding(lang);
    page.box.value = 'sore throat and fever for three days';
    page.box.fire('input');
    await page.dom.tick();           // drawCards runs, the cards import is still pending
    page.box.value = '';                // the person empties the field
    page.box.fire('input');
    await page.dom.tick();           // the debounce fires again and clears
    page.cardsCalls[0].resolve(CARDS);          // the first read lands now
    await page.dom.tick();
    assert.equal(page.seen.planRequested, 0, 'the late read asked for a plan after the field was cleared');
    assert.equal(page.topicsBox(), null, 'the late read painted a card over an emptied field');
  });

  test(`[${lang}] a read that lands after the text changed, before the debounce fires, does not paint`, async () => {
    const page = loadLanding(lang);
    page.box.value = 'sore throat and fever';
    page.box.fire('input');
    await page.dom.tick();           // the first read is in flight
    page.box.value = 'knee pain after football';
    page.box.fire('input');             // the debounce is set but has not fired
    page.cardsCalls[0].resolve(CARDS);          // the first read lands inside that window
    await page.dom.tick();
    assert.equal(page.seen.planRequested, 0, 'the read painted for text that is no longer in the field');
    assert.equal(page.topicsBox(), null, 'a card was drawn for a sentence the person had replaced');
  });

  test(`[${lang}] an emergency still draws while the gate is shut, and a stale one is taken away`, async () => {
    const page = loadLanding(lang);
    page.box.value = 'chest pain and shortness of breath';
    page.box.fire('input');
    await page.dom.tick();
    page.cardsCalls[0].resolve(CARDS);
    await page.dom.tick();
    page.plan.resolve(PLAN);
    await page.dom.tick();
    const drawn = page.topicsBox();
    assert.ok(drawn, 'the emergency card was withheld: a warning is not patient-level advice');
    assert.match(drawn.innerHTML, /what this needs/);

    // The sentence changes to something ordinary: the card that is on screen is no longer true.
    page.box.value = 'knee pain after football';
    page.box.fire('input');
    await page.dom.tick();
    await page.dom.tick();
    assert.equal(page.topicsBox(), null, 'a warning for a case that is no longer there stayed on screen');
  });
}

test('the public landing page ships the gate switched on, as a literal', () => {
  const source = read('atlas-pages/homzdoctor.js');
  assert.match(source, /var PLAN_GATED = true;/, 'the gate is not a literal true in the shipped page');
  const app = read('atlas-homz/homzdoctor/app.js');
  assert.match(app, /const PLAN_GATED = true;/, 'the gate is not a literal true in the shipped case page');
});

/* ---------- the case page: showTopics, lifted out and run ---------- */

function loadShowTopics() {
  const source = read('atlas-homz/homzdoctor/app.js');
  const start = source.indexOf('const PLAN_GATED = true;');
  const end = source.indexOf('\nasync function showLabels(', start);
  assert.ok(start > 0 && end > start, 'showTopics is no longer where this test can lift it from');
  const body = source.slice(start, end)
    .replace("await import('./test-plan.mjs')", 'await globalThis.__importPlan()');

  const dom = makeDom('en');
  const plan = deferred();
  const seen = { planRequested: 0 };
  const STORY = { value: '' };
  const state = { screen: { level: 'none' } };
  const refState = { topics: 0 };
  const sandbox = {
    PLAN_HEADING: { en: 'What this needs before an answer', ar: 'قبل أي إجابة' },
    $: (id) => dom.document.getElementById(id),
    refBox: (id) => dom.document.getElementById(id),
    STORY, state, refState, ar: false,
    __importPlan: () => { seen.planRequested += 1; return plan.promise; },
    Promise, Boolean,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(body, sandbox);
  return { sandbox, dom, plan, seen, STORY, state, refState, box: () => dom.document.getElementById('hd-topics') };
}

test('[case page] a gated page returns before it asks for a plan, and clears a stale card', async () => {
  const page = loadShowTopics();
  const stale = page.box();
  stale.innerHTML = 'an older card';
  stale.hidden = false;
  page.STORY.value = 'sore throat and fever';
  page.state.screen.level = 'none';
  await page.sandbox.showTopics();
  assert.equal(page.seen.planRequested, 0, 'the case page asked for a plan while the gate is shut');
  assert.equal(stale.innerHTML, '', 'the stale card was left on screen');
  assert.equal(stale.hidden, true, 'the stale card was left visible');
});

test('[case page] an emergency draws, and the next ordinary sentence takes the card away', async () => {
  const page = loadShowTopics();
  page.STORY.value = 'chest pain';
  page.state.screen.level = 'emergency';
  const drawing = page.sandbox.showTopics();
  page.plan.resolve(PLAN);
  await drawing;
  const box = page.box();
  assert.match(box.innerHTML, /what this needs/, 'the emergency card did not render');

  page.STORY.value = 'knee pain';
  page.state.screen.level = 'none';
  await page.sandbox.showTopics();
  assert.equal(box.innerHTML, '', 'a warning for a case that is no longer there stayed on screen');
});

test('[case page] a read that lands after a later read started does not paint', async () => {
  const page = loadShowTopics();
  page.STORY.value = 'chest pain';
  page.state.screen.level = 'emergency';
  const first = page.sandbox.showTopics();      // waits on the plan import
  page.STORY.value = 'knee pain';
  page.state.screen.level = 'none';
  page.refState.topics += 1;                    // a later read has already been taken
  page.plan.resolve(PLAN);
  await first;
  const box = page.box();
  assert.doesNotMatch(box.innerHTML, /what this needs/, 'the late read painted its plan after a newer read took the generation');
});

/* ---------- the five cases dot named, after running the module itself ---------- */

test('[en] A to B to A: a read that started at A cannot paint once the text went B and came back', async () => {
  const page = loadLanding('en');
  page.box.value = 'chest pain and shortness of breath';   // A
  page.box.fire('input');
  await page.dom.tick();                                    // A's read is in flight, import pending
  page.box.value = 'knee pain after football';              // B
  page.box.fire('input');
  page.box.value = 'chest pain and shortness of breath';    // A again, inside the debounce
  page.box.fire('input');
  page.cardsCalls[0].resolve(CARDS);                        // A's first read lands now
  await page.dom.flush();                                   // microtasks only: the debounce has not fired
  assert.equal(page.topicsBox(), null, 'the read from the first A painted after the text had gone to B and back');
  assert.equal(page.seen.planRequested, 0, 'the discarded read asked for a plan');
});

test('[en] clearing the field takes a rendered warning off the screen at once', async () => {
  const page = loadLanding('en');
  page.box.value = 'chest pain and shortness of breath';
  page.box.fire('input');
  await page.dom.tick();
  page.cardsCalls[0].resolve(CARDS);
  await page.dom.tick();
  page.plan.resolve(PLAN);
  await page.dom.tick();
  assert.ok(page.topicsBox(), 'the emergency card did not render to begin with');
  page.box.value = '';
  page.box.fire('input');                                   // no tick: the debounce has not fired
  assert.equal(page.topicsBox(), null, 'the warning stayed on screen after the field was emptied');
});

test('[en] a read whose import rejects leaves the page alone', async () => {
  const page = loadLanding('en');
  page.box.value = 'sore throat and fever';
  page.box.fire('input');
  await page.dom.tick();
  page.cardsCalls[0].reject ? page.cardsCalls[0].reject(new Error('chunk failed'))
                            : page.cardsCalls[0].resolve(Promise.reject(new Error('chunk failed')));
  await page.dom.tick();
  assert.equal(page.topicsBox(), null, 'a rejected read drew something');
});

test('[en] a current emergency still draws after all that churn', async () => {
  const page = loadLanding('en');
  page.box.value = 'knee pain';
  page.box.fire('input');
  await page.dom.tick();
  page.cardsCalls[0].resolve(CARDS);
  await page.dom.tick();
  page.box.value = 'chest pain and I cannot breathe';
  page.box.fire('input');
  await page.dom.tick();   // the cards module is cached by now, so this read does not re-import it
  page.plan.resolve(PLAN);
  await page.dom.tick();
  assert.ok(page.topicsBox(), 'a current emergency was withheld');
});

test('[case page] the state changes while the text does not, and the card follows it', async () => {
  const page = loadShowTopics();
  page.STORY.value = 'chest pain';
  page.state.screen.level = 'emergency';
  const drawing = page.sandbox.showTopics();
  page.plan.resolve(PLAN);
  await drawing;
  const box = page.box();
  assert.match(box.innerHTML, /what this needs/);

  // Same sentence, no longer screened as an emergency: the gate must take the card away.
  page.state.screen.level = 'none';
  await page.sandbox.showTopics();
  assert.equal(box.innerHTML, '', 'the card survived a state change at unchanged text');
});
