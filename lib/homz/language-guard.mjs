// Can the warning-pattern list read this sentence at all?
//
// The list is Arabic and English. A French sentence screens to "routine, no pattern matched",
// which is not a finding: it is a check that could not read the words. A reader shown
// "no warning pattern found" is told something that did not happen, and the pattern that would
// have fired in English goes quiet in French.
//
// So this guard answers one question only - "is this definitely not English or Arabic?" - and it
// fails closed: anything it cannot place is reported as not readable, because a false
// not-screened costs a reader a warning they might have had, while a false routine tells them a
// check happened that did not.
//
// Two signals, both auditable:
//   1. the declared locale of the page the case came from;
//   2. the script the sentence is written in, then a short list of high-frequency function words
//      per published Latin-script language. This is a guard against a false claim, not a
//      language identifier: the lists are deliberately tiny and can be read in one screen.
//
// Word lists: common function words of each language, from the published frequency lists the
// site's own translation work used (the eight locales it serves). They are data, kept here so a
// reviewer can check them without reading code.

export const PATTERN_LANGUAGES = Object.freeze(['en', 'ar']);

export const GUARD = Object.freeze({
  scripts: [
    { name: 'cyrillic', re: /[\u0400-\u04FF]/, languages: 'ru' },
    { name: 'devanagari', re: /[\u0900-\u097F]/, languages: 'hi' },
    { name: 'han', re: /[\u4E00-\u9FFF]/, languages: 'zh-hans' },
    { name: 'arabic', re: /[\u0600-\u06FF]/, languages: 'ar' },
  ],
  /* The words below are the ones a language shares with nobody else in this list. The first
     version held only eight French words and a threshold of two, so "j ai mal aux dents depuis hier
     soir" - written the way a patient writes, no accents, no apostrophes - carried exactly one of
     them and was called English. The list is longer now and the decision below also fires on one
     unambiguous word when no English or Arabic word is present at all. */
  words: {
    fr: ['le', 'la', 'les', 'des', 'une', 'est', 'et', 'pour', 'avec', 'depuis', 'mon', 'ma', 'mes',
      'qui', 'dans', 'au', 'aux', 'du', 'je', 'j', 'tu', 'il', 'elle', 'nous', 'vous', 'ils', 'elles',
      'pas', 'sur', 'sous', 'ce', 'cette', 'ces', 'son', 'sa', 'ses', 'notre', 'votre', 'leur', 'leurs',
      'mais', 'donc', 'tres', 'moins', 'aussi', 'hier', 'demain', 'soir', 'matin', 'encore', 'toujours',
      'jamais', 'rien', 'tous', 'toute', 'bien', 'mal', 'dent', 'dents', 'tete', 'gorge', 'fievre'],
    es: ['el', 'los', 'las', 'una', 'es', 'y', 'para', 'con', 'desde', 'mi', 'que', 'tengo', 'del', 'por'],
    de: ['der', 'die', 'das', 'und', 'ist', 'mit', 'seit', 'nicht', 'ein', 'eine', 'ich', 'mein', 'dem', 'den'],
    en: ['the', 'and', 'is', 'with', 'for', 'since', 'my', 'a', 'in', 'it', 'has', 'have', 'of'],
    ar: ['في', 'من', 'على', 'مع', 'منذ', 'هو', 'هي', 'أنا', 'عندي', 'و'],
  },
  // Two distinct function words of one language is enough: a sentence carrying "le ... depuis"
  // is not English, and the cost of being wrong is a warning, not a missed one.
  threshold: 2,
});

function words(text) {
  return String(text || '').toLowerCase().replace(/[^\p{L}\s']/gu, ' ').split(/\s+/).filter(Boolean);
}

/* The languages a sentence looks like, by the two signals above. */
export function looksLike(text, locale) {
  const declared = String(locale || '').toLowerCase().split('-')[0] === 'zh' ? 'zh-hans' : String(locale || '').toLowerCase();
  const found = new Set();
  if (declared) found.add(declared);
  const body = String(text || '');
  for (const script of GUARD.scripts) {
    if (script.re.test(body)) found.add(script.languages);
  }
  const tokens = words(body);
  const hits = {};
  for (const [language, list] of Object.entries(GUARD.words)) {
    hits[language] = list.filter((word) => tokens.includes(word)).length;
    if (hits[language] >= GUARD.threshold) found.add(language);
  }
  /* One word is enough when it is the only evidence there is. "depuis" alone in a sentence with no
     English or Arabic function word is French, not English that happens to contain it; a sentence
     with English words in it still needs two French ones before it is called French. */
  const patternHits = PATTERN_LANGUAGES.reduce((total, language) => total + (hits[language] || 0), 0);
  if (patternHits === 0) {
    for (const [language, count] of Object.entries(hits)) {
      if (PATTERN_LANGUAGES.includes(language)) continue;
      if (count >= 1) found.add(language);
    }
  }
  return [...found];
}

/* Readable by the pattern list, or the reason it is not. */
export function readableByPatternList(text, locale) {
  const languages = looksLike(text, locale);
  /* No signal at all is not evidence of another language: a short English sentence ("knee pain")
     carries none of the guard words. The guard answers "is this definitely not English or
     Arabic?", so with nothing pointing elsewhere the answer is that the list can read it. */
  if (!languages.length) return { readable: true, reason: null, languages };
  /* Fail closed. A sentence carrying both English and French words is not called readable just
     because the English words are there: the French half is exactly the part the list cannot
     read, and the pattern it would have fired stays silent. */
  const other = languages.filter((language) => !PATTERN_LANGUAGES.includes(language));
  if (other.length) return { readable: false, reason: 'language', languages };
  return { readable: true, reason: null, languages };
}
