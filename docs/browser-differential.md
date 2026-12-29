# A differential that runs in the page

The trained model's job is to rank conditions for the evidence a person reports. The rule floor in
`lib/homz/redflags.mjs` still decides urgency, and the model can never lower it. That split is the
whole safety contract, and it is one function: `combineWithFloor(modelBand, floorBand)`.

## The pieces
| file | what it does |
| --- | --- |
| `lib/homz/browser-model.mjs` | parses the artefact, ranks conditions by naive Bayes in log space, and combines the ranking with the rule floor. No fetch, no imports, no DOM: it runs in a tab, in a Worker, or in a test. |
| `scripts/export-differential.mjs` | turns the training side's counts into that artefact: per-evidence log-likelihood ratios with Laplace smoothing, zeros dropped, priors from the row counts. It refuses counts it cannot translate. |
| `tests/homz-browser-model.test.mjs` | the arithmetic against hand-computed posteriors, the artefact round trip, the refusal cases, and the floor contract. |

## What the artefact looks like
```
{ "version": 1,
  "diseases": [{ "id": "cond_08", "label": "Condition 8", "prior": 0.0204 }],
  "labels": { "cond_08": "Condition 8" },
  "evidences": [{ "id": "ev_001", "w": { "cond_08": 2.13, "cond_11": -0.71 } }] }
```
`w` holds log-likelihood ratios per condition; an absent condition is neutral (ratio 1, log 0). An
evidence the artefact does not know is ignored rather than treated as absent, because a symptom we
never modelled is not a symptom the person does not have.

## The real artefact, measured (29 Dec)
From the training lane's own counts - n 1,025,602, 49 conditions, 527 evidences, 2,830 non-zero
pairs of 25,823 dense - the exporter produces **60,921 bytes (59.5 KiB) raw, 19,332 bytes (18.9 KiB)
gzipped, 21.5 bytes per stored pair**. It is committed at
`atlas-homz/homzdoctor/model-lab/differential.json`.

**In-page accuracy, all 134,529 held-out rows:** top-1 **0.9714 (130,685)**, top-3 **0.9997
(134,487)**, 3,737 ms, 0.028 ms per row - through `parseModel`, `rank` and `topK`, the same code the
page runs. Reproduce with `node scripts/measure-in-page.mjs atlas-homz/homzdoctor/model-lab/differential.json
<heldout.json.gz>`.

### The published formula and the scorer disagree, and the page follows the scorer
The formula as first published divided each evidence term by `(prior_c + 0.5 * E)`. Implementing
that literally gives top-1 **0.9850** and top-3 **1.0000** on the same rows - better than the number
the training run reports, which is the tell that it is a different model. Without the division the
score is top-1 0.9714 and top-3 0.9997, which is the training lane's figure to four decimals. The
artefact therefore keeps the denominator for provenance and does not use it. A page that printed
0.9850 would be quoting a model nobody trained.

## The input the exporter actually reads (the training lane's shape)
The exporter reads one JSON file:
```
{ "conditions": ["<id>", ...],            // DDXPlus condition ids, in rank order
  "labels": { "<id>": "display name" },   // optional
  "n": { "<id>": <rows for that condition> },
  "evidences": ["<evidence id>", ...],    // the vocabulary the page will match typed symptoms to
  "counts": { "<evidence id>": { "<condition id>": <rows where both appeared> } },
  "smoothing": 1 }
```
Two things are needed beside it, and neither is in the counts: the evidence vocabulary the intake
can match typed words against (English and Arabic), and the held-out rows with their gold condition,
so the in-page accuracy is measured rather than quoted.

## Measuring it in the page
`scripts/measure-in-page.mjs` (added with the wiring) runs the held-out rows through exactly the
code the page runs - `parseModel`, `rank`, `combineWithFloor` - and prints top-1 and top-3 with the
row count beside each figure. The number that matters is that one, not the Python training score:
97.14% in Python is a claim about a different execution path until the same rows produce the same
answer here.

## Why the wiring is not on the public intake
The public HomzDoctor page states that symptom assessment is unavailable and that no symptoms or
patient information are accepted, which is a product and privacy decision recorded before this work.
The browser differential therefore belongs on the research model-lab surface, which already runs
fictional cases, until that decision changes.

## Typed symptoms: the matcher, and the English labels it refuses to use

The lab page takes a sentence in English or Arabic and turns it into evidence codes. The vocabulary
is 527 tokens - 223 base codes, 292 of the form `E_54_@_V_112`, plus sex and age - and the lexicon in
`lib/homz/evidence-lexicon.mjs` covers a curated 35 of the 208 boolean codes plus the 15 pain
characters. Words it does not know come back as unmatched and are printed on the page, never guessed
at.

**The decision: the release's English value labels are not used.** They are machine translations and
several are wrong in a way that would silently misroute a patient. The page matches English labels
written from the French original, and keeps the shipped string beside it so the disagreement is
visible:

| token | French | shipped English | matched English |
| --- | --- | --- | --- |
| `E_54_@_V_112` | lancinante | haunting | throbbing, shooting |
| `E_54_@_V_71` | déchirante | heartbreaking | tearing |
| `E_54_@_V_179` | un coup de couteau | a knife stroke | stabbing |
| `E_54_@_V_154` | pénible | tedious | aching, sore |

