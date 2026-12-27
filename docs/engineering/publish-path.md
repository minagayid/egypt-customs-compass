# The publish path, as it stands on 25 December 2026

Written so that a run that dies mid-queue does not take the whole picture with it. Everything here
is a fact checked today, not a plan.

## Who publishes

One publisher: the deploy owner. Lanes that cannot push send patches to main's owner, who lands
them. A lane's SHA never enters this repository's history, which is why the trailer below exists.

## How a publish happens

`.github/workflows/demo-checks.yml`, on every push to main:

1. **test** builds the bundle, runs the checks, and records `sha` - the commit this run tested.
2. **publish** checks out that exact commit, builds again, runs the bundle checks on the zip that
   will go out, and deploys it with `wrangler pages deploy dist --commit-hash="$TESTED"`.
3. It then reads `/version.json` back with a cache-buster and compares all four hashes with the
   `version.json` inside the zip it just deployed (`scripts/verify-served-revision.py`). A
   disagreement fails the run loudly.

The concurrency group `atlas-production` with `cancel-in-progress: false` serialises publishes. It
does not order them - a queued run for an older commit can start after a newer one has finished.

## Building locally: the one download to pre-seed

A local build that has never run before sits for minutes with no output. It is not
slow and it is not hung in the zip writer: it is inside `urllib`, downloading the
BodyParts3D release that the anatomy library is cut from. The last line before a
kill says so, and only if the build runs unbuffered:

    downloading https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip (412 meshes needed)

That archive is 142,717,267 bytes and takes about two minutes at roughly 1.2 MB/s.

**Pre-seed it, as a required step, before the first build:**

    python3 scripts/fetch-muscle-geometry.py

It writes `data/anatomy/geometry/muscle-bodyparts3d-obj.zip` (59 MB, 412 meshes),
checks every mesh against the SHA-256 in the index, and is safe to run twice: an
archive whose hashes all match is left alone. Skipping it does not fail the build,
it makes the build look like a hang, which is why it is written here rather than
left as a thing everyone rediscovers.

If the build ever runs in CI again, this step belongs in it, cached on the archive's
hash.

**The figures a release compares against**, measured on 27 December 2026 from a
fresh clone of main (`5b11a7b`) after the pre-seed:

| what | value |
| --- | --- |
| build wall clock | 50 s |
| bundle | 163,978,842 bytes |
| files | 15,844 |
| anatomy library | 718 structures, 718 meshes, 48 teeth |
| markdown twins | 187 |

A build whose file count or anatomy counts move is a build that shipped something
different, and those two numbers are the cheapest way to notice.

## The two rules that keep production honest

**The build token is the commit.** `asset_version()` returns the commit's first eight characters
when the tree is a checkout, so `?v=` moves whenever the bytes can. It used to hash the shared
assets, and on 25 December it sat unchanged across two deployments while the commit moved - every
asset URL was cache-stable across a deploy, and a page and a data file from different builds could
be served under one token that claimed to be current.

**A publish may only move forward.** Before uploading, the job asks the GitHub compare API whether
`served...tested` is `ahead`. `behind` and `diverged` are refused; so is a failed request. This
replaced a `git merge-base --is-ancestor` check that could not work: the publish job checks out one
commit at depth 1 and fetched another shallowly, so the two sat on separate shallow roots,
`merge-base` exited 1 meaning "not an ancestor" when it meant "I cannot see", and an older commit
published over a newer one at 12:42:01Z. The lesson generalises: a shallow clone turns "I cannot
tell" into "no", and "no" reads as permission.

## The record

Every patch landed carries a trailer in the commit that lands:

    Patch-Source: 4c80b91 genopedia (genopedia-g01-strict-parser-on-0101eab-5265b8a8.patch)

`docs/engineering/landed-patches.md` is generated from those trailers by
`python3 scripts/landed-patches.py`, and `tests/landed-patches.test.mjs` runs it with `--check`. The
generator deepens a shallow clone before reading and fails loudly when it cannot, because a table
built from a depth-1 checkout is empty for a reason nobody would notice.

## What a served version means

A route is served when three things agree:

1. `/version.json?cb=<random>` reports the four hashes - `commit`, `build`, `functions`, `bundle`.
2. The newest production deployment in the Cloudflare Pages API names the same commit.
3. The probe for something that commit added is present: a string in a served script, a row in a
   served data file, a page whose own `?v=` token equals `build`.

The third leg is the one that catches a page and a data file from different builds. `--pair` in
`scripts/verify-served-revision.py` takes a page URL, a regex for the numbers on it, a data URL and
the JSON paths that must carry the same numbers, and says which of the two ways a pair can disagree
it is.

`built_at` in `version.json` is the build's own timestamp. Before it existed, the only date on a
served artefact was the anatomy library's `generated`, which is the date the data was made.

## Deploy history, 25 December (UTC)

