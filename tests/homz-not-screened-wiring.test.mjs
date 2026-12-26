// The flag was correct and inert. cdc1919 taught the renderer to say a case had not been
// screened, and nothing handed it the server's answer: app.js and clinic.js called renderCase
// with no `screened` option, so every stored case was drawn as screened, and the landing page
// decided it in the browser with a guess that answers "screened" for any text when the page is
// Arabic - so a French story on the Arabic page printed "no warning pattern matched" over it.
//
// So this holds the wiring as well as the words: the one rule every call site uses, the reason
// each row prints, the older sentence kept for a record that carries no languages, and the fact
// that all three call sites pass the flag at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' } };
const en = await import('../atlas-homz/homzdoctor/render.js');
globalThis.document = { documentElement: { lang: 'ar' } };
const ar = await import('../atlas-homz/homzdoctor/render.js?lang=ar');

const src = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const UNSCREENED = {
  screened: false,
  reason: 'language',
  languages: ['fr'],
  level: null,
  matches: [],
  screened_at: null,
};

const record = (extra = {}) => ({
  id: '11111111-2222-3333-4444-555555555555',
  status: 'waiting',
  created_at: '2026-12-20T17:00:00.000Z',
  intake: { story: "j'ai mal a la poitrine depuis deux jours", age: '18-64', duration: 'd2', severity: 6 },
  triage: UNSCREENED,
  provenance: [
    { step: 'form', source: 'this form', at: '2026-12-20T17:00:00.000Z', ok: true, detail: 'received' },
    { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: '2026-12-20T17:00:00.000Z', ok: false, detail: 'not screened: the words are not in a language the list reads (fr)' },
  ],
  ...extra,
});

test('a case is screened unless the server said it was not', () => {
  assert.equal(en.screenedFromTriage(UNSCREENED), false, 'the server said it could not read the words');
  assert.equal(en.screenedFromTriage({ screened: true, level: 'routine' }), true);
  assert.equal(en.screenedFromTriage({ level: 'routine' }), true, 'a record stored before the field existed is not retroactively unscreened');
  assert.equal(en.screenedFromTriage(undefined), true);
});

test('the English page names the language the server could not read', () => {
  const html = en.renderCase(record(), { patient: true, screened: en.screenedFromTriage(UNSCREENED) });
  assert.match(html, /data-screened="no"/);
  // The state the patient sees is "not checked"; the specific reason is on the patterns row below,
  // which is asserted next. The old flag text stays on the clinic page.
  assert.match(html, /data-patient-state="not-checked"/);
  assert.match(html, /Not checked/);
  assert.match(html, /data-not-screened="1"/);
  assert.match(html, /Not checked: the words are in French, and this check reads English and Arabic only/,
    'the patterns row prints the server reason, not the generic line');
  assert.match(html, /not screened: the words are in French, and this check reads English and Arabic only/,
    'the activity row prints the server reason too');
  assert.match(html, /data-handover="1"[\s\S]*Not screened: the words are in French, and this check reads English and Arabic only/,
    'the sheet a clinician reads names the language too');
  assert.doesNotMatch(html, /No warning pattern matched/, 'a page that could not read the words may not say no pattern matched');
  assert.doesNotMatch(html, /No warning pattern was found in the words typed/);
  assert.doesNotMatch(html, /these words are not in a language this check reads/,
    'the generic sentence is what this change replaces when the server gives a reason');
});

test('the Arabic page says the same thing in Arabic', () => {
  const html = ar.renderCase(record(), { patient: true, screened: false });
  assert.match(html, /data-patient-state="not-checked"/, 'the Arabic page carries the not-checked state');
  assert.match(html, /ما اتفحصش/, 'and says it in Arabic');
  assert.match(html, /ما اتفحصش: الكلام بالفرنساوي، والفحص ده بيقرا إنجليزي وعربي بس/);
  assert.doesNotMatch(html, /not screened: the words are in French/,
    'the Arabic page does not print the English sentence beside its Arabic rows');
  assert.doesNotMatch(html, /No warning pattern matched/);
  assert.doesNotMatch(html, /مفيش نمط إنذار اتطابق/);
});

test('a record with no languages keeps the older sentence instead of inventing a reason', () => {
  const bare = record({ triage: { screened: false, reason: 'language', level: null, matches: [], screened_at: null } });
  const html = en.renderCase(bare, { patient: true, screened: false });
  assert.match(html, /Not checked: these words are not in a language this check reads/);
  assert.doesNotMatch(html, /the words are in /, 'no language was recorded, so none may be named');
  assert.match(html, /data-handover="1"[\s\S]*Not screened: this check reads English and Arabic only/,
    'with no languages recorded the sheet keeps the sentence it had');
});

