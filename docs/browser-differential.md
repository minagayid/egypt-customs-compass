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

## Size at DDXPlus scale, measured
49 conditions and 220 evidences through the exporter: **10,780 weights stored, 201,844 bytes
(197.1 KiB) raw, 42.5 KiB gzipped, 18.7 bytes per weight.** Parsing that artefact takes 5.1 ms and
ranking four evidences takes 0.3 ms in Node on this box, which is the same arithmetic a tab runs.

That figure is the *shape* at DDXPlus scale, generated from synthetic counts to size the artefact -
it is not the trained model and its probabilities mean nothing. The trained artefact replaces it by
running the same exporter on the real counts.

## What the trained model has to hand over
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
