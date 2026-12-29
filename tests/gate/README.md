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
## Proving the gate still catches what it is for

    npm run gate:selftest

The self test serves pages that each carry one defect and fails if the assertion that
should notice it stays quiet. It also runs a page with nothing wrong with it and fails if
the gate reports anything there, because a gate that starts over-reporting is the other
way this stops being trusted.

Every assertion the gate can make from a single page is provoked, one fixture page each,
so a failure names both the assertion and the page that proved it:

| assertion | fixture |
| --- | --- |
| A00-route-redirect | `redirects.html` (sends the browser to another page) |
| A01-canonical-present, A06-html-lang, A08-hreflang-set, A11-aria-current-matches-url, A13-img-alt-present, A15-control-name, A16-disabled-looks-enabled, A17-no-horizontal-overflow, A18-axe-wcag21aa | `broken.html` (the original fixture, which carries several at once) |
| A02-canonical-absolute | `canonical-relative.html` |
| A03-canonical-host | `canonical-host.html` |
| A04-canonical-clean | `canonical-query.html` |
| A05-canonical-self | `canonical-path.html` |
| A07-html-dir | `dir-wrong.html` |
| A09-hreflang-target | `hreflang-target.html` |
| A10-aria-current-nav | `aria-two.html` |
| A12-aria-current-language | `aria-lang.html` |
| A14-img-alt-meaningful | `alt-filename.html` |
| A19-lab-order-gate | `../fixtures-lab-missing/dentaloop/lab/index.html` |
| A20-disabled-when-invalid | `dentaloop/lab/index.html` |
| A21-route-declared | `../fixtures-site/`, a small site whose sitemap omits a page it links to |
| S01-state-reached, S02-no-broken-values, S03-no-horizontal-overflow, S04-control-name, S04-axe-wcag21aa, S05-lab-copy-gate | `../fixtures-states/`, a site where each state is wrong on purpose: a line that answers with NaN, a brief that empties the page, a Copy that stays enabled on an invalid bridge, a sideways panel and an unnamed button |
| nothing at all | `plain.html`, the clean control |

Two of the five runs are not fixture pages. The A21 run uses the gate's real walk path - a
sitemap, the route list built from it, the redirect table and the undeclared-link check -
because A21 compares the walk against a site's own sitemap, which a single page cannot
provide. The states run uses `scenarios.mjs` against a site where every state is wrong,
because until it existed nothing proved the states pass could fail at all. Both are also
regression tests for the plumbing: a change to the fixture path is exactly the change that
could quietly break the path the gate actually runs on.

One thing no fixture can reach, written down rather than left to be assumed:
**A00-route-serves** for a 4xx page needs a route with no file behind it, which neither
the fixture server nor the site fixture can produce. The redirect half of A00 is provoked
by `redirects.html`.

A fixture page cannot know the port the self test will serve on, so its canonical and
hreflang are written against a fixed origin and the self test passes
`--canonical-origin https://gate.test`. Without that, only a relative canonical could be
tested and the host, query and path assertions could not be provoked at all.

A directory's `index.html` is that directory's route (`fixtures/dentaloop/lab/index.html`
is walked as `/dentaloop/lab/`), which is how a fixture stands in for a route the gate
treats specially. Fixture mode walks every `.html` under the directory it is given, so
adding a page adds a proof, and `--only` narrows it to one page.

## Determinism

    npm run gate:determinism

A gate that blocks a deploy has to say the same thing twice, or a red run cannot be told
apart from a flake and the first thing anyone does is re-run it until it goes green. This
runs the gate twice over the fixtures and compares the findings as sets, ignoring order,
timings and the run timestamp, and also fails if the two walks covered different numbers
of routes. `--compare a.json b.json` does the same for two stored reports.

## A partial walk cannot empty the baseline

The gate marks its own report `partial` when it walked only part of the site (`--only`,
`--locales` or `--fixture`). `baseline.mjs` refuses to prune when any report it is given
says that, because every entry outside the part that was walked would look like it stopped
reproducing, and pruning is how known defects disappear without anyone deciding to drop
them. `--allow-partial` is the deliberate override. The fingerprint a finding is matched
by has one definition, in `tests/gate/fingerprint.mjs`, because when the gate and the
baseline tool each had their own copy they could drift and the failure would be silent in
the worst direction.
