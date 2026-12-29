// A page that prints its own source in an error state is worse than a quiet line. The status
// element is text, so a message that carries a <bdi> run must go through the markup path, and
// the list it points at must come after it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

test('no text-only status call interpolates markup', () => {
  // setStatus writes textContent, so any bdi() inside its argument would be shown as tags.
  const calls = [...page.matchAll(/setStatus\(([\s\S]{0,400}?)\);/g)].map((m) => m[1]);
  const offenders = calls.filter((args) => args.includes('bdi('));
  assert.deepEqual(offenders, [], 'a setStatus call carries bdi markup; use setStatusHtml');
});

function extract(name) {
  const start = page.indexOf('  function ' + name + '(');
  assert.ok(start >= 0, name + ' is present in the page source');
  const lineEnd = page.indexOf('\n', start);
  const first = page.slice(start, lineEnd);
  if (first.trimEnd().endsWith('}')) return first;
  const end = page.indexOf('\n  }\n', start);
  assert.ok(end > start, name + ' has a complete body');
  return page.slice(start, end + 4);
}

function fixture(code) {
  const rows = [{ national_code: '9911223300', label: 'Fictional A' },
                { national_code: '9911224400', label: 'Fictional B' }];
  function node() {
    let html = '', children = [];
    return {
      hidden: false, textContent: '', attributes: {}, handlers: {},
      get innerHTML() { return html; },
      set innerHTML(value) { html = value; children = []; },
      get children() { return children; },
      appendChild(child) { children.push(child); },
      setAttribute(name, value) { this.attributes[name] = value; },
      getAttribute(name) { return this.attributes[name] || null; },
      addEventListener(name, handler) { this.handlers[name] = handler; }
    };
  }
  const stale = { national_code: '9911220000', label: 'Old fictional selection' };
  const paints = [], requests = [];
  const context = vm.createContext({
    LANG: 'en', mode: 'ZZ', marketGen: 1, chapterLookupSeq: 0, chapterCtl: null,
    searchFromAnswer: false, search: { value: code }, selected: stale,
    bound: stale, cardSrc: stale, cardAnswer: stale, pendingMoney: stale,
    moneyOnScreen: true, answerShown: true, repriceGate: null, repriceTimer: null,
    askSeq: 0, specialUse: null,
    list: node(), status: node(), actions: node(), rateBox: node(), askBox: node(),
    confirmBox: node(), askList: node(), askCovers: node(), exclBox: node(),
    exclList: node(), askHead: node(), askStatus: node(),
    document: { createElement: node },
    fetch(url) { requests.push(url); return Promise.resolve({ ok: true, json: () => Promise.resolve(rows) }); },
    AbortController,
    storeFor: () => ({ path: 'fictional', name_en: 'Fixture market', chapters: ['99'] }),
    L: (_, fallback) => fallback,
    fmt: (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key])),
    regimeRank: () => 0, whenHtml: () => 'fictional date',
    componentText: () => 'fictional component', rowRateText: () => 'fixture label only',
    regimeWord: () => 'fictional regime', originHtml: () => 'fictional origin',
    counted: n => String(n), chapterSpan: () => '',
    cancelPendingAdd() {}, paintSheetNote() {}, clearTimeout() {}, syncActions() {},
    renderCardSpecial() {}, clearCandidateNote() {}, clearAnswerDetails() {},
    renderSpecial() {}, askSay() {},
    paintStore(row, store, parent) {
      paints.push({ row, parent });
      context.selected = row;
      context.bound = row;
      context.cardSrc = row;
      context.rateBox.hidden = false;
    }
  });
  context.list.appendChild(node());
  vm.runInContext(['esc','bdi','storeName','setStatus','setStatusHtml','lookupCode',
    'clearLine','invalidateMoney','lookupStore'].map(extract).join('\n'), context);
  return { context, rows, paints, requests };
}

test('missing exact code clears the earlier result without selecting or prefilling a different line', async () => {
  const f = fixture('9911225599');
  await f.context.lookupStore(true);
  assert.equal(f.requests.length, 1, 'only the fictional mock chapter was read');
  assert.equal(f.context.selected, null);
  assert.equal(f.context.bound, null);
  assert.equal(f.context.cardSrc, null);
  assert.equal(f.context.cardAnswer, null);
  assert.equal(f.context.rateBox.hidden, true);
  assert.equal(f.context.actions.hidden, true);
  assert.equal(f.context.askBox.hidden, true);
  assert.equal(f.context.search.value, '9911225599', 'typed code is not silently replaced');
  assert.equal(f.context.list.children.length, 0);
  assert.equal(f.paints.length, 0);
  assert.match(f.context.status.innerHTML, /<bdi dir="ltr">9911225599<\/bdi>/);
  assert.match(f.context.status.innerHTML, /Fixture market/);
  assert.match(f.context.status.innerHTML, /No rate was substituted/);
  assert.equal(f.context.status.attributes['data-state'], 'error');
  assert.match(page, /function setStatusHtml/, 'the markup status helper exists');
});

test('a six-digit browse lists fictional children but selects only after an explicit click', async () => {
  const f = fixture('991122');
  await f.context.lookupStore(true);
  assert.equal(f.context.selected, null);
  assert.equal(f.context.rateBox.hidden, true);
  assert.equal(f.paints.length, 0);
  assert.equal(f.context.list.children.length, 2);
  f.context.list.children[1].children[0].handlers.click();
  assert.equal(f.paints.length, 1);
  assert.equal(f.paints[0].row, f.rows[1]);
  assert.equal(f.paints[0].parent, true);
});

test('an exact full code opens only its corresponding fictional row', async () => {
  const f = fixture('9911224400');
  await f.context.lookupStore(true);
  assert.equal(f.paints.length, 1);
  assert.equal(f.paints[0].row, f.rows[1]);
  assert.equal(f.paints[0].parent, false);
  assert.equal(f.context.selected, f.rows[1]);
  assert.equal(f.context.list.children.length, 1);
});

test('the plain case names the market and substitutes no rate', () => {
  const copy = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');
  assert.match(copy, /not_found_market/);
  assert.match(copy, /no rate is substituted|No rate is substituted|no rate is shown/i);
});
