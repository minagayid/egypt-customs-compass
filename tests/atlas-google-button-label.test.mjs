// One label on the Google button.
//
// The button is drawn by Google's own script, in the page's language; this page's job is to name
// it for a screen reader (title and aria-label), not to add a second visible label of its own. The
// rule is asserted on the source because that is where the mistake would be made - a textContent
// write inside nameGoogle would put our words beside Google's, and only a rendered page would show
// it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

test('the page names the Google button for a screen reader and never writes its own visible label', () => {
  const start = js.indexOf('function nameGoogle');
  assert.ok(start > -1, 'nameGoogle exists');
  const body = js.slice(start, js.indexOf('function loadGoogle', start));
  assert.match(body, /setAttribute\('aria-label', label\)/, 'the accessible name is set');
  assert.match(body, /setAttribute\('title', label\)/, 'and the frame title');
  assert.doesNotMatch(body, /textContent/, 'but no visible text is written into the host');
  assert.doesNotMatch(body, /innerHTML/, 'and no markup is inserted beside Google\'s own');
});

test('the host is emptied and redrawn by Google, not filled by us', () => {
  const render = js.slice(js.indexOf('function renderGoogle'), js.indexOf('function useRedirect'));
  assert.match(render, /host\.innerHTML = ''/, 'the host is cleared before Google draws');
  assert.match(render, /renderButton\(host/, 'and Google draws into it');
  assert.doesNotMatch(render, /host\.textContent/, 'nothing of ours is written as visible text');
});
