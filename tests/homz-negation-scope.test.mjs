// A denial covers the words behind it, including a word that also starts a new statement.
//
// «مفيش رجعت دم» is one denial of one phrase: the person says they did not vomit blood. The
// matcher treated «رجعت» as a terminator, which is right when it opens a report ("no chest pain,
// I am vomiting blood") and wrong when it sits directly behind the cue, because the word itself
// never received a state and the phrase that began on it read as a plain mention. The rule fired
// from inside its own denial, and the phrase was reworded to dodge it, which is the kind of
// workaround that teaches the next person to reword instead of fix.
//
// The guard has to hold in both directions: a denial is silent, and a plain mention still fires.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => (screen(text).matches || []).map((match) => match.id);

test('a phrase that opens on a terminator word is denied when it is denied', () => {
  assert.equal(level('مفيش رجعت دم'), 'routine');
  assert.equal(level('لا يوجد رجعت دم'), 'routine');
  assert.equal(level('من غير رجعت دم'), 'routine');
  assert.equal(level('مفيش رجعت دم مرتين'), 'routine');
  assert.equal(level('no vomiting blood'), 'routine');
  assert.equal(level('no blood in my vomit'), 'routine');
});

test('and the same phrase still fires when it is mentioned plainly', () => {
  assert.equal(level('رجعت دم مرتين النهاردة وحاسس بدوخة'), 'emergency');
  assert.ok(ids('رجعت دم مرتين النهاردة').includes('haematemesis'));
  assert.equal(level('رجع دم'), 'emergency');
  assert.equal(level('I vomited blood twice today'), 'emergency');
});

test('the terminator only keeps a denial that is still pending, it does not reopen one', () => {
  // The denial ended at «صدري», so the second half is a report and the rule has to fire.
  assert.equal(level('مفيش وجع في صدري رجعت دم'), 'emergency');
  // And the original defect this guard was written for stays fixed: a plain mention after a
  // contrast is not silenced by the denial in front of it.
  assert.equal(level('no chest pain, I am vomiting blood'), 'emergency');
  assert.equal(level('مفيش سخونية. عندي وجع في صدري'), 'emergency');
});

test('a denial of a different symptom does not silence the rule beside it', () => {
  assert.equal(level('مفيش سخونية بس رجعت دم'), 'emergency');
  assert.equal(level('no fever but I vomited blood'), 'emergency');
});
