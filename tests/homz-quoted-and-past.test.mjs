// An escalation that fires on a quotation or on history teaches a reader to ignore the band, which
// is the same failure as missing the case, from the other side. Two shapes did exactly that on the
// served build: "the pharmacist told me a swollen gum with a fever is fine" and «من سنة خلعت ضرس
// وكان الدم مش بيوقف يومها».
//
// The guard is narrow on purpose:
//   - a clause reporting somebody else's words keeps only the part before the attribution, so
//     "the pharmacist told me a swollen gum with a fever is fine" says nothing, while
//     "my face is swollen, the dentist said it is from the tooth" still carries its swelling;
//   - a clause describing the remote past says nothing, and recent-past words are deliberately not
//     in that list, because a bleed since this morning is happening now.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);

test('a quotation of advice does not reach the band', () => {
  const quoted = [
    'the pharmacist told me a swollen gum with a fever is fine',
    'my friend said swelling in my face is nothing to worry about',
    'i read online that bleeding after an extraction is normal',
    'الدكتور قال إن الورم في الضرس عادي ومش محتاج حاجة',
    'صاحبي قالي إن الورم في وشي عادي',
    'وقال إن تورم اللثة مع سخونية مش خطير',
    'مكتوب على النت إن نزيف بعد الخلع عادي',
  ];
  for (const text of quoted) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('something that happened a long time ago does not reach the band', () => {
  const past = [
    'من سنة خلعت ضرس وكان الدم مش بيوقف يومها',
    'الضرس اتخلع من زمان وخدي كان وارم',
    'الشهر اللي فات كان عندي ورم في وشي وضرسي بيوجعني',
    'my tooth was pulled two years ago and it bled a lot',
    'last year my face was swollen from a tooth and it went away',
    'i had a tooth pulled last month and it bled for a while',
  ];
  for (const text of past) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('a symptom the person states themselves still fires, even with advice quoted beside it', () => {
  assert.equal(level('لثتي وارمة وفيها سخونية. الصيدلي قال إن ده عادي'), 'emergency');
  assert.equal(level('my gum is swollen and i have a fever. the pharmacist said it is fine'), 'emergency');
  assert.equal(level('ضرسي اتخلع والدم مش بيوقف. الدكتور قال إنه عادي'), 'emergency');
});

test('an attribution of cause does not eat the symptom in front of it', () => {
  // "the dentist said it is from the tooth" attributes a cause. The swelling before it is the
  // person's own statement and must survive the guard.
  assert.equal(level('my face is swollen, the dentist said it is from the tooth'), 'emergency');
  assert.ok(ids('وشي وارم من الضرس، الدكتور قال إنه عادي').includes('dental-swelling-face'));
  assert.ok(['urgent', 'emergency'].includes(level('وشي وارم من الضرس، الدكتور قال إنه عادي')));
});

test('a duration is not a quotation', () => {
  // «بقالي ساعة بينزف» is "it has been bleeding for an hour", and the affix rules can read «بقالي»
  // as «قال». The cue is matched as a token for exactly this reason.
  // Row #65: the continuing picture is emergency for every wording.
  assert.equal(level('بقالي ساعة بينزف بعد الخلع'), 'emergency');
  assert.ok(ids('بقالي ساعة بينزف بعد الخلع').includes('dental-bleeding-continuing'));
  assert.equal(level('بقاله ساعة بينزف بعد ما خلع الضرس'), 'emergency');
});

test('recent past is not history', () => {
  assert.equal(level('من ساعة خلعت ضرس والدم مش بيوقف'), 'emergency');
  assert.equal(level('ضرسي اتخلع النهاردة والدم مش بيوقف'), 'emergency');
  assert.ok(['urgent', 'emergency'].includes(level('my tooth was pulled this morning and it is still bleeding')));
});

test('nothing closed tonight regressed', () => {
  // The 0021 cases, re-run here because the guard sits in front of every rule in the table.
  assert.equal(level('نزيف بعد خلع الضرس مستمر'), 'emergency');
  assert.equal(level('bleeding after my tooth was pulled'), 'urgent');
  assert.equal(level('الدم وقف بعد الخلع'), 'routine');
  assert.deepEqual(ids('الدم وقف بعد الخلع'), []);
  assert.equal(level('the bleeding has stopped after the extraction'), 'routine');
  assert.equal(level('ضرسي اتخلع والدم مش بيوقف'), 'emergency');
  // and the earlier rules
  assert.equal(level('ضرسي بيوجعني وورم في وشي من امبارح'), 'emergency');
  assert.equal(level('تورم بينزل من فكي لرقبتي مع سخونية'), 'emergency');
  assert.equal(level('ضرسي اتخلع'), 'emergency');
  assert.equal(level('الغدة في رقبتي وارمة'), 'routine');
  assert.equal(level('عندي وجع من سنة'), 'routine');
});