test('a case the list did read still prints the old strings', () => {
  const emergency = en.renderCase(record({
    intake: { story: 'chest pain and shortness of breath since this morning', age: '18-64', duration: 'd1', severity: 7 },
    triage: { screened: true, level: 'emergency', matches: ['chest pain'], screened_at: '2026-12-20T17:00:00.000Z' },
    provenance: [{ step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: '2026-12-20T17:00:00.000Z', ok: true, detail: '1 pattern matched' }],
  }), { patient: true, screened: true });
  assert.match(emergency, /This was flagged as an emergency/);
  // The banner is the first line of the emergency card, and it tells the person what to
  // do with the page. The line under it already carries the instructions (call 123, go
  // to the nearest emergency department, do not wait).
  const bannerRec = record({
    triage: { screened: true, level: 'emergency', matches: ['chest pain'], screened_at: '2026-12-20T17:00:00.000Z' },
  });
  const banner = en.triageBanner(bannerRec);
  assert.match(banner, /Treat this as an emergency/);
  assert.doesNotMatch(banner, /This was flagged as an emergency/, 'the header still labels the state instead of instructing');
  const bannerAr = ar.triageBanner(bannerRec);
  assert.match(bannerAr, /اتعامل مع الحالة دي كطارئ/);
  assert.doesNotMatch(bannerAr, /اتحط عليه علامة طارئ/, 'the Arabic header still labels the state');
  // The chip on the list row is a tag, not the line someone reads instead of the
  // instructions, so it keeps the label.
  assert.match(emergency, /This was flagged as an emergency/);
  assert.doesNotMatch(emergency, /data-screened="no"/);
  assert.doesNotMatch(emergency, /data-not-screened="1"/);

  const routine = en.renderCase(record({
    intake: { story: 'sore knee for two days', age: '18-64', duration: 'd2', severity: 3 },
    triage: { screened: true, level: 'routine', matches: [], screened_at: '2026-12-20T17:00:00.000Z' },
    provenance: [{ step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: '2026-12-20T17:00:00.000Z', ok: true, detail: 'no pattern matched' }],
  }), { patient: true, screened: true });
  assert.doesNotMatch(routine, /No warning pattern matched/, 'a case that matched nothing is not printed as clear');
  assert.match(routine, /Not checked/, 'it is printed as unchecked, which is what the list can say');
});

test('a stored case draws the not-screened state once the flag arrives', () => {
  /* showCase (app.js) and drawDetail (clinic.js) build this options object and hand it
     screenedFromTriage(record.triage). The DOM wiring needs a browser, so what is held here is
     the render a stored case gets when the flag arrives - the half that was broken - with the
     record exactly as the case API returns it. What is not held, and cannot be, is the served
     read of the clinician page: that needs a signed-in account and a stored case. */
  const stored = record();
  const html = en.renderCase(stored, {
    imageUrl: () => '/api/homz/image',
    aiConfigured: false,
    patient: true,
    canAssess: true,
    screened: en.screenedFromTriage(stored.triage),
  });
  assert.match(html, /data-screened="no"/);
  assert.match(html, /Not checked: the words are in French, and this check reads English and Arabic only/);
  assert.match(html, /data-not-screened="1"/);
  assert.match(html, /data-handover="1"[\s\S]*Not screened: the words are in French/);
  assert.doesNotMatch(html, /No warning pattern matched/);
});

test('every call site hands the renderer the server\'s answer', () => {
  const app = src('atlas-homz/homzdoctor/app.js');
  assert.match(app, /screened: screenedFromTriage\(record\.triage\)/,
    'the case page draws every stored case as screened without this');

  const clinic = src('atlas-homz/homzdoctor/clinic.js');
  assert.match(clinic, /screened: screenedFromTriage\(record\.triage\)/,
    'the clinic view draws every stored case as screened without this');

  const landing = src('atlas-pages/homzdoctor.js');
  assert.match(landing, /screenedFromTriage\(data\.case\.triage\)/,
    'the landing page uses the server\'s answer when the response carries one');
  assert.match(landing, /answered \? screenedFromTriage\(data\.case\.triage\) : screened\(lang, story\)/,
    'the browser guess may only stand in when the response carries no answer');
});

test('the activity detail a clinician reads says "words", not "sentence"', () => {
  for (const path of ['functions/api/homz/cases.js', 'functions/api/homz/demo-case.mjs']) {
    const text = src(path);
    assert.match(text, /the words are not in a language the list reads/, path + ' records the reason in the wrong words');
    assert.doesNotMatch(text, /the sentence is not in a language the list reads/, path + ' still says sentence');
  }
});
