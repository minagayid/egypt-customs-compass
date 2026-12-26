# What a HomzDoctor listing costs in KV List operations

KV List is metered on its own and much tighter than reads: the Cloudflare free plan allows **1,000
list operations a day** against **100,000 reads a day**. On 25 December 2026, 747 of those 1,000 were
spent before the evening, and the case listing was one of the paths paying a list per page view.

Two fixes have been made to it, and this note says why both are here rather than one.

## 1. The key-name cache (`functions/api/_list-cache.mjs`)

A listing reads its key names at most once per twenty seconds per isolate, and a write in the same
isolate forgets the prefix. That took a listing from **one list per page view** to **one list per
twenty seconds**, which is the right fix for a page a person opens.

It is not the whole fix for a page that polls or is left open. Twenty seconds is 4,320 windows a day,
so one open queue tab spends more than four times the daily allowance on its own, and each isolate
holds its own copy. And the cache holds key names, not who filed a case, so an account's own listing
still reads every case in the store to find its own.

## 2. The case index (`idx:cases`)

`idx:cases` is one KV value holding the cases that exist, written wherever a case is written
(`putCase`, the single place every case write goes through) and edited where a case is deleted. A
listing reads that value and fetches the records it names.

| Path | Before | Cache only | With the index |
| --- | --- | --- | --- |
| List the case list | 1 per 100 keys, up to 4, per view | 1 per 20 s per isolate | **0** |
| An account's own case list | 1 per 100 keys per view, then a read of every case | same | **0 lists, and only its own records read** |
| A queue left open for a day | 4,320+ | 4,320 | **0** |
| Rebuild after the index is missing | not applicable | not applicable | 1, once, through the cache |

Measured by `tests/homz-kv-list-budget.test.mjs`: twenty listings make zero list calls, five cold
listings with the cache emptied between them make zero, an account listing makes zero and reads three
keys instead of every case, and the fallback for a store written before the index makes exactly one.

The cache stays, and stays in use: it is what the rebuild reads key names through, so the one-time
rebuild is a cached listing rather than a fresh scan.

## What the index can be wrong about

- **Eventual consistency.** KV is eventually consistent, so a listing can miss a case written a
  moment ago in another colo. The scan and the cache had the same window.
- **A lost entry.** Two writes at the same instant both read the index and both write it back, so one
  entry can be lost. The case itself is untouched and still opens by its link. The index is rebuilt
  from the store by deleting `idx:cases`, or automatically by the next write or listing that finds no
  index at all.
- **A stale entry.** A listing drops an entry whose record reads back empty, which is what a case at
  the end of its retention already looked like. A stale index never erases a case.
- **The ceiling.** 400 entries, the same ceiling the scan had.

## The photograph listing is deliberately left uncached and unindexed

`deleteCase` lists `img:<case id>:` once per delete. That is one list per delete, not per view, and
both the cache and an index were rejected for it: a cached or stale copy of that listing leaves a
person's photographs in the store after they deleted the case, which is the one outcome that path
exists to prevent.

**Do not optimise this one to zero.** The case listing earned its index because the numbers are
4,320 against 0 for a queue left open. This path does not: a delete happens once per case, and its
single list is affordable at any traffic this deployment will see. An index here would be a second
place that has to be right about which photographs exist, and the failure mode is a person being
told their photographs are deleted while they are still there. One list per delete is a cost; that
is not a cost, it is the delete failing at the one thing it promised.
