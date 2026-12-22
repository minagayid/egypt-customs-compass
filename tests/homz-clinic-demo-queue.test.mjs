// QA walked the clinician page on the served deployment and found an empty queue: a doctor who
// arrives has nothing to read, nothing to correct and no way to see what the pipeline does.
//
// What this holds: on a demonstration deployment the queue carries one case that the pipeline
// built from a fictional sentence — the same screen, disposition, labs and completeness a real
// case goes through, not a fixture typed by hand — and it can be read and corrected end to end
// while nothing is written. And the real deployment's rules are unchanged: no session, no queue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { onRequestGet as queueGet } from '../functions/api/homz/clinic/cases.js';
import { onRequestGet as caseGet } from '../functions/api/homz/clinic/case.js';
import { onRequestPost as reviewPost } from '../functions/api/homz/clinic/review.js';
import { DEMO_CASE_ID, demoClinicCase } from '../functions/api/homz/clinic/demo-queue.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';

const ORIGIN = 'https://pilot.example.test';

function request(path, { method = 'GET', body = null, origin = ORIGIN } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (origin) headers.origin = origin;
  return new Request(ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
}

/** A store that counts every write, so "nothing was stored" is measured rather than promised. */
function countingStore() {
  const store = { writes: 0, reads: 0, map: new Map() };
  store.get = async (key) => { store.reads += 1; return store.map.has(key) ? store.map.get(key) : null; };
  store.put = async (key, value) => { store.writes += 1; store.map.set(key, value); };
  store.delete = async (key) => { store.map.delete(key); };
  store.list = async () => ({ keys: [] });
  return store;
}

const CORRECTION = {
  id: DEMO_CASE_ID,
  decision: 'corrections',
  note: 'The severity was rated 6 but the sentence reads like more.',
  corrections: [{ field: 'severity', text: 'Ask the person to confirm the pain score', before: '6' }],
};

test('a demonstration deployment puts one case in the queue instead of nothing', async () => {
  const response = await queueGet({ request: request('/api/homz/clinic/cases'), env: {} });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.demo, true);
  assert.equal(data.cases.length, 1);
  assert.equal(data.cases[0].id, DEMO_CASE_ID);
  assert.equal(data.cases[0].status, 'waiting');
  assert.ok(data.cases[0].main, 'the queue row has a title to read');
  assert.equal(data.counts.waiting, 1);
  assert.equal(data.clinician.demo, true, 'the page is told this is not a signed-in clinician');
});

test('the case is the pipeline’s output, not a fixture: the warning screen decided its band', async () => {
  const data = await (await queueGet({ request: request('/api/homz/clinic/cases'), env: {} })).json();
  const detail = await (await caseGet({ request: request('/api/homz/clinic/case?id=' + DEMO_CASE_ID), env: {} })).json();
  const record = detail.case;
  // The band in the queue is the band the fixed screen gives the same sentence.
  const screened = screen(record.intake.story, { age: record.intake.age });
  assert.equal(data.cases[0].triage, screened.level);
  assert.equal(screened.level, 'urgent');
  assert.equal(record.triage.level, screened.level);
  assert.equal(record.triage.matches[0].id, 'dental-swelling-face');
  // And the rest of the pipeline ran: labs interpreted, completeness counted, disposition written.
  assert.ok(record.labs && record.labs.rows.length >= 1, 'the lab values were interpreted');
  assert.ok(record.completeness && Number.isFinite(record.completeness.given ?? record.completeness.total), 'completeness was counted');
  assert.ok(record.story_read && record.story_read.duration, 'the sentence was read');
  // The disposition is decided on the record even though the clinician's view does not carry it:
  // what reaches the page is what the clinician needs to read, and the queue sorts on triage.
  const built = demoClinicCase();
  assert.ok(built.disposition && built.disposition.level === 'urgent', 'the disposition was decided');
  assert.equal(built.fixture_class, 'operator_seeded_synthetic');
  assert.match(record.intake.story, /^Fictional demonstration:/, 'the case says it is fictional in its first words');
});

test('any other id is not in the demonstration queue', async () => {
  const response = await caseGet({ request: request('/api/homz/clinic/case?id=aaaaaaaa-0000-4000-8000-00000000000a'), env: {} });
  assert.equal(response.status, 404);
});

