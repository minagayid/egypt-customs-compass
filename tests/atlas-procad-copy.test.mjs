// The ProCAD copy files, checked against English. The pending translations are a known state, so the
// test asserts the state rather than pretending it is finished.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, SAME_AS_ENGLISH_ALLOWED, checkCopy, checkManifest } from '../tools/check-procad-copy.mjs';

const read = (lang) => JSON.parse(readFileSync(new URL('../atlas-copy/procad/' + lang + '.json', import.meta.url), 'utf8'));
const english = read('en');
const languages = Object.fromEntries(LANGS.map((lang) => [lang, read(lang)]));

test('every language has exactly the English key set', () => {
  for (const lang of LANGS) {
    const extra = Object.keys(languages[lang]).filter((key) => !(key in english));
    const missing = Object.keys(english).filter((key) => !(key in languages[lang]));
    assert.deepEqual(extra, [], lang + ' has keys English does not: ' + extra.join(', '));
    assert.deepEqual(missing, [], lang + ' is missing: ' + missing.join(', '));
  }
});

test('no value is still the English string except where the allowlist says it may be', () => {
  const problems = checkCopy({ english, languages }).filter((p) => p.problem === 'identical to English');
  assert.deepEqual(problems.map((p) => p.lang + ':' + p.key), []);
});

const manifest = JSON.parse(readFileSync(new URL('../atlas-copy/procad/MACHINE-TRANSLATED.json', import.meta.url), 'utf8'));

test('every machine translation is recorded, unreviewed, and matches the file exactly', () => {
  assert.equal(manifest.entries.length, 12);
  for (const entry of manifest.entries) {
    assert.equal(entry.reviewed, false, entry.lang + ':' + entry.key + ' claims to be reviewed');
    assert.equal(languages[entry.lang][entry.key], entry.value);
  }
  assert.deepEqual(checkManifest({ english, languages, manifest }), []);
});

test('editing a machine translation without updating the record fails', () => {
  const edited = JSON.parse(JSON.stringify(languages));
  edited.de.example = 'Beispielnetz wiederhergestellt';
  const problems = checkManifest({ english, languages: edited, manifest });
  assert.ok(problems.some((p) => p.id === 'de:example' && /without the machine-translation record/.test(p.problem)));
});

test('placeholders survive translation in every language', () => {
  const problems = checkCopy({ english, languages }).filter((p) => p.problem.startsWith('placeholders'));
  assert.deepEqual(problems, []);
});

test('no value is empty', () => {
  const problems = checkCopy({ english, languages }).filter((p) => p.problem === 'empty value');
  assert.deepEqual(problems, []);
});

test('the checker catches a missing key, an extra key, an English value and a lost placeholder', () => {
  const broken = {
    english: { a: 'Hello {name}', b: 'Yes', d: 'Open' },
    languages: { de: { a: 'Hallo', b: 'Yes', c: 'Ja' } },
  };
  const problems = checkCopy({ ...broken, allowed: {} });
  assert.ok(problems.some((p) => p.problem === 'missing key' && p.key === 'd'));
  assert.ok(problems.some((p) => p.problem === 'key not in English' && p.key === 'c'));
  assert.ok(problems.some((p) => p.problem === 'identical to English' && p.key === 'b'));
  assert.ok(problems.some((p) => p.problem.startsWith('placeholders') && p.key === 'a'));
});

test('the allowlist is short and each entry says why', () => {
  assert.ok(Object.keys(SAME_AS_ENGLISH_ALLOWED).length <= 8);
  for (const [key, reason] of Object.entries(SAME_AS_ENGLISH_ALLOWED)) assert.ok(reason && reason.length > 10, key);
});
