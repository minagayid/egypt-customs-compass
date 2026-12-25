// What a person sees when something breaks.
//
// The row this closes: a failed assessment printed "Cannot read properties of undefined (reading
// 'id')" to the patient. A runtime's own words are our bug talking. The sentence is ours, the
// exception goes to the log, and the reference is the same string in both places so a person can
// quote one thing and we can find the whole thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { failureLine, failureLineFor, failureRef, reportFailure, serverMessage } from '../atlas-homz/homzdoctor/failure.mjs';
import { readCaseResponse } from '../atlas-homz/homzdoctor/response.mjs';

const logged = () => {
  const lines = [];
  return { lines, error: (...args) => lines.push(args) };
};

test('the sentence never carries the exception, and the reference is in both places', () => {
  const log = logged();
  const error = new TypeError("Cannot read properties of undefined (reading 'id')");
  const line = failureLine(error, 'assess', 'en', log);
  assert.doesNotMatch(line, /Cannot read properties/, 'the runtime text reached the person');
  assert.doesNotMatch(line, /TypeError/);
  const ref = line.split(': ').pop();
  assert.match(ref, /^HD-[A-Z0-9]+-ASSESS-\d+$/);
  assert.equal(log.lines.length, 1, 'the exception is logged');
  assert.equal(String(log.lines[0][0]).includes(ref), true, 'the log carries the same reference');
  assert.equal(log.lines[0][2], error, 'the exception itself is in the log');
});

test('Arabic says the same thing, in Arabic, with the same reference', () => {
  const log = logged();
  const line = failureLine(new Error('boom'), 'submit', 'ar', log);
  assert.match(line, /^حصلت مشكلة من عندنا/);
  assert.doesNotMatch(line, /boom/);
  const ref = line.split(': ').pop();
  assert.equal(String(log.lines[0][0]).includes(ref), true);
});

test('references differ between failures, so one person\'s quote finds one failure', () => {
  const a = failureRef('assess', 1700000000000);
  const b = failureRef('assess', 1700000000000);
  assert.notEqual(a, b);
  const log = logged();
  const ref = reportFailure(new Error('x'), 'delete', log);
  assert.match(ref, /^HD-[A-Z0-9]+-DELETE-\d+$/);
  assert.equal(String(log.lines[0][0]).includes(ref), true);
});

test('only a refusal the server named may be shown in its own words', () => {
  assert.equal(serverMessage({ error: 'consent_required', message: 'This deployment keeps a case only when the person has acknowledged what is stored.' }),
    'This deployment keeps a case only when the person has acknowledged what is stored.');
  assert.equal(serverMessage({ message: 'TypeError: x is undefined' }), '', 'a bare message is not a named refusal');
  assert.equal(serverMessage({ error: 'boom' }), '', 'a code with no sentence shows nothing');
  assert.equal(serverMessage(null), '');
});

test('the page has no other path that shows an exception', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  // Line by line: any say() that carries an exception or a server message must be on a line that
  // also carries the guard, because the guard is what makes the words safe to show.
  for (const line of app.split('\n')) {
    if (!/say\(/.test(line)) continue;
    if (!/error\.message|data\.message/.test(line)) continue;
    assert.match(line, /userMessage|serverMessage/,
      'a message reaches the page without a guard: ' + line.trim().slice(0, 100));
  }
  assert.match(app, /failureLine\(/, 'the page does not use the reference line at all');
  assert.doesNotMatch(app, /say\(\(error && error\.message\)/, 'the raw exception path survived');
  assert.match(app, /serverMessage\(data\)/, 'the server message is not filtered by its named refusal');
});

/* #117's acceptance test, in its own words: creating a case checks the response before reading a
   field, so a response that is not JSON produces an understandable sentence instead of a raw
   TypeError. A failing body is the input here, exactly as the row says. */
test('a response that is not JSON gets a sentence, not a TypeError', () => {
  const bodies = [
    null, undefined, '', 'not json at all', '<html>500</html>', 0, [], {},
    { case: null }, { case: {} }, { case: { id: 'x' } },
  ];
  for (const body of bodies) {
    let read;
    assert.doesNotThrow(() => { read = readCaseResponse(body, 'en'); }, 'reading ' + JSON.stringify(body) + ' threw');
    assert.equal(read.ok, false);
    assert.ok(read.message && read.message.length > 30, 'no understandable sentence for ' + JSON.stringify(body));
    assert.doesNotMatch(read.message, /undefined|TypeError|Cannot read/, 'the runtime spoke to the person');
  }
  // And the same in Arabic, because the sentence is the page's, in the reader's language.
  const ar = readCaseResponse({}, 'ar');
  assert.match(ar.message, /الرد/);
});

test('every response is parsed defensively before anything reads it', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  // One rule, no exceptions: a body that is not JSON becomes an empty value here, so no path can
  // turn a failed response into a thrown TypeError that reaches the person.
  const lines = app.split('\n').filter((line) => /response\.json\(\)/.test(line));
  assert.ok(lines.length >= 5, 'the page parses responses');
  for (const line of lines) {
    assert.match(line, /\.catch\(/, 'a response.json() with no guard: ' + line.trim().slice(0, 80));
  }
});

/* The reference has to be findable by somebody who does not have the person's browser.
   So the server makes one, writes it, and hands the same string back; the page shows that one. */
test('the server writes the reference it hands back, and never the exception', async () => {
  const { guard } = await import('../functions/api/homz/_lib.mjs');
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.map(String).join(' '));
  try {
    const response = guard(new TypeError("Cannot read properties of undefined (reading 'id')"));
    assert.equal(response.status, 500);
    const body = await response.json();
    assert.match(body.reference, /^HD-[A-Z0-9]+-SRV-\d+$/);
    assert.equal(body.message, 'The case service could not finish this request.');
    assert.equal(JSON.stringify(body).includes('Cannot read properties'), false, 'the exception reached the answer');
    assert.equal(logged.length, 1);
    assert.ok(logged[0].includes(body.reference), 'the server log does not carry the reference it handed back');
  } finally {
    console.error = original;
  }
});

test('the page shows the server\'s reference rather than inventing one', () => {
  const log = logged();
  const line = failureLineFor('HD-K3X9A-SRV-4', 'en');
  assert.match(line, /HD-K3X9A-SRV-4$/);
  assert.doesNotMatch(line, /undefined/);
  const ar = failureLineFor('HD-K3X9A-SRV-4', 'ar');
  assert.match(ar, /HD-K3X9A-SRV-4$/);
  // A reference that does not look like one is not pasted into the sentence.
  const bad = failureLineFor('<script>', 'en');
  assert.doesNotMatch(bad, /script/);
  assert.match(bad, /HD-/);
});