test('a correction is recorded with who and when, and stored nowhere', async () => {
  const store = countingStore();
  const response = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: CORRECTION }),
    env: { HOMZ_KV: store },
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.demo, true);
  assert.equal(data.stored, false);
  assert.equal(data.case.status, 'corrections');
  assert.equal(data.case.review.decision, 'corrections');
  assert.equal(data.case.review.reviewer.id, 'demo-reviewer');
  assert.equal(data.case.review.reviewer.role, 'clinician');
  assert.ok(data.case.review.reviewer.name, 'the reviewer has a name for the person reading');
  assert.ok(!Number.isNaN(Date.parse(data.case.review.at)), 'the decision carries a time');
  assert.equal(data.case.review.corrections[0].field, 'severity');
  assert.equal(data.case.review.corrections[0].before, '6');
  // The reviewer's address is never part of a review record.
  assert.equal(data.case.review.reviewer.email, undefined);
  assert.equal(store.writes, 0, 'the demonstration wrote nothing');
  assert.equal(store.reads, 0, 'and it did not even read the store');
});

test('the demonstration takes the same rules, not a shortcut', async () => {
  const noNote = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: { ...CORRECTION, note: '' } }),
    env: {},
  });
  assert.equal(noNote.status, 400);
  assert.equal((await noNote.json()).error, 'note_required');

  const noItems = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: { ...CORRECTION, corrections: [] } }),
    env: {},
  });
  assert.equal(noItems.status, 400);
  assert.equal((await noItems.json()).error, 'corrections_required');

  const approve = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: { ...CORRECTION, decision: 'approved' } }),
    env: {},
  });
  assert.equal(approve.status, 403);
  assert.equal((await approve.json()).error, 'clinical_release_disabled');

  const other = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: { ...CORRECTION, id: 'aaaaaaaa-0000-4000-8000-00000000000a' } }),
    env: {},
  });
  assert.equal(other.status, 404);
});

test('a review from another origin is still refused on a demonstration', async () => {
  const response = await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: CORRECTION, origin: 'https://elsewhere.example' }),
    env: {},
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'bad_origin');
});

test('the clinic deployment is unchanged: no session, no queue', async () => {
  const store = countingStore();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: store };
  const queue = await queueGet({ request: request('/api/homz/clinic/cases'), env });
  assert.equal(queue.status, 401);
  assert.equal((await queue.json()).error, 'signed_out');
  const review = await reviewPost({ request: request('/api/homz/clinic/review', { method: 'POST', body: CORRECTION }), env });
  assert.equal(review.status, 401);
  assert.equal(store.writes, 0);
});

test('both language pages carry the notice and open on the case', () => {
  const EN = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  const AR = readFileSync(new URL('../atlas-homz/ar/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
  for (const page of [EN, AR]) assert.match(page, /id="hd-demo-notice"/);
  // The page no longer tells a visitor the queue is empty on a demonstration: it says what the
  // case is and that nothing is stored, in both languages.
  assert.doesNotMatch(EN, /there is nothing here waiting for a signature/);
  assert.match(EN, /nothing you write there is stored/);
  assert.match(AR, /مفيش حاجة بتتكتب فيها بتتخزن/);
  // And the page opens the queue when the setup route answers as a demonstration, rather than
  // printing its refusal over an empty list.
  assert.match(JS, /demo_read_only[\s\S]{0,80}loadQueue/);
  assert.match(JS, /state\.demo && !record\.review/);
});

test('the Arabic page is given an Arabic case, decided by the same pipeline', async () => {
  const ar = await (await queueGet({ request: request('/api/homz/clinic/cases?lang=ar'), env: {} })).json();
  const en = await (await queueGet({ request: request('/api/homz/clinic/cases'), env: {} })).json();
  assert.equal(ar.cases[0].id, en.cases[0].id, 'it is one case, answered in the language it is asked in');
  assert.match(ar.cases[0].main, /[\u0600-\u06ff]/, 'the Arabic queue row is in Arabic');
  assert.match(en.cases[0].main, /[A-Za-z]/, 'and the English one is in English');
  const detail = await (await caseGet({ request: request('/api/homz/clinic/case?lang=ar&id=' + DEMO_CASE_ID), env: {} })).json();
  assert.match(detail.case.intake.story, /^عرض توضيحي/);
  assert.equal(detail.case.triage.level, 'urgent');
  assert.equal(detail.case.triage.matches[0].id, 'dental-swelling-face');
  // A review of the Arabic case comes back in Arabic too.
  const reviewed = await (await reviewPost({
    request: request('/api/homz/clinic/review', { method: 'POST', body: { ...CORRECTION, lang: 'ar' } }),
    env: {},
  })).json();
  assert.match(reviewed.case.intake.story, /^عرض توضيحي/);
});
