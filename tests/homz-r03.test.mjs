// R-03: one urgency, one governed claim, and a dose that cannot be printed
// without knowing what the person takes and what they react to.
//
// Three things are pinned here:
//   1. the page shows one urgency level, and it is the more cautious of the two
//      sources, never the louder-sounding one;
//   2. the copy and the interface say the same thing about what this is;
//   3. a medicine name or dose never reaches the page without allergies, current
//      medicines and a clinician who opened the case — on the server and in the
//      renderer, independently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// render.js reads document.documentElement.lang at import time.
globalThis.document = { documentElement: { lang: 'en' } };

const { effectiveLevel, triageBanner, doseAllowed, renderCase, t } = await import('../atlas-homz/homzdoctor/render.js');
const { drugDetailsAllowed, withholdPrescription } = await import('../functions/api/homz/assess.js');
const { validateIntake, STORY_MAX } = await import('../functions/api/homz/_lib.mjs');

const record = (over = {}) => ({
  id: '11111111-1111-1111-1111-111111111111',
  created_at: '2026-12-18T00:00:00.000Z',
  status: 'waiting',
  intake: { story: 'knee pain', main: 'knee pain', age: '18-64', duration: 'd2', severity: 4, meds: [], allergies: '' },
  ...over,
});

test('one urgency: the higher of the screen and the clinical check wins', () => {
  assert.equal(effectiveLevel(record({ triage: { level: 'routine' }, assessment: { severity_class: 'emergency' } })), 'emergency');
  assert.equal(effectiveLevel(record({ triage: { level: 'emergency' }, assessment: { severity_class: 'routine' } })), 'emergency');
  assert.equal(effectiveLevel(record({ triage: { level: 'urgent' }, assessment: { severity_class: 'routine' } })), 'urgent');
  assert.equal(effectiveLevel(record({ triage: { level: 'routine' }, assessment: { severity_class: 'routine' } })), 'routine');
  assert.equal(effectiveLevel(record({ triage: { level: 'routine' }, assessment: { severity_class: 'urgent', effective_level: 'emergency' } })), 'emergency');
});

test('the banner carries one level and names the source when it was raised', () => {
  const html = triageBanner(record({ triage: { level: 'routine' }, assessment: { severity_class: 'emergency' } }));
  assert.equal((html.match(/data-level=/g) || []).length, 1);
  assert.match(html, /data-level="emergency"/);
  assert.match(html, /clinical check/i);
});

test('a routine case gets no banner at all', () => {
  assert.equal(triageBanner(record({ triage: { level: 'routine' }, assessment: { severity_class: 'routine' } })), '');
});

test('the copy and the interface agree about what this is', () => {
  const copy = t('notDiagnosis');
  // It may no longer claim there is no triage: the page shows a severity level.
  assert.doesNotMatch(copy, /does not diagnose/i);
  assert.match(copy, /decision support, not a diagnosis/i);
  assert.match(copy, /not a certified medical device/i);

  // And the claim appears in both served pages, in both languages.
  for (const path of ['atlas-homz/homzdoctor/app/index.html', 'atlas-homz/ar/homzdoctor/app/index.html']) {
    const html = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /It does not diagnose|مش بتشخّص/, path);
    assert.match(html, /decision support|دعم للقرار/, path);
  }
});

test('the dose gate needs allergies, medicines and a clinician, in that order of evidence', () => {
  const closed = [
    record({ intake: { ...record().intake, allergies: '', meds: ['ibuprofen'] }, clinician_opened_at: '2026-12-18T01:00:00Z' }),
    record({ intake: { ...record().intake, allergies: 'none', meds: [] }, clinician_opened_at: '2026-12-18T01:00:00Z' }),
    record({ intake: { ...record().intake, allergies: 'none', meds: ['ibuprofen'] } }),
  ];
  for (const item of closed) assert.equal(doseAllowed(item), false);
  assert.equal(doseAllowed(record({ intake: { ...record().intake, allergies: 'none', meds: ['ibuprofen'] }, clinician_opened_at: '2026-12-18T01:00:00Z' })), true);
});

