# The model layer: what each project calls, and what changed on 20 December

Everything here is measured against the deployment that was live at 10:15 on
20 December 2026 (`atlasworkbench.pages.dev`), not against what the code intends.

## What each project calls today

| Project | Call | Provider and model | Key | Where it lives | State at 10:15 |
|---|---|---|---|---|---|
| Innovator, conversation | `/api/innovator/talk` mode `talk` | Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | none | `env.AI` binding on the Pages project | worked, 1 turn in 6 unusable |
| Innovator, whole invention | same route, mode `compose` | same model | none | same | worked, 12 s |
| Innovator, concepts | `/api/innovator/concepts` | Workers AI `@cf/zai-org/glm-4.7-flash` on the live build; repaired to `llama-3.3-70b-instruct-fp8-fast` by innovator-concept-repair.patch | none | same | refused every time on three records with open text, 44-53s; see item 9 |
| Innovator, illustration | `/api/innovator/image` | Workers AI `@cf/black-forest-labs/flux-1-schnell` | none | same | failed; the live build handed back a Pollinations URL built from a corrupted prompt, and commit 9855822 (10:11 today) removed that fallback, so the same failure now returns no picture |
| HomzDoctor, case reading | `/api/homz/assess` | Groq `openai/gpt-oss-120b`, then OpenRouter `meta-llama/llama-3.3-70b-instruct:free` | `GROQ_API_KEY`, `OPENROUTER_API_KEY` | Pages secrets | unmeasurable from outside: the deployment runs `HOMZ_MODE=demo` and refuses before the model |
| HomzDoctor, photograph | `/api/homz/assess` with an image | Workers AI vision or Groq vision | `VISION_API_KEY` optional | Pages secrets | same, behind the demo gate |
| Customs, photograph | `/api/customs/photo` | Workers AI `@cf/meta/llama-3.2-11b-vision-instruct` | none | `env.AI` | works, and needs no licence acceptance: on 25 December 2026 a real product photo came back described ("Headphones; material: leather; use: listening to music.") and a drawing was refused as `not_a_product`. The estimate route no longer reads images; it answers `review_photo_first` and sends the caller to the photo route after the crop review. |
| GenoPedia | none hosted | NCBI through `/api/genopedia`, plus the coding-status CNN in the browser | `GENOPEDIA_NCBI_*` | Pages secrets | no model call to measure |
| ProCAD | none | geometry only | none | - | - |
| DentaLoop | none | the library is geometry, not a model | none | - | - |

## The rule for any chain anyone builds next

A provider chain stops and says so rather than falling through when the next link is a provider it
has no key for, or one it cannot price. Free only, nothing that could bill Mina, and an agent that
thinks it is approaching a bill stops and asks.

Written here on 21 December after a day of 429s, when the HomzDoctor chain's last link was the
Workers AI binding: a rate limit on the free key silently became a different provider's problem,
and nobody could say from the code whether that provider cost money. It turned out not to (Mina
checked the account and it is on the free tier), so nothing was billed — the rule is not there
because money was spent, it is there because the chain could not tell.

So two projects call a hosted model, and one of the two cannot be measured from
outside its own demo gate.

## What changed, and why

1. **Innovator talk now asks for a shape.** `llama-3.3-70b-instruct-fp8-fast` supports
   Workers AI JSON mode, and the route never used it, which is why a reply could
   arrive as prose and be thrown away. `response_format: {type:'json_schema', json_schema: TALK_SCHEMA}`
   is now sent on every call, with the schema built to match `parseTalk` exactly.
   If the decoder cannot meet the schema it says so, and the route asks once more
   without the constraint instead of failing.
2. **A talk turn gets a second chance.** Only `compose` retried before. One turn
   in six was lost to a shape the parser could not use. Both modes now retry once
   with the shortfall named, at temperature 0.25.
3. **The talk prompt asks for engineering, not agreement.** A reply now names the
   unknown that decides the design, gives two concrete options with the trade-off,
   and asks the one question that picks between them. Measured on the live model
   with the same parser and twelve fixed cases: 72/108 before, 108/108 after. The
   two unusable replies in the before arm (both 422) do not appear in the after arm.
   Read the rubric as a structure check written by the same person who wrote the
   instructions, so the number says the shape changed; the substance is what the
   replies say, and two of them are quoted in the handoff.
4. **The image prompt stopped saying "[object Object]".** `imagePrompt` ran
   `String()` over the part objects the compose step returns, so every named part
   became the literal text `[object Object]` in the prompt sent to the model, and
   on the live build in the Pollinations URL too. It reads `part.name` now, and
   still accepts strings. The fallback itself is gone as of 9855822; this fix
   matters because the flux call still fails and the prompt is what gets retried.
5. **A failed image says why.** `model_failed` travelled alone. The provider's own
   message now travels with it as `detail`, so the next deploy names the cause in
   one call instead of needing another round.
6. **The vision path was fixed upstream, and this patch stays out of it.** Commit
   3351230 rewrote `lib/customs/vision.mjs` to use the same-account Workers AI
   binding only, with a cause code per provider error, and it is live: a real photo
   now returns `cause: terms_required`, which names the one remaining action. An
   earlier draft of this patch changed the same file; it is dropped, because
   replacing working upstream code with a parallel fix is how two fixes become one
   bug.
7. **The write-up stopped padding.** The compose rules now forbid a summary that
   repeats its own facts, parts that are not parts of the invention, and limits
   that read "the specific type of X". Measured over three cases: 20/24 before,
   23/24 after, and the summaries fell from 56-78 words of restatement to 36-52
   words of fact.
8. **HomzDoctor works with no key at all.** The chain is now Groq, then OpenRouter,
   then the account's own Workers AI binding. A deployment with no secret still
   reads a case; a deployment with a key still prefers its key, and falls through
   to the binding when the key is refused.

9. **Concepts is repaired by a separate patch, not this one.** Another agent's
   innovator-concept-repair.patch rewrites innovator-concepts.mjs and concepts.js:
   the concept model moves to @cf/meta/llama-3.3-70b-instruct-fp8-fast on the same
   free allocation, the retry becomes a repair turn that hands the model its own
   JSON, the exact ids each concept must carry and the reason each one failed, and
   a refusal reports `written` so "zero kept" cannot hide "zero written". It lands
   first; this patch keeps only what that one does not touch.

## What only Mina can do

One account action, which no patch can do for him:

1. Decide whether HomzDoctor keeps a key at all. With the binding in the chain it no
   longer needs one. If he wants Groq first, the secret is:
   `npx wrangler pages secret put GROQ_API_KEY --project-name atlasworkbench`

The vision licence this section used to ask for is not needed and never was, as far as
the served route shows. Corrected on 25 December 2026: `/api/customs/photo` answers with
the model as it stands, with no terms prompt, and a real photograph was described. The
old line here sent whoever read it to ask Mina to accept a licence that was not blocking
anything; the failure it was written from was the estimate route refusing an image on
purpose.

## How to measure a change

    node tools/model-eval/eval.mjs --base https://atlasworkbench.pages.dev --out before.json
    # apply the patch, deploy, then
    node tools/model-eval/eval.mjs --base https://atlasworkbench.pages.dev --out after.json

`eval.mjs` runs a fixed case set (`cases.json`, twelve conversation cases) and
scores each answer on the things that make it usable: parsed, under 120 words, names the problem, names what
is still unknown, no novelty language, ends with one question, no restatement.
`ab.mjs` runs the same cases with and without an instruction block, for testing
prompt wording against a live model without a deploy.
