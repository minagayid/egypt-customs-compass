# The DentaLoop case path: how a case leaves a clinic and arrives at a lab

Written 21 December 2026, when the submit path was built. It records the decisions that
would go wrong quietly if someone changed them without knowing why.

## The shape

A clinic fills the lab order on `/dentaloop/lab/`, names a lab, ticks the attestation and
records the version. That posts to `POST /api/dentaloop/case`, which stores the case and
its first version in the site's KV store under the lab it is addressed to. The scan the
clinic already loaded on the page is then posted to `POST /api/dentaloop/scan?ref=…` and
stored against the same reference.

The lab opens `/dentaloop/lab/queue/?lab=<slug>#t=<claim token>`, sees its cases with the
teeth, material, shade, due date, version count and the scan's size and SHA-256, and can
download the scan or remove the case.

## The decisions

**The clinic's file name is never stored.** A scan file can be named after the patient.
The stored name is the neutral `scan.stl`; the case reference identifies the file, and the
page shows the size and the digest, never a name. Do not "improve" this by showing the
original name.

**The upload token is per case.** `POST /api/dentaloop/case` returns an upload token whose
hash is stored on the case. The scan upload must present it. Without it, anyone who guesses
or overhears a reference could overwrite that case's geometry, and the lab would download a
scan that is not the one the clinic sent.

**The lab's claim token is stored as a hash and travels in the fragment.** It is checked on
every read and is never in a URL that reaches a server, so it does not land in a log or a
referrer. There is no account and no sign-in behind it: the link is the key, and both the
clinic page and the queue say so. Anyone holding the link can read that lab's cases.

**The store is KV, and the cap is 24 MB.** This is a store limit, not a clinical one. A real
intraoral scan can be larger. A file over the cap is refused with its size and the cap
named, and the case stays recorded without its scan rather than failing silently. A larger
file needs a different store (object storage bound to the project), which is a decision for
whoever runs the deployment, not something to work around.

**A case can take a few seconds to appear in its queue.** KV is eventually consistent: the
write succeeds first and the list catches up. The queue page says so and looks again twice
by itself. Do not read an empty queue a second after a submit as a lost case.

**The reference lab is a reference lab.** It exists so the path is real end to end, it is
labelled on both sides, and no customer work goes to it. A case submitted from a page with
`?demo=1` is stored with `demo: true` and the queue badges it as a demonstration.

## Two gaps to start from, not to work around

**A case can arrive with no author.** The claim link opens the lab's queue and accepts a
submission from anyone holding it, and the case record has no field for who sent it: no
account, no name that is verified, nothing to check a sender against. That is fine while the
lab is a demonstration and the only link is one the owner issued by hand. It is not fine the
moment a lab takes real work through it, because a queue that cannot say who sent a case
cannot resolve a dispute about one. Fixing it means a session or a signed submission, not a
free-text field.

**A case cannot be marked as junk, demo or test after the fact.** A record carries a `status`
field, but nothing sets it and the queue does not filter on it, so every case in the store is
a case on the page. The only way out is the delete the claim link can do, which removes the
case, its scan and its reference together. So a test submission is indistinguishable from a
customer's, and the only way to hide one is to destroy it. The next piece of work on this page
should start here: a state that hides a case from the queue while keeping the record, its scan
and its reference intact, with a way back. Until that exists, do not delete a case to make a
recording: ask the owner whether the case was theirs.

**Every take that presses files a case.** Recording a demonstration of the submit path creates
real records in the real queue, one per take, with whatever placeholder values the recorder
typed. There is no recorder mode, no dry run, and no way to mark a case as a recording, so a
video session leaves a queue that has to be tidied by hand and a case that may be a customer's
sitting next to three that are not. This is the same missing state as above seen a third time:
a case needs a kind that can be set, that the queue shows and filters on, and that a recording
can carry from the moment it is filed.
