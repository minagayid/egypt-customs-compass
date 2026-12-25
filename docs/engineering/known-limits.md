# Known limits we are living with

Not defects. Each one is a decision with a cost we have accepted, and each one says what
would make us revisit it.

## Denta Loop shares the core database

Denta Loop's tables live in the core Atlas database rather than a database of their own.
Decided 18 December 2026.

- The cost is **restore granularity, not row isolation.** A restore of the core database
  takes Denta Loop rows back with everything else, and Denta Loop cannot be restored on its
  own. Rows stay isolated from other products by their own keys and queries either way.
- Why: the Free plan allows ten D1 databases, and spending one on a product with no
  customers yet buys nothing we can use.
- Revisit when a paying customer's contract requires a separate restore boundary, or when a
  restore of the core database becomes slow enough to matter.
- Reversible: the tables move with a copy and a cutover, not a rewrite.

## A scan is kept for thirty days after the case closes

Decided 18 December 2026, and enforced in code: `atlas-dentaloop/lab/scan-retention.js`,
tested in `tests/dentaloop-scan-retention.test.mjs`.

- Kept while the case is open, then thirty days after it closes, then deleted. Deletion on
  request at any time. Deleting a case deletes its scan in the same operation, and the
  delete plan carries every file so a caller cannot leave one behind.
- Closing twice does not restart the clock, so a late edit cannot extend retention.
- **What is true today:** DentaLoop reads the STL in the browser and stores nothing, which
  the page says in every language. There is no server-side scan to expire, so
  `storesScans()` returns false and `mayClaimRetention()` keeps the page from promising a
  retention period it does not keep. The moment an upload path exists, the TTL comes from
  this module and the claim turns true in one place.
- Revisit if a lab's own record-keeping obligation turns out to need the scan for longer;
  that is a written question to the clinic and the lab, not a number we pick.

## Case photographs are deleted by prefix, not from the record

`deleteCase` in `functions/api/homz/_lib.mjs` deletes `img:<id>:*` by listing the prefix
before it removes the case. The earlier version walked the record's own image list, which
left every photograph behind whenever the record could not be read: the one case where a
person believes their photographs are gone and they are not. Tested in
`tests/homz-delete-case.test.mjs`, including the missing-record path.

## The case store is right for the pilot and wrong for many clinics

Case records live in KV, which lists by prefix and answers no questions: "cases for clinic X
assigned to doctor Y" is a scan or a hand-maintained index, and the index is where the bugs will
be - in access control, the one place they must not be. The practical ceiling is a few hundred
cases across a few clinics. The access rule itself (`lib/atlas-production/homz-case-access.mjs`)
is a pure function and survives a move to D1 untouched; the key layout and list helpers do not.
Moving the store is a project, not a patch, and it starts after the first clinic uses the model,
not before. Full note: `docs/engineering/homz-case-store-limits.md`.
