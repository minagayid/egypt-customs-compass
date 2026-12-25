// The mutation audit, 21 December: six dental cases to the served page, five came back routine
// with no pattern matched. A spreading facial infection with a fever, swelling under the jaw with
// trismus, bleeding after an extraction that would not stop, a knocked-out front tooth, and a
// throbbing molar. Only the generic chest-pain case fired.
//
// A dental product that calls a spreading dental infection routine is the worst output on the
// site: it looks like an answer, so the person stops asking. These hold the dental set in both
// languages, in both directions, and hold the one time-critical line: a knocked-out tooth is
// only saved inside the hour.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const ids = (text, options) => screen(text, options).matches.map((m) => m.id);
const level = (text) => screen(text).level;

test('the five dental cases the audit found are not routine any more', () => {
  const cases = [
    ['My face is swelling and I have a fever of 39 with toothache.', 'emergency'],
    ['Swelling under my jaw, it hurts to swallow and I cannot open my mouth.', 'emergency'],
    ['Heavy bleeding after my extraction that will not stop even with pressure.', 'emergency'],
    ['My front tooth was knocked out whole and my lip is cut.', 'emergency'],
    ['Throbbing molar pain at 7 out of 10 for three days.', 'urgent'],
  ];
  for (const [text, want] of cases) {
    assert.equal(level(text), want, text + ' → ' + level(text) + ', expected ' + want);
  }
});

test('the same cases in Arabic', () => {
  const cases = [
    ['وشي وارم وعندي سخونية ٣٩ وضرسي بيوجعني', 'emergency'],
    ['ورم تحت الفك، البلع صعب ومش قادر أفتح بقي', 'emergency'],
    ['نزيف بعد الخلع والدم مش بيوقف', 'emergency'],
    ['سني اتخلع بالكامل وشفايفي مقطوعة', 'emergency'],
    ['وجع شديد في الضرس من تلات ايام', 'urgent'],
  ];
  for (const [text, want] of cases) {
    assert.equal(level(text), want, text + ' → ' + level(text) + ', expected ' + want);
  }
});

test('the other dental emergencies in the brief fire too', () => {
  assert.equal(level('Swelling that closes my eye.'), 'emergency');
  assert.equal(level('The swelling is spreading down my neck.'), 'emergency');
  assert.equal(level('My jaw is broken after I was hit in the face.'), 'emergency');
  assert.equal(level('My tooth was pushed into my gum when I fell.'), 'emergency');
  assert.equal(level('A broken tooth with the nerve exposed.'), 'urgent');
  assert.equal(level('The toothache wakes me at night.'), 'urgent');
});

test('a knocked-out tooth says what to do inside the hour', () => {
  const match = screen('My front tooth was knocked out whole.').matches.find((m) => m.id === 'dental-avulsion');
  assert.ok(match, 'the avulsion rule did not fire');
  assert.match(match.en, /within the hour/);
  assert.match(match.ar, /ساعة/);
});

test('a denial of a dental sign stays silent', () => {
  const denied = [
    'No swelling in my face.', 'There is no swelling and no fever.', 'The bleeding stopped.',
    'The bleeding has stopped.', 'No tooth was knocked out.', 'My jaw is not broken.',
    'مفيش ورم في وشي', 'الدم وقف', 'مفيش نزيف', 'الفك مش مكسور',
  ];
  for (const text of denied) {
    assert.equal(level(text), 'routine', 'fired on a denial: ' + text + ' → ' + ids(text).join(','));
  }
});

test('a mild toothache is not escalated', () => {
  for (const text of ['a mild toothache', 'I have a slight toothache', 'my tooth hurts a little', 'وجع خفيف في سني']) {
    assert.equal(level(text), 'routine', 'a mild complaint was escalated: ' + text);
  }
});

test('a spreading infection is not silenced by a denial of something else beside it', () => {
  assert.equal(level('No fever, but my face is swelling and my jaw is locked.'), 'emergency');
});

// QA's six cases on the served app, 21 December: four right, two wrong, both dental and both
// phrased the way a person actually types. A post-extraction bleed that has not stopped for
// four hours, and an abscess with the face already swollen — the same condition the spreading
// rule catches when the person happens to say "spreading".
test('the two dental cases QA found are emergencies now', () => {
  const cases = [
    'bleeding after a tooth extraction that has not stopped for four hours',
    'I have a dental abscess and my face is swollen',
  ];
  for (const text of cases) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
  assert.ok(ids('bleeding after a tooth extraction that has not stopped for four hours').includes('dental-bleeding'));
  assert.ok(ids('I have a dental abscess and my face is swollen').includes('dental-abscess-swelling'));
});

