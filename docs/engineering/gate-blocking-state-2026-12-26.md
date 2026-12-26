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
- **The gate job has run once inside this workflow, and has never finished a whole run.** See the
  next section. The distinction matters: it is not a job that has never worked, it is a job whose
  last step was cut off by a cancellation.
- The gate's **baseline is empty**: thirteen findings closed on 26 December - eleven account pages
  overflowing at 360 px and `/homzdoctor/me/` missing x-default - measured at zero over 190 routes
  in four language batches against production at 3fc24411.
- `publish` therefore still needs **[test, patch-guard]**. The gate runs on every push but does not
  block a deploy. `publish-backup` needs `[test]` and is deliberately not part of this.

## The one run the gate job has had, and what it proved

Run [51960931060](https://github.com/minagayid/egypt-customs-compass/actions/runs/51960931060) on
`f8bf9db`, gate job
[160653790044](https://github.com/minagayid/egypt-customs-compass/actions/runs/51960931060/job/160653790044).
Started 14:25:41Z, the run was cancelled at 14:28:58Z; the workflow was disabled 48 seconds later.
The gate job started 14:25:47Z and its job-level conclusion is `cancelled` at 14:28:48Z - 3 m 01 s.

Step by step, from the Actions API:

| step | outcome | timing |
| --- | --- | --- |
| set up job, checkout, setup-node, cache | success | 14:25:48-14:25:53 |
| fetch the muscle geometry | skipped (cache hit) | 14:25:53 |
| build the bundle this commit produces | success | 14:25:53-14:26:36 (43 s) |
| install the gate | success | 14:26:36-14:26:59 (23 s) |
| prove the gate still catches what it is for | success | 14:26:59-14:27:01 (2 s) |
| serve the built output | success | 14:27:01-14:27:07 (6 s) |
| walk every page, in four language batches | success | 14:27:07-14:28:12 (65 s) |
| walk the states a page load cannot reach | **cancelled** | 14:28:12-14:28:45 (33 s in) |
| upload the gate report artifact | success | 14:28:45 (2,131 bytes) |

The other jobs in the same run: `test` green in 2 m 32 s, `patch-guard` green in 7 s, `publish`
cancelled while building its bundle (its step 7), `publish-backup` skipped.

So what is missing is **run-level completion**, not the gate's work: the cancellation ended the
run, and the job's conclusion is `cancelled` rather than green.

### The run's own numbers

The gate-report artifact from that run has now been downloaded and read (artifact id 17917580673,
2,131 bytes, five files). These are the run's own counts, not an inference and not a production
measurement:

| report file | routes | findings |
| --- | --- | --- |
| gate-en-ar.json (14:27:28Z) | 62 | `[]` |
| gate-es-de.json (14:27:42Z) | 44 | `[]` |
| gate-fr-ru.json (14:27:57Z) | 44 | `[]` |
| gate-hi-zh-hans.json (14:28:12Z) | 44 | `[]` |
| gate-states.json (14:28:45Z) | - | `[]`, `new_count: 0` |

So the gate walked **194 routes** across four language batches inside the workflow, with zero
findings in every batch, and the states pass wrote its report with zero new findings at 14:28:45 -
the same second the step was marked cancelled. The empty baseline held on the built output as well
as on production.

Note the correction this replaces: the 190-route figure quoted elsewhere is a measurement against
production at 3fc24411, and it is not this run's number. This run's number is 194, from the
artifact.

## What "held" means, precisely

The gate goes blocking on **the first push that produces a green gate job** - a gate job that
finishes a whole run, states pass included. That push has to happen when the deployment stand-down
is lifted, not before: re-enabling the workflow is not a test toggle, it is the end of the
stand-down, because a push then deploys as well as tests.

Because the flip must never ride on a job that has not completed, lifting the stand-down is a
**two-push sequence**:

1. Re-enable the workflow and push with `needs` still `[test, patch-guard]`. Watch the gate job
   finish a whole run, states pass included.
2. Only then flip `needs` to `[test, patch-guard, gate]` in the following commit.

## The sequence when the stand-down lifts

1. **First push, no flip.** Re-enable the workflow and push a commit that changes nothing about
   `needs`. Its run is the gate's first complete one.
2. **The change, one line.** Only after that run is green: `publish.needs` becomes
   `[test, patch-guard, gate]`, and the comment above it records the date, the measurement and the
   instruction not to drop `gate`. `publish-backup.needs` is not touched.
3. **The push that carries the flip.** That commit's run is the first one where the gate blocks a
   deploy.
4. **What to watch, in the gate job:**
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
5. **If it fails or hangs:** with the two-push sequence, the flip has not happened yet, so there
   is nothing to revert - report what the job did and do not flip. If a later flip is followed by a
   red gate, revert `publish.needs` to `[test, patch-guard]` in a new commit immediately. Do not leave main with a blocking dependency that has
   not been seen to pass, and do not add a real finding to the baseline to get a green.

## Why this is written down

A blocking dependency on a job nobody has watched run is how a working pipeline stops publishing.
The publisher wrote that condition into the workflow itself when it made the gate advisory; this
document is the other half of it, so the next person to lift the stand-down finds the next step
where they are already looking.
