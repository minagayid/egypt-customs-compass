// Whether a heading can hold the article the words describe.
//
// The trained classifier names a heading from the words alone. Nothing in it
// knows what kind of thing is being described, so the arithmetic can put an
// article of footwear under a machine heading: the words are ordinary, the prior
// is large, and nothing objects. A machine line shown for a pair of shoes is
// worse than no line at all, because it looks like an answer and it is the wrong
// chapter of the schedule.
//
// So a family is recognised from the article's own noun, and a heading outside
// that family's chapters is dropped from the ranking. The confidence is left
// exactly as it was: it is the share of the whole model's mass rather than of
// the surviving candidates, so narrowing the field cannot make a weak guess look
// strong.
//
// The rules are narrow on purpose. A word that only appears inside another
// product's name is not the article: "shoe polish" is a preparation, "shoe
// lasts" are wooden forms, "shoe laces" are a textile cord, and each keeps its
// own heading. When a rule fires wrongly the reader loses the guess and is left
// with the refusal that was there before the classifier existed, so the guard
// errs towards silence.

const FOOTWEAR_NOUN = /\b(?:footwear|shoes?|sneakers?|boots?|sandals?|slippers?|clogs?|loafers?|moccasins?|plimsolls?|espadrilles?|flip[- ]?flops?|wellingtons?)\b/;

/* The same noun inside another product's name. These are not footwear and their
   headings are their own. */
const FOOTWEAR_COMPOUND = /\b(?:shoe|boot)\s+(?:polish|cream|brush|brushes|horn|tree|trees|last|lasts|laces?|pins?|racks?|stretchers?)\b/g;

const FAMILIES = [
  /* Footwear is chapter 64 of the schedule, and nothing outside it holds a pair
     of shoes. */
  { id: 'footwear', noun: FOOTWEAR_NOUN, compound: FOOTWEAR_COMPOUND, chapters: ['64'] },
];

/** The two-digit chapter a four- or eight-digit heading sits in. */
export function chapterOf(heading) {
  return String(heading == null ? '' : heading).slice(0, 2);
}

/** The family the words describe, or null when they name no article the guard
 *  knows. Null is not a verdict: it means every heading stays eligible. */
export function articleFamily(text) {
  const words = String(text || '').toLowerCase();
  if (!words) return null;
  for (const family of FAMILIES) {
    const stripped = family.compound ? words.replace(family.compound, ' ') : words;
    if (family.noun.test(stripped)) return family;
  }
  return null;
}

/** Whether a heading can hold the article. With no recognised family every
 *  heading is allowed, because the guard never invents a chapter. */
export function allows(family, heading) {
  if (!family) return true;
  return family.chapters.includes(chapterOf(heading));
}

/** The guard's verdict in one call, for a caller that has not already looked up
 *  the family: null when the heading may stand, otherwise what was refused and
 *  which chapters would have held the article. */
export function implausible(heading, text) {
  const family = articleFamily(text);
  if (allows(family, heading)) return null;
  return { family: family.id, chapter: chapterOf(heading), chapters: family.chapters };
}
