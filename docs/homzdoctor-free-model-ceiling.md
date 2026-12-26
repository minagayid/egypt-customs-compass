# The free model allowance is the ceiling on what the model can decide

Written 25 December 2026, after the free Workers AI allocation ran out before a measurement could
finish. The question this file answers is the one that decides whether the model path can carry the
escalation decision on this deployment: how much model is a day actually worth here.

## The limit, in the provider's own units

Cloudflare Workers AI, free plan: **10,000 neurons per day**, resetting at 00:00 UTC, no charge and
no card. Above that the call fails with error 4006 ("you have used up your daily free allocation")
and nothing else happens. Neurons are the provider's compute unit, and they are priced per token
for a language model:

| model | input | output |
| --- | --- | --- |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (the one this site uses) | 26,668 neurons per million input tokens | 204,805 neurons per million output tokens |

Source: Cloudflare Workers AI pricing page, read 25 December 2026.

## What one HomzDoctor call costs

An assessment is one call with the system prompt and the case (roughly 400-600 input tokens) and a
JSON answer with a differential and tests (roughly 600-900 output tokens at the current prompt and
`max_tokens`). At those sizes one call is about **13 + 165 = roughly 180 neurons**, so:

- **about 55 model calls a day** for the whole free allocation
- **about 28 complete cases a day**, because a case is two calls (the first reading, then the
  narrowing after results)
- **about 5 sentences** of a measurement like the four fixtures in this repo, which is 80 calls
  (about 14,000 neurons) and is more than a day's entire allowance

These token sizes are an estimate from the prompts in `functions/api/homz/`, not a measurement; the
first run after the reset will confirm or correct them, and this file should be updated with the
measured figure rather than left on the estimate.

## What actually spent it

The allowance is per Cloudflare account, not per project, and this account runs several things that
call the same binding:

- HomzDoctor (`functions/api/homz/model.mjs`) - language model, the model above
- Innovator (`functions/_lib/innovator-ai.mjs`, `innovator-provider.mjs`, `innovator-image.mjs`) -
  text and image models; image generation costs thousands of neurons per image
- Customs (`lib/customs/vision.mjs`) - a vision model per document

So HomzDoctor's ceiling is not HomzDoctor's to spend. On 25 December the allocation was gone by
early afternoon without HomzDoctor having made a measurement call: the first call of the run was
already refused. HomzDoctor's own public demo is capped at five model calls a day
(`DEMO_MODEL_CALLS_PER_DAY`, fifteen as of 26 December: 40 neurons a call, 600 in all, six per cent of the allowance), so the demo is not what spends it.

## What this means for the product decision

If the model is to carry the escalation decision, the honest statement is: **the free tier buys about
28 complete cases a day, shared with every other project on this account.** That is a product
constraint, not an implementation detail, and it is the number to compare against traffic before
anyone promises a visitor that a model read their case.

## The ladder, which is what happens about it

One provider on a shared daily budget is a model path that is offline every afternoon without saying
so. The model path is now a ladder (`functions/api/homz/ladder.mjs`), and each rung carries the free
ceiling this code knows:

| rung | free ceiling | measurement share | case share |
| --- | --- | --- | --- |
| Workers AI (`llama-3.3-70b-fp8-fast`) | 10,000 neurons a day, whole account | 20% | 100% |
| Groq (free key, already in the deployment) | 100 requests a day | 40% | 100% |
| OpenRouter (free llama route, when a key is present) | 50 requests a day, conservative | 40% | 100% |

A rung that is spent is skipped before it is called rather than discovered by a refusal, a rung that
answers with its own quota error is marked spent for the day, and the next rung answers. Visitors
keep their share: a measurement or a model-read case may only use the slice, never the whole rung.
`/api/homz/health` reports what is left on each rung in numbers.

Every rung is asked for the same JSON record and normalised by the same parser, so the level a case
reaches does not depend on which rung answered it. And when every rung is spent, the callers fall
back to the fixed warning-pattern screen, which is what actually decides the level - the ladder
changes how much model there is, never whether the floor applies.

The slice is enforced against actual consumption: the call's cost is taken out of the rung before
the call is made and handed back if the call never happened, so a second call in flight sees the
first one's reservation instead of the same counter. KV has no atomic increment, so the guarantee is
"to within the calls in flight at the same instant", not a lock: under enough concurrency the ceiling
can be overshot by a handful of calls. That is stated here rather than implied, and it is the reason
a measurement is run as one process with four workers rather than fanned out.

The visitor-facing failure text carries no provider wording: the provider's own refusal stays in the
log, and the page says only that the free allowance for today is used up, in our words, in both
languages.

## What a visitor sees when the allowance is gone

This already exists and it is the reason the ceiling is survivable rather than dangerous:

- The warning-pattern screen always runs. It is not a model call, and it decides the level.
- A refused model call returns a coded failure and the case keeps the floor's level. Nothing is
  lowered, and the page says the detailed reading is queued rather than pretending it ran:
  "The detailed reading is queued: the free daily allowance for the model is used up, so it has not
  run yet. The level below comes from the warning-pattern check, which always runs."
- On the public demo the same refusal reads: "The clinical check did not run this time, so this is
  the fixed warning-pattern screen only" plus "The demonstration's allowance for the day is used up."
- No visitor is told an error code, and no page shows a model answer that did not happen.

The failure this creates is therefore a quiet one: the page is quieter than it would have been with
a model, and it says so. That is the correct direction, and it is the reason the model cannot be the
only thing standing between a presentation and a missed emergency.
