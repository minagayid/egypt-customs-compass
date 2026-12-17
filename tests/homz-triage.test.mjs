// The red-flag line is the one piece of this project that decides whether
// somebody waits months or goes to a hospital today, so it is tested against the
// sentences people actually write rather than against its own internals.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen, caveat, emergencyLine, normalize } from '../functions/api/homz/redflags.mjs';
import { readStory, bandForAge } from '../functions/api/homz/story-parse.mjs';

const level = (text, options) => screen(text, options).level;

test('the presentation QA typed in Egyptian Arabic is an emergency', () => {
  // Verbatim from the run that found the defect: chest pain since yesterday,
  // breathless, cold sweat, appointment in three months.
  const text = 'وجع في صدري من امبارح وبحس بضيق نفس وعرق بارد، عندي موعد كمان ٣ شهور';
  assert.equal(level(text), 'emergency');
});

test('a knee complaint stays routine', () => {
  assert.equal(level('وجع في الركبة وقت طلوع السلالم'), 'routine');
  assert.equal(level('knee pain when climbing stairs'), 'routine');
});

test('chest pain with sweating is an emergency in English too', () => {
  assert.equal(level('I have chest pain and I am sweating'), 'emergency');
});

test('stroke signs, bleeding, anaphylaxis and suicidal words all escalate', () => {
  assert.equal(level('وشي مايل ومش قادر أتكلم من الصبح'), 'emergency');
  assert.equal(level('بتقيأ دم من ساعتين'), 'emergency');
  assert.equal(level('لساني وارم وضيق نفس بعد دوا'), 'emergency');
  assert.equal(level('عايز أموت ومش عارف أكمل'), 'emergency');
  assert.equal(level('حامل في الشهر التاني وفي نزيف'), 'emergency');
});

test('breathlessness alone is urgent, not routine', () => {
  assert.equal(level('حاسس بضيق في النفس'), 'urgent');
  // The preposition is attached to the word, which is how people write it.
  assert.equal(level('عندي بضيق في النفس من امبارح'), 'urgent');
});

test('a word inside another word is not a match', () => {
  // "دم" used to match inside "قدمي" before the matcher became word-boundary
  // based; a false emergency is its own kind of harm.
  assert.equal(level('قدمي بتوجعني'), 'routine');
  assert.equal(level('عندي صداع خفيف'), 'routine');
});

test('a fever in a baby under one is urgent once the age is known', () => {
  assert.equal(level('طفلي عنده سخونية', { age: '0-1' }), 'urgent');
  assert.equal(level('طفلي عنده سخونية', { age: '18-64' }), 'routine');
});

test('the words carry their own caveat and their own number', () => {
  assert.match(emergencyLine('en'), /123/);
  assert.match(emergencyLine('ar'), /١٢٣/);
  assert.match(caveat('en'), /not a diagnosis/i);
  assert.match(caveat('ar'), /مش تشخيص/);
  // The caveat has to admit the limit, because a clean screen is not a clean bill.
  assert.match(caveat('en'), /cannot catch everything/i);
});

test('normalisation folds the spellings people use for the same word', () => {
  assert.equal(normalize('أتنفس'), normalize('اتنفس'));
  assert.equal(normalize('سخونية'), normalize('سخونيه'));
  assert.equal(normalize('٤٥'), '45');
});

test('the sentence gives up its fields without a model', () => {
  const read = readStory('وجع في بطن بنتي من ٣ ايام، عندها ٧ سنين، وشدته ٨ من ١٠');
  assert.equal(read.age.band, '2-11');
  assert.equal(read.age.years, 7);
  assert.equal(read.duration.band, 'd2');
  assert.equal(read.severity.value, 8);
});

test('an appointment in the future is not how long the symptom has lasted', () => {
  const read = readStory('وجع في صدري من امبارح، عندي ٥٨ سنة، وموعدي بعد ٣ شهور');
  assert.equal(read.duration.band, 'd1');
  assert.equal(read.age.band, '18-64');
  assert.equal(read.appointment_mentioned, true);
});

