// A drug name is not "matched" because RxNav offered its nearest guess.
//
// The lookup used to ask for one candidate, keep it, throw away the score and the alternatives,
// and call the row "matched". An approximate match is a guess by definition, and this row decides
// which label the interaction check reads, so a wrong name went on looking certain. The answer now
// keeps three facts apart - an exact name, a nearest candidate with its score and the others
// beside it, and no match at all - and the page says which one it is, in both languages.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };

import { lookupMedicines } from '../functions/api/homz/_lib.mjs';
const { renderCase } = await import('../atlas-homz/homzdoctor/render.js');

const realFetch = globalThis.fetch;

/** A stand-in for the two services: RxNav's approximateTerm, and openFDA's label search. */
function stubServices({ candidates, label = null }) {
  const calls = [];
  globalThis.fetch = async (url) => {
    const text = String(url);
    calls.push(text);
    if (text.includes('approximateTerm')) {
      return { ok: true, status: 200, json: async () => ({ approximateGroup: { candidate: candidates } }) };
    }
    if (text.includes('api.fda.gov')) {
      if (!label) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ results: [{ drug_interactions: [label] }] }) };
    }
    return { ok: false, status: 500, json: async () => ({}) };
  };
  return calls;
}

const rowFor = (result, input) => result.rows.find((row) => row.input === input);

test('an exact name is a match, and it keeps no alternatives', async () => {
  stubServices({ candidates: [{ rxcui: '11289', name: 'warfarin', score: '10' }] });
  try {
    const result = await lookupMedicines(['warfarin']);
    const row = rowFor(result, 'warfarin');
    assert.equal(row.status, 'matched');
    assert.equal(row.rxcui, '11289');
    assert.deepEqual(row.alternatives, [], 'an exact match carried alternatives it did not need');
  } finally { globalThis.fetch = realFetch; }
});

test('a name that only has a nearest candidate is not called a match', async () => {
  stubServices({ candidates: [
    { rxcui: '202433', name: 'warfarin sodium', score: '8.4' },
    { rxcui: '11289', name: 'warfarin', score: '7.1' },
  ] });
  try {
    const result = await lookupMedicines(['warfarin x2']);
    const row = rowFor(result, 'warfarin x2');
    assert.notEqual(row.status, 'matched', 'a nearest candidate was recorded as a match');
    assert.equal(row.status, 'closest');
    assert.equal(row.rxcui, '202433');
    assert.equal(row.score, 8.4, 'the score the service gave was thrown away');
    assert.equal(row.alternatives.length, 1, 'the names it was chosen over were thrown away');
    assert.equal(row.alternatives[0].name, 'warfarin');
    assert.ok(result.steps.some((step) => step.step === 'rxnav-name' && /closest/.test(step.detail)),
      'the lookup log does not say the name was only nearest');
  } finally { globalThis.fetch = realFetch; }
});

test('the same name written with different spacing and case is still exact', async () => {
  stubServices({ candidates: [{ rxcui: '11289', name: 'Warfarin Sodium', score: '10' }] });
  try {
    const row = rowFor(await lookupMedicines(['warfarin sodium']), 'warfarin sodium');
    assert.equal(row.status, 'matched');
  } finally { globalThis.fetch = realFetch; }
});

test('nothing like the name is not-found, and a service that does not answer is unavailable', async () => {
  stubServices({ candidates: [] });
  try {
    assert.equal(rowFor(await lookupMedicines(['zzzznotadrug']), 'zzzznotadrug').status, 'not-found');
  } finally { globalThis.fetch = realFetch; }

  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  try {
    assert.equal(rowFor(await lookupMedicines(['warfarin']), 'warfarin').status, 'unavailable');
  } finally { globalThis.fetch = realFetch; }
});

test('an interaction says which of its two names was exact and which was nearest', async () => {
  stubServices({
    candidates: [{ rxcui: '202433', name: 'warfarin sodium', score: '8.4' }],
    label: 'Concomitant use of aspirin with warfarin sodium increases the risk of bleeding.',
  });
  try {
    // Two names, two different answers: the second is exact, the first is only nearest.
    globalThis.fetch = async (url) => {
      const text = String(url);
      if (text.includes('approximateTerm')) {
        const term = decodeURIComponent(text.split('term=')[1].split('&')[0]);
        const candidates = term.toLowerCase().startsWith('aspirin')
          ? [{ rxcui: '1191', name: 'aspirin', score: '10' }]
          : [{ rxcui: '202433', name: 'warfarin sodium', score: '8.4' }];
        return { ok: true, status: 200, json: async () => ({ approximateGroup: { candidate: candidates } }) };
      }
      return { ok: true, status: 200, json: async () => ({ results: [{ drug_interactions: ['Concomitant use of aspirin with warfarin sodium increases the risk of bleeding.'] }] }) };
    };
    const result = await lookupMedicines(['warfarin', 'aspirin']);
    assert.equal(result.interactions.length >= 1, true, 'no interaction was found to label');
    const found = result.interactions[0];
    assert.ok(found.matched, 'the interaction does not say which name found it');
    assert.equal(found.matched['warfarin sodium'], 'closest');
    assert.equal(found.matched['aspirin'], 'exact');
  } finally { globalThis.fetch = realFetch; }
});

const caseWith = (medicines) => ({
  id: 'b423a352-d946-4df2-8f0b-f9ad1338e307', revision: 1, status: 'waiting',
  clinic_tenant: 'staging-clinic', fixture_class: 'operator_seeded_synthetic',
  intake: { main: 'jaw ache', age: '18-64', duration: 'd3', meds: ['warfarin'] },
  triage: { level: 'routine', matches: [] },
  medicines,
});

const meds = {
  rows: [
    { input: 'warfarin', status: 'closest', rxcui: '202433', name: 'warfarin sodium', score: 8.4,
      alternatives: [{ rxcui: '11289', name: 'warfarin', score: 7.1 }] },
    { input: 'aspirin', status: 'matched', rxcui: '1191', name: 'aspirin', score: 10, alternatives: [] },
  ],
  interactions: [{ pair: ['warfarin sodium', 'aspirin'], source: 'openFDA label for warfarin sodium',
    excerpt: 'Conjunctive use increases the risk of bleeding.',
    matched: { 'warfarin sodium': 'closest', aspirin: 'exact' } }],
  steps: [], timed_out: false,
};

test('the page calls a nearest candidate a nearest candidate, in both languages', async () => {
  const en = renderCase(caseWith(meds));
  assert.match(en, /closest candidate, not an exact match/);
  assert.match(en, /also considered: warfarin/);
  assert.match(en, /score 8\.4/);
  assert.match(en, /closest candidate: warfarin sodium/, 'the interaction does not say which name was nearest');
  assert.match(en, /exact name: aspirin/);
  // The exact row still says resolved, and is not dressed as a guess.
  assert.match(en, /data-flag="normal"[^>]*>resolved/);

  // The page reads its language once, at load, from the document. A second instance with the
  // document set to Arabic is the honest way to render it here.
  globalThis.document.documentElement.lang = 'ar';
  const { renderCase: renderArabic } = await import('../atlas-homz/homzdoctor/render.js?lang=ar');
  const ar = renderArabic(caseWith(meds));
  assert.match(ar, /أقرب احتمال، مش تطابق بالظبط/);
  assert.match(ar, /الاحتمالات التانية: warfarin/);
  assert.match(ar, /أقرب احتمال: warfarin sodium/);
  assert.match(ar, /الاسم بالظبط: aspirin/);
  globalThis.document.documentElement.lang = 'en';
});
