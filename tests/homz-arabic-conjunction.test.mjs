// Found while rendering the dental set in Arabic: the loudest sentence on the page went
// quiet because of a letter. Arabic glues "and" onto the next word, and that is how
// people type it, so "ورم في وشي ومش قادر افتح بقي" reached the matcher as one token
// "ومش" that no cue and no phrase knew. The English sentence with the same meaning
// fired; the Arabic one came back routine with nothing matched.
//
// These hold the glued conjunction in both directions: a glued finding still fires, and
// a glued denial still stays silent. The second half matters as much as the first,
// because the cheap fix for the first half is to ignore "و" everywhere, which turns
// «ومفيش ورم» into a swelling.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const ids = (text) => screen(text).matches.map((m) => m.id);
const level = (text) => screen(text).level;

test('a glued conjunction does not silence a dental airway emergency', () => {
  const cases = [
    'ورم في وشي ومش قادر افتح بقي',
    'ورم في وشي ومش قادر ابلع',
    'ورم في وشي ومقفول بقي',
    'ورم في وشي وبقي مش بيفتح',
    'ورم في وشي ومش بيفتح بقي',
  ];
  for (const text of cases) {
    assert.equal(level(text), 'emergency', text + ' → ' + level(text) + ' [' + ids(text) + ']');
    assert.ok(ids(text).includes('dental-airway'), text + ' matched ' + ids(text));
  }
});

test('the same sentences in English, so the two languages agree', () => {
  const cases = [
    ['swelling in my face and I cannot open my mouth', 'dental-airway'],
    ['swelling in my face and I cannot swallow', 'dental-airway'],
    ['my face is swollen and my jaw is locked', 'dental-airway'],
  ];
  for (const [text, id] of cases) {
    assert.ok(ids(text).includes(id), text + ' matched ' + ids(text));
  }
});

test('a glued conjunction does not silence a jaw fracture', () => {
  assert.equal(level('وقعت على وشي والفك مكسور'), 'emergency');
  assert.ok(ids('وقعت على وشي والفك مكسور').includes('dental-jaw-fracture'));
  assert.ok(ids('I fell on my face and my jaw is broken').includes('dental-jaw-fracture'));
});

test('a glued denial still stays silent', () => {
  const silent = [
    'ومفيش ورم',
    'مفيش ورم',
    'عندي وجع في ضرسي ومفيش ورم',
    'الدم وقف',
    'ورم في وشي ومفيش سخونية',
  ];
  for (const text of silent) {
    assert.equal(level(text), 'routine', text + ' → ' + level(text) + ' [' + ids(text) + ']');
  }
});

test('a glued denial does not silence a separate finding in the same sentence', () => {
  // The swelling is denied; the knocked-out tooth is not. One denial covers its own
  // clause, not the whole sentence.
  const text = 'ومفيش ورم، بس سني اتخلع بالكامل';
  assert.equal(level(text), 'emergency', text + ' → ' + level(text));
  assert.ok(ids(text).includes('dental-avulsion'));
});