A patient typing "throbbing pain" scores nothing against "haunting", and a matcher that scores zero
still looks like it ran. `tests/homz-evidence-lexicon.test.mjs` asserts both directions: "throbbing"
reaches `E_54_@_V_112`, and "haunting" does not.

Two limits worth carrying:

- **A denial is shown and not scored.** The counts are presence-only, so silence and a denial reach
  the scorer as the same input. The page prints what the person denied and says the counts cannot use
  it. A negation reaches its own clause only: "no fever but I have a cough" denies the fever.
- **The questions are the release's English.** The page asks the top three unanswered codes back,
  ranked by how far their stored weight spreads across the leading conditions, and prints each with
  its code. Arabic question copy is not written yet, so an Arabic reader sees the English question.

## Denial: the six codes the dataset scores, and the 217 it cannot

DDXPlus records a denial only for six codes - pain intensity `E_56`, precision of location `E_58`,
speed of onset `E_59`, rash swelling `E_132`, rash pain `E_134`, itching `E_136`. A token
`<code>_@_0` means the question was asked and answered none; a code that never appears means it was
never asked. The measured split is 332,847 zero tokens across 207,788 patients, 20.26 percent.

The page now scores those six zeros: "itching 0" emits `E_136_@_0`, which is already in the
artefact's 527 tokens, so this is an emitter and not a new fetch. Scoring them was measured before it
was adopted: on the 28,076 held-out rows carrying an explicit zero, top-1 is 0.9898 scored against
0.9907 ignored - 25 rows the wrong way, which is noise.

For the other 217 codes there is no denial in the data at all. Chest pain exists only as `E_14` and
`E_105`, both boolean and non-deniable, so "no chest pain" is the exact sentence this dataset cannot
score. The page prints such a denial and says it was not scored. It does not apply a hand-set denial
penalty, and it does not infer absence from the presence counts: doing that was tested and predicts
1.00 absence for whole condition families where the measured rate is 0.00. A hand-set penalty is a
policy option nobody has chosen, not behaviour of this page.

## Coverage, before and after

| | before | after |
| --- | --- | --- |
| boolean codes with an entry | 35 of 208 | **208 of 208** |
| of those, wording a patient types, English and Arabic | 35 | 35 curated, 173 derived from the release's question |
| pain characters | 15 of 16 | 15 of 16 (the sixteenth is `NA`) |
| value tokens matched as text | 0 of 307 | **229** |
| scale tokens reachable by a number | 0 | 39 (`E_56` 11, `E_136` 11, `E_134` 9, `E_132` 8) |

Two rules keep the derivation honest, and both came from watching it fail:

- **A single derived word is never a phrase.** "fever and cough for three days" was reaching the
  code for "unable to move for 3 days" through the word *days*. One word shared by several codes is
  not a signal.
- **A qualified question is never shortened.** `E_14` is chest pain *at rest*; shortening it to
  "chest pain" made "no chest pain" deny the wrong code. 41 of the 208 questions carry a qualifier
  and keep their full wording.

The location vocabulary is sub-regions, not regions: `upper chest`, `lower chest`, `side of the
chest(R)` are tokens and a plain "chest" is not, so the page prints "chest" as unmatched rather than
picking a sub-region on the person's behalf. Arabic covers the 35 curated codes and a short list of
places and colours; an Arabic location outside that list is reported unmatched, not guessed.

`E_58` (precision of location) and `E_59` (speed of onset) are ordinal scales with no natural typed
numeric form, so their 22 tokens are not reachable from a sentence. They are asked back in the
questions path instead.

## The public surface is fixed-case-only, by design

The model-lab page has no free-text box. Section 3 ranks a fictional case's own evidence set; a
visitor cannot type symptoms into a public page. The typed path exists in
`atlas-homz/homzdoctor/model-lab/differential-lab.mjs` behind `TYPED_NOTES`, which is that element's
presence, and the element is absent from the markup in all eight locales.

The reason is containment, not an unfinished feature: a notes field on a public page invites a real
person's symptoms, and HomzDoctor cannot accept those until isolation, a reviewing doctor and the
legal review exist. The typed path was built and measured on a page that carries the field, and it
still runs there; the built page does not carry it.

The accuracy figures above and the limits below were measured through the same code path the page
runs - `parseModel`, `rank`, `topK` over the artefact - so they hold for the fixed-case surface too.

## The four limits that remain

1. **Arabic wording covers 35 curated codes and 95 value tokens, not the 208.** An Arabic symptom
   outside the curated list is reported unmatched; the English entry for that code still exists.
2. **The location vocabulary is sub-regions.** "upper chest" is a token, "chest" is not, so a plain
   chest is reported unmatched rather than mapped to a sub-region the sentence did not name.
3. **The dataset scores denial for six codes only.** Chest pain is `E_14` and `E_105`, both boolean and
   non-deniable, so "no chest pain" is shown and not scored - the page says so beside it.
4. **A hand-set denial penalty is a policy nobody has chosen.** It is not behaviour of this page, and
   inferring absence from the presence counts was measured to predict 1.00 absence where the true rate
   is 0.00, so it is not an option either.
