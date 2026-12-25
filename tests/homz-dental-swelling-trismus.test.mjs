// Two dental emergencies that the list called too quietly.
//
// The list already carried spreading infection with fever, a bleed after an extraction that will
// not stop, and a knocked-out tooth. Two presentations still came back below where their source
// puts them:
//
//   - a swollen jaw or cheek with difficulty opening the mouth, which the trismus rule answered
//     "urgent" - but NHS's dental-abscess page puts "finding it hard to open your mouth" and "a lot
//     of swelling in your mouth" in the call-999-or-go-to-A&E list, and SDCEP's Emergency Care
//     carries the combination as a spreading oro-facial infection;
//   - a swelling with a temperature, said as a temperature rather than as a fever. "My cheek is
//     swollen and my temperature is high" was routine, because the fever group held "high
//     temperature" and not the way the sentence actually arrives.
//
// The distinction the audit asked for is kept: a locked jaw on its own is urgent, and it is the
// pair - swelling and a mouth that will not open - that is an emergency. The negative half of this
// file is the half that decides it.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';

const ORIGIN = 'https://synthetic-pilot.example.test';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

/** The sentence as the route a person's message actually meets receives it. */
async function fileCase(story, lang = 'en') {
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: memKV(), ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb() };
  const response = await createCase({
    request: new Request(ORIGIN + '/api/homz/cases', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({
        consent: { acknowledged: true, wording: 'store-note-120d', lang },
        intake: { main: story, age: '18-64', duration: 'd1', severity: 5 },
      }),
    }),
    env,
    waitUntil: () => {},
  });
  const body = await response.json();
  return { status: response.status, triage: body.case && body.case.triage, body };
}

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);
const rule = (text, id) => screen(text).matches.find((m) => m.id === id);

test('the pair rule is in the table, at emergency, and says what it is for', () => {
  const found = rule('my jaw is swollen and I cannot open my mouth', 'dental-swelling-with-trismus');
  assert.ok(found, 'the rule did not match a swelling with a mouth that will not open');
  assert.equal(found.level, 'emergency');
  assert.match(found.en, /face, cheek or jaw/);
  assert.match(found.ar, /الوش أو الفك/);
});

test('swelling with a mouth that will not open is an emergency, in both languages', () => {
  const english = [
    'my jaw is swollen and I cannot open my mouth',
    'my cheek is swollen and it is hard to open my mouth',
    'swelling under my jaw and I cannot open my mouth',
    'my face is swollen and my jaw is locked',
  ];
  for (const text of english) assert.equal(level(text), 'emergency', text);

  const arabic = [
    'فكي وارم ومش قادر أفتح بقي',
    'خدي وارم وصعب أفتح بقي',
    'وشي وارم والفك مقفول',
  ];
  for (const text of arabic) assert.equal(level(text), 'emergency', text);
});

test('a mouth that will not open on its own stays urgent, which is the distinction', () => {
  // The audit's point was that trismus alone and trismus with a swelling are different things.
  // If this ever reads emergency, the pair rule has stopped being a pair.
  for (const text of ['I cannot open my mouth', 'my jaw is locked', 'مش قادر أفتح بقي', 'الفك مقفول']) {
    assert.equal(level(text), 'urgent', text);
    assert.ok(!ids(text).includes('dental-swelling-with-trismus'), text);
  }
});

test('a swelling with a temperature is a spreading infection, said either way', () => {
  assert.equal(level('my cheek is swollen and my temperature is high'), 'emergency');
  assert.equal(level('my face is swollen and I have a high temperature'), 'emergency');
  assert.equal(level('my face is swollen and I have a fever'), 'emergency');
  assert.equal(level('وشي وارم وحرارتي عالية'), 'emergency');
  assert.equal(level('وشي وارم وعندي حرارة'), 'emergency');
});

test('the controls still come back routine, so the list cannot fire on everything', () => {
  const controls = [
    'my tooth aches when I chew',
    'my gums bleed a little when I brush',
    'I have a cavity in my back tooth',
    'my tooth is sensitive to cold water',
    'ضرسي بيوجعني لما اشرب حاجة ساقعة',
    'عندي تسوس في ضرسي',
    'لثتي بتنزل دم شوية لما أغسل سناني',
  ];
  for (const text of controls) assert.equal(level(text), 'routine', text);
});

test('a swelling alone is not this rule, and a fever alone is not this rule', () => {
  // The pair rule needs both halves. A swelling with nothing else belongs to the swelling rules,
  // and a fever on its own is not a dental emergency in this table.
  assert.ok(!ids('my face is swollen and my tooth hurts').includes('dental-swelling-with-trismus'));
  assert.ok(!ids('I have a fever').includes('dental-swelling-with-trismus'));
  assert.ok(!ids('my jaw is swollen').includes('dental-swelling-with-trismus'));
});

test('the route a message meets returns the same levels as the table', async () => {
  // The shared module is an argument about the code; this is evidence about what a person's
  // sentence meets when it arrives.
  const emergency = [
    'my jaw is swollen and I cannot open my mouth',
    'my cheek is swollen and my temperature is high',
    'swelling in my face and I have a fever',
    'bleeding after my extraction and it will not stop',
    'my tooth was knocked out completely',
  ];
  for (const story of emergency) {
    const filed = await fileCase(story);
    assert.ok(filed.status === 200 || filed.status === 201, `${story} was not accepted (${filed.status}): ${JSON.stringify(filed.body).slice(0, 120)}`);
    assert.equal(filed.triage && filed.triage.level, 'emergency', story);
  }

  const urgent = await fileCase('I cannot open my mouth');
  assert.equal(urgent.triage && urgent.triage.level, 'urgent', 'a locked jaw alone escalated past urgent at the route');

  const routine = await fileCase('my tooth aches when I chew');
  assert.equal(routine.triage && routine.triage.level, 'routine', 'a routine dental complaint escalated at the route');

  const arabic = await fileCase('فكي وارم ومش قادر أفتح بقي', 'ar');
  assert.equal(arabic.triage && arabic.triage.level, 'emergency', 'the Arabic sentence did not escalate at the route');
});
