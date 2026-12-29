# The 34.66% has no recoverable source

Recorded 29 December 2026. This page exists so the number is not quoted again as though it were a
measurement we hold.

## What the number was

A score of 34.66% on answer_match over the first 60 characters, on 453 held-out rows, from a fine-tuned
arm. It was reported next to DDXPlus at 96.15% top-1, and the first finding was that those are two
different tasks that must never be written in one sentence as though comparable. That finding stands.

## What was searched

- Notion, by page name: the pages called `cases-v2.csv` and `scores-v2.csv` are real files and download
  cleanly. They hold 10 rows and 20 rows, with a `case_id` column and `rater` and
  clinician-adjudication columns: a small rubric-scored fictional benchmark, not a 453-row eval.
- Drive, Kaggle output and the local trees, by file name and by term: nothing matching a 453-row
  artefact and nothing matching `preds_base.jsonl`.
- This lane's two boxes, by name and by content (`answer_match`, `DDXPlus`, `34.66`): nothing.
- The observation database, scoped to the lanes that could have produced it (this lane, Qwen training,
  model connections and training, Kaggle result collection): one incidental match for `453`, a token
  count, and no occurrence of `34.66` or `answer_match`.

## What that means

The rows and the predictions are gone. The number cannot be re-derived, and it cannot be audited - not
by dot, not by us. That is a different and worse problem than the metric being wrong: a wrong metric can
be fixed and re-run, whereas a number whose inputs no longer exist is not a measurement at all.

## The rule that follows

- 34.66% is not quoted again as a baseline, a comparison, or a figure a later run would beat.
- A future run produces its own baseline on rows it keeps, with the predictions written next to them,
  and both stored somewhere durable.
- The stored shape is two files joined on the id: the cases with their gold answers, and the scores with
  their predictions. A score without its row is exactly what was lost here.

`scripts/answer-match-audit.mjs` takes that shape - `node scripts/answer-match-audit.mjs cases.csv
scores.csv` - and reports any case with no score by id instead of dropping it. Run on a single file it
prints a warning that a score file without its cases cannot be audited later.
