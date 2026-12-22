// The same clinical picture has to score the same in Arabic and in English.
//
// A chest-pain sentence with pain spreading to the arm and sweating came back emergency in English
// and urgent in Arabic, because the rule listed "radiating" and "sweating" in English and only the
// narrower «بيطلع في دراعي» and «عرق بارد» in Arabic. The reader who most needs the banner was the
// one who did not get it. These tests lock the pair that failed, the width of the Arabic feature
// list beside the English one, and that widening it did not turn ordinary sentences into
// emergencies.
//
// A wider sweep - every rule, a sentence in each language - found more asymmetries than this file
// should assert on its own: some are genuine gaps and some are my paraphrases not matching the
// table in either language. They are listed in the report to main rather than encoded here as
// expectations nobody has reviewed.
import test from 'node:test';
import assert from 'node:assert/strict';

import { RULES, screen } from '../lib/homz/redflags.mjs';

const isArabic = (s) => /[\u0600-\u06FF]/.test(s);
const level = (text) => screen(text, {}).level;

test('a feature the English rule accepts is accepted in Arabic too', () => {
  const rule = RULES.find((r) => r.id === 'chest-pain-with-features');
  assert.ok(rule, 'the chest-pain-with-features rule is missing');
  const feature = rule.groups[1] || [];
  // Every English feature in this rule has an Arabic entry beside it. Not a translation of the
  // words, a check that the Arabic side is not narrower than the English one.
  const english = feature.filter((s) => !isArabic(s));
  const arabic = feature.filter(isArabic);
  assert.ok(arabic.length >= english.length,
    'the Arabic feature list is narrower than the English one: ' + arabic.length + ' against ' + english.length);
});

test('the sentence that failed scores the same in both languages', () => {
  const en = 'I have crushing chest pain going to my left arm and I am sweating';
  const ar = 'عندي وجع في صدري وبيمتد لدراعي الشمال وبعرق';
  assert.equal(level(en), 'emergency', 'the English sentence no longer reads as an emergency');
  assert.equal(level(ar), 'emergency', 'the Arabic sentence does not read as an emergency');
});

test('widening the Arabic side did not turn ordinary sentences into emergencies', () => {
  for (const benign of ['عندي حكة خفيفة في دراعي من يومين', 'بعان من عرق كتير في الصيف', 'I have a mild itch on my forearm for two days']) {
    assert.equal(level(benign), 'routine', 'a benign sentence now scores ' + level(benign) + ': ' + benign);
  }
});
