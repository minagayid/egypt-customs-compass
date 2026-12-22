// Negation: "no fever, no cough" is two absent symptoms, not two present ones.
//
// The symptom reader in story-parse.mjs matched words and ignored the words in
// front of them, so «مفيش حرارة» selected fever and "no fever, no cough"
// selected both. In a triage record that is the worst possible direction to be
// wrong in: it invents findings the person does not have, and a clinician reads
// them as theirs.
//
// The rule here is the one a clinician uses when reading a note:
//   - a negation covers the rest of its clause, including a list
//     ("no fever, no cough" and "مفيش سخونية ولا كحة" are both all-absent);
//   - a contrast ends it ("no fever but a cough" — the cough is there);
//   - two negations in a row affirm ("not without fever");
//   - the last mention wins, so a symptom denied and then reported again counts
//     as present ("no fever ... fever came back last night");
//   - "مش قادر أتنفس" is not a negation of anything: the cue is negating the
//     ability to breathe, which is the symptom itself.

import { normalize } from './redflags.mjs';

// Sentence ends and contrastive joins. A comma is deliberately not a splitter:
// it is how a negated list is written.
const CLAUSE_SPLIT = /[.!?؟;؛\n]|\b(?:but|however|although|though|except)\b|(?:^|\s)(?:لكن|بس|الا|إلا)(?=\s|$)/gi;

// Normalized cue forms (normalize() folds ة to ه, أ to ا, and drops apostrophes).
const CUES = new Set([
  'no', 'not', 'dont', 'doesnt', 'didnt', 'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent', 'hadnt',
  'without', 'denies', 'deny', 'denied', 'negative', 'never', 'none', 'nor', 'neither', 'absent', 'absence',
  'لا', 'مفيش', 'مش', 'بدون', 'مافيش', 'نفي', 'ولا', 'غير', 'مو',
]);

// Two-word cues, written as [first, second].
const BIGRAM_CUES = [['من', 'غير'], ['ما', 'فيه'], ['ما', 'فيش'], ['don', 't'], ['doesn', 't'], ['didn', 't'], ['isn', 't'], ['aren', 't']];

// An affirmation ends the scope too: "no fever and I have a cough" is one absent
// symptom and one present one, while "no fever and cough" is a list and negates
// both.
const TERMINATORS = new Set([
  'have', 'has', 'had', 'having', 'with', 'reports', 'reported', 'reporting', 'experiencing', 'feels', 'felt',
  'started', 'developed', 'came', 'comes',
  'عندي', 'عنده', 'عندها', 'عندهم', 'معايا', 'معاي', 'حاسس', 'حاسه', 'بحس', 'بيجيلي', 'جالي', 'جاتلي',
  'بدا', 'بدات', 'يوجد', 'موجود',
]);

// Arabic attaches و (and) to the next word, so «وكحة» is «و» + «كحة» and a word
// list that only knows «كحة» misses it.
function bare(token) {
  return /^و[\u0600-\u06ff]{2,}$/.test(token) ? token.slice(1) : token;
}

// A cue in front of one of these is negating an ability, not a symptom.
const ABILITY = new Set(['قادر', 'قادره', 'قادرين', 'اقدر', 'تقدر', 'نقدر', 'اتحمل', 'تتحمل', 'able', 'manage', 'tolerate']);

function clauses(text) {
  return String(text == null ? '' : text)
    .split(CLAUSE_SPLIT)
    .map((part) => part && part.trim())
    .filter(Boolean)
    .map((part) => normalize(part).split(' ').filter(Boolean));
}

/**
 * Read the symptoms out of a sentence, with their polarity.
 *
 * `lexicon` is the SYMPTOM_WORDS table from story-parse.mjs: entries of
 * { id, words }, with the words already normalized.
 */
export function readSymptoms(text, lexicon) {
  const mentions = [];
  for (const words of clauses(text)) {
    let negated = false;
    let doubleNegated = false;
    let lastWasCue = false;
    // A cue that has not yet attached to a symptom: "don't have a fever" keeps
    // its negation across "have", while "no fever and I have a cough" ends it.
    let pending = false;

    for (let i = 0; i < words.length; i++) {
      const word = bare(words[i]);
      const next = words[i + 1];

      const bigram = BIGRAM_CUES.find(([a, b]) => a === word && b === bare(next));
      const isCue = CUES.has(word) || Boolean(bigram);

      if (!isCue && TERMINATORS.has(word)) {
        if (!pending) {
          negated = false;
          doubleNegated = false;
        }
        lastWasCue = false;
        continue;
      }

      if (isCue) {
        // "مش قادر" / "not able": the cue negates the ability, and the ability
        // word is itself the symptom, so the cue is skipped entirely.
        const afterCue = bigram ? words[i + 2] : next;
        if (ABILITY.has(afterCue)) {
          lastWasCue = false;
          i += bigram ? 1 : 0;
          continue;
        }
        if (lastWasCue) {
          // Two cues in a row: "not without fever" affirms it.
          doubleNegated = true;
          negated = false;
        } else {
          negated = true;
          doubleNegated = false;
        }
        lastWasCue = true;
        pending = true;
        if (bigram) i += 1;
        continue;
      }

      lastWasCue = false;

      const entry = lexicon.find((candidate) => candidate.words.some((needle) => word === needle));
      if (!entry) continue;
      pending = false;
      const present = !negated || doubleNegated;
      mentions.push({
        id: entry.id,
        present,
        word,
        at: i,
        source: words.slice(Math.max(0, i - 3), i + 1).join(' '),
      });
    }
  }

  // The last mention of a symptom decides it.
  const state = new Map();
  for (const mention of mentions) state.set(mention.id, mention);
  const present = [];
  const denied = [];
  for (const [id, mention] of state) (mention.present ? present : denied).push(id);

  return { present, denied, mentions };
}

// The line the page shows back to the person before the case is prepared, so
// they can see what was understood and correct it.
export function confirmLine(result, lang = 'en') {
  const ar = lang === 'ar';
  const label = (id) => (ar ? AR_LABELS[id] || id : id);
  const parts = [];
  if (result.present.length) parts.push((ar ? 'موجود: ' : 'present: ') + result.present.map(label).join(ar ? '، ' : ', '));
  if (result.denied.length) parts.push((ar ? 'نافي: ' : 'denied: ') + result.denied.map(label).join(ar ? '، ' : ', '));
  if (!parts.length) return ar ? 'مفيش أعراض اتقرأت من الكلام.' : 'No symptoms were read from the words.';
  return (ar ? 'اللي فهمناه — ' : 'What we understood — ') + parts.join(ar ? '. ' : '. ');
}

const AR_LABELS = {
  fever: 'سخونية', cough: 'كحة', swelling: 'تورم', rash: 'طفح', dizzy: 'دوخة', vomit: 'ترجيع', tired: 'تعب',
};
