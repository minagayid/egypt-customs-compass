// Review of a5323bb, 21 Dec 19:45, against the standard it was written to.
//
// a5323bb stops a denied symptom from firing, and it does that part well: every phrase in the
// table, denied with five cues in both languages, is silent. But its guard looks back six
// tokens with no sentence boundary, so a negator in one sentence silences a plain mention in
// the next. That is the other direction of the same defect, and the worse one:
//
//   "No fever. Chest pain now."                  came back routine
//   "I do not have a cough. I have chest pain."  came back routine
//   «مفيش سخونية. عندي وجع في صدري»               came back routine
//
// It also does not do what its own message says: "no chest pain, chest pain started an hour
// ago" came back routine, and "not without chest pain" came back routine.
//
// The scope now follows the sentence, the contrast and the affirmation, which is what a
// clinician reads and what the symptom reader in negation.mjs already does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { screen, RULES, normalize } from '../functions/api/homz/redflags.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ids = (text, options) => screen(text, options).matches.map((m) => m.id);

test('a negator in one sentence does not silence a mention in the next', () => {
  for (const text of [
    'No fever. Chest pain now.',
    'I do not have a cough. I have chest pain.',
    'No chest pain yesterday. Today I have chest pain.',
  ]) {
    assert.ok(ids(text).includes('chest-pain'), 'a plain mention was silenced: ' + text);
  }
  assert.ok(ids('مفيش سخونية. عندي وجع في صدري').includes('chest-pain'), 'the Arabic sentence was silenced');
});

test('a denial followed by a plain mention fires', () => {
  assert.ok(ids('no chest pain, chest pain started an hour ago').includes('chest-pain'));
  assert.ok(ids('مفيش وجع في صدري، الوجع رجع').includes('chest-pain'));
});

test('two cues in a row affirm', () => {
  assert.ok(ids('not without chest pain').includes('chest-pain'));
});

test('the denials a5323bb added still hold', () => {
  for (const text of ['No chest pain.', 'Denies chest pain and shortness of breath.', 'Without chest pain, without breathlessness.',
    'No history of chest pain.', 'Never had chest pain.', 'Free of chest pain.', 'Chest pain ruled out.',
    'مفيش وجع في صدري', 'من غير وجع في صدري', 'بدون ضيق نفس', 'مش عندي وجع في صدري', 'لا يوجد نزيف']) {
    assert.equal(screen(text).level, 'routine', 'fired on a denial: ' + text);
  }
});

test('a denial does not silence a different pattern nearby', () => {
  assert.ok(ids('No chest pain, but I am vomiting blood.').includes('bleeding'));
  assert.ok(ids('No chest pain, but the worst headache of my life started suddenly.').includes('sudden-worst-headache'));
  assert.ok(ids('Not sure what it is, but chest pain and sweating.').includes('chest-pain-with-features'));
});

test('the ability phrases are not denials of themselves', () => {
  assert.ok(ids('مش قادر أتنفس').includes('severe-breathlessness'));
});

test('the infant rule reads the same scope', () => {
  assert.equal(ids('No fever, the baby is feeding well.', { age: '0-1' }).includes('infant-fever'), false);
  assert.equal(ids('Fever 38.5 in the baby.', { age: '0-1' }).includes('infant-fever'), true);
  assert.equal(ids('No fever yesterday. Fever 38.5 today.', { age: '0-1' }).includes('infant-fever'), true);
});

test('every phrase in the table is silent when it is denied', () => {
  const cues = new Set(['no', 'not', 'without', 'denies', 'deny', 'negative', 'never', 'none', 'لا', 'مفيش', 'مش', 'بدون', 'من']);
  const failures = [];
  for (const rule of RULES) {
    for (const group of rule.groups) {
      for (const phrase of group) {
        const words = normalize(phrase).split(' ');
        if (words.some((word) => cues.has(word))) continue;
        // A phrase that opens with its own subject cannot take a cue in front of it.
        if (new Set(['i', 'im', 'am', 'my', 'he', 'she', 'they', 'we', 'you', 'your', 'his', 'her', 'their', 'our']).has(words[0])) continue;
        for (const denied of ['no ' + phrase, 'denies ' + phrase, 'without ' + phrase, 'مفيش ' + phrase, 'من غير ' + phrase]) {
          if (ids(denied).includes(rule.id)) failures.push(rule.id + ': ' + denied);
        }
      }
    }
  }
  assert.deepEqual(failures, [], 'phrases that fire inside a denial: ' + failures.slice(0, 5).join(' | '));
});

test('the browser copy of the matcher is the server copy, byte for byte', () => {
  // One module, lib/homz/redflags.mjs, re-exported by both routes; neither keeps a copy.
const oneModule = (file, module) => {
  const code = read(file).split('\n').filter((l) => l.trim() && !l.trim().startsWith('//'));
  assert.equal(code.length, 1, file + ' carries logic of its own: ' + code.join(' | '));
  assert.match(code[0], new RegExp("^export \\* from '.*lib/homz/" + module + "\\.mjs';$"), file + ' re-exports ' + module);
};
  oneModule('atlas-homz/homzdoctor/redflags.mjs', 'redflags');
  oneModule('functions/api/homz/redflags.mjs', 'redflags');
});