| time | deployment | commit | what it was |
| --- | --- | --- | --- |
| 12:39:30 | 004e8dd1 | 2366361c | the token/check fix, green, forward |
| 12:42:01 | 15ef5cfc | eb048749 | **backwards** - the guard could not see the ancestry |
| 12:17:41 | 90fdad1b | e4c864e | forward |
| 12:10:07 | c544df68 | 09bd869 | forward |

Every one of these is `ad_hoc` in Cloudflare's record, because a wrangler upload is a direct upload
and this pipeline always deploys that way. `ad_hoc` does not mean "not CI". `deployed_by` in
`version.json` names the workflow actor when the build ran in Actions.

## Queue, in order, as of this note

1. The publish carrying the new guard - read its line and quote it; a guard that has never refused
   anything is not yet a guard.
2. Write-authority patch, then the decisions-scope patch on top of it. Neither lands alone.
3. The model lane's six commits (two visible to a visitor; one Space not live; one route no page
   calls).
4. 0052, the emergency head copy. Then 0053, the owner-naming copy.
5. The CSP, last, tested against the served headers.

Open and not closable on tests alone: ProCAD P-10 (needs the four fixtures driven through the
deployed inspector), and the French not-screened walk, which passed on 2366361 and must be re-walked
on whatever is actually served.

## The publish job cannot move production, and recovery is a dispatch

Written 25 December after the audit, because the first version of this was wrong in a way that
would have been invisible until it fired.

The publish job used to run `scripts/verify-served-revision.py --repair` on every push to main.
On a mismatch it walked back through older production deployments and re-pointed production at
the first one whose commit matched its own label. Four things were wrong with that:

- `served_version()` returns an error marker when the read fails, and `same()` treats a missing
  field as a difference, so a 403, a timeout, invalid JSON or a partial identity arrived at the
  repair path looking exactly like a mismatch. A read the job could not make became a write.
- It chose its own target. "The newest older deployment" is a policy nobody agreed to.
- It compared the commit only, so a bundle built from another tree and labelled with the right
  commit would have passed the rollback check - the same failure the four-field identity exists
  to catch.
- Each attempt in the walk was a fresh rollback, so an unknown state could produce several
  writes.

It is gone. Two things replaced it, and they are kept apart on purpose:

- `scripts/verify-served-revision.py` is read only. It exits 0 when the edge serves the four
  fields of the zip that was deployed, 1 when it serves a readable identity that differs, and 2
  when the identity cannot be read at all. It writes nothing in any of those cases, and it has no
  flag that could make it write.
- `scripts/recover-production.py` moves production, and only from the `Recover production to a
  named deployment` dispatch (`.github/workflows/recover-production.yml`). The dispatch requires
  one deployment id and the four hashes that must be serving afterwards; there is no default
  target and no "newest older" policy. It reads production first and stops without writing if
  that read is unreadable, because a rollback on top of an unknown state is how you get two. It
  performs at most one rollback, then reads all four fields back and fails loudly when any of
  them differs. No second attempt.

`tests/publish-recovery-readonly.test.mjs` holds the acceptance cases: 403, timeout, invalid
JSON, partial identity, and same-commit-different-bundle each assert that the stub recorded no
write at all - the assertion is on calls made, not on whether an exception was raised - and the
recovery path asserts exactly one POST, to the deployment that was named.

The backwards guard stays a refusal. When a run's commit is not ahead of what the site serves it
fails before deploying and prints both commits and which is newer, so the next person does not
have to work out what happened from a run log.

## Before every push, not in CI: the sentence corpus

`tests/fixtures/homz-sentence-levels.json` records the level every sentence in the test suite is
expected to produce, and the check refuses any sentence it has never seen. That is the right
behaviour in the wrong place: it stopped two pushes at the test step on 26 December (e761c94 and
f90cc1a), each time costing a failed run and a re-push for something a local command settles in a
second.

It belongs in the local pre-push run, beside eslint over `atlas-pages`, `check-route-languages`
against a built bundle, and `check-function-bodies`:

    node --test tests/homz-sentence-corpus.test.mjs

A failure there means a new sentence needs sanctioning, and sanctioning is a deliberate act:

    HOMZ_CORPUS_UPDATE=1 node --test tests/homz-sentence-corpus.test.mjs

then read the diff of the snapshot before committing it. The assertion itself is not weakened: the
snapshot still refuses anything nobody has looked at.

## The gates run before the push, not when somebody remembers

`scripts/pre-push-gates.sh` runs the corpus snapshot check and eslint, and refuses the push if either
fails. Install it once per clone, because git does not version hooks:

    ln -sf ../../scripts/pre-push-gates.sh .git/hooks/pre-push

It exists because on 26 December the corpus check was run on nine pushes and skipped on the tenth, the
hurried one; the deploy failed at that assertion, the publish step never ran, and the fix sat on main
unserved until a second build was spent. A rule that depends on remembering is not a gate.
