// The one-field intake at /homzdoctor/ is the page a person lands on, and neither card could
// appear there: the wiring lived inside app.js, and app.js is not the script that page loads. The
// page had one textarea (hd-one) and the cards looked for hd-story.
//
// So the markup and the matching moved to homzdoctor/topic-cards.mjs, both pages call it, and this
// holds both halves: the module behaves, and the intake page actually reaches it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { labelsHtml, screenForEmergency, topicsHtml, unavailableHtml } from '../atlas-homz/homzdoctor/topic-cards.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const INTAKE = read('atlas-pages/homzdoctor.js');
const APP = read('atlas-homz/homzdoctor/app.js');

const arabicPayload = {
  entries: [
    { id: '003093', ar: 'دوخة', al: [], en: 'dizziness', d: 'عرض مرضي', u: 'https://medlineplus.gov/dizziness.html', t: 'dizziness' },
    { id: '001353', ar: 'خراج', al: ['دمل'], en: 'abscess', d: 'تجمع صديد', u: 'https://medlineplus.gov/abscess.html', t: 'abscess' },
  ],
  curated: { 'سخونيه': 'حمي' },
  strong: ['دوخه', 'خراج'],
  strong_score: 4,
  count: 2,
  licence: 'CC0 1.0',
  source: 'Wikidata P604',
};

const jsonFetch = (payload) => async () => ({ ok: true, json: async () => payload });

test('the intake page reaches the cards instead of looking for a field it does not have', () => {
  assert.match(INTAKE, /getElementById\('hd-one'\)/, 'the intake page no longer reads its own field');
  assert.match(INTAKE, /import\('\/homzdoctor\/topic-cards\.mjs'\)/, 'the intake page does not load the cards module');
  assert.match(INTAKE, /setTimeout\(drawCards, 450\)/, 'the debounce is missing or changed');
  // The guard may carry a second condition - the served page compares the field's text too, so a
  // read that lands after the field changed cannot paint - and this asserts the sequence half of
  // it rather than the exact line, which the added condition changed.
  assert.match(INTAKE, /if \(seq !== cardsSeq\b[^\n]*\) return;/, 'the sequence guard is missing');
  assert.match(INTAKE, /insertBefore\(topicsBox, anchor\.nextSibling\)/, 'the card is not anchored under the field');
  assert.doesNotMatch(INTAKE, /hd-story/, 'the intake page still looks for the case page field');
});

test('the case page uses the same module rather than its own copy of the markup', () => {
  assert.match(APP, /from '\.\/topic-cards\.mjs'/, 'app.js does not use the shared cards module');
  assert.doesNotMatch(APP, /hd-read-head/, 'app.js still builds the card markup itself');
});

test('the Arabic card comes back in Arabic, from the Arabic payload', async () => {
  // A path per test: the loader caches a successful load for the life of the page, which is
  // right in a browser and would hide a broken fetch in a test.
  const { html } = await topicsHtml('عندي دوخة من امبارح', { lang: 'ar', path: '/t/ok.json', fetchImpl: jsonFetch(arabicPayload) });
  assert.match(html, /دوخة/);
  assert.match(html, /اقرأ أكثر في MedlinePlus/);
  assert.match(html, /Wikidata \(CC0\)/);
});

test('a sentence that matches nothing gets no card and no apology', async () => {
  const { html } = await topicsHtml('عايز أحجز', { lang: 'ar', path: '/t/none.json', fetchImpl: jsonFetch(arabicPayload) });
  assert.equal(html, '');
});

test('an emergency strips the card to the label and the link', async () => {
  const { html } = await topicsHtml('عندي خراج', { lang: 'ar', emergency: true, path: '/t/emerg.json', fetchImpl: jsonFetch(arabicPayload) });
  assert.match(html, /خراج/);
  assert.doesNotMatch(html, /Wikidata \(CC0\)/, 'the footer survived an emergency');
});

test('a missing file says so instead of pretending', async () => {
  const { html, unavailable } = await topicsHtml('عندي دوخة', { lang: 'ar', path: '/t/missing.json', fetchImpl: async () => ({ ok: false, status: 404 }) });
  assert.equal(unavailable, true);
  assert.match(html, /ملفات المراجع/);
  assert.match(unavailableHtml('en'), /reference files are not on this deployment/);
});

test('the medicine card never carries the dosage directions', async () => {
  const payload = {
    source: 'openFDA drug labels', licence: 'public domain', retrieved: '2026-12-21',
    labels: [{ b: 'Ibuprofen', g: 'IBUPROFEN', m: 'Aurobindo', p: 'HUMAN PRESCRIPTION DRUG', i: 'pain relief', w: 'stomach bleeding', d: 'take 1 tablet every 6 hours' }],
  };
  const { html } = await labelsHtml('Ibuprofen 400 mg', { lang: 'en', fetchImpl: jsonFetch(payload) });
  assert.match(html, /Ibuprofen/);
  assert.match(html, /Warnings/);
  assert.doesNotMatch(html, /every 6 hours/, 'the dosage directions reached the page');
});

test('the emergency check is the fixed table, not the card', () => {
  assert.equal(screenForEmergency('ورم في وشي ومش قادر ابلع'), true);
  assert.equal(screenForEmergency('عندي دوخة من امبارح'), false);
});
