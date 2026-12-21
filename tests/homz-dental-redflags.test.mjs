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
    ['نزيف بعد خلع الضرس من اربع ساعات', 'emergency'],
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
