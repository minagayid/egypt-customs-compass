// Checks the ProCAD copy files against English, so a missing translation is loud rather than silent.
//
// Two failures this catches, both live when it was written: a language carrying a key English does not
// have (svg_desc and svg_title in all six), and a language whose value is still the English string.
// The second is the one that matters on a page: a German visitor reading an English sentence is worse
// than a visible gap, because nothing signals it.
//
// An allowlist exists because a few strings are legitimately identical across languages - a calliper
// size is a calliper size - and pretending otherwise would push translators into inventing words.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const LANGS = ['ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'];

/* Per key and language: values that are the same in both languages for a reason. Spanish "No" is the
   same word, which is why it is recorded here rather than translated into something nobody would write. */
export const SAME_AS_ENGLISH_ALLOWED_LANGS = {
  no: ['es'],
};

export const SAME_AS_ENGLISH_ALLOWED = {
  m1: 'M1 is a calliper size, not a word',
  m2: 'M2 is a calliper size, not a word',
  m3: 'M3 is a calliper size, not a word',
  m4: 'M4 is a calliper size, not a word',
  m5: 'M5 is a calliper size, not a word',
  m6: 'M6 is a calliper size, not a word',
  svgname: 'the exported file name, atlas-section.svg, is not translated',
  ang_label: 'Angulation is the same word in German and French',
};

const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');

const PLACEHOLDER = /\{[a-zA-Z0-9_]+\}/g;
const placeholders = (value) => (String(value).match(PLACEHOLDER) || []).sort().join(',');

export function checkCopy({ english, languages, allowed = SAME_AS_ENGLISH_ALLOWED }) {
  const problems = [];
  const enKeys = Object.keys(english);
  for (const [lang, table] of Object.entries(languages)) {
    for (const key of Object.keys(table)) if (!enKeys.includes(key)) problems.push({ lang, key, problem: 'key not in English' });
    for (const key of enKeys) {
      if (!(key in table)) { problems.push({ lang, key, problem: 'missing key' }); continue; }
      const value = String(table[key]);
      if (!value.trim()) problems.push({ lang, key, problem: 'empty value' });
      const allowedHere = Boolean(allowed[key]) || (SAME_AS_ENGLISH_ALLOWED_LANGS[key] || []).includes(lang);
      if (value === String(english[key]) && !allowedHere) problems.push({ lang, key, problem: 'identical to English' });
      if (placeholders(value) !== placeholders(english[key])) problems.push({ lang, key, problem: 'placeholders differ: ' + placeholders(english[key]) + ' vs ' + placeholders(value) });
    }
  }
  return problems;
}

export function loadCopy(dir) {
  const read = (lang) => JSON.parse(readFileSync(new URL(dir + lang + '.json', import.meta.url), 'utf8'));
  return { english: read('en'), languages: Object.fromEntries(LANGS.map((lang) => [lang, read(lang)])) };
}

/* Every machine translation is recorded with the exact string it produced. A translator editing one of
   these must update the record; if the file and the record disagree this fails, so nobody inherits a
   file that looks reviewed when it is not. */
export function checkManifest({ english, languages, manifest }) {
  const problems = [];
  for (const entry of manifest.entries || []) {
    const id = entry.lang + ':' + entry.key;
    const actual = languages[entry.lang] ? languages[entry.lang][entry.key] : undefined;
    if (actual === undefined) { problems.push({ id, problem: 'recorded machine translation is missing from the file' }); continue; }
    if (String(actual) !== String(entry.value)) problems.push({ id, problem: 'the file changed without the machine-translation record being updated' });
    if (entry.sha256 && sha256(actual) !== entry.sha256) problems.push({ id, problem: 'digest mismatch against the record' });
    if (String(actual) === String(english[entry.key])) problems.push({ id, problem: 'recorded as translated but the value is still English' });
    if (entry.reviewed !== false && entry.reviewed !== true) problems.push({ id, problem: 'record must say reviewed true or false' });
  }
  return problems;
}
