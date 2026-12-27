# Production was deployed from a commit that was never landed

Written 27 December 2026, from a comparison of the served site against main at bcfdbe0.

The site serves build `3fc24411eadacb8b4b5ca932e14a8b4cc63fc121`. **That commit does not exist in
main.** The served `/version.json` says `deployed_via: "not a workflow run"`. It was committed at
16:25:59 on 26 December and built at 16:26:03, inside the same minute in which the workflow that
would have carried it was cancelled. So the honest description of the state this document repairs is
not that production drifted from the repository: production was published from a commit the
repository never received, immediately before the pipeline was switched off.

Two consequences follow, and both are why this is written down rather than fixed quietly. The site
cannot be rebuilt from the repository as it stands. And the next ordinary push from main would have
deleted a clinical safety gate from production, because main had never heard of it.

## What was compared

Every same-origin code file the site serves was fetched from `https://atlasworkbench.pages.dev` and
compared byte for byte with the same file in main: 41 files. Twenty-nine were identical. Eight were
explained by the build (cache-busted lazy imports carrying the bundle's commit token, and the
per-project `settings.js` files the build generates). Four were real differences, and they pointed
in both directions at once.

## The two the site had and the repository did not

- `/site/homzdoctor.js` served 26,225 bytes, main 24,441: 1,784 bytes ahead.
- `/homzdoctor/app.js` served 70,790 bytes, main 69,648: 1,142 bytes ahead.

The extra code is one gate and its two helpers: `PLAN_GATED = true` with the comment that the page
carries educational information only and that ordering a test from symptom text is patient-level
logic until a qualified clinician has reviewed the rule table; a `clearCards()` path that takes the
card's element out of the page rather than leaving an empty box; and a generation counter taken
before any early return, so a read that lands after the field was cleared cannot paint over it. On
the case page the same gate also removes an emergency card left over from a previous sentence.

None of it exists in any commit on main, and `grep -r PLAN_GATED` over the repository returned
nothing before this commit. The gate was applied at deploy time from outside the repository.

## The one main had and the site did not

`/site/procad.js` served 57,434 bytes, main 60,744: 3,310 bytes behind, missing two commits already
in main - 5bdd1bd, where a small mesh reports 0.1 rather than 0, and d25dd23, where a refused file
says why it was refused. This direction is the ordinary one: the next release carries it.

## What was done

The two served files were committed to main as served, byte for byte, rather than reconstructed.
Each was diffed against main first, with no context lines, which is the granularity that shows every
separate change: `atlas-pages/homzdoctor.js` is seven hunks, 30 lines added and 5 removed in the body
(32 added counting the two file headers), and `atlas-homz/app.js` is five hunks. Nothing else in
either file differs. `grep PLAN_GATED` now returns both files in the repository, so a push from main
no longer removes a safety gate that production is running.

Recovering the served bytes turned two tests red, and both were the tests' fault rather than the
gate's, which is worth recording because each is a shape we have been caught by before:

- `tests/homz-page-parity.test.mjs` requires every id the script reaches for with `$()` to exist in
  every language page. The gate asks `$('hd-topics')` before deciding whether a stale card needs
  taking away, and `hd-topics` is a box `refBox()` creates at render time, so it is in no page file.
  It joins the two ids the test already lists as created at render time. A negative control - adding
  a `$('hd-not-real')` that exists nowhere - still fails the test, so the check was loosened by one
  known dynamic id and not disabled.
- `tests/homz-intake-cards.test.mjs` pinned the exact text `if (seq !== cardsSeq) return;`. The
  served guard adds a second condition, comparing the field's text as well, so the line no longer
  matches a literal pin even though the guard is strictly stronger. The assertion now matches the
  sequence half of the guard with any trailing conditions. A negative control - removing the
  sequence comparison entirely - still fails the test.

## Why this is written down

The finding is not the gate. It is that the repository was not the source of what the site served,
in one direction for two files and in the other for a third, and nothing in the release process
noticed. A deploy that can carry a change the repository has never seen is a deploy that can also
drop one it has, which is exactly what the next push from main would have done to a clinical gate.

The check that catches it is the one that found it: fetch what is served, compare it with what is
committed, and treat every unexplained difference as a defect in the process rather than a quirk of
the build. It belongs in the release, before the push, not after it.
