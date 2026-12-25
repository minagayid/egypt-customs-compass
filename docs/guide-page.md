# The Innovator guide page: what it answers, and what it refuses to

`POST /api/innovator/guide` with `{ "question": "..." }` answers a question about the Saudi
patent examination guide from the guide itself. It retrieves six paragraphs, asks one model
to answer only from them and to name the paragraph it used, and then checks that claim
before the page shows it.

## The four things the page can show

| What the model did | What the page shows |
|---|---|
| cited a paragraph, and that paragraph carries the answer | the answer, with the paragraph number and its text |
| cited a paragraph the check did not pass | the answer and the six paragraphs, with no attribution claim |
| cited nothing | the answer, marked unsourced |
| said the paragraphs do not carry the rule | that it said so, plus the six paragraphs, and no invented rule |

The check is a content-word overlap between the answer and the paragraph it names: at
least 40% of the answer's own content words must appear in that paragraph. It runs on
every request, inside `lib/innovator/guide-rule.mjs`, so no path from the model's text to
the response skips it. `tests/guide-rule.test.mjs` asserts that no verdict other than
`attributed` may carry a citation.

`ATTRIBUTION_MIN_OVERLAP = 0.40` is measured, not chosen for feel: at 0.40 all six answers
whose cited paragraph carried the full rule kept their attribution, and the four that
named a paragraph without using it (overlaps 0.14 to 0.33) lost it. 0.50 also drops two
sound citations; 0.35 lets one bad one through.

## The model

One model: Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, through the same binding
and the same provider module the talk and concepts routes use. No Groq fallback, no chain
across providers for this route. The response names the model that wrote the answer.

If the binding cannot serve it, the route answers 503 with the reason and the paragraphs,
and the page stays dark. It never substitutes a different model and keeps the number.

This route is the one place that opens the AI Gateway's log and cache, per call:
`collectLog: true`, `skipCache: false`, `cacheTtl: 86400`, because the examination guide is
published text. The shared default in `functions/_lib/innovator-provider.mjs` stays shut
(`collectLog: false`, `skipCache: true`), because the concepts and talk turns carry an
unregistered invention and nothing about it may be logged or persisted. Opening the flag
for everything would do exactly that.

## What was measured, and what the figure is not

Twenty held-out questions on the guide, answered by llama-3.3-70b through the hosted route
with BM25 retrieval, scored by a rubric that the same agent wrote. Against that rubric:

- retrieval page, llama-3.3-70b: 0.650 mean, 7 of 20 at full marks
- the fine-tuned 4B on the same questions: 0.317 mean, 0 of 20 at full marks

That is a rubric score against a set we wrote, not an accuracy figure, and it is not a
claim that the page is right 65% of the time. It also was not measured on this deployment:
the hosted model and Workers AI's fp8-fast build are the same Llama 3.3 70B, but the
serving and the quantisation differ, so the page must not present the figure as its own
until it has been re-measured on the served route.

The citation evidence behind the check, from the same twenty answers: 16 cited a
paragraph, 12 passed the check, and 6 of those 16 had a cited paragraph carrying the whole
rule. The 4 that failed (q01, q06, q08, q10) answered from what the model already knew
about patent law while naming a paragraph it had not used. 2 answers cited nothing (q02,
q16) and both were correct, which is why they are shown and marked rather than hidden.

## Files

- `functions/api/innovator/guide.js` the route: body, model, verdict
- `lib/innovator/guide-rule.mjs` retrieval, the citation check, the verdict
- `lib/innovator/guide-index.mjs` the 456 indexed paragraphs
- `tests/guide-rule.test.mjs` the rule, on the real twenty answers
- `tests/guide-route.test.mjs` the route, with a fake binding
