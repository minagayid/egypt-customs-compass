// A case the fixed warning check could not read must not be described as screened.
//
// On 25 December a French sentence describing chest pain reaching the left arm produced a card
// that correctly said "Not screened: this check reads English and Arabic only", and then, four
// lines below it, a handover sheet that said "Screening - No warning pattern matched" and a
// provenance row that said "Warning patterns checked · routine · 0 patterns". The sheet is the
// thing a clinician prints and reads. It asserted a check that had not happened.
//
// The state was added to the triage card and to nothing else. These tests hold every place that
// states a level: the triage card, the handover sheet, and the provenance row. They fail on the
// build served before this change, and they also pin the screened case, so the fix cannot quietly
// turn every sheet into "not screened".
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const { renderCase, handoverCard } = await import('../atlas-homz/homzdoctor/render.js');

// The same shape the landing page builds for a demonstration: a triage that ran and matched
// nothing, because the words were in a language the list does not read.
const record = () => ({
  id: null,
  status: 'demo',
  created_at: '2026-12-25T13:22:00.000Z',
  intake: { story: 'Douleur thoracique en montant les escaliers depuis trois jours', age: '18-64', duration: 'd2', severity: 6 },
  triage: { level: 'routine', screened_at: '2026-12-25T13:22:00.000Z', matches: [] },
  provenance: [
    { step: 'intake', source: 'the sentence you wrote', at: '2026-12-25T13:22:00.000Z', ok: true, detail: 'validated on the server' },
    { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: '2026-12-25T13:22:00.000Z', ok: true, detail: 'routine · 0 patterns' },
    { step: 'storage', source: 'this deployment', at: '2026-12-25T13:22:00.000Z', ok: false, detail: 'demonstration: nothing was written' },
  ],
});

const NOT_SCREENED = 'Not screened: language not verified for this limited English/Arabic pattern check';
const NO_PATTERN = 'No warning pattern matched';
const NOT_CHECKED = 'Not checked: the language or meaning could not be verified';

test('the handover sheet does not state a screening level for a case the check could not read', () => {
  const html = handoverCard(record(), { screened: false });
  assert.ok(html.includes(NOT_SCREENED), 'the sheet must say the check did not read these words');
  assert.ok(!html.includes(NO_PATTERN), 'the sheet claims a pattern was compared and none matched');
});

test('the handover sheet does not promise a routine case is clear', () => {
  // This sheet is the person's own, and they hand it over. A routine screening printed on it as
  // "No warning pattern matched" is the clearance the patient page no longer gives, so the sheet
  // says the same thing the card above it says. The clinic page keeps the level; that is asserted
  // in homz-patient-never-reassures.
  const html = handoverCard(record(), { screened: true });
  assert.ok(!html.includes(NO_PATTERN), 'a screened routine case is not printed as a clearance');
  assert.ok(html.includes('Not checked'), 'it reads as unchecked, as the card above it does');
});

test('the provenance row says the check did not run, not that it found nothing', () => {
  const html = renderCase(record(), { patient: true, screened: false });
  assert.ok(html.includes('Warning patterns not checked'), 'the row still claims the patterns were checked');
  assert.ok(html.includes('data-not-screened="1"'), 'the row carries no marker for the reader or a test');
  assert.ok(!html.includes('routine · 0 patterns'), 'the row still reports a routine result with zero patterns');
});

test('the provenance row keeps its result on the clinic page, and not on the patient page', () => {
  /* The clinic page keeps the row's result: a clinician reads it as a result. The patient page does
     not, because a table row reading "routine · 0 patterns" is the same clearance as the card, in a
     table of facts. It says what ran and that it is not a medical assessment. */
  const clinic = renderCase(record(), { clinician: true, screened: true });
  assert.ok(clinic.includes('Warning patterns checked'));
  assert.ok(clinic.includes('routine · 0 patterns'));
  const patient = renderCase(record(), { patient: true, screened: true });
  assert.ok(!patient.includes('routine · 0 patterns'), 'the patient page does not print the routine result');
  assert.ok(patient.includes('not a medical assessment'), 'it says what ran, and what that is not');
});

test('the triage card and the sheet cannot disagree about whether it was checked', () => {
  const html = renderCase(record(), { patient: true, screened: false });
  assert.ok(html.includes(NOT_SCREENED), 'the card lost the not-screened state');
  assert.ok(!html.includes(NO_PATTERN), 'something on the page still says no pattern matched');
  assert.ok(html.includes(NOT_CHECKED), 'the patterns row lost its not-checked wording');
  assert.ok(html.includes('data-not-screened="1"'), 'the unread state marker was lost');
  assert.ok(!html.includes('routine · 0 patterns'), 'the unread case repeats a routine result');
  assert.match(html, /not reassurance or a clinical assessment: qualified human review is required/i);
});
