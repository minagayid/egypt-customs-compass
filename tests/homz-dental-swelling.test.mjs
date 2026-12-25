// Facial swelling with a bad tooth, without a fever and without an airway sign, came back routine.
// The existing dental rules are conjunctions: swelling needs a fever, an airway word, or the word
// "abscess" before anything fires, and "my face is swollen and this tooth hurts" has none of them.
//
// The rule added for that is `dental-swelling-face`. It was ours, at urgent; on 25 December it went to
// emergency because SDCEP puts "oro-facial swelling that is significant and worsening" in Emergency
// Care, and the rule may never be quieter than its source. The comment below is kept as it was written.
// a guideline's. Its value is as much in what it refuses to fire on as in what it catches: swelling
// of the gum alone, a lip, a gland, a cheek swollen by a blow. A flag that fires on those teaches a
// reader to ignore it, so the negative half of this file is the half that decides the rule.
//
// It is a rule layer, so it only ever escalates: a fever, an airway word or an abscess still takes
// the case to emergency, and the tests below hold that in both directions.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text, options) => screen(text, options).level;
const ids = (text, options) => screen(text, options).matches.map((m) => m.id);

test('the rule is in the table, at emergency, and says what it is for', () => {
  const { matches } = screen('my face is swollen and my tooth hurts');
  const rule = matches.find((m) => m.id === 'dental-swelling-face');
  assert.ok(rule, 'the rule did not match a face swelling with a tooth');
  assert.equal(rule.level, 'emergency');
  assert.match(rule.en, /face, cheek or jaw/);
  assert.match(rule.ar, /الوش أو الخد أو الفك/);
});

// The three sentences that started this, kept as the record of what changed and what did not.
test('the sentence that came back routine is an emergency now', () => {
  assert.equal(level('ضرسي بيوجعني وورم في وشي من امبارح'), 'emergency');
});

test('a face swelling with a mouth that will not open is still an emergency, not urgent', () => {
  assert.equal(level('حشو في الضرس الشمال تحت وورم في وشي ومش قادر افتح بقي'), 'emergency');
  assert.ok(ids('حشو في الضرس الشمال تحت وورم في وشي ومش قادر افتح بقي').includes('dental-airway'));
});

test('a swelling around the tooth itself, with no face in it, stays routine', () => {
  // "ووري حواليه" is a misspelling of ورم, and it describes swelling around the tooth, not of the
  // face. This rule is about the face, cheek and jaw, so the swelling word here is not recognised.
  //
  // The sentence is urgent anyway, and not because of that word: it ends «ومش قادر افتح بقي», and a
  // mouth that will not open is trismus, which now has its own rule at urgent. The old expectation
  // was routine and it was the record of a miss — the only reason nothing flagged was that the
  // mouth-opening phrase was reachable only through the airway rule, which needed a swelling word
  // the typo had broken. A red flag that depends on a different typo being spelled correctly is not
  // a red flag, so the trismus rule stands on the phrase alone.
  assert.equal(level('حشو في الضرس الشمال تحت، ووري حواليه من امبارح بالليل ومش قادر افتح بقي'), 'urgent');
  assert.ok(ids('حشو في الضرس الشمال تحت، ووري حواليه من امبارح بالليل ومش قادر افتح بقي').includes('trismus'));
});

test('a broken tooth with a swollen face is the dental rule, not an adrenaline rule', () => {
  // This sentence came back emergency for one build, and the rule that fired was anaphylaxis: the
  // Arabic group carried plain facial swelling with no allergy context anywhere in the sentence.
  // A person told to use an adrenaline pen for a dental abscess has been badly served, and the
  // quieter answer was the right one. Facial swelling now belongs here, at urgent, unless an
  // allergy context comes with it.
  assert.equal(level('ضرسي مكسور ووشي بقى وارم'), 'emergency');
  assert.ok(ids('ضرسي مكسور ووشي بقى وارم').includes('dental-swelling-face'));
  assert.ok(!ids('ضرسي مكسور ووشي بقى وارم').includes('anaphylaxis'));
});

