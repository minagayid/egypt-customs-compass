# Red-flag table: what the matcher handles, and what a rule has to carry

Row #63 in the gaps register asked for one written rule that says which word forms the matcher
deals with and which forms each new rule is responsible for itself. Without it, every new rule
guesses at the same list, and the guessing is forgotten between rules.

Two things live here: the matcher's actual contract, read off `lib/homz/redflags.mjs`, and the
standing measurement that keeps a change to either side honest.

## What the matcher does (and a rule can rely on)

`wordMatches` in `lib/homz/redflags.mjs` is the whole of it. Per word:

- **Arabic only.** `ARABIC_WORD` guards every prefix and suffix rule, so an English word is
  compared exactly, after `normalize` has folded case and punctuation.
- **Prefixes**, on a needle of two letters or more: `ال بال وال فال لل و ف ب ل ك`. They stack,
  up to two strips, so `وبضرسي` reaches `ضرسي` and `كالضرس` reaches `ضرس`. The rule runs both ways:
  a phrase written with the prefix also matches the bare word, and a bare phrase matches the
  prefixed word. The two-letter floor is why `مش` can be a needle at all; `دم` does not match inside
  `قدم` because no prefix or suffix rule produces that pair, not because of the floor.
- **Suffixes**, only when what is left is exactly a needle of three letters or more:
  `ي ك ه ها نا هم هما كم كن ات ين ون`. `أسناني` reaches `أسنان`; `سنة` never reaches `سن`,
  because a two-letter stem is not a stem.
- **Nothing else.** No stemming, no plurals beyond that closed suffix list, no synonyms, no
  tense, no comparatives, no paraphrase. English gets no morphology at all: `bleedings` is not
  `bleeding`.

One numeric thing does happen, and it happens in `normalize` rather than in `wordMatches`: Arabic-Indic
digits are folded to ASCII, so `٣٩` and `39` are the same token and a phrase written with either
matches input written with the other. No other number handling exists - `three days` and `3 days` are
different phrases, and each has to be written.

The conjunction glued to a number does not defeat it. `و٣٩` arrives as one token, and while the prefix
rules were Arabic-only a numeric phrase missed it: `ورم في اللثة ٣٩ degrees` was an emergency and
`ورم في اللثة و٣٩ degrees` was routine. `wordMatches` now strips an Arabic prefix in front of a needle
of any kind, not only an Arabic one, so the glued form matches and no English word can be reached by
the strip. Both forms are in the suite as a regression.

## What a rule carries itself

A phrase in the table is matched as written, plus the prefixes and suffixes above. So a rule that
means "bleeding that has not stopped" has to write the ways people say that, because the matcher
will not derive them:

- **Progress and continuation:** `still bleeding`, `keeps soaking`, `has been bleeding since this
  morning`, `لسه بينزل`, `مش بيوقف`, `من الصبح`. The matcher knows none of these; they are the
  rule's own list.
- **Quantity and degree:** `a lot`, `soaking through`, `أكتر من`, `كتير`.
- **Comparatives and change over time:** `worse`, `more than before`, `بقى أسوأ`.
- **Synonyms and paraphrase:** `soaking` and `seeping` are separate phrases, not forms of `bleeding`.
- **Anything in English beyond the exact word**, since no English morphology is applied at all.

The test for a new rule: read it aloud the way a patient would say it, then ask which of those
sentences the table would miss. The ones it misses are the rule's job.

## The standing measurement

`tests/homz-sentence-corpus.test.mjs` screens every sentence in the suite with the table and
compares the result with the recorded snapshot in `tests/fixtures/homz-sentence-levels.json`
(1,371 sentences as of 24 December). A change that moves any sentence fails, with the
escalated and de-escalated lists printed and the de-escalations first, because hiding a case is
the direction that hurts.

Refreshing the snapshot is deliberate, never automatic:

    HOMZ_CORPUS_UPDATE=1 node --test tests/homz-sentence-corpus.test.mjs

The snapshot records what the table decides today. It is not a claim that today's decision is
right, and a diff in it is a question for a person, not a formality.

Two related checks run beside it: `tests/homz-redflag-audit.test.mjs` sweeps every phrase through
denial cues in both languages in both directions, and `tests/homz-redflags-negation.test.mjs`
holds the negation-scope cases.
