// The page must screen a sentence without sending it anywhere, and the matcher it
// runs has to be the same one the server runs. Two things are tested here: that the
// browser copy of the warning list is byte-identical to the server's, and that the
// page carries no call to the screening endpoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');

test('the browser copy of the warning list is the server copy, byte for byte', async () => {
  // It used to be two identical files, kept in step by this assertion. Now there is one module,
  // lib/homz/redflags.mjs, and both routes re-export it, so there is nothing left to drift.
const oneModule = async (file, module) => {
  const code = (await read(file)).split('\n').filter((l) => l.trim() && !l.trim().startsWith('//'));
  assert.equal(code.length, 1, file + ' carries logic of its own: ' + code.join(' | '));
  assert.match(code[0], new RegExp("^export \\* from '.*lib/homz/" + module + "\\.mjs';$"), file + ' re-exports ' + module);
};
  await oneModule('atlas-homz/homzdoctor/redflags.mjs', 'redflags');
  await oneModule('functions/api/homz/redflags.mjs', 'redflags');
});

test('the screening route is gone, so a cached old page cannot ship a sentence either', async () => {
  const { stat } = await import('node:fs/promises');
  await assert.rejects(stat(new URL('functions/api/homz/triage.js', root)), /ENOENT/,
    'the screening route still exists; a stale client could still post a sentence to it');
  const source = await read('atlas-homz/homzdoctor/app.js');
  assert.doesNotMatch(source, /\/api\/homz\/triage/);
});

test('the page screens locally and never posts a sentence', async () => {
  const source = await read('atlas-homz/homzdoctor/app.js');
  assert.doesNotMatch(source, /api\/homz\/triage/, 'the page still calls the screening endpoint');
  assert.match(source, /from '\.\/redflags\.mjs'/, 'the page does not import the local matcher');
  // The only fetches left in the page are the case endpoints, and none of them may be
  // reachable from an input handler: checked by the trace, asserted here as a shape.
  const fetches = [...source.matchAll(/fetch\('([^']+)'/g)].map((m) => m[1]);
  for (const url of fetches) {
    assert.ok(url.startsWith('/api/homz/'), `unexpected fetch target ${url}`);
    assert.notEqual(url, '/api/homz/triage');
  }
});

test('the matcher in the browser actually screens', async () => {
  const { screen } = await import('../atlas-homz/homzdoctor/redflags.mjs');
  assert.equal(screen('I have a mild dry cough for three days').level, 'routine');
  assert.equal(screen('I cannot breathe and my chest hurts').level, 'emergency');
  assert.equal(screen('مش قادر أتنفس').level, 'emergency');
  assert.equal(screen('fever', { age: '0-1' }).level, 'urgent');
});
