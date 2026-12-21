// The same complaint in two inflections got two answers: "اللثة وارمة وسخونية" was an emergency and
// "لثتي وارمة وفيها سخونية" was routine. The fever rule, the airway rule and the abscess rule
// carried «اللثة وارمة» and «ورم في اللثة» and not the possessive forms, so the person who said
// "my gum" instead of "the gum" was told there was no hurry.
//
// Each test below runs the pair side by side and asserts three things: that they agree, and what
// they agree on. Agreement alone would pass if both were wrong.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;

const PAIRS = [
  // fever: the spreading-infection rule
  ['اللثة وارمة وسخونية', 'لثتي وارمة وفيها سخونية', 'emergency'],
  ['ورم في اللثة وسخونية', 'ورم في لثتي وسخونية', 'emergency'],
  ['ورم حوالين الضرس وسخونية', 'ورم حوالين ضرسي وسخونية', 'emergency'],
  ['ورم فوق الضرس وسخونية', 'ورم فوق ضرسي وسخونية', 'emergency'],
  // airway: the mouth that will not open
  ['اللثة وارمة ومش قادر افتح بقي', 'لثتي وارمة ومش قادر افتح بقي', 'emergency'],
  ['ورم حوالين الضرس ومش قادر أبلع', 'ورم حوالين ضرسي ومش قادر أبلع', 'emergency'],
  // abscess: the word itself carries the level
  ['ورم في اللثة وخراج', 'ورم في لثتي وخراج', 'urgent'],
  ['ورم حوالين الضرس وفي خراج', 'ورم حوالين ضرسي وفي خراج', 'urgent'],
];

test('the definite and the possessive phrasing agree, and agree on the right level', () => {
  for (const [definite, possessive, expected] of PAIRS) {
    const a = level(definite);
    const b = level(possessive);
    assert.equal(a, expected, definite + ' came back ' + a);
    assert.equal(b, expected, possessive + ' came back ' + b);
    assert.equal(a, b, definite + ' and ' + possessive + ' disagree');
  }
});

test('the possessive alone still does not escalate without a second sign', () => {
  // Widening what the table can see must not turn a gum swelling on its own into an emergency.
  assert.equal(level('لثتي وارمة'), 'routine');
  assert.equal(level('ورم في لثتي'), 'routine');
  assert.equal(level('ورم حوالين ضرسي'), 'routine');
  assert.equal(level('ورم فوق ضرسي من امبارح'), 'routine');
});

test('the possessive with pain is the local rule, as the definite form is', () => {
  assert.equal(level('لثتي وارمة وبتوجعني'), level('اللثة وارمة وبتوجعني'));
  assert.equal(level('لثتي وارمة وبتوجعني'), 'urgent');
  assert.equal(level('ورم حوالين ضرسي وبيوجعني'), 'urgent');
});
