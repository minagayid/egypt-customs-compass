// The versions section tells a clinic what happens to a case after it is sent. It used to
// say nothing was stored on a server, in the same section whose record button posts the
// case to /api/dentaloop/case. That is the line a clinic would rely on, so it is held to
// the route: the number in the copy is the number the route enforces, and the claim that
// nothing is stored cannot come back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');

test('the retention line states the period the case route enforces', async () => {
  const route = await read('functions/api/dentaloop/case.js');
  // The route names its period once, as a constant, and applies it to the case, the scan and the
  // pointer. The copy has to name that number, wherever the route spells it.
  const direct = /expirationTtl:\s*(\d+)\s*\*\s*86400/.exec(route);
  const constant = /CASE_TTL_SECONDS\s*=\s*(\d+)\s*\*\s*86400/.exec(route);
  assert.ok(direct || constant, 'the case route no longer sets a day-based TTL; the copy is describing something else now');
  const days = String(Number((constant || direct)[1]));
  if (constant) {
    assert.match(route, /expirationTtl:\s*CASE_TTL_SECONDS/, 'the constant is not the one the writes use');
  }

  // One copy for every language. The Arabic tree carried a fork of this file until 22 December,
  // and the build wrote the shared copy first and then the fork over it, so a fix landed in the
  // shared file was unapplied on the Arabic page alone. The Arabic page now runs this file, so
  // the fork is checked for absence rather than read.
  await assert.rejects(read('atlas-dentaloop/ar/lab/lab-order-i18n.js'),
    'the Arabic lab carries its own copy of the order strings again; the build serves the shared one');
  for (const path of ['atlas-dentaloop/lab/lab-order-i18n.js']) {
    const src = await read(path);
    const lines = src.split('\n').filter((l) => l.includes('lo_retention:'));
    assert.equal(lines.length, 8, path + ': expected the line in eight languages');
    for (const line of lines) {
      assert.match(line, new RegExp(days), path + ': the copy does not name the ' + days + ' days the route keeps');
      assert.doesNotMatch(line, /nothing is stored on a server|لا يُخزَّن شيء على خادم/i,
        path + ': the copy claims nothing is stored on a server, and the record button posts the case to one');
    }
  }
});

test('the Arabic retention line prints its number in the page numeral system', async () => {
  const src = await read('atlas-dentaloop/lab/lab-order-i18n.js');
  const ar = src.split('\n').find((l) => l.includes('lo_retention:') && /[\u0600-\u06ff]/.test(l));
  assert.ok(ar);
  assert.doesNotMatch(ar, /[\u0660-\u0669]/, 'Arabic-Indic digits in a page that prints Latin digits');
});

test('the code note says what the route does, and does not deny it', async () => {
  const src = await read('atlas-dentaloop/lab/lab-order.js');
  const mod = { exports: {} };
  new Function('module', 'exports', src)(mod, mod.exports);
  const note = mod.exports.RETENTION_NOTE;
  assert.ok(!/nothing is stored/i.test(note));
  assert.match(note, /stored on the server/i);
  assert.equal(mod.exports.RETENTION_POLICY_UNDECIDED, true);
});