test('Arabic: a face, cheek or jaw swelling with a dental word is an emergency', () => {
  const positives = [
    'ضرسي بيوجعني وورم في وشي من امبارح',
    'عندي ورم في خدي والضرس وجعني',
    'وجهي وارم من الضرس',
    'الفك وارم وعندي سن مكسور',
    'الوش وارم واللثة فيها صديد',
    'خدي متورم وحشوة الضرس بتوجعني',
    'ورم تحت الفك وبضرسي وجع',
    'وشي متورم من امبارح وسني بيعورني',
    'عندي ألم في الضرس وورم في الوش',
    'فكي وارم ومحتاج دكتور أسنان',
    'ورم في وجهي من ناحية الضرس',
    'الضرس مخلوع ووشي متورم',
    'ورم تحت بقي وسني بيوجعني',
  ];
  for (const text of positives) {
    assert.equal(level(text), 'emergency', text + ' came back ' + level(text));
  }
});

test('Arabic: gum, lip, gland and blow are not this rule', () => {
  const negatives = [
    'ورم في اللثة بس والضرس مش بيوجعني',
    'اللثة وارمة عند الضرس',
    'لثتي وارمة من التفريش',
    'عندي حبة في شفتي',
    'الغدة في رقبتي وارمة',
    'خدي وارم من الخبطة',
    'مفيش ورم في وشي، بس ضرسي بيوجعني',
    'ضرسي بيوجعني من غير ورم',
    'عندي حشو قديم ومفيش تورم',
  ];
  for (const text of negatives) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('English: a face, cheek or jaw swelling with a dental word is an emergency', () => {
  const positives = [
    'my face is swollen and my tooth hurts',
    'my cheek is swollen and the tooth under it aches',
    'swelling in my face since yesterday, bad molar',
    'my jaw is swollen and i have a toothache',
    'swollen cheek, the filling fell out',
    'facial swelling with a bad tooth',
    'swelling under my jaw and a broken tooth',
    'my face swelled up and my gums are sore',
    'my cheek is swelling around a bad tooth',
    'my face is swollen, the dentist said it is from the tooth',
    'swelling of my jaw on the left side, wisdom tooth coming through',
    'my face has swollen and there is a cavity in that molar',
    'swollen face and a tooth that hurts when i bite',
  ];
  for (const text of positives) {
    assert.equal(level(text), 'emergency', text + ' came back ' + level(text));
  }
});

test('English: gum, lip, gland and blow are not this rule', () => {
  const negatives = [
    'my gums are swollen around a tooth',
    'swollen gum on the left side',
    'a bump on my lip',
    'my gland is swollen',
    'swollen lymph node in my neck',
    'my cheek is swollen from a blow',
    'no swelling in my face, but my tooth hurts',
    'my tooth hurts, no swelling',
  ];
  for (const text of negatives) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('the emergencies still outrank the new rule', () => {
  assert.equal(level('ورم في وشي وسخونية وضرسي بيوجعني'), 'emergency');
  assert.equal(level('my face is swollen and i have a fever with a bad tooth'), 'emergency');
  assert.equal(level('my face is swollen and i cannot open my mouth'), 'emergency');
  assert.equal(level('ورم في وشي ومش قادر أتنفس'), 'emergency');
  assert.equal(level('swelling of my face on the side of the abscess'), 'emergency');
  assert.equal(level('خراج في الضرس وورم في وشي'), 'emergency');
  assert.equal(level('خدي وارم وفي خراج في الضرس'), 'emergency');
  assert.equal(level('my cheek is swollen, i have an abscess in a tooth'), 'emergency');
  assert.equal(level('swelling of my face on the side of the abscess'), 'emergency');
});

test('a negation in front of the swelling does not fire the rule', () => {
  assert.equal(level('مفيش ورم في وشي بس الضرس بيوجعني'), 'routine');
  assert.equal(level('there is no swelling in my face, just a toothache'), 'routine');
  assert.ok(!ids('there is no swelling in my face, just a toothache').includes('dental-swelling-face'));
});
