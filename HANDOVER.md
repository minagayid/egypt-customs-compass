# Handover — 17 December 2026, 16:15 EET

Written by the site-pilot task agent before its instance expired. Read this before touching the
branch: it says what is verified, what is not, and what to do next.

## Head and branch

- Branch: `atlas-langs`, pushed from local `main`. Remote:
  `https://github.com/minagayid/egypt-customs-compass.git`.
- Code state: **71ef0c8** (preferential rows say which agreement their rate comes under) on top of
  **dfa3acd** (one label per row on the Arabic page), **b4fcadd** (charge rows: inline clause,
  reasoning behind a disclosure) and **94cf464** (the five-component mapping).
- This handover file is one commit on top of 71ef0c8. `git log -1 --format=%h` gives the true head.
- Nothing has been deployed. `main` was never pushed. The live site is unchanged.

## Finished and verified

Every claim below was checked by running it, not by reading the code.

**The customs card, five components.** Verified in a real browser against the built bundle with the
new store swapped in, at 390 and 1200, in English and Arabic, on four cases:

| code | what it proves |
| --- | --- |
| 7208100000 | four components in charging order, VAT last, safeguard carrying "outside the levy and VAT base" on the row |
| 0207110000 | ordinary 30%, two agreement rows at 19.5% each with the agreement named, VAT 0% |
| 0406909010 | completeness "excluded": no total at all, the excluded charge named once with its Arabic label and code |
| 8702200010 | requires input: refuses, "needs engine capacity (cc)", brackets kept behind the disclosure |

- Inline on every row: charge name in English, the rate, the authority's own Arabic label (and the
  agreement name on preferential rows, in one right-to-left run). Behind a closed "Why this number"
  disclosure: the authority's condition text, the reasoning, and that component's own citation.
- `scrollWidth - clientWidth` is 0 on all four cases at both widths, including with every disclosure
  open. Nothing is clipped.
- Screenshots: `/downloads/shots/F_*.png` (the four cases), `o_7208100000_390.png` (disclosures
  open), `H_en_390.png` and `H_ar_390.png` (the agreement sentence in the result list).
- Citations are the store's own per row, checked on 7208100000: duty and VAT cite the tariff lookup
  line, the fixed charge cites Law 147/1984 item 27, the safeguard cites the two WTO notifications.
  No citation leaks between rows.

**Build checks, green on the built bundle** (`scripts/check-*.py`):

- `check-atlas-bundle.py` — no frames, no simulated payment, sources and limits on every project page.
- `check-route-languages.py` — every route the build emits answers in every language, in its category.
- `check-translations.py` — 0 failed checks.
- `check-js-defaults.py` — 38 pages, 1,678 `L()` calls, 0 English defaults without a dictionary entry.

**Copy corrections pushed today**, each verified against the module that backs the claim: `8cdee23`
procad/scan in eight languages, `cfa12ba` three claims, `268d62f` genopedia counts bullet, `61999bd`
Innovator 48 strings, `501a8e4`/`4c5fb85` `L()` default checker and seven defaults, `eb64351`
genopedia description and four stale claims, `d989576` customs counts, `d57e05b` stylesheet to head,
`998fbb7` home heading, `c8d1f11`/`3036c71` calendar and hub, `ad10c99` customs auto-lookup.

## Finished but not verified

- **The engine's own test suite** (`/tmp/eng/customs-engine/test/run.mjs`, `grade.mjs`,
  `components.mjs`) was not run by this agent. The engine is independently benchmarked by another
  agent (13/13 exact line first, 13/13 top three, 5/5 heading first, no-match handled); that number
  comes from them, not from a run here.
- **The customs page against the deployed store.** Everything above was tested with the new store
  (62b463d) swapped in locally. The live page still maps two components and the live store has
  17,700 rate rows. That combination has not been exercised and should not be shipped.

## Untouched

- The six non-English languages have strings and route coverage, but **no per-sentence copy audit and
  no visual pass** like the one done for customs in English and Arabic. Nothing there is known broken;
  nothing there is known right either.
- The clinical routes exist in Arabic and English only, with the reasons recorded in
  `check-route-languages.py`. Do not add a third language without a decision.
- Payment, the inspector flow and the trade-data view from Mina's spec: not built, not started.
- The FROZEN table stays empty of redirects; the notice page is the only fallback. Do not add rows.

## Next step, one language at a time

One language is one pass over **all projects**, not one fifth of a project. Say that plainly in every
report, or it reads as one-fifth done.

For each of `es`, `de`, `fr`, `ru`, `hi`, `zh-hans`, in that order:

1. Open all thirteen routes at 390 and 1280: `index`, `brief`, `customs`, `dentaloop`,
   `dentaloop/lab`, `genopedia`, `homzdoctor`, `hub`, `hub/calendar`, `innovator`, `procad`,
   `procad/scan`, `sources`. Screenshot each and look at it. Measure
   `document.documentElement.scrollWidth - clientWidth` and require 0.
2. Read the page copy sentence by sentence against the module that backs it, and report the count of
   sentences checked per page and the list of the false ones. This is the method used for English
   today: a false claim on this site is a stale truth, written when the thing was smaller.
3. For `hi` and `zh-hans` only: the layout absorbs the long words, never the words. If a string
   overflows, change the layout.
4. `hi` and `zh-hans` also carry the Innovator notice page instead of the working tool; that is
   recorded in `check-route-languages.py` and must stay that way.

`es` is the pilot and has had the most visual attention (scan, genopedia, home at 390). `de` is next.
`hi` and `zh-hans` last, because they are the two that need layout work rather than copy work.

## Deploy notes

The page change, the store bundle (`/downloads/egypt-charges-2-41fd8f9e.bundle`, commit `62b463d`,
19,303 Egyptian rows) and the engine zip (`/downloads/customs-engine-5e016ac1.zip`) go out
**together**. The live page maps two components; the store alone would print raw keys.

Before calling any deploy done: read the live page over plain HTTP, route by route, and paste back
the words it shows. Do not verify against your own built bundle.

## Rules that stay

- Never translate an individual levy. Each component row carries the category name in English and the
  authority's own Arabic label beside it, because a chamber levy or a ministry charge is recognised in
  Arabic.
- A line whose completeness is "excluded" shows no total at all and names each excluded charge by its
  label and code. A line that needs an input refuses instead of assuming.
- Do not invent a string for a feature you have not seen running.
- Do not translate a promise until the user says which way it went.
- If a check is loosened, say so in the same sentence you report the pass.
