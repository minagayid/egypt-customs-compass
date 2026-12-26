# The visual gate: advisory, with an empty baseline, 26 December 2026

Recorded so this is not rediscovered later as a mystery. Everything here is what the records say,
with the timestamps as they are stored.

## The state

- Workflow **"Customs demo checks"** (`demo-checks.yml`, id 450838148) is `disabled_manually`.
- Its state was set at **2026-12-26T16:29:46+02:00**, as the workflow record shows it. The record
  does not name an actor, and this document does not guess one.
- **A push to a disabled workflow starts nothing.** Verified on 26 December: the push that landed
  the blocking-gate change (f8bf9db..18b7b7a) produced zero runs for that sha - not queued, not
  pending, absent. So "the run is red" and "there is no run" are different states, and only the
  first is visible in a run list.
- The gate's **baseline is empty**: thirteen findings closed on 26 December - eleven account pages
  overflowing at 360 px and `/homzdoctor/me/` missing x-default - measured at zero over 190 routes
  in four language batches against production at 3fc24411.
- `publish` therefore still needs **[test, patch-guard]**. The gate runs on every push but does not
  block a deploy. `publish-backup` needs `[test]` and is deliberately not part of this.

## What "held" means, precisely

The gate goes blocking on **the first push that produces a green gate job**. That push has to
happen when the deployment stand-down is lifted, not before: re-enabling the workflow is not a test
toggle, it is the end of the stand-down, because a push then deploys as well as tests.

## The sequence when the stand-down lifts

1. **The change, one line.** In `.github/workflows/demo-checks.yml`, `publish.needs` becomes
   `[test, patch-guard, gate]`, and the comment above it records the date, the measurement and the
   instruction not to drop `gate`. `publish-backup.needs` is not touched.
2. **The push that produces the run.** Re-enable the workflow, then push that commit to main. The
   run is the test of the gate itself: it is the first time the gate walks the built output rather
   than production.
3. **What to watch, in the gate job:**
   - *Fetch the muscle geometry* - a 59 MB download; if the build later stalls, this is why.
   - *Build the bundle this commit produces* - expect a bundle hash and 15,844 members.
   - *Install the gate* - playwright and axe.
   - *Prove the gate still catches what it is for* - `npm run gate:selftest`, expect all nine
     expected assertions to fire.
   - *Serve the built output* - `http.server` on 127.0.0.1:4173 over `dist/`.
   - *Walk every page, in four language batches* - expect 190+ routes and an empty findings array.
   - *Walk the states a page load cannot reach* - the states pass.
   - The job's total time, for the record.
4. **If it is green:** the three-way needs line stays and the gate is blocking from then on.
5. **If it fails or hangs:** revert `publish.needs` to `[test, patch-guard]` in a new commit
   immediately and report what the job did. Do not leave main with a blocking dependency that has
   not been seen to pass, and do not add a real finding to the baseline to get a green.

## Why this is written down

A blocking dependency on a job nobody has watched run is how a working pipeline stops publishing.
The publisher wrote that condition into the workflow itself when it made the gate advisory; this
document is the other half of it, so the next person to lift the stand-down finds the next step
where they are already looking.
