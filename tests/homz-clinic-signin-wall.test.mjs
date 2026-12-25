// The clinic page in front of a stranger, and in front of an account that is not a doctor.
//
// A stranger may see the demonstration case, and only if the page says in words that it belongs to
// nobody: a case on a clinician's screen that is not labelled is a patient who does not exist,
// presented as if they did. An account that is not a doctor with a grant sees no list at all - the
// page shows a refusal it can state, not an empty queue that reads like a doctor with no work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
const EN = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
const AR = readFileSync(new URL('../atlas-homz/ar/homzdoctor/clinic/index.html', import.meta.url), 'utf8');

test('the demonstration case says it belongs to nobody, in both languages', () => {
  assert.match(JS, /it belongs to nobody: there is no patient behind it and no account it was sent to/);
  assert.match(JS, /ومش تابع لحد: مفيش مريض وراه ولا حساب اتبعتت له/);
});

test('the list is not drawn unless the queue answered', () => {
  // Every refusal the queue can give has its own path, and none of them falls through to drawing.
  for (const reason of ['signed-out', 'closed', 'not-reviewer', 'error']) {
    assert.match(JS, new RegExp(`refusal === '${reason}'`), 'no path for ' + reason);
  }
  const drawAfter = JS.slice(JS.indexOf('state.clinician = result.data.clinician;'));
  assert.ok(JS.indexOf('if (refusal') < JS.indexOf('drawQueue('), 'the list is drawn before the refusal is read');
  assert.ok(drawAfter.includes('drawQueue('), 'the only drawQueue call is on the success path');
});

test('a signed-out stranger is shown a way in, not a queue', () => {
  assert.match(EN, /id="hd-signin-view" hidden/);
  assert.match(EN, /id="hd-queue-view" hidden/);
  assert.match(AR, /id="hd-signin-view" hidden/);
});
