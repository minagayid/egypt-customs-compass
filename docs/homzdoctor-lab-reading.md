# Reading a lab report: two engines, one missing control

Written 25 Dec 2026, after a question about whether a person can import a photographed lab report.
It is here because the answer is easy to get wrong in both directions.

## Two engines, two failure modes, one missing control

| | HomzDoctor photo import | Reader v5 (Kaggle) |
| --- | --- | --- |
| Engine | Tesseract compiled to WebAssembly, in the browser | Donut (vision-encoder-decoder), trained |
| Runs where | the person's device; the image never leaves it | a Kaggle GPU kernel, offline from the page |
| Output | text, through the same parser a typed report uses, so rows land in the same fields | structured rows as JSON |
| Fails on | a bad photograph, glare, a skew, a lost decimal | vocabulary gaps and under-training; its last measured run scored 0.0% coverage |
| Status | built, served, and gated off on the public site | no evidence it has ever completed a run |

They share a purpose and nothing else. A working v5 would be a second engine behind the same
control, not a replacement for the control.

## What is actually missing on the public site

`/api/homz/health` returns `mode: demo`, `keeps_cases: false`. `app.js` reveals the photo picker
only when that answer is `mode: clinic` **and** `keeps_cases: true`, so on the served build the
input `#hd-photos` is present, hidden and disabled, and the card says "Photographs are not accepted
in this demonstration."

That is a decision, not a gap in the code. It also conflates two promises: *we do not store cases*
and *we do not read photographs*. Reading a photograph on the device needs neither storage nor a
server. A demo that accepted one, read it in the browser, filled the fields and never sent the image
would still be truthful under the consent sentence the page already prints. Changing that is Mina's
call; it is not a build task someone should take on their own.

## The allowance, so nobody assumes otherwise

"Built and served" does not mean "available". On 25 Dec the model ladder reported
workers-ai remaining 0, groq remaining 0, openrouter remaining 31. The photo path spends none of it
because it runs on the device; anything that calls a hosted model is available only as far as those
31 requests last.
