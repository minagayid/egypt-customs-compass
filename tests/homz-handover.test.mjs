// Mina, 19:29: the page has to take the input and give an output back, not show a panel.
// Two things were wrong with the way it did that: the clinical check was a button that
// did nothing at all on a demonstration, and what a person left with was a screen rather
// than something they could carry.
//
// This holds both: the sheet exists, it is a form a clinician fills and signs, it never
// prints a medicine nobody approved, and a case that cannot be assessed says so instead
// of offering a dead button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' } };
const { renderCase, handoverCard } = await import('../atlas-homz/homzdoctor/render.js');

const SRC = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
const CSS = readFileSync(new URL('../atlas-homz/homzdoctor/homz.css', import.meta.url), 'utf8');

const record = (extra = {}) => ({
  id: '11111111-2222-3333-4444-555555555555',
  token_hash: 'x',
  status: 'waiting',
  created_at: '2026-12-20T17:00:00.000Z',
  intake: { story: 'FICTIONAL: sore throat and fever for three days', age: '18-64', duration: 'd2', severity: 6 },
  triage: { level: 'routine', screened_at: '2026-12-20T17:00:00.000Z', matches: [] },
  ...extra,
});

test('the patient view ends with a handover sheet', () => {
  const html = renderCase(record(), { patient: true, canAssess: true });
  assert.match(html, /data-handover="1"/);
  assert.match(html, /Handover sheet/);
  // the fields a clinician fills, blank, one row each
  const blanks = html.match(/class="hd-blank"/g) || [];
  assert.equal(blanks.length, 7, 'expected seven blank clinician fields, saw ' + blanks.length);
  assert.match(html, /Not a prescription/);
  assert.match(html, /Print this sheet/);
});

test('the sheet carries the case, not a diagnosis or a medicine', () => {
  const html = handoverCard(record());
  assert.match(html, /FICTIONAL: sore throat and fever for three days/);
  assert.match(html, /18–64/);
  assert.match(html, /6 \/ 10/);
  // no medicine is ever printed here: the clinician writes it
  assert.doesNotMatch(html, /paracetamol|ibuprofen|amoxicillin/i);
  assert.match(html, /Nothing here may be dispensed/);
});

test('a demonstration case says why the clinical check cannot run, instead of a dead button', () => {
  const demo = renderCase(record({ id: null }), { patient: true, canAssess: false });
  assert.doesNotMatch(demo, /data-act="assess"/, 'a button that cannot be answered is on the page');
  assert.match(demo, /The clinical check runs on a stored case/);
  // and a stored case still offers it
  const stored = renderCase(record(), { patient: true, canAssess: true });
  assert.match(stored, /data-act="assess"/);
});

test('the clinic view does not grow a patient handover sheet', () => {
  const clinic = renderCase(record(), { clinician: true });
  assert.doesNotMatch(clinic, /data-handover="1"/);
});

test('the print button is inside the sheet and hidden from the printed page', () => {
  assert.match(CSS, /@media print \{[\s\S]*\.hd-print-hide/);
  assert.match(CSS, /\.hd-handover \.hd-form th/);
});

test('every handover string exists in both languages', () => {
  const keys = ['handoverTitle', 'handoverTag', 'handoverNote', 'handoverScreen', 'handoverRef',
    'handoverNoRef', 'handoverClinician', 'handoverImpression', 'handoverMedicine',
    'handoverInstructions', 'handoverFollowUp', 'handoverName', 'handoverSignature',
    'handoverDate', 'handoverRule', 'handoverPrint', 'assessmentNeedsCase'];
  const en = SRC.slice(SRC.indexOf('  en: {'), SRC.indexOf('  ar: {'));
  const ar = SRC.slice(SRC.indexOf('  ar: {'));
  for (const key of keys) {
    assert.ok(en.includes(key + ':'), 'missing in English: ' + key);
    assert.ok(ar.includes(key + ':'), 'missing in Arabic: ' + key);
  }
});

test('a number on the sheet keeps its order in Arabic', () => {
  globalThis.document = { documentElement: { lang: 'ar' } };
  const html = handoverCard(record(), {});
  assert.match(html, /<bdi dir="ltr">6 \/ 10<\/bdi>/, 'the severity must not be reordered by the Arabic paragraph');
  globalThis.document = { documentElement: { lang: 'en' } };
});
