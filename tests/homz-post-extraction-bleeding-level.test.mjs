// Post-extraction bleeding gets one level for the picture, not one level per wording.
//
// Register row #65, 25 December: the same clinical picture - bleeding after an extraction that has
// not stopped - was answered "emergency" for «لسه بينزل دم بعد الخلع» and "needs care today" for
// «النزيف لسه مستمر بعد الخلع». The person reading the second one waits. The register's
// recommendation is one level for every wording, and the safe side is emergency: somebody sent to
// an emergency department unnecessarily loses time; somebody who waits on continuing bleeding can
// lose more.
//
// Two defects sat behind the split, and both are pinned here:
//   - the continuing rule was urgent, so a wording that reached it was quieter than a wording that
//     reached the "will not stop" rule;
//   - "not stopped" read as a denial. The cue opened a scope that swallowed the extraction named
//     after it, so "the bleeding has not stopped after the extraction" came back routine, and
//     "hasn't stopped" did not match any phrase at all because the apostrophe split the word.
//
// The negative half still decides the rule: a bleed that stopped is not this, a normal first-hour
// ooze described without "still" is not this, and a gum that bleeds a little when brushed is not
// this. The floor only ever escalates, and that is held below in both directions.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);

test('every wording of a bleed that has not stopped is an emergency', () => {
  const arabic = [
    'لسه بينزل دم بعد الخلع',
    'النزيف لسه مستمر بعد الخلع',
    'نزيف بعد خلع الضرس مستمر',
    'الدكتور خلع ضرسي والددم مش بيقف',
  ];
  // «لسه الدم بينزل» with no extraction in it is deliberately not in this list: the sentence does
  // not say where the bleeding is, the rules that carry this picture need the extraction, and the
  // table's denial sweep will not accept a phrase that is itself a denial. That is a known limit,
  // written down rather than papered over with a phrase that would make the sweep fail.
  for (const text of arabic) assert.equal(level(text), 'emergency', text);

  const english = [
    'still bleeding after the extraction',
    'the bleeding has not stopped after an extraction',
    "the bleeding hasn't stopped after the extraction",
    'my tooth was pulled and it has not stopped',
    'bleeding after my extraction and it will not stop',
    'my extraction site is still bleeding',
  ];
  for (const text of english) assert.equal(level(text), 'emergency', text);
});

test('the two sentences the register measured now answer the same thing', () => {
  // The exact pair from row #65. If they ever disagree again, the row is back.
  const first = screen('لسه بينزل دم بعد الخلع');
  const second = screen('النزيف لسه مستمر بعد الخلع');
  assert.equal(first.level, 'emergency');
  assert.equal(second.level, 'emergency', 'the wording the register found waiting is quiet again');
  assert.equal(second.level, first.level);
});

test('a bleed that has not stopped is not read as a denial of the bleeding', () => {
  // "not" here denies the stopping, not the bleed. Read as an ordinary denial it silenced the
  // extraction named after it and the sentence came back routine.
  const found = ids('the bleeding has not stopped after an extraction');
  assert.ok(found.includes('dental-bleeding-continuing') || found.includes('dental-bleeding'), 'the sentence matched nothing');
  assert.equal(level('the bleeding has not stopped after an extraction'), 'emergency');
  // And a sentence that really is a denial still is one.
  assert.equal(level('no bleeding after the extraction'), 'routine');
});

test('a plain bleed after an extraction stays urgent, because the sentence does not say it is continuing', () => {
  // This is the line the rule must keep: a normal ooze in the first hour is a dentist-today
  // problem, not an emergency department one. Only the continuing word moves it up.
  assert.equal(level('bleeding after my tooth was pulled'), 'urgent');
  assert.equal(level('نزيف بعد خلع الضرس'), 'urgent');
});

test('the controls stay routine, so the rule cannot fire on everything', () => {
  const controls = [
    'الدم وقف بعد الخلع',
    'the bleeding stopped after the extraction',
    'لثتي بتنزل دم شوية لما أغسل سناني',
    'my gums bleed a little when I brush',
    'my tooth aches when I chew',
    'ضرسي بيوجعني لما اشرب حاجة ساقعة',
  ];
  for (const text of controls) assert.equal(level(text), 'routine', text);
});

test('the floor only escalates: a red flag beside an ordinary complaint still takes the level', () => {
  const withComplaint = 'my tooth aches a bit and the bleeding has not stopped after the extraction';
  assert.equal(level(withComplaint), 'emergency');
  // The same sentence without the flag is routine, so the flag is what moved it.
  assert.equal(level('my tooth aches a bit'), 'routine');
  // And nothing in the table can talk a level down: adding an ordinary detail does not lower it.
  assert.equal(level('my tooth aches a bit and the bleeding has not stopped after the extraction and I have a cold'),
    level(withComplaint));
});