test('symptoms are read with the article and the conjunction attached', () => {
  const read = readStory('بقالي اسبوعين بكح وسخونية');
  assert.deepEqual(read.symptoms.ids.sort(), ['cough', 'fever']);
  assert.equal(read.duration.band, 'd3');
});

test('nothing is invented when the sentence says nothing', () => {
  const read = readStory('بطني بتوجعني');
  assert.equal(read.age, undefined);
  assert.equal(read.duration, undefined);
  assert.equal(read.severity, undefined);
});

test('age bands land on the right side of each boundary', () => {
  assert.equal(bandForAge(1), '0-1');
  assert.equal(bandForAge(2), '2-11');
  assert.equal(bandForAge(11), '2-11');
  assert.equal(bandForAge(12), '12-17');
  assert.equal(bandForAge(18), '18-64');
  assert.equal(bandForAge(64), '18-64');
  assert.equal(bandForAge(65), '65+');
});

// ---------------------------------------------------------------- clinical layer
import { floorLevel, shapeInitial, shapeResults } from '../functions/api/homz/assess.js';

test('a model may raise the urgency and may never lower it', () => {
  assert.equal(floorLevel('emergency', 'routine'), 'emergency');
  assert.equal(floorLevel('routine', 'emergency'), 'emergency');
  assert.equal(floorLevel('urgent', 'routine'), 'urgent');
  assert.equal(floorLevel('routine', 'routine'), 'routine');
  // An unrecognised level is not a way in: it reads as routine, and the floor holds.
  assert.equal(floorLevel('emergency', 'whatever'), 'emergency');
  assert.equal(floorLevel(undefined, 'urgent'), 'urgent');
});

test('a differential without a severity class is thrown away, not half-kept', () => {
  assert.equal(shapeInitial({ differential: [{ condition: 'x' }] }), null);
  assert.equal(shapeInitial(null), null);
});

test('rows without a condition are dropped and the list is capped', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ condition: 'c' + i, why: 'w', dangerous: i === 0 }));
  const shaped = shapeInitial({ severity_class: 'urgent', differential: many, tests: [{ test: '', kind: 'lab' }, { test: 'ECG', kind: 'weird', excludes: ['x'] }] });
  assert.equal(shaped.differential.length, 14);
  assert.equal(shaped.differential[0].dangerous, true);
  assert.equal(shaped.tests.length, 1);
  assert.equal(shaped.tests[0].kind, 'exam');
});

test('a prescription recommendation with no medicine in it is not a prescription', () => {
  assert.equal(shapeResults({ recommendation: 'prescription', prescription: { items: [] } }), null);
  assert.equal(shapeResults({ recommendation: 'otc', otc: {} }), null);
  assert.equal(shapeResults({ recommendation: 'nonsense' }), null);
  const ok = shapeResults({ recommendation: 'prescription', prescription: { items: [{ drug: 'A', dose: '5mg', route: 'oral', frequency: 'daily', duration: '3 days' }], basis: 'b' } });
  assert.equal(ok.prescription.items.length, 1);
});

test('self-care advice is not carried when the recommendation is not self-care', () => {
  const shaped = shapeResults({
    recommendation: 'prescription',
    otc: { name: 'paracetamol', dose: '500mg' },
    prescription: { items: [{ drug: 'A', dose: '5mg' }] },
  });
  assert.equal(shaped.otc, null);
});

// The route must never answer a request it did not understand with a verdict.
import { onRequestPost as triagePost } from '../functions/api/homz/triage.js';

const postTriage = (body) => triagePost({
  request: new Request('https://atlasworkbench.pages.dev/api/homz/triage', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }),
});

test('a request with no text field is a 400, never a routine verdict', async () => {
  const cases = [
    ['missing entirely', {}],
    ['wrong field name', { story: 'وجع في صدري وضيق نفس' }],
    ['empty string', { text: '' }],
    ['whitespace only', { text: '   \n\t  ' }],
    ['not a string', { text: 42 }],
  ];
  for (const [label, body] of cases) {
    const response = await postTriage(body);
    const data = await response.json();
    assert.equal(response.status, 400, label);
    assert.ok(!('level' in data), label + ' must not carry a level');
    assert.match(String(data.message), /text/i, label);
  }
});

