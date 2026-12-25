// Two things the served page got wrong, found by signing in on it rather than by reading it.
//
// 1. The connect card was rendered but never unhidden: the button existed in the page and nobody
//    could see it, so the connect step could not be started at all.
// 2. The sign-in Google button stayed on a signed-in page. The session resolves after the button
//    is drawn, so it was already there when the answer arrived.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = () => readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

test('rendering the connect button unhides the card that holds it', () => {
  const source = page();
  const start = source.indexOf('function renderConnect(g, mode) {');
  assert.notEqual(start, -1, 'the connect renderer is there');
  const body = source.slice(start, start + 400);
  assert.match(body, /connect\.hidden = false;/, 'the card is shown when its button is rendered');
});

test('a signed-in page takes the sign-in Google button down, wherever the race lands', () => {
  /* The session answer and Google's script load finish in either order. The first version of this
     fix guarded only at the top of the button code, so when the script arrived second it drew the
     button after the session had already been read, and the button came back on a signed-in page.
     The guard therefore has to sit inside the load, immediately before the drawing. This test
     walks that order on purpose: load, then guard, then draw. */
  const source = page();
  const load = source.indexOf("return loadGoogle().then(function (g) {");
  assert.notEqual(load, -1, "the sign-in button is drawn after Google's script loads");
  const draw = source.indexOf("renderGoogle(g, 'popup')", load);
  assert.notEqual(draw, -1, "the popup render happens inside that load");
  const guard = source.indexOf('if (currentSession)', load);
  assert.notEqual(guard, -1, 'the session is checked inside the load, not only before it');
  assert.ok(guard < draw, 'the guard runs before the button is drawn');
  const between = source.slice(load, draw);
  assert.match(between, /slot\.hidden = true/, 'and takes the sign-in slot down when the session is there');
});
