// A false label next to a true one is still false. «الخراج عامل تورم في وشي» matches the dental
// abscess rule and the medicine-or-food reaction rule, because facial swelling is both. The level
// and the reason came from the dental rule and were right; the printed pattern list named the
// generic cause as well, and a clinician reading "medicine or food reaction" beside a dental
// abscess is being told something that is not true.
//
// The fix is in the list, not in the rule.
//
// That judgement changed on 23 December 2026. The anaphylaxis rule no longer carries plain facial
// or lip swelling at all: an adrenaline instruction firing on a dental abscess is a worse failure
// than a quiet anaphylaxis, and the face and the lips now reach that rule only with an allergy
// beside them, at urgent from the dental and lip rules otherwise. This comment said the opposite
// for most of a day, and a comment that contradicts the table underneath it is how a future reader
// undoes a fix.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const { listedPatterns } = await import('../atlas-homz/homzdoctor/render.js');

const match = (id, en, ar) => ({ id, en, ar });

test('a specific dental rule hides the generic reaction rule beside it', () => {
  const listed = listedPatterns([
    match('dental-abscess-swelling', 'a dental abscess with swelling of the face or cheek', 'خراج سنّي مع ورم'),
    match('anaphylaxis', 'swelling of the face, tongue or throat', 'تورم في الوش أو اللسان أو الزور'),
  ]);
  assert.deepEqual(listed, ['a dental abscess with swelling of the face or cheek']);
});

test('the generic rule is still listed when it is the only thing that matched', () => {
  const listed = listedPatterns([
    match('anaphylaxis', 'swelling of the face, tongue or throat', 'تورم في الوش أو اللسان أو الزور'),
  ]);
  assert.deepEqual(listed, ['swelling of the face, tongue or throat']);
});

test('two dental rules beside each other are both listed', () => {
  const listed = listedPatterns([
    match('dental-abscess-swelling', 'abscess with swelling', 'خراج مع ورم'),
    match('dental-abscess', 'a dental abscess', 'خراج سنّي'),
    match('anaphylaxis', 'medicine or food reaction', 'حساسية'),
  ]);
  assert.deepEqual(listed, ['abscess with swelling', 'a dental abscess']);
});

test('a non-dental specific rule does not hide the generic one', () => {
  const listed = listedPatterns([
    match('stroke-signs', 'face drooping or slurred speech', 'شلل أو كلام متلخبط'),
    match('anaphylaxis', 'medicine or food reaction', 'حساسية'),
  ]);
  assert.equal(listed.length, 2);
});
