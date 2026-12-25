// Register #218: a French sentence was screened as routine, and the record said so at a time.
//
// Two French sentences went to the same endpoint. "J'ai de la fièvre depuis hier et mal à la gorge"
// came back screened false with reason language. "j ai mal aux dents depuis hier soir" came back
// routine, no matches, and a screened_at stamp - a check reported that never ran, on a record a
// clinician would later trust. The language guard decided by a short list of French words, and that
// sentence used none of them.
//
// So these hold both halves: French is not screened whether it is accented or not, and a case that
// was not screened carries neither a level nor a stamp - in the response and in the record that is
// stored, because the page can be corrected without the record being corrected.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';
import { getCase as readStored } from '../functions/api/homz/_lib.mjs';
import { normaliseTriage, screen } from '../functions/api/homz/redflags.mjs';
import { readableByPatternList } from '../lib/homz/language-guard.mjs';

const ORIGIN = 'https://pilot.example.test';
const FRENCH = [
  "J'ai de la fièvre depuis hier et mal à la gorge",
  'j ai mal aux dents depuis hier soir',
  'j ai de la fievre depuis hier',
  'j ai mal a la tete depuis hier',
  'j ai mal au ventre depuis deux jours',
];
const ENGLISH = [
  'chest pain when I climb the stairs',
  'fever and a sore throat since yesterday',
  'my knee has hurt on stairs for two weeks',
  'your chest hurts',
  'I am vomiting blood',
  'knee pain',
];

function memKV() {
  const map = new Map();
  const meta = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async getWithMetadata(k) { return { value: await this.get(k), metadata: meta.get(k) ?? null }; },
    async put(k, v, opts = {}) { map.set(k, v); meta.set(k, opts.metadata ?? null); },
    async delete(k) { map.delete(k); meta.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

function env() {
  return { HOMZ_MODE: 'clinic', HOMZ_KV: memKV(), ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb() };
}

function file(environment, story) {
  return createCase({
    request: new Request(ORIGIN + '/api/homz/cases', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({
        consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' },
        intake: { story, age: '18-64', duration: 'd2', severity: 4 },
      }),
    }),
    env: environment,
    waitUntil: () => {},
  });
}

test('French is not screened, with its accents and without them', () => {
  for (const story of FRENCH) {
    const verdict = readableByPatternList(story);
    assert.equal(verdict.readable, false, JSON.stringify(story) + ' was called readable');
    assert.equal(verdict.reason, 'language');
    assert.ok(verdict.languages.includes('fr'), JSON.stringify(story) + ' did not name French: ' + verdict.languages.join(','));
  }
});

test('English, including the short phrases, is still screened', () => {
  for (const story of ENGLISH) {
    assert.equal(readableByPatternList(story).readable, true, JSON.stringify(story) + ' was refused');
  }
});

test('a screening says it screened; a verdict that did not says so too', () => {
  const done = screen('chest pain when I climb the stairs');
  assert.equal(done.screened, true, 'a screening does not say it happened');
  assert.ok(done.screened_at, 'a screening has no stamp');
  const refused = normaliseTriage({ screened: false, reason: 'language', languages: ['fr'], level: 'routine', screened_at: '2026-12-25T20:00:00Z' });
  assert.equal(refused.screened, false);
  assert.equal(refused.level, null, 'an unscreened case kept a level that reads as an outcome');
  assert.equal(refused.screened_at, null, 'an unscreened case kept a stamp saying a check ran');
});

test('the stored record for a French case carries no level and no stamp', async () => {
  const environment = env();
  const response = await file(environment, 'j ai mal aux dents depuis hier soir');
  assert.equal(response.status, 201);
  const body = await response.json();
  const stored = await readStored(environment, body.id);
  assert.ok(stored, 'the case was not stored');
  assert.equal(stored.triage.screened, false, 'the record claims a screening that did not happen');
  assert.equal(stored.triage.reason, 'language');
  assert.equal(stored.triage.level, null, 'the record carries a level that reads as a screening outcome');
  assert.equal(stored.triage.screened_at, null, 'the record carries a stamp saying a check ran at a time');
  assert.deepEqual(stored.triage.matches, []);
  const activity = stored.provenance.find((step) => step.step === 'red-flags');
  assert.equal(activity.ok, false, 'the activity row claims the screen ran');
  assert.match(activity.detail, /not screened/i);
});

test('the stored record for an English case still says it screened, and when', async () => {
  const environment = env();
  const response = await file(environment, 'chest pain when I climb the stairs');
  assert.equal(response.status, 201);
  const stored = await readStored(environment, (await response.json()).id);
  assert.equal(stored.triage.screened, true);
  assert.ok(stored.triage.screened_at, 'a screened case has no stamp');
  assert.ok(['urgent', 'emergency'].includes(stored.triage.level), 'an English chest pain was not flagged: ' + stored.triage.level);
});