test('the server side of the same gate agrees with the page', () => {
  const withoutMeds = record({ intake: { ...record().intake, allergies: 'none', meds: [] } });
  const withoutAllergies = record({ intake: { ...record().intake, allergies: '', meds: ['ibuprofen'] } });
  const notOpened = record({ intake: { ...record().intake, allergies: 'none', meds: ['ibuprofen'] } });
  const open = record({ intake: { ...record().intake, allergies: 'none', meds: ['ibuprofen'] }, clinician_opened_at: '2026-12-18T01:00:00Z' });

  assert.equal(drugDetailsAllowed(withoutMeds).allowed, false);
  assert.deepEqual(drugDetailsAllowed(withoutMeds).missing, ['medicines', 'clinician']);
  assert.equal(drugDetailsAllowed(withoutAllergies).allowed, false);
  assert.equal(drugDetailsAllowed(notOpened).allowed, false);
  assert.equal(drugDetailsAllowed(open).allowed, true);
  // For each of the three, the page gate says the same.
  for (const item of [withoutMeds, withoutAllergies, notOpened]) assert.equal(doseAllowed(item), drugDetailsAllowed(item).allowed);
});

test('an urgent case never reaches a prescription draft without a clinician', () => {
  assert.equal(withholdPrescription('urgent', false, false), true);
  assert.equal(withholdPrescription('emergency', false, false), true);
  assert.equal(withholdPrescription('routine', true, false), true);
  assert.equal(withholdPrescription('routine', false, false), false);
  assert.equal(withholdPrescription('urgent', false, true), false);
});

test('a record that arrives with an otc block anyway does not print a dose', () => {
  const assessment = {
    severity_class: 'routine',
    narrowed: {
      differential: [{ condition: 'muscle strain', why: 'after lifting', dangerous: false }],
      recommendation: 'otc',
      otc: { name: 'ibuprofen 400 mg', dose: '400 mg three times a day', why: 'pain' },
    },
  };
  const html = renderCase(record({ assessment }), {});
  assert.doesNotMatch(html, /400 mg three times a day/);
  assert.doesNotMatch(html, /ibuprofen 400 mg/);
  assert.match(html, /No medicine is named here/);
});

test('with the gate open, the same block does print', () => {
  const assessment = {
    severity_class: 'routine',
    narrowed: {
      differential: [{ condition: 'muscle strain', why: 'after lifting', dangerous: false }],
      recommendation: 'otc',
      otc: { name: 'ibuprofen 400 mg', dose: '400 mg three times a day', why: 'pain' },
    },
  };
  const html = renderCase(record({
    intake: { ...record().intake, allergies: 'none', meds: ['vitamin d'] },
    clinician_opened_at: '2026-12-18T01:00:00Z',
    assessment,
  }), {});
  assert.match(html, /400 mg three times a day/);
});

test('a long description is kept up to the cap and marked as shortened', () => {
  const long = 'a'.repeat(STORY_MAX + 500);
  const intake = validateIntake({ story: long, age: '18-64', duration: 'd2', severity: 4 });
  assert.equal(intake.story.length, STORY_MAX);
  assert.equal(intake.story_truncated, true);
  assert.equal(intake.story_length, STORY_MAX + 500);

  const short = validateIntake({ story: 'knee pain for two days', age: '18-64', duration: 'd2', severity: 4 });
  assert.equal(short.story_truncated, false);
  assert.equal(short.story_length, 'knee pain for two days'.length);
});

test('public demo warns before collecting a story or photo in either language', () => {
  for (const path of ['atlas-homz/homzdoctor/app/index.html', 'atlas-homz/ar/homzdoctor/app/index.html']) {
    const html = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    const notice = html.indexOf('id="hd-demo-notice"');
    assert.ok(notice >= 0 && notice < html.indexOf('id="hd-story"') &&
      notice < html.indexOf('id="hd-photos"'), path);
    assert.match(html, /id="hd-story" aria-describedby="hd-demo-notice"/, path);
    assert.match(html, /id="hd-photo-controls" hidden/, path);
    assert.match(html, /id="hd-photos" aria-describedby="hd-photo-note hd-demo-notice"[^>]*\bdisabled\b/, path);
    assert.match(html, /does not send the case to a clinician|الحالة مش بتتبعت لدكتور/, path);
  }
});
