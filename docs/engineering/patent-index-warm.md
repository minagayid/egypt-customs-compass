# The patent index warm job: what it warms, and the two problems it has tonight

Written 26 December 2026, 02:35 Cairo. Everything here is measured, not inferred.

## What the job is for

The EPO Linked Open Data register takes thirty to sixty seconds to answer a wording it has
never read, and about a second afterwards. The panel answers at five seconds and tells the
reader the register is still reading; the answer is kept in the deployment's KV when it
lands. This job asks the three topics the page itself suggests, waits, asks again, and fails
if a topic is still cold — so a reader pressing a chip does not pay the cold scan.

## Problem 1: one of the three topics can never be warmed

`passive cooling buildings` is un-warmable. Measured on the dispatched run 51870949219
(26 December 2026, 00:29Z):

| topic | ask 2 | ask 3 |
| --- | --- | --- |
| passive cooling buildings | 5.24s, 1 row, no indexFetchedAt | 5.29s, 1 row, no indexFetchedAt |
| wind turbine blade | 0.06s, 25 rows, indexFetchedAt 2026-12-25 | — |
| solar panel soiling | 0.08s, 19 rows, indexFetchedAt 2026-12-25 | — |

Ask 2 came after a 120-second wait and ask 3 after another 60. The register itself was timed
directly on the same query at 21:50 the evening before: 47.9 seconds to answer once, and
later repeats timed out at 55 seconds. The platform keeps background work alive for roughly
thirty seconds after the response, so the scan is cut before it can be stored — every time.

So the job fails on that topic, and it is meant to. The fix is to stop the page suggesting a
field that cannot be warmed, not to silence the assertion. A comment beside the topic in the
workflow says the same thing with the date, so the next person to see the red does not
"fix" it by removing the check.

## Problem 2: the schedule does not fire

The workflow is `active`, its file on main carries `cron: '17 */6 * * *'`, and the runs API
returns **zero** runs created after 2026-12-25T19:00:00Z. The only scheduled run on record
is 51831062609, created 18:43Z, which is the version before the assertion was added. The
00:17Z run did not happen by 00:29Z, twelve minutes late, and had not appeared by 02:33Z.

What was checked, so the morning does not repeat it:

- `GET /repos/minagayid/egypt-customs-compass/actions/workflows/patent-index-warm.yml` →
  `state: active`, `updated_at` 2026-12-25T08:55:17Z.
- `GET .../runs?created=>2026-12-25T19:00:00Z` → `total_count: 0`.
- The file on `main` at the time of checking → carries the cron and the new steps.
- `POST .../actions/workflows/patent-index-warm.yml/dispatches` → HTTP 204, and the run
  started within seconds and executed the whole job. So the job works; the trigger does not.

GitHub does delay or drop scheduled events under load, and this repository took a very large
number of pushes tonight. What has not been ruled out: the schedule being dropped repeatedly
rather than delayed once, and whether a schedule on a workflow whose file changed several
times in an hour gets re-registered. The next things to check in the morning: whether the
00:17Z and 06:17Z runs appear at all, and if not, whether a `workflow_dispatch` trigger plus
a separate cron on a quiet workflow file behaves differently.

Until then the job only runs when a person dispatches it, which is not a watch.

## Morning measurement, 26 December 2026, 06:56 Cairo, served build d2875597

Two candidates for the field that would replace `passive cooling buildings`, each asked cold
and then again after a wait, two asks apiece so the register is not hammered:

| candidate | ask 1 (cold) | ask 2 (after ~110s) | first row |
| --- | --- | --- | --- |
| water desalination membrane | 5.35s, 10 rows, pending | 0.43s, 25 rows, indexFetchedAt 2026-12-26T04:57:02.197Z | "Reinforced roof waterproofing-membrane" |
| hydrogen storage tank | 5.21s, 3 rows, pending | 0.38s, 22 rows, indexFetchedAt 2026-12-26T04:57:02.602Z | "HYDROGEN STORAGE TANK" |

Both warm, which is the property `passive cooling buildings` does not have. The difference is
the first row: the hydrogen set leads with the topic itself, while the desalination set leads
with a roof waterproofing membrane, so its ranking reads off-topic to a reader who presses it.
Recommendation: hydrogen storage tank.

