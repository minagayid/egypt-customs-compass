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
