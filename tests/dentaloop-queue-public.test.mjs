// The DentaLoop queue as a stranger meets it.
//
// The page draws four state filters - Open, Demo, Junk, Archived - and used to draw them for
// everyone, including a visitor who arrived with no claim link, over an empty page and under a red
// error about a link they were never sent. The filters belong to the lab that opened the queue;
// a visitor with no link is owed the sentence that says what opens it, in the page's own tone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const JS = readFileSync(new URL('../atlas-dentaloop/lab/queue/queue.js', import.meta.url), 'utf8');

test('the filters are drawn only after a queue opens', () => {
  assert.doesNotMatch(JS, /\(function tabs\(\)/, 'the filters are built while the page loads again');
  assert.match(JS, /function drawTabs\(\)/, 'there is no single place that draws the filters');
  const failAt = JS.indexOf('if (!b.ok) {');
  const drawAt = JS.indexOf('drawTabs();');
  assert.ok(failAt > -1 && drawAt > -1, 'the load path or the draw call is missing');
  assert.ok(drawAt > failAt, 'the filters are drawn before the queue is known to be open');
  // And only once: the empty queue asks again on its own, and a second row of filters would be
  // a second row of filters.
  assert.match(JS, /if \(tabsDrawn\) return;/, 'the filters can be drawn twice');
});

test('a visitor with no link is told what opens the queue, not shown an error', () => {
  const start = JS.indexOf('if (!token && !refused) {');
  const branch = JS.slice(start, JS.indexOf('return;', start));
  assert.ok(start > -1 && branch.length > 40, 'the no-link branch is gone');
  assert.match(branch, /t\.linknote/, 'the no-link branch does not use the page\'s own explanation');
  assert.doesNotMatch(branch, /q-bad/, 'a visitor who never had a link is shown an error tone');
  // Someone who did bring a link that was refused still gets the error tone and the refusal.
  const refusedAt = JS.indexOf('var refused =');
  assert.ok(refusedAt > -1, 'the refusal path no longer tells the two cases apart');
  assert.match(JS.slice(refusedAt, refusedAt + 200), /member_token_required/);
});