test('the same two in Arabic, including the glued conjunction', () => {
  const cases = [
    ['نزيف بعد خلع الضرس من اربع ساعات ومش بيوقف', 'emergency'],
    ['عندي خراج في الضرس ووشي وارم', 'emergency'],
    ['عندي خراج في الضرس', 'urgent'],
  ];
  for (const [text, want] of cases) {
    assert.equal(level(text), want, text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
  assert.ok(ids('عندي خراج في الضرس ووشي وارم').includes('dental-abscess-swelling'));
});

test('an abscess alone is a case for care today, not a routine one', () => {
  assert.equal(level('I have a dental abscess'), 'urgent');
  assert.equal(level('tooth abscess under my molar'), 'urgent');
  assert.ok(ids('I have a dental abscess').includes('dental-abscess'));
});

test('the denials stay silent on both new patterns', () => {
  const silent = [
    'no dental abscess',
    'I do not have an abscess',
    'no bleeding after the extraction',
    'the bleeding stopped after the extraction',
    'مفيش خراج',
    'ورم في وشي ومفيش خراج',
    'الدم وقف بعد الخلع',
  ];
  for (const text of silent) {
    assert.equal(level(text), 'routine', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
});

// The same emergency, four ways in each language, because a rule written against one sentence
// only ever catches that sentence. Three reports in one evening proved it: "bleeding after a
// tooth extraction that has not stopped for four hours", then "I had a tooth extracted and I
// still cannot stop the bleeding", each missed by the fix written for the one before.
test('post-extraction bleeding is a pattern, not a sentence', () => {
  const english = [
    'I had a tooth extracted and I still cannot stop the bleeding',
    'bleeding after a tooth extraction that has not stopped for four hours',
    'Heavy bleeding after my extraction that will not stop even with pressure',
    'I had a tooth out yesterday and it keeps bleeding',
    'after the tooth came out the bleeding has not stopped',
    'my tooth was pulled and the bleeding will not stop',
  ];
  for (const text of english) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
    assert.ok(ids(text).includes('dental-bleeding'), text + ' matched ' + ids(text));
  }
  const arabic = [
    'نزيف بعد الخلع والدم مش بيوقف',
    'شلت الضرس ولسه بينزف ومش قادر أوقف',
    'بعد الخلع لسه بينزل دم',
    'الضرس اتخلع من امبارح ولسه بينزف',
  ];
  for (const text of arabic) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
    assert.ok(ids(text).includes('dental-bleeding'), text + ' matched ' + ids(text));
  }
});

test('the variants between the two reported sentences, each with an extraction', () => {
  const english = [
    'I had a tooth extracted and I still cannot stop the bleeding',
    'I had a tooth extracted and it will not stop bleeding',
    'I had a tooth extracted and I cannot get it to stop',
    'I had a tooth extracted and it keeps bleeding',
    'I had a tooth extracted and it is still bleeding hours later',
    'The bleeding will not stop after they pulled my tooth.',
  ];
  for (const text of english) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
  const arabic = [
    'شلت الضرس والدم مش بيوقف',
    'شلت الضرس ولسه بينزل دم',
    'شلت الضرس ومش قادر أوقفه',
    'بعد الخلع لسه بينزف',
  ];
  for (const text of arabic) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
});

test('a bleed that stopped, or was denied, stays silent in both languages', () => {
  const silent = [
    'the bleeding stopped after the extraction',
    'no bleeding after the extraction',
    'الدم وقف بعد الخلع',
    'مفيش نزيف بعد الخلع',
  ];
  for (const text of silent) {
    assert.equal(level(text), 'routine', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
});

test('an uncontrolled bleed with no extraction named is an emergency, not routine', () => {
  // The person may simply not have said where it is coming from; "it will not stop" on its own
  // is not something to leave at routine.
  assert.equal(level('I cut my finger and it will not stop bleeding'), 'emergency');
  assert.ok(ids('I cut my finger and it will not stop bleeding').includes('bleeding-uncontrolled'));
});

// The third phrasing of the night: «عندي خراج ووجهي بدأ يتورم» came back urgent, because the
// table held the noun «تورم» and the sentence used the verb «يتورم». An abscess with a face
// that is beginning to swell is the emergency the table already catches when someone says
// «وارم», so the swelling half now takes the verb, the participle and the English forms too.
test('an abscess with swelling is an emergency in every form the person might use', () => {
  const cases = [
    'عندي خراج ووجهي بدأ يتورم',
    'عندي خراج ووشي بدأ يتورم',
    'عندي خراج ووجهي متورم',
    'my face began to swell and I have a tooth abscess',
    'my cheek is puffy and I have an abscess',
    'my face is swelling and I have an abscess',
  ];
  for (const text of cases) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
    assert.ok(ids(text).includes('dental-abscess-swelling'), text + ' matched ' + ids(text));
  }
});

test('an abscess on its own is urgent, and a denied swelling does not lift it', () => {
  assert.equal(level('I have an abscess'), 'urgent');
  assert.equal(level('I have an abscess but no swelling'), 'urgent');
  assert.equal(level('عندي خراج ومفيش ورم'), 'urgent');
  assert.equal(level('no abscess'), 'routine');
});

// The 21:07 batch from live testing, run as a set rather than a sentence at a time. Four of the
// six reported misses were already fixed by 0008 and only looked broken because the served build
// predated it; three were real. They are here so the whole batch is held, not the ones that
// happened to fail last.
test('the 21:07 batch: every sentence the room sent, in the state the table is in', () => {
  const fired = [
    'The bleeding will not stop after they pulled my tooth.',
    'I have a tooth abscess and my face is swelling.',
    'سني وقع بالكامل بعد خبطة.',
    'My face is swelling and I cannot swallow.',
    'I had a tooth extracted and I still cannot stop the bleeding.',
    'I cannot get the bleeding to stop after my tooth was pulled.',
    'بعد خلع الضرس، الدم مش بيقف.',
    'I have a dental abscess and the swelling has spread to my cheek.',
    'عندي خراج ووجهي بدأ يتورم.',
    'A blow knocked my tooth out.',
  ];
  for (const text of fired) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
});

test('spread to the cheek is the same emergency as a swelling face', () => {
  assert.ok(ids('I have a dental abscess and the swelling has spread to my cheek').includes('dental-abscess-swelling'));
  assert.ok(ids('الخراج عامل تورم في وشي والورم وصل لخدي').includes('dental-abscess-swelling'));
});

test('an avulsion is the event, not one phrase for it', () => {
  const cases = [
    'A blow knocked my tooth out.',
    'My tooth got knocked out playing football.',
    'knocked out my tooth in a fall',
    'tooth came out after a blow',
  ];
  for (const text of cases) {
    assert.ok(ids(text).includes('dental-avulsion'), text + ' matched ' + ids(text));
  }
});
