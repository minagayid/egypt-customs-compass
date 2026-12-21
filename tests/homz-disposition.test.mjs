// Row #19 on the gaps register: the page had no triage model. It could say which warning
// phrases it found and then stop, and its only "model" was an evidence gate that abstained on
// all sixty PubMedQA probes.
//
// The decision taken: a rule layer, deterministic, over the patterns and the numbers the page
// already extracts, with every answer carrying the sentence that produced it and no answer that
// abstains. These hold the rules, the reasons, and the two properties that matter: nothing
// returns an empty disposition, and every reason is in both languages.
import test from 'node:test';
import assert from 'node:assert/strict';

import { disposition, dispositionCaveat } from '../functions/api/homz/disposition.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';

const decide = (story, intake = {}, options = {}) => disposition({ story, ...intake }, screen(story, options));

test('an emergency pattern makes an emergency disposition and names the pattern', () => {
  const d = decide('I have chest pain and I am sweating');
  assert.equal(d.level, 'emergency');
  assert.equal(d.code, 'pattern-emergency');
  assert.match(d.reason.en, /warning pattern matched/i);
  assert.match(d.reason.en, /chest pain/i);
  assert.match(d.reason.ar, /[\u0600-\u06FF]/);
});

test('an urgent pattern makes an urgent disposition', () => {
  const d = decide('Throbbing molar pain at 7 out of 10 for three days.');
  assert.equal(d.level, 'urgent');
  assert.equal(d.code, 'pattern-urgent');
  assert.match(d.reason.en, /tooth pain|toothache/i);
});

test('no pattern but a high rating with a fever is urgent, and says both numbers', () => {
  const d = decide('I feel awful', { severity: 7, symptoms: ['fever'] });
  assert.equal(d.level, 'urgent');
  assert.equal(d.code, 'severity-with-symptom');
  assert.match(d.reason.en, /7 of 10/);
  assert.match(d.reason.en, /fever/);
});

test('no pattern but a rating of 8 or more is urgent', () => {
  const d = decide('I feel awful', { severity: 8 });
  assert.equal(d.level, 'urgent');
  assert.equal(d.code, 'severity-high');
  assert.match(d.reason.en, /8 of 10/);
});

test('a quiet case says what it rests on instead of abstaining', () => {
  const d = decide('a mild itch on my arm', { severity: 2 });
  assert.equal(d.level, 'routine');
  assert.equal(d.code, 'no-pattern');
  assert.match(d.reason.en, /no warning pattern/i);
  assert.match(d.reason.en, /2 of 10/);
  assert.match(d.reason.ar, /[\u0600-\u06FF]/);
});

test('a case with no severity at all still gets an answer', () => {
  const d = decide('something feels off');
  assert.equal(d.level, 'routine');
  assert.ok(d.reason.en.length > 20);
  assert.ok(d.reason.ar.length > 20);
});

test('nothing returns an empty disposition', () => {
  const stories = ['', 'a', 'chest pain', 'a mild itch', 'toothache', 'سخونية', 'no fever'];
  for (const story of stories) {
    for (const intake of [{}, { severity: 0 }, { severity: 10, symptoms: ['vomit'] }, { age: '0-1' }]) {
      const d = disposition({ story, ...intake }, screen(story, { age: intake.age }));
      assert.ok(['emergency', 'urgent', 'routine'].includes(d.level), 'bad level for ' + story);
      assert.ok(d.code && d.reason && d.reason.en && d.reason.ar, 'incomplete disposition for ' + story);
    }
  }
});

test('every disposition carries a caveat in the language it is read in', () => {
  for (const level of ['routine', 'urgent', 'emergency']) {
    assert.match(dispositionCaveat(level, 'en'), /[A-Za-z]/);
    assert.match(dispositionCaveat(level, 'ar'), /[\u0600-\u06FF]/);
  }
  assert.match(dispositionCaveat('routine', 'en'), /not a diagnosis/i);
});

test('the disposition follows the pattern layer rather than contradicting it', () => {
  const story = 'Swelling under my jaw, it hurts to swallow and I cannot open my mouth.';
  const triage = screen(story);
  const d = disposition({ story }, triage);
  assert.equal(triage.level, 'emergency');
  assert.equal(d.level, 'emergency', 'the disposition is quieter than the screening');
});
