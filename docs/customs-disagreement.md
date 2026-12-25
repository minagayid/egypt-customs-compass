# A supplier line that disagrees with itself

The tool warns when a pasted line's own words and the code printed in that line point at
different headings. It shows both readings and marks neither correct, because the supplier may
be right and the title may be marketing.

## Why this exists

Reading 535 supplier pages to build the benchmark, 142 were rejected because the code printed on
the page contradicted the page's own title - 26.5%. The pattern was consistent: cotton shirting
coded under woven synthetic staple fibres, a hydraulic cylinder under nuclear reactors, a 1000 kW
generator under the subheading that stops at 75 kVA, electric forklifts under other works trucks,
a moulded chair seat coded as an injection mould.

That is the condition of the data a customs classifier is asked to work on. So the job is not only
to pick a heading; it is to notice when the document disagrees with itself.

## Four real examples

Run through the handler against the Egyptian schedule:

| line as pasted | heading from the words | heading from the code | result |
| --- | --- | --- | --- |
| stainless steel kitchen sink 392410 | 7324 - sanitary ware of iron or steel | 3924 - plastic tableware and kitchenware | warns |
| ball point pens 392330 | 9608 - ball point pens | 3923 - plastic packing goods | warns |
| glass jars with metal lids 732410 | 7010 - glass jars and bottles | 7324 - sanitary ware of iron or steel | warns |
| led panel light 940540 | 9405 - luminaires | 9405 - luminaires | quiet: the line agrees with itself |

## What it will not do

The guardrails matter more than the warning, so each is tested by an input that must not be
treated as a code:

- A number followed by mm, cm, kg, kW, kVA, ml, l or % is a measurement. "screws 4mm stainless",
  "bottle 25ml PET", "motor 15kw three phase" carry no warning at all - a warning on every
  measurement is noise, and noise is how a real disagreement gets ignored.
- A number after model, type, size or sku is named as ambiguous rather than chosen.
- Two code-shaped numbers in one line make the line ambiguous.
- Stripping the number must leave at least two words of description, so a bare code is ambiguous,
  not a code with an empty title.
- A line whose words cannot be placed carries no warning: there is nothing to compare it with.

## No confidence number

The warning carries both headings, both wordings, and one sentence. It carries no confidence
figure, and the page says why: on supplier text confidence separates nothing - answers scoring
0.9 and above were right 35% of the time - so a number there would be noise dressed as judgement.

## Where it lives

- `lib/customs/disagreement.mjs` - finding a code in a line, and comparing the two readings.
- `lib/customs/handler.mjs` - a text line is classified from its words with the digits removed,
  and the comparison rides back on `read.code_disagreement`.
- `atlas-pages/customs.js` - the warning block, rendered above the alternatives.
- `tests/customs-disagreement.test.mjs` and `tests/customs-disagreement-handler.test.mjs` - the
  guardrails and the end-to-end behaviour.

## Where it is checked, and where it is not

A description is not answered by `/api/customs/estimate`. For Egypt the page reads the text
itself, in the browser, through `/lib/customs/browser-engine.mjs`, which imports the same
`handler.mjs`. The warning is therefore computed from one source, and the page makes no request
for a description at all - checked in the browser, where a typed line moved only
`/data/tariffs/eg/...` files.

The consequence is a trap worth naming: a change to the text path proved against the route proves
nothing about what a person sees. The route can carry `read.code_disagreement` and the page still
show no block, if the page's own engine fails to load and falls back, or if the render never runs.
Check the page.

Two smaller facts that cost an hour between them:

- The block appears about a second after the button is pressed, because the local engine fetches
  its shards and scores them. A text read taken immediately after the click shows no block. The
  block is not missing; the page had not answered yet.
- Each heading carries `wording` (English) and `wording_ar`, and the page prints the one its
  language can read. The Arabic page printed the English wording inside an Arabic sentence until
  commit 41a9612, and the bidi ordering broke the line around it - worse than an untranslated gap,
  because it reads as a rendering fault.
