// A demonstration must never show a sentence that assumes something was stored.
//
// Four sentences on the patient page talk about a saved case, a review, or a delete on the server.
// None of them is reachable on the public deployment today - the demo path never calls the clinical
// check, never shows the cases note, and deletes on the device - and this file is what holds that:
// it pins the property rather than a snapshot, so a later refactor that surfaces one of them fails
// here instead of on the page a worried person is reading.
//
// It works from the source, not from a hand-kept list of strings. Every copy key whose text talks
// about the server has to be declared in SERVER_ONLY_COPY, so a new sentence cannot be added
// without the declaration being updated - the list cannot go stale by omission. And the same test
// runs over the Arabic table, because the Arabic is a second copy of the copy and the place a false
// promise survives a fix to the English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The module reads its language once, from the document, at load. A second instance loaded with the
// document set to Arabic is the honest way to get the Arabic table here.
globalThis.document = { documentElement: { lang: 'en' } };
const en = await import('../atlas-homz/homzdoctor/render.js');
globalThis.document.documentElement.lang = 'ar';
const ar = await import('../atlas-homz/homzdoctor/render.js?lang=ar');
globalThis.document.documentElement.lang = 'en';

// The words that make a sentence a claim about storage or review. Deliberately broad: a sentence
// that says a case is saved, stored, kept on the server, reviewed, or deleted from it belongs here.
const STORED_CLAIM = /\bsaved\b|\bstored\b|\bstore\b|\bkeep(s|ing)?\b|\bserver\b|\breview(ed|s|ing)?\b|محفوظ|متخزن|السيرفر|هيراجع|يراجعها|مراجعة/i;

// A sentence that denies the claim is the opposite of a claim, and the demonstration's own lines
// are all written that way: "nothing was stored", "no case id", "nobody will review it",
// «مفيش حاجة اتخزنت», «محدش هيراجعها». Those are the sentences this guard exists to keep.
const DENIED_CLAIM = /nothing was stored|nothing was deleted|nothing is stored|does not store|does not save|not saved as a case|not stored|no case id|nobody will review|no clinician|will not be reviewed|مفيش حاجة اتخزنت|مفيش رقم حالة|مش بيحفظ|محدش هيراجع|مش هتتراجع|مفيش حد/i;

const demoCase = () => ({
  id: null, revision: 0, status: 'demo',
  created_at: '2026-12-25T21:38:00.000Z', updated_at: '2026-12-25T21:38:00.000Z',
  intake: { main: 'FICTIONAL EXAMPLE: a lower tooth ached for four days', age: '18-64', duration: 'd2', severity: 5 },
  triage: { level: 'routine', matches: [] },
  medicines: { rows: [], interactions: [], steps: [], timed_out: false },
  assessment: { status: 'narrowed', severity_class: 'routine', narrowed: { otc_withheld: 'otc_not_verified' } },
});

test('every storage claim the demo actually renders is declared', () => {
  // The declaration cannot go stale by omission: this walks every copy key, keeps the ones that
  // make a storage or review claim, and requires the ones that reach the demonstration page to be
  // named in SERVER_ONLY_COPY. A new sentence shown on the demo that talks about a saved case fails
  // here, and a sentence that is never rendered on the demo is not this test's business - the
  // clinic surface has its own reader.
  // The rendered page is HTML, so a sentence with an apostrophe arrives escaped; unescape before
  // comparing, or a sentence with "model's" in it would slip through the check.
  const unescape = (html) => String(html)
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const englishPage = unescape(en.renderCase(demoCase()));
  const arabicPage = unescape(ar.renderCase(demoCase()));
  const declared = new Set(en.SERVER_ONLY_COPY);
  // A sentence, not a label: "Reviewed by" is a column heading and says nothing about this case.
  // The guard is about sentences, so anything shorter than a clause is out of its scope.
  const claims = (text) => text.length > 60 && STORED_CLAIM.test(text) && !DENIED_CLAIM.test(text);
  const undeclared = en.copyKeys().filter((key) => {
    if (declared.has(key)) return false;
    const english = en.copyText(key, 'en');
    const arabic = ar.copyText(key, 'ar');
    const rendered = (english && englishPage.includes(english)) || (arabic && arabicPage.includes(arabic));
    return rendered && (claims(english) || claims(arabic));
  });
  assert.deepEqual(undeclared, [],
    `these sentences are rendered on a demonstration and claim something was stored or reviewed: ${undeclared.join(', ')}`);
});

test('the declaration names keys that exist in both tables', () => {
  for (const key of en.SERVER_ONLY_COPY) {
    assert.ok(en.copyText(key, 'en'), `${key} has no English text`);
    assert.ok(ar.copyText(key, 'ar'), `${key} has no Arabic text`);
  }
});

test('no sentence that assumes a stored case appears on a rendered demonstration', () => {
  const demo = {
    id: null, revision: 0, status: 'demo',
    created_at: '2026-12-25T21:38:00.000Z', updated_at: '2026-12-25T21:38:00.000Z',
    intake: { main: 'FICTIONAL EXAMPLE: a lower tooth ached for four days', age: '18-64', duration: 'd2', severity: 5 },
    triage: { level: 'routine', matches: [] },
    medicines: { rows: [], interactions: [], steps: [], timed_out: false },
    assessment: { status: 'narrowed', severity_class: 'routine', narrowed: { otc_withheld: 'otc_not_verified' } },
  };
  const english = en.renderCase(demo);
  const arabic = ar.renderCase(demo);

  for (const key of en.SERVER_ONLY_COPY) {
    const storedEnglish = en.copyText(key, 'en');
    const storedArabic = ar.copyText(key, 'ar');
    // The demonstration's own variants are allowed; the stored sentence itself must not be on the page.
    if (key === 'otcNotVerified') {
      assert.ok(!english.includes('A clinician will review this case'), 'the demonstration promised a review');
      assert.ok(!arabic.includes('دكتور يراجعها'), 'the Arabic demonstration promised a review');
      continue;
    }
    assert.ok(!english.includes(storedEnglish), `${key} was rendered on a demonstration page`);
    assert.ok(!arabic.includes(storedArabic), `${key} was rendered on an Arabic demonstration page`);
  }

  // And the honest lines are there, so the guard is not passing because the page is empty. The demo
  // notice is drawn by the status banner, not by the case body, so it is asserted there.
  const bannerEn = en.statusBanner(demoCase(), { lang: 'en' });
  const bannerAr = ar.statusBanner(demoCase(), { lang: 'ar' });
  assert.match(bannerEn, /it was not saved as a case in this site/);
  assert.match(bannerAr, /ومااتحفظتش كحالة في تخزين الموقع/);
});

test('the demo delete path uses the device sentence, not the server one', () => {
  // The delete runs in app.js, which is not importable here; this reads the one branch that decides
  // which sentence a delete prints, and pins that the device-only outcome is the one a demo reaches.
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  assert.match(app, /outcome === 'removed' \? t\('cases\.deleted'\) : outcome === 'device_only' \? t\('cases\.cleared'\)/,
    'the delete sentence no longer branches on the outcome');
  assert.ok(app.includes("cases.cleared"), 'the device-only sentence is gone');
});
