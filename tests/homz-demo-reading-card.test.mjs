// The demonstration route hands the page a model reading for a case that was never stored. Two
// things follow, and both are visible to a reader:
//
// 1. The card must show the reading. The renderer used to drop the assessment card for any record
//    whose status is 'demo', because on a demo there was never a reading to show. With a reading
//    in hand, dropping it is the page discarding an answer it was given.
// 2. The card must not offer the fields and the button that send a result back. Those write onto a
//    stored case, and a demo case has no id and no token, so the request behind them can never be
//    answered. A button that does nothing when pressed reads as a page that ignored the person.
import test from 'node:test';
import assert from 'node:assert/strict';

// render.js reads the document at import time.
globalThis.document = {
  documentElement: { lang: 'en' },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
};
globalThis.window = { addEventListener() {}, location: { pathname: '/homzdoctor/', search: '' } };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const { renderCase } = await import('../atlas-homz/homzdoctor/render.js');

const reading = {
  severity_class: 'emergency',
  summary: 'Swelling in your face with a jaw you cannot open points to an infection that is spreading.',
  differential: [{ condition: 'Spreading dental abscess', why: 'facial swelling', dangerous: true }],
  tests: [{ test: 'Exam and X-ray', kind: 'exam', excludes: ['abscess'], why: 'finds the source' }],
  stage: 'initial',
  revision: 1,
};

const base = {
  intake: { story: 'filling in a lower left molar and my face is swollen', age: '18-64', duration: 'd2', severity: 7 },
  triage: { level: 'emergency', matches: [], screened_at: '2026-12-21T20:00:00.000Z' },
  disposition: { level: 'emergency', code: 'pattern-emergency', reason: { en: 'A warning pattern matched.', ar: 'نمط إنذار اتطابق.' } },
  completeness: { missing: [] },
  provenance: [],
  labs: [],
  medicines: { rows: [], interactions: [], steps: [], timed_out: false },
  images: [],
  created_at: '2026-12-21T20:00:00.000Z',
};

test('a demo case with a reading shows it, and offers no field that would write onto a case', () => {
  const record = { ...base, id: null, status: 'demo', assessment: reading };
  const html = renderCase(record, { patient: true, canAssess: false, aiConfigured: true });
  assert.match(html, /Swelling in your face with a jaw you cannot open/, 'the reading was dropped');
  assert.match(html, /Exam and X-ray/, 'the tests were dropped with it');
  assert.ok(!html.includes('data-act="narrow"'), 'a demo case offered the send-results button');
  assert.ok(!html.includes('data-finding='), 'a demo case offered a result field');
});

test('a demo case with no reading still shows no assessment card at all', () => {
  const record = { ...base, id: null, status: 'demo' };
  const html = renderCase(record, { patient: true, canAssess: false, aiConfigured: false });
  assert.ok(!html.includes('hd-assess'), 'an empty assessment card was drawn on a demo');
});

test('a stored case keeps the field and the button that send a result back', () => {
  const record = { ...base, id: 'case_123', status: 'waiting', assessment: reading };
  const html = renderCase(record, { patient: true, canAssess: true, aiConfigured: true });
  assert.match(html, /Swelling in your face with a jaw you cannot open/);
  assert.ok(html.includes('data-act="narrow"'), 'a stored case lost the send-results button');
  assert.ok(html.includes('data-finding='), 'a stored case lost the result field');
});

test('the handover sheet scrolls inside its card instead of widening the page', () => {
  const record = { ...base, id: null, status: 'demo' };
  const html = renderCase(record, { patient: true, canAssess: false, aiConfigured: false });
  assert.match(html, /<div class="hd-scroll"><table class="hd-form">/, 'the handover table is not inside the scroll wrapper');
});
