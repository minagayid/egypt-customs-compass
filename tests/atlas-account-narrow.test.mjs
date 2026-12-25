// The credential page on a 360px phone.
//
// The accessibility gate found 382px of content in a 360 viewport on all six English account pages
// and five of the Arabic ones: the page scrolled sideways and the second tab was cut off. It does
// not show at 390, which is why the earlier phone pass missed it.
//
// Two causes, both structural. A grid item's default minimum width is its content's, so the card
// took the width of the widest thing inside it - Google's button, which the page asked for at a
// fixed 320px. And the tab row could not wrap, so a long second tab was clipped rather than moved
// onto a second line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CSS = readFileSync(new URL('../atlas-pages/account.css', import.meta.url), 'utf8');
const JS = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
const ME = readFileSync(new URL('../atlas-homz/homzdoctor/me/index.html', import.meta.url), 'utf8');

const rule = (selector) => {
  const at = CSS.indexOf(selector + '{');
  assert.notEqual(at, -1, selector + ' is not in the stylesheet');
  const end = CSS.indexOf('}', at);
  return CSS.slice(at, end);
};

test('a card can be narrower than the widest thing inside it', () => {
  assert.match(rule('.acc-card'), /min-width:\s*0/, 'the card still takes its content\'s minimum width, so one wide child widens the page');
});

test('the tab row wraps instead of clipping its second tab', () => {
  const tabs = rule('.acc-tabs');
  assert.match(tabs, /flex-wrap:\s*wrap/, 'the tab row cannot wrap, so a long tab is clipped at the edge');
  const button = rule('.acc-tabs button');
  assert.match(button, /min-width:\s*0/, 'a tab cannot shrink below its text');
  assert.doesNotMatch(button, /white-space:\s*nowrap/, 'a tab is still forced onto one line');
});

test('a select cannot keep the card wider than the phone', () => {
  /* Measured on the served build at 360: the two sites with a select (HomzDoctor and DentaLoop)
     overflowed to 382 while the four without one fitted at 345. A select takes its widest option
     as its minimum width. */
  const rule = CSS.slice(CSS.indexOf('.acc-card .field select{'));
  const body = rule.slice(0, rule.indexOf('}'));
  assert.match(body, /max-width:\s*100%/, 'a select can still be wider than its card');
  assert.match(body, /min-width:\s*0/, 'a select still takes its widest option as a minimum width');
});

test('Google\'s button is drawn to the room it has, not to a fixed width', () => {
  const calls = [...JS.matchAll(/renderButton\(([^)]*)\)/g)].map((m) => m[0]);
  assert.ok(calls.length >= 2, 'the page no longer draws a Google button');
  for (const call of calls) {
    assert.doesNotMatch(call, /width:\s*\d{3}/, 'a Google button is still drawn at a fixed pixel width: ' + call);
  }
  assert.match(JS, /function googleWidth\(host, cap\)/, 'nothing measures the room the button has');
  assert.match(JS, /Math\.max\(200, Math\.min\(cap/, 'the width is not kept inside the range Google accepts');
});

test('the clinician\'s own page names a default for the search engine', () => {
  assert.match(ME, /hreflang="x-default"/, '/homzdoctor/me/ declares its two languages but no x-default');
});
