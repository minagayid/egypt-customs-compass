// The reading has to name something the person said.
//
// The served page showed the shape: a faithful Arabic echo of «زوري بيوجعني وسخونية بقالي يومين»,
// a summary reading "The patient has a mild complaint", and an empty differential. Every guard
// passed it - the echo matched, no body part contradicted the complaint, the level was routine -
// because the answer contradicted nothing. A sentence that reads like a finding and is not one is
// the same failure as a wrong reading: the person is told something happened when nothing did.
//
// So the reading itself is checked: it must name at least one condition, and its own words must
// touch the complaint. Neither is a clinical claim; both are the difference between a reading and
// filler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readingNamesComplaint } from '../lib/homz/echo.mjs';
import { onRequestPost } from '../functions/api/homz/demo-assess.js';

const STORY_AR = 'زوري بيوجعني وسخونية بقالي يومين';
const STORY_EN = 'my throat hurts and I have had a fever for two days';

test('a reading with no condition in it is not a reading', () => {
  const filler = { echo: STORY_AR, summary: 'The patient has a mild complaint', differential: [] };
  const result = readingNamesComplaint(filler);
  assert.equal(result.ok, false, 'an empty differential passed');
  assert.equal(result.reason, 'no_condition');
  assert.equal(readingNamesComplaint({ summary: 's', differential: [{ condition: '  ', why: 'x' }] }).reason, 'no_condition');
});

test('a reading made only of the words of a form names nothing', () => {
  // The same filler wearing a differential: a condition row that says "mild complaint" names no
  // condition at all.
  const form = { summary: 'The patient has a mild complaint', differential: [{ condition: 'mild complaint', why: 'the patient' }] };
  const result = readingNamesComplaint(form);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'names_nothing');
  assert.ok(result.missing.length, 'the refusal cannot say which words were unaccounted for');
});

test('an honest reading in either language passes, including one that shares no word with the complaint', () => {
  const ar = { summary: 'التهاب حلق مع سخونية', differential: [{ condition: 'التهاب الحلق', why: 'ألم' }] };
  assert.equal(readingNamesComplaint(ar).ok, true);
  const en = { summary: 'sore throat with fever', differential: [{ condition: 'viral pharyngitis', why: 'sore throat and fever' }] };
  assert.equal(readingNamesComplaint(en).ok, true);
  // «التهاب الحلق» is the right reading of «زوري بيوجعني» and shares no word with it: the clinical
  // name and the person's word for the throat are different words. This line is why the check does
  // not require a shared word - the existing suite caught that version refusing a correct reading.
  assert.equal(readingNamesComplaint({ summary: '', differential: [{ condition: 'التهاب الحلق', why: 'ألم' }] }).ok, true);
});

test('over the bilingual set, an honest reading always names the complaint', () => {
  const set = JSON.parse(readFileSync(new URL('./fixtures/homz-floor-cases.json', import.meta.url), 'utf8'));
  const cases = set.cases || set;
  const unnamed = [];
  for (const item of cases) {
    const text = String(item.text || '');
    const reading = { summary: '', differential: [{ condition: text, why: text }] };
    if (!readingNamesComplaint(reading).ok) unnamed.push(item.id + ' ' + text);
  }
  assert.deepEqual(unnamed, [], 'honest readings would be refused: ' + unnamed.join(' | '));
});

// The route, with the model stubbed: the exact shape the served page showed, and its English twin.
const origin = 'https://atlasworkbench.pages.dev';
function envWith() {
  const store = {};
  return {
    HOMZ_MODE: 'demo',
    HOMZ_KV: { get: async (k) => (k in store ? store[k] : null), put: async (k, v) => { store[k] = v; }, delete: async (k) => { delete store[k]; } },
    GROQ_API_KEY: 'gsk_test_key_long_enough',
  };
}
const request = (body) => new Request(origin + '/api/homz/demo-assess', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
async function ask(fixtureId, lang, content) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }) });
  try {
    return await (await onRequestPost({ request: request({ fixtureId, lang }), env: envWith() })).json();
  } finally { globalThis.fetch = original; }
}

test('the served filler answer is refused on the route, and the page says it could not read it', async () => {
  const body = await ask('throat-ar', 'ar', {
    echo: STORY_AR, severity_class: 'routine', summary: 'The patient has a mild complaint', differential: [], tests: [],
  });
  assert.equal(body.refused, 'reading_unnamed', JSON.stringify(body).slice(0, 300));
  assert.deepEqual(body.assessment.differential, [], 'the empty differential was shown');
  assert.equal(body.assessment.status, 'reading_unnamed');
  assert.match(body.assessment.summary, /مش بتتعرض/);
  assert.ok(!/mild complaint/.test(JSON.stringify(body.assessment)), 'the filler summary survived');
  // The fixed screen still stands, and it is the level the page acts on.
  assert.ok(['routine', 'urgent', 'emergency'].includes(body.assessment.effective_level));
});

test('the English twin of the same answer is refused the same way', async () => {
  const body = await ask('throat', 'en', {
    echo: 'sore throat and fever for two days', severity_class: 'routine', summary: 'The patient has a mild complaint', differential: [], tests: [],
  });
  assert.equal(body.refused, 'reading_unnamed');
  assert.match(body.assessment.summary, /without naming any condition/);
});

test('a real reading still passes the whole way through', async () => {
  const body = await ask('throat', 'en', {
    echo: 'sore throat and fever for two days', severity_class: 'routine', summary: 'sore throat with fever',
    differential: [{ condition: 'viral pharyngitis', why: 'sore throat and fever', dangerous: false }],
    tests: [{ test: 'throat swab', kind: 'lab', excludes: ['bacterial pharyngitis'], why: 'tells the two apart' }],
  });
  assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 400));
  assert.ok(body.assessment.differential.length > 0);
  assert.equal(body.assessment.summary, 'sore throat with fever');
});
