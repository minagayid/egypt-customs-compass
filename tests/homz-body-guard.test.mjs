/* The confident wrong body.
 *
 * On 26 December the served Arabic fixture «حالة خيالية: زوري بيوجعني وسخونية بقالي يومين» (my throat
 * hurts and I have had a fever for two days) came back with a word-for-word correct echo and a
 * differential of appendicitis, kidney infection, pneumonia and meningitis, with a chest X-ray among
 * the tests. The echo guard passed it because the echo was right. This guard reads the reading.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bodyConsistent, bodyParts } from '../lib/homz/body.mjs';
import { readingText } from '../functions/api/homz/assess.js';

/* A shaped reading, the way the routes pass it: the rule reads the conditions, not one flat string. */
const shaped = (summary, rows) => ({ summary, differential: rows.map(([condition, dangerous]) => ({ condition, why: '', dangerous })), tests: [] });

const arStory = 'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين';

test('a throat complaint with an abdominal reading is refused', () => {
  const reading = shaped('حرارة وتكسير في الجسم', [['التهاب الزائدة الدودية', true], ['التهاب الكلى', true], ['التهاب المعدة', false]]);
  const out = bodyConsistent(arStory, reading);
  assert.equal(out.ok, false);
  assert.ok(out.read.has('abdomen'));
});

test('a throat complaint with a throat reading passes', () => {
  const reading = shaped('ألم في الزور مع حرارة', [['التهاب الحلق', false], ['التهاب اللوزتين', true]]);
  assert.equal(bodyConsistent(arStory, reading).ok, true);
});

test('the English path is judged the same way', () => {
  const story = 'FICTIONAL: sore throat and fever for two days';
  assert.equal(bodyConsistent(story, shaped('Sore throat', [['viral pharyngitis', false]])).ok, true);
  assert.equal(bodyConsistent(story, shaped('Chest pain', [['angina', true], ['chest X-ray', false]])).ok, false);
});

/* The test that stops this fix from becoming the next false-refusal bug: the danger in a sore
   throat IS the neck. Peritonsillar abscess, retropharyngeal abscess and deep neck infection are
   the correct differential for «زوري بيوجعني», and a rule that refused them would withhold a right
   answer in the name of catching a wrong one. */
test('a sore throat whose differential is a deep neck infection is shown, not refused', () => {
  const reading = shaped('ألم في الزور مع سخونية', [['خراج حول اللوزتين', true], ['التهاب عميق في الرقبة', true]]);
  const out = bodyConsistent(arStory, reading);
  assert.equal(out.ok, true, 'a correct neck-space reading was refused: ' + out.reason);
});

test('a chest complaint and a heart or lung reading are the same visit', () => {
  assert.equal(bodyConsistent('ألم في الصدر وكحة', shaped('ألم في الصدر', [['التهاب رئوي', true], ['جلطة في القلب', true]])).ok, true);
});

/* The rule reads where the part appears, not just whether it appears. On 26 December one served run
   led with pneumonia and meningitis as dangerous and mentioned strep throat further down, and a rule
   that only asked "does the word appear anywhere" passed it. */
test('a throat named only below a chest-and-head differential is refused', () => {
  const reading = shaped('ألم وحرارة', [['التهاب رئوي', true], ['التهاب السحايا', true], ['التهاب الحلق', false], ['الانفلونزا', false]]);
  const out = bodyConsistent(arStory, reading);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'buried_below_the_leading_edge');
});

test('a throat in the leading edge passes even when a dangerous row is a neck infection', () => {
  const reading = shaped('ألم في الزور', [['خراج حول اللوزتين', true], ['التهاب عميق في الرقبة', true], ['التهاب الحلق', false]]);
  assert.equal(bodyConsistent(arStory, reading).ok, true);
});

test('a reading that names no part at all is not refused by this rule', () => {
  /* Brevity is not a misread: the echo guard and the level floor still stand over this, and this
     rule is for the confident wrong body, not for a short answer. */
  const out = bodyConsistent(arStory, shaped('حرارة بقالي يومين', [['عدوى فيروسية', false]]));
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'no_part_in_the_reading');
});

test('a complaint that names no part is not refused either', () => {
  assert.equal(bodyConsistent('I feel unwell for two days', shaped('Chest X-ray', [['pneumonia', true]])).ok, true);
});

test('readingText is what the guard reads, and it leaves the echo out', () => {
  const shaped = {
    echo: 'زوري بيوجعني',
    summary: 'حرارة وتكسير في الجسم',
    differential: [{ condition: 'التهاب الزائدة الدودية', why: 'ألم في البطن' }],
    tests: [{ test: 'صورة أشعة سينية للصدر', why: 'التهاب رئوي', excludes: [] }],
  };
  const text = readingText(shaped);
  assert.doesNotMatch(text, /زوري/);
  assert.match(text, /الزائدة/);
  assert.equal(bodyParts(text).has('abdomen'), true);
});