test('a request that does carry text is screened normally', async () => {
  const response = await postTriage({ text: 'وجع في صدري من امبارح وضيق نفس وعرق بارد', lang: 'ar' });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.level, 'emergency');
  assert.match(data.line, /١٢٣/);
  assert.ok(data.caveat);
});

// "I am 58" carries no unit after the number and no Arabic possessive before
// it, and it is how most English speakers give an age. Read it as an age.
test('reads an English age written as "I am 58"', () => {
  const read = readStory('I am 58, dry cough for three weeks, about 4 out of 10');
  assert.equal(read.age?.band, '18-64');
});

import { decideRecommendation } from '../functions/api/homz/assess.js';

test('an urgent case never ends in self-care, and an emergency never ends at all', () => {
  const otc = { recommendation: 'otc', dangerous_left: false, differential: [{ condition: 'a', dangerous: false }] };
  assert.equal(decideRecommendation('urgent', otc).recommendation, 'prescription');
  assert.equal(decideRecommendation('emergency', otc).recommendation, 'emergency');
  assert.equal(decideRecommendation('routine', otc).recommendation, 'otc');
});

test('a raise from the clinical check reaches the decision, not only the banner', () => {
  // QA finding: the page said "needs care today" at the top and offered
  // self-care advice below, because the decision read only the pattern screen.
  const otc = { recommendation: 'otc', dangerous_left: false, differential: [{ condition: 'a', dangerous: false }] };
  assert.equal(floorLevel('routine', 'urgent'), 'urgent');
  assert.equal(decideRecommendation(floorLevel('routine', 'urgent'), otc).recommendation, 'prescription');
  // A model may not talk a screen down.
  assert.equal(floorLevel('emergency', 'routine'), 'emergency');
});

test('a differential that still lists something dangerous is not "nothing dangerous left"', () => {
  const shaped = { recommendation: 'otc', dangerous_left: false, differential: [{ condition: 'angina', dangerous: true }] };
  const decision = decideRecommendation('routine', shaped);
  assert.equal(decision.stillDangerous, true);
  assert.equal(decision.recommendation, 'prescription');
  assert.equal(decision.raised, true);
});

import { withholdPrescription } from '../functions/api/homz/assess.js';

test('an urgent case cannot reach a prescription until a clinician has opened it', () => {
  // Main's decision, and the clinical reason: a normal ECG and a negative
  // troponin do not buy a nitrate for exertional chest pain without a face.
  assert.equal(withholdPrescription('urgent', false, false), true);
  assert.equal(withholdPrescription('emergency', false, false), true);
  assert.equal(withholdPrescription('routine', true, false), true);
  // Once a clinician has opened the case, the draft is released.
  assert.equal(withholdPrescription('urgent', false, true), false);
  // A routine case with nothing dangerous left is not held.
  assert.equal(withholdPrescription('routine', false, false), false);
});

import { drugDetailsAllowed } from '../functions/api/homz/assess.js';

test('no drug name or dose until allergies, medicines and a clinician are all there', () => {
  const bare = { intake: { allergies: '', meds: [] } };
  assert.equal(drugDetailsAllowed(bare).allowed, false);
  assert.deepEqual(drugDetailsAllowed(bare).missing, ['allergies', 'medicines', 'clinician']);

  const halfKnown = { intake: { allergies: 'penicillin', meds: [] }, clinician_opened_at: '2026-12-17T00:00:00Z' };
  assert.equal(drugDetailsAllowed(halfKnown).allowed, false);
  assert.deepEqual(drugDetailsAllowed(halfKnown).missing, ['medicines']);

  const full = { intake: { allergies: 'none', meds: ['metformin 500mg'] }, clinician_opened_at: '2026-12-17T00:00:00Z' };
  assert.equal(drugDetailsAllowed(full).allowed, true);
  assert.deepEqual(drugDetailsAllowed(full).missing, []);
});
