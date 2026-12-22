const TESTS = new URL('./', import.meta.url);

// The sentence extractor behind the corpus test, in its own module so a second test can prove what
// it refuses without running the corpus test as a side effect of importing it.
import { readFileSync, readdirSync } from 'node:fs';

/**
 * Whether a string literal is a sentence a person would type, rather than source code that happens
 * to be quoted.
 *
 * The first version of this file walked every .mjs in tests/ and took any literal with a space in
 * it. That reads other projects' assertions and XSS fixtures as clinical sentences: the corpus
 * grew fragments of JavaScript, and the snapshot recorded them as prose. A measurement that reads
 * source code as sentences is measuring the wrong thing, which is the failure this whole file
 * exists to catch.
 *
 * So: literals only from the HomzDoctor tests, and only when the literal looks like prose — at
 * least two words, every word carrying a letter or a digit, no code punctuation, and a majority of
 * characters that are letters. Apostrophes are allowed because English prose has them; quotes,
 * brackets, operators and semicolons are not.
 */
const SENTENCE_FILES = /^(homz|homzdoctor).*\.test\.mjs$/;
const CODE_PUNCTUATION = /["`(){}[\]<>=;:*\\/|&^~$#@+]/;

export function isSentence(text) {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length < 8 || trimmed.length > 240) return false;
  if (trimmed !== text) return false;                 // a fragment padded with spaces, not a sentence
  if (/\s{2,}/.test(trimmed)) return false;          // runs of spaces come from templates and tables
  if (CODE_PUNCTUATION.test(trimmed)) return false;
  if (!/[\u0600-\u06ff]/.test(trimmed) && !/[a-z]{3}/i.test(trimmed)) return false;
  const words = trimmed.split(/\s+/);
  // Three words, or two when both are Arabic: «ضرسي اتخلع» and «الدم وقف» are whole clinical
  // sentences and two words long, while a two-word English fragment like "came back" is a piece of
  // an assertion message rather than something a person types.
  const allArabic = words.every((word) => /[\u0600-\u06ff]/.test(word));
  if (words.length < (allArabic ? 2 : 3)) return false;
  if (!words.every((word) => /[\p{L}\p{N}]/u.test(word))) return false;
  if (!/^[«\p{L}]/u.test(trimmed)) return false;      // a sentence starts with a letter, or a quotation mark
  if (!/[\p{L}.!?»]$/u.test(trimmed)) return false;    // and ends like one
  const letters = (trimmed.match(/\p{L}/gu) || []).length;
  return letters / trimmed.length >= 0.6;
}

/** Every string literal in the HomzDoctor tests that reads as a sentence, comments stripped first. */
export function corpus() {
  const strings = new Set();
  const re = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const file of readdirSync(TESTS).filter((f) => SENTENCE_FILES.test(f))) {
    const source = readFileSync(new URL(file, TESTS), 'utf8')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of source.matchAll(re)) {
      const text = match[2];
      if (isSentence(text)) strings.add(text);
    }
  }
  return [...strings].sort();
}

