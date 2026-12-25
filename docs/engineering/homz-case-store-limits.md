# The HomzDoctor case store: what it is good for, and where it stops

Written 25 December 2026, with the multi-clinic model. This note exists so the next person meets
the limit in writing before they meet it in production.

## What is true now

Case records live in Cloudflare KV. The store is right for the pilot: a handful of clinics, tens
of cases, one doctor reading a queue that was written for them by hand. It is cheap, it needs no
schema, and the release gate in front of it (`clinicalRelease`) decides whether anything is
stored at all.

KV lists by prefix. It has no relations and no queries. "The cases for clinic X assigned to
doctor Y" is either a scan of every case key or an index somebody maintains by hand, and the
index is the part that goes wrong.

## Where it stops

- Many clinics: a per-clinic list of cases is a key per clinic that must be rewritten on every
  change, and two writers to one key lose one of the writes.
- Assignment history: who assigned which case to which doctor, and when, is a record per
  assignment. KV holds it, but nothing can ask it a question.
- A patient's own list: the same shape, one key per patient, rewritten on every case.
- Reviewer queues: a reviewer sees the cases granted to them; with many reviewers that is a scan.

The practical ceiling is somewhere around a few hundred cases with a few clinics. Past that, the
manual indexes become the source of bugs, and the bugs are in access control, which is the one
place they must not be.

## What survives the move, and what does not

`lib/atlas-production/homz-case-access.mjs` survives untouched. It is a pure function on a case,
a person, a membership and the facts about that case. It does not know where the records live, and
that is why it was written that way: the rule "who may read this case" is the privacy promise, and
moving the store must not be the moment it is re-derived.

The key layout, the list helpers and the index maintenance do not survive. They are the part to
throw away.

## The move

Moving case records to D1 is a project, not a patch: every case route, the release gate, the
grant records and the migration of what is already stored. It is not started. It starts after the
model is proven by the first clinic actually using it, because a store migration before the first
user is work in the wrong order - the model will still change, and the migration would be paid
for twice.

Until then: keep the number of clinics and cases in the pilot range, and do not build a feature
that needs a query KV cannot answer without a hand-maintained index. If a feature needs one, that
is the signal to start the move rather than to add the index.
