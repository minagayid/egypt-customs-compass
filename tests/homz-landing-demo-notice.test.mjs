// #235: on the Arabic landing page the sentence that says nothing was kept came back in
// English - "Demonstration: this case was prepared and shown, and it was not saved as a case in this site's storage. No case
// id exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is
// nothing to delete." A visitor who reads Arabic was not told the one thing that matters about a
// demonstration.
//
// The cause was that the page printed whatever the server sent as its notice. The sentence now
// belongs to the page, in both languages, and this holds it there: the Arabic must carry every
// clause the English does, not a shorter version of it, because a softened translation of "there
// is nothing to delete" is a defect even when every word is correct Arabic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');

const notice = (() => {
  const start = SRC.indexOf('const DEMO_NOTICE = {');
  assert.ok(start > 0, 'the landing page has no DEMO_NOTICE of its own any more');
  const end = SRC.indexOf('};', start);
  const body = SRC.slice(SRC.indexOf('{', start), end + 1);
  return new Function('return ' + body)();
})();

test('the landing page carries the notice itself, in both languages', () => {
  assert.equal(typeof notice.en, 'string');
  assert.equal(typeof notice.ar, 'string');
  assert.match(notice.en, /nothing was stored/);
  assert.ok(/[\u0600-\u06FF]/.test(notice.ar), 'the Arabic notice has no Arabic in it');
});

test('the Arabic notice says every clause the English one does', () => {
  // Nothing stored, no case id, cannot be opened again, cannot be reviewed, cannot be deleted.
  assert.match(notice.ar, /مفيش حاجة اتخزنت/, 'nothing was stored');
  assert.match(notice.ar, /مفيش رقم حالة/, 'no case id');
  assert.match(notice.ar, /تتفتح تاني/, 'cannot be opened again');
  assert.match(notice.ar, /يراجعها/, 'cannot be reviewed by a clinician');
  assert.match(notice.ar, /تتشال/, 'cannot be deleted');
  assert.match(notice.ar, /مفيش حاجة أصلًا تتشال/, 'because there is nothing to delete');
});

test('the demo notice is the page\'s, not the server\'s', () => {
  // The line that shows a demonstration case's notice must not print the server text first.
  assert.match(SRC, /const stored = Boolean\(data\.id && data\.token\);/,
    'the page no longer tells a stored case from a demonstration one');
  assert.match(SRC, /DEMO_NOTICE\[ar \? 'ar' : 'en'\]/,
    'the demonstration notice is not chosen by the page\'s language');
  assert.doesNotMatch(SRC, /say\(data\.notice \|\| \(ar/,
    'the demonstration notice is still whatever the server sent');
});
