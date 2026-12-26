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

const arStory = 'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين';

test('a throat complaint with an abdominal reading is refused', () => {
  const reading = 'المرضى يشكو من حرارة وتكسير في الجسم | التهاب الزائدة الدودية | التهاب الكلى | التهاب المعدة | صورة أشعة سينية للصدر';
  const out = bodyConsistent(arStory, reading);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'different_part');
  assert.ok(out.read.has('abdomen'));
});

test('a throat complaint with a throat reading passes', () => {
  const reading = 'ألم في الزور مع حرارة | التهاب الحلق | التهاب اللوزتين | مسحة الحلق';
  assert.equal(bodyConsistent(arStory, reading).ok, true);
});

test('the English path is judged the same way', () => {
  const story = 'FICTIONAL: sore throat and fever for two days';
  assert.equal(bodyConsistent(story, 'Sore throat | viral pharyngitis | throat swab').ok, true);
  assert.equal(bodyConsistent(story, 'Chest pain | angina | chest X-ray').ok, false);
});

test('a reading that names no part at all is not refused by this rule', () => {
  /* Brevity is not a misread: the echo guard and the level floor still stand over this, and this
     rule is for the confident wrong body, not for a short answer. */
  const out = bodyConsistent(arStory, 'حرارة بقالي يومين | عدوى فيروسية | فحص دم');
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'no_part_in_the_reading');
});

test('a complaint that names no part is not refused either', () => {
  assert.equal(bodyConsistent('I feel unwell for two days', 'Chest X-ray | pneumonia').ok, true);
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
