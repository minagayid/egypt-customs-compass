// The sentence that says nothing was kept must be readable by the person it was written for.
//
// Found on the Arabic app on d2875597, five runs out of five: the demonstration notice arrived in
// English - "Demonstration: this case was prepared and shown, and it was not saved as a case in this site's storage. No case id
// exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is
// nothing to delete." An Arabic reader was not told the one thing that matters about a
// demonstration.
//
// The server does translate it, and the page has its own Arabic line for the same fact. The fix is
// at the point of display, so an untranslated notice of any wording is caught rather than this one
// string being translated a second time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { noticeFor } from '../atlas-homz/homzdoctor/notice-lang.mjs';

const EN = 'Demonstration: this case was prepared and shown, and it was not saved as a case in this site\'s storage. No case id exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is nothing to delete.';
const AR = 'ده عرض تجريبي: الحالة اتجهزت واتعرضت، ومااتحفظتش كحالة في تخزين الموقع.';
const translate = (key) => (key === 'statusNote.demo'
  ? 'الحالة دي اتجهزت واتعرضت في عرض تجريبي، ومااتحفظتش كحالة في تخزين الموقع. مفيش رقم حالة، فمش ممكن تتفتح تاني ولا دكتور يراجعها ولا تتشال من هنا.'
  : 'ده عرض تجريبي: الحالة اتجهزت واتعرضت، ومااتحفظتش كحالة في تخزين الموقع.');

test('an English notice on the Arabic page is replaced by the Arabic sentence', () => {
  const shown = noticeFor(EN, 'ar', translate);
  assert.ok(/[\u0600-\u06FF]/.test(shown), 'the notice shown to an Arabic reader has no Arabic in it: ' + shown);
  assert.match(shown, /ومااتحفظتش كحالة في تخزين الموقع/);
  // It still says the things that matter: nothing stored, no case id, cannot be reviewed or deleted.
  assert.match(shown, /مفيش رقم حالة/);
  assert.match(shown, /يراجعها/);
});

test('an Arabic notice is left exactly as the server wrote it', () => {
  assert.equal(noticeFor(AR, 'ar', translate), AR);
});

test('the English page keeps the English notice', () => {
  assert.equal(noticeFor(EN, 'en', translate), EN);
  assert.equal(noticeFor('', 'en', translate), translate('demoNotice'));
  assert.equal(noticeFor(null, 'en', translate), translate('demoNotice'));
});

test('the page uses it where the notice is shown', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  assert.match(app, /noticeFor\(read\.notice, lang, t\)/, 'the notice is printed as it arrived');
  // And the page-side module is published beside app.js, which the import guard also checks.
  const shim = readFileSync(new URL('../atlas-homz/homzdoctor/notice-lang.mjs', import.meta.url), 'utf8');
  assert.match(shim, /export function noticeFor/);
});
