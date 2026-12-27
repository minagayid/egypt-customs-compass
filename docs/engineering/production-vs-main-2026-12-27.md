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

## Why nothing runs on a push: a workflow registration with no file behind it

The Actions API lists a workflow with id 454868727, name `ci`, path `.github/workflows/ci.yml`,
state **active**, created 2026-12-15T11:29:39+02:00 and never updated since. There is no `ci.yml` in
the tree, and no commit in any ref of this repository has ever added or deleted that path.

It has run exactly once: 15 December 2026 at 09:29:39Z, on commit `ceaa7bb2`, event `pull_request`,
completed successfully. `ceaa7bb2` is not in this repository at all - no branch contains it and
`git cat-file` cannot resolve it - so it is a commit on a fork.

That is the whole answer: a pull request from a fork carried a `ci.yml`, GitHub registered the
workflow and ran it once against that pull request's head, the file never landed here, and the
registration survives pointing at a path that does not exist on the default branch. A push to `main`
therefore matches nothing, so nothing is built and nothing is tested on push. Only the workflows whose
path filters a change happens to match ever start.

The consequence is the one that matters for this document: the repository can sit unbuilt and untested
indefinitely without anyone noticing, and that is a better explanation for production running ahead of
main than any single mistake. It is not repaired here. A workflow that began running on every push in
the middle of a deployment freeze would be a worse outcome than the gap, so this is recorded for
whoever lifts the freeze to decide on purpose.

## Why this is written down

The finding is not the gate. It is that the repository was not the source of what the site served,
in one direction for two files and in the other for a third, and nothing in the release process
noticed. A deploy that can carry a change the repository has never seen is a deploy that can also
drop one it has, which is exactly what the next push from main would have done to a clinical gate.

The check that catches it is the one that found it: fetch what is served, compare it with what is
committed, and treat every unexplained difference as a defect in the process rather than a quirk of
the build. It belongs in the release, before the push, not after it.

## The whole served tree, measured

The comparison above was made twice: once by following the code the pages load, and once by
building main and fetching every file the build produces.

**Code.** 234 same-origin files were reachable from the 184 routes at depth two through `src`,
`href`, static import, dynamic import and CSS `url()`. Of the 42 that are code and map to a file in
the tree, 36 are byte-identical to main, three differ only by the build's rewrite of `/lib/` to
`/lib-<token>/` (customs.js and innovator.js by 9 bytes, genopedia/profile.mjs by 18), and three are
real: the two homzdoctor files production carried and site/procad.js, which main carries.

**Every file.** Main was built locally and all 15,844 files in the bundle were fetched and compared:

| outcome | files |
| --- | --- |
| byte-identical | 15,450 |
| 308, all `.html` (Pages normalising `/x/index.html` to `/x/`) | 187 |
| 404, explained | 201 |
| differ | 6 |

The 201 are 140 under `functions/` (Cloudflare Functions, not static files), 59 under the build's own
`/lib-<token>/` paths, which only differ from production's token, and `_headers` and `_redirects`,
which are configuration and are not served. The 6 are the five known code files and `version.json`,
which carries its own stamp.

So no tariff shard, no anatomy mesh, no JSON and no image on the site is stale: every data file main
builds is byte-identical to the one being served. The divergence was entirely in code.

### The method that does not work, and why

A size-only HEAD sweep looks like the cheap way to do this and is not: it produces a false all-clear.

- A HEAD on a static file returns `content-type`, `cache-control` and an `ETag`, and **no
  `Content-Length`**, so every file compares as unknown.
- A `Range: bytes=0-0` request is ignored and answered `200` with the whole body, so a ranged check
  costs a full download anyway.
- The `ETag` is **not a content hash**. It differs from the MD5 of three files compared, one of them a
  byte-identical PNG, so it cannot stand in for one.

Full GETs are the only method: about 1.2 GB over 15,844 files, roughly 8 to 20 seconds per 1,000 at
twelve workers.
