# Atlas gate

One Playwright job with axe-core that walks every page the site serves, in all eight
languages, at a phone width (390) and a desktop width (1440), and fails on the class
of defect the manual audit kept finding by hand.

It tests what is served, not the source tree. Nothing here reads a template, a CSS
file or an asset name, so the gate keeps working when the build minifies, splits or
renames anything.

## Run it

    npm install                     # playwright and @axe-core/playwright
    npx playwright install chromium

    npm run gate:live               # against production
    npm run gate                    # against --base-url, default none: pass one
    npm run gate:selftest           # proves the assertions still fire

Against the built output, which is what CI does:

    python3 scripts/build-atlas.py atlas.zip && rm -rf dist
    python3 -m zipfile -e atlas.zip dist
    python3 -m http.server 4173 --bind 127.0.0.1 --directory dist &
    node tests/gate/atlas-gate.mjs \
      --base-url http://127.0.0.1:4173 \
      --canonical-origin https://atlasworkbench.pages.dev

`--canonical-origin` exists because a local copy of the build must still declare the
production URLs in its canonical and hreflang links; without it the gate would flag
every page for pointing at the real site.

Options: `--widths 390,1440`, `--overflow-widths 360,390,1440`, `--workers 8`,
`--only <substring>`, `--locales en,ar`, `--json report.json`, `--baseline file.json`,
`--strict`, `--axe-all-widths`.

Exit codes: 0 clean (or, without `--strict`, findings printed), 1 new findings, 2 the
gate could not run.

## What it asserts

| id | assertion |
| --- | --- |
| A00 | the route serves (sitemap routes must; a utility page a language does not carry is skipped) |
| A01 | exactly one `<link rel="canonical">` |
| A02 | the canonical is an absolute URL |
| A03 | the canonical host is the site's own origin |
| A04 | the canonical carries no query or fragment |
| A05 | the canonical is this page's own URL, in this locale |
| A06 | `<html lang>` is the locale the route serves |
| A07 | `<html dir>` is `rtl` for Arabic and `ltr` everywhere else |
| A08 | `hreflang` alternates exist for every language the page is served in, plus `x-default` |
| A09 | every `hreflang` points at that language's version of this page |
| A10 | at most one nav link carries `aria-current`, and a route that is in the nav is marked |
| A11 | the marked link's URL is the page's URL, not another language's |
| A12 | the language switch marks the current language, and only it |
| A13 | every visible image has an `alt` attribute |
| A14 | `alt` text is not a filename or a placeholder |
| A15 | every button, link and button-role control has an accessible name |
| A16 | a control marked disabled is styled differently from an enabled one, so it does not look pressable |
| A17 | no horizontal overflow at 360, 390 and desktop |
| A18 | axe-core: no WCAG 2.1 AA violations (wcag2a, wcag2aa, wcag21a, wcag21aa) |
| A19 | the DentaLoop lab order panel is present with its Record and Print controls |
| A20 | Record and Print are disabled, say so to a screen reader, and name the missing fields while the four required fields are empty |

axe runs once per page, at the phone width. A violation that depends on the viewport
is rare and the phone is the width the audit used; `--axe-all-widths` widens it.

## The baseline, and why it is not a way to go green

`baseline.json` lists the defects that were already on the live site on 18 December
2026, fingerprinted by assertion, route and message. `--strict` fails on a finding
that is not in that list, and prints anything in the list that no longer reproduces
so the entry can be deleted.

That makes the list a ratchet: it may shrink, and it may not grow. Adding an entry
means recording a defect as acceptable, which is a decision with a name and a date
next to it, not a quiet edit to a threshold. The gate never skips a page, weakens an
assertion, or writes an exception to make a build pass.

## Self test

`--fixture tests/gate/fixtures --expect ...` serves a page built to carry every defect
class on purpose and fails if the gate stops reporting any of them. It runs before the
real gate in CI, so an assertion that silently stops working cannot pass as a clean
site.

## Wiring

The `gate` job in `.github/workflows/demo-checks.yml` builds the bundle, serves
`dist/` on 127.0.0.1:4173, runs the self test, then runs the gate with the baseline,
and both publish jobs now need it. If the build's upload directory stops being
`dist/`, that job needs the new path in one place.

## States the sitemap cannot reach

`tests/gate/scenarios.mjs` drives the states a route walk never sees, because that is
where a person actually spends time: a customs line typed in words and confirmed, a
brief submitted to Innovator, teeth picked on the lab chart. Each scenario loads the
page at 390, performs the action, and then runs the same checks on the result: no
sideways scroll, every control named, axe at WCAG 2.1 AA, no NaN or undefined in the
panel, and the scenario's own rule (Copy must stay shut on an invalid bridge).

    npm run gate:scenarios -- --base-url http://127.0.0.1:4173 --baseline tests/gate/baseline.json --strict

They are a separate file on purpose. A scenario depends on a state, so a failure there
is a behaviour failure, not a page-load failure, and the two should not look alike.

## Keeping the baseline honest

    node tests/gate/baseline.mjs --reports gate-report.json gate-scenarios.json
    node tests/gate/baseline.mjs --reports ... --write --reason "why a count went up"

Entries that no longer reproduce are dropped, which is the list shrinking. A new
fingerprint is only written when `--reason` is given, and the reason is stored in the
file with its date. So a fix that lands deletes its entries in the same commit, and a
count going up carries a sentence explaining it, in the commit rather than in a report.