The timestamps are ISO, not a bare date: that is `indexFetchedAt` carrying the time it was
read, which the 25 December change made and this build serves.

## The schedule: what the runs API actually shows, 26 December 07:05 Cairo

I claimed in a report at 06:59 that two consecutive slots had been missed, 00:17Z and
06:17Z. That was wrong: 06:17Z is 08:17 Cairo and had not come round yet. Corrected here
with the full list, which is also what settles the cause.

Every scheduled run of every workflow in this repository, last three days:

| workflow | last scheduled runs |
| --- | --- |
| Reproduce what is served | 25 Dec 10:21Z, 24 Dec 10:11Z, 23 Dec 09:52Z |
| Customs demo checks | 25 Dec 08:56Z, 24 Dec 08:46Z, 23 Dec 08:43Z, 22 Dec 08:49Z |
| Patent index warm | 25 Dec 18:43Z — and nothing else |

So the repository's schedules do fire: two other workflows have fired daily and roughly on
time for days. The patent warm job is the odd one, and its own record is:

- The workflow was created 25 Dec 08:55Z.
- Its 12:17Z slot produced no run.
- Its 18:17Z slot produced run 51831062609 at 18:43Z — twenty-six minutes late.
- Its 00:17Z slot produced no run.
- Its 06:17Z slot is at 08:17 Cairo, which had not arrived when this was written.

What that evidence supports: a six-hourly schedule that fires late when it fires at all, and
drops slots. What it does not support: the leading explanation I wrote here at 02:35, that a
file edited several times in an hour stops being re-registered. The one run that did fire
started from a commit before any of those edits, and two other workflows with untouched
files behave normally, so "we edited the file" is not what distinguishes this job.

GitHub documents that `schedule` events are delayed under load and can be dropped. This
repository took a very large number of pushes overnight, and a six-hourly schedule that
loses a slot leaves the page's chips cold for six hours or more.

What follows from that, and is a decision rather than a patch: either the cadence goes to
hourly, so a dropped slot costs an hour instead of six — a warm topic costs the register
nothing, only a cold one re-scans — or the schedule moves to a file nobody edits, which does
not fix a dropped slot but does remove one variable. The first is the one that addresses the
evidence.

## The fix, 26 December 07:05 Cairo

Hourly cadence, with a six-hour floor on the actual scan. The job's first step asks
`/api/patent?index=age&q=...` for each topic: that reads the deployment's KV and returns the
time the kept answer was read, and it never touches the register, so it cannot start a scan.
When all three are fresher than six hours the job exits with no register call at all; when
one is stale it runs the warming step and its assertion as before. A dropped slot now costs
an hour instead of six, and the register is asked no more often than it was.

The age endpoint lives inside `onRequestGet` rather than in a separate `onRequest` export,
because Pages routes a GET to `onRequestGet` and never reaches a general handler beside it -
a trap that would have looked like the endpoint working while returning the search answer.

## The push trigger, and what it settled, 26 December 08:02 Cairo

A push trigger on the patent files was added at 06:00:43Z (commit 1ea40ac). Run
51906338947 started **four seconds later** and finished green:

```
index age: hydrogen storage tank FRESH ageMs=3828797 at=2026-12-26T04:57:02.602Z
index age: wind turbine blade STALE ageMs=108051752 at=2026-12-25
index age: solar panel soiling STALE ageMs=108052124 at=2026-12-25
hydrogen storage tank -> ask 2: 22 rows, 0.250093s, indexFetchedAt=2026-12-26T04:57:02.602Z
wind turbine blade -> ask 2: 25 rows, 0.060052s, indexFetchedAt=2026-12-25
solar panel soiling -> ask 2: 19 rows, 0.066226s, indexFetchedAt=2026-12-25
all three topics answered from the index
```

So: push triggers fire immediately; the schedule does not fire at all. That is the
scheduler, not the job, and it belongs on a list of things to raise with GitHub rather than
something to keep working around. The push trigger stays until the schedule is understood.

The floor behaved as designed: the age is read from the index without touching the register,
and a topic whose kept answer is older than six hours re-runs the warm step, which reads the
same index and costs the register nothing - every ask in that run came back from KV in a
tenth of a second.
