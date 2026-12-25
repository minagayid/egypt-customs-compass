// QA walked the clinician page on the served staging deployment and found a dead end: sign in,
// and the queue answers 403 because the release layer is shut, so the page printed one error line
// under a heading with nothing under it. A refusal is not a failure of the request - the request
// was fine and the release surface is not open - and a person who just signed in is owed the
// reason and a way on.
//
// What this holds: the answer is read as what it means, a closed release is told apart from a real
// error, and the page says it in both languages without claiming a case can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' } };
const { queueRefusal, closedCopy } = await import('../atlas-homz/homzdoctor/render.js');
const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');

const REFUSED = { ok: false, status: 403, data: { error: 'clinical_release_disabled', message: 'Clinical case records are unavailable.' } };

test('a closed release is read as closed, not as an error', () => {
  assert.equal(queueRefusal(REFUSED), 'closed');
  // Any other 403 is still an error: a bad origin or a demo write refusal must not be dressed up
  // as "the review surface is closed".
  assert.equal(queueRefusal({ ok: false, status: 403, data: { error: 'bad_origin' } }), 'error');
  assert.equal(queueRefusal({ ok: false, status: 403, data: null }), 'error');
});

test('the other answers keep their meaning', () => {
  assert.equal(queueRefusal({ ok: false, status: 401, data: {} }), 'signed-out');
  assert.equal(queueRefusal({ ok: true, status: 200, data: { cases: [] } }), 'ok');
  assert.equal(queueRefusal({ ok: false, status: 500, data: {} }), 'error');
  assert.equal(queueRefusal(null), 'error');
});

test('the line is written in both languages, and each one is its own text', () => {
  const en = closedCopy('en');
  const ar = closedCopy('ar');
  assert.ok(en.length > 120, 'the English line is too short to say why');
  assert.ok(ar.length > 120, 'the Arabic line is too short to say why');
  assert.notEqual(en, ar);
  assert.match(ar, /[\u0600-\u06FF]{8,}/, 'the Arabic line has no Arabic in it');
  assert.doesNotMatch(en, /[\u0600-\u06FF]/, 'the English line carries Arabic');
  // A default argument keeps a caller that forgets the language on English rather than blank.
  assert.equal(closedCopy(), en);
});

test('the line does not promise a decision the deployment cannot record', () => {
  for (const text of [closedCopy('en'), closedCopy('ar')]) {
    assert.doesNotMatch(text, /approve|approval|موافقة|وافق/i, 'the line offers an approval that is refused');
    assert.doesNotMatch(text, /no cases waiting|مفيش حالات/i, 'the line reads as an empty queue, not a closed one');
  }
});

test('the page asks the classifier, and the closed branch runs before the generic error', () => {
  const load = JS.slice(JS.indexOf('async function loadQueue'), JS.indexOf('function showReleaseClosed'));
  assert.match(load, /queueRefusal\(result\)/);
  const closedAt = load.indexOf("refusal === 'closed'");
  const errorAt = load.indexOf("refusal === 'error'");
  assert.ok(closedAt > -1 && errorAt > -1, 'the queue does not branch on the refusal');
  assert.ok(closedAt < errorAt, 'a closed release falls through to the error line');
  assert.ok(load.indexOf("refusal === 'signed-out'") < closedAt, 'the closed branch is not after the sign-in branch');
});

test('a closed queue draws no counts and says the line, in the place that person reads first', () => {
  const fn = JS.slice(JS.indexOf('function showReleaseClosed'), JS.indexOf('function drawQueue'));
  assert.doesNotMatch(fn, /drawQueue\(/, 'the closed view draws the queue');
  assert.match(fn, /\$\('hd-counts'\)\.replaceChildren\(\)/, 'zero counts are drawn for a queue that cannot be read');
  assert.match(fn, /loading\('hd-queue', closedCopy\(lang\)\)/);
  // Signed out: the line replaces the purpose paragraph, above the form, and the form stays.
  const signedOut = fn.slice(fn.indexOf('if (!name)'), fn.indexOf('// A reviewer this page signed in'));
  assert.match(signedOut, /\$\('hd-clinic-purpose'\)/, 'the signed-out visitor is not told why above the form');
  assert.match(signedOut, /purpose\.textContent = closedCopy\(lang\)/);
  assert.match(signedOut, /panel\('hd-signin-view'\)/, 'the sign-in card is not shown to a signed-out visitor');
  // Signed in: the queue says it, and the header names the reviewer this page signed in.
  assert.match(fn, /signedIn\(name\)/, 'the closed view does not name the reviewer it signed in');
  assert.doesNotMatch(fn, /signedIn\(name, true\)/, 'the closed view claims a session it never saw');
});

test('the sign-in carries the name it learned into the queue load', () => {
  const submit = JS.slice(JS.indexOf("$('hd-signin-form').addEventListener"), JS.indexOf("$('hd-setup-form').addEventListener"));
  assert.match(submit, /loadQueue\(\(result\.data && result\.data\.name\) \|\| null\)/);
});

test('the closed surface is not described as a pilot, in either language', () => {
  /* Mina's rule, 25 December: the projects are in production, so a page that calls itself a
     pilot or a trial is a defect rather than a label. What stays is a page that genuinely holds
     nothing saying exactly that. This surface holds nothing, and says so without the frame. */
  for (const lang of ['en', 'ar']) {
    const copy = closedCopy(lang);
    assert.doesNotMatch(copy, /pilot|trial|تجريب|بايلوت/i, `${lang}: still framed as a pilot`);
    assert.match(copy, /open the case page|افتح صفحة الحالة/, `${lang}: no way on for the person`);
  }
  assert.match(closedCopy('en'), /The review surface is closed here\./);
  assert.match(closedCopy('ar'), /سطح المراجعة مقفول هنا/);
});
