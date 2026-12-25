# Data rules

These are constraints on what may be trained on, sent out, or scored against.
They are written down here because a rule that lives only in a conversation gets
re-derived differently by the next run.

## 1. The 120 fixture cases are evaluation, never training data

The case sets in `eval/screen/fixtures/` (sets 1-4, 7, 8) are the floor's
evaluation corpus. They are **never** training data, in any form:

- not as-is,
- not paraphrased, translated, shortened or expanded,
- not as a source of example answers,
- not as a template for generated cases.

A model that beats the floor by having read the pages it is scored on would look
like a win and be one more table that agrees today. If a future run needs more
data, it comes from somewhere else.

## 2. Every triage expectation cites a page

Any triage head, whenever it is built, carries a per-case source the way the
fixture sets do. The reason the floor is quotable is that every expectation has a
page behind it; a level without a source is an opinion with a threshold.

## 3. Only named public datasets may leave the machine

`translate_ar.py` sends a row only when its source is one of `medqa`, `medmcqa`,
`pubmedqa`, `afrimedqa`, its licence is CC BY 4.0 / Apache 2.0 / MIT, it is
English, and it carries no image. A clinic note, a patient case, or any row whose
provenance is not a named public dataset never leaves. The guard is in the code,
not in a comment, and the script re-checks it rather than trusting the caller.

## 4. Machine translation is labelled in the data

Every translated row carries `machine_translated: true`, `translated_from` the
source row id, and `translator` the model that produced it. Arabic is reported
separately and never folded into an English average.

## 5. No dose comes from generated text

The model names the agent and the reasoning. Every number - dose, adjustment,
contraindication, interaction - comes from the curated table and is checked by
code. A medicine not in the table is shown with its dose withheld.

## 6. The product shape, one line

The model drafts; the floor decides urgency. A second opinion that never overrules
the safety net.
