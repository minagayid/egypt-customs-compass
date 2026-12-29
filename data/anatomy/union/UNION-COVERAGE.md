# Coverage union: two indexes, one file, no merge

29 December 2026. Built by `scripts/build_union.py`, checked by `scripts/check_union.py`, which prints
**UNION CHECKS PASSED** on this file.

## What it is

`union-coverage-2026-12-29.json` holds every row of both indexes, each keeping its own source, its own id and
its own provenance. 1,728 rows:

| source | rows |
|---|---|
| `bp3d-4.0` (library-v4.5-index.json) | 1,010 |
| `served-3.0.0` (served library index) | 718 |

**It is not a merge and not a dedup.** Nothing was dropped, nothing was renamed, no row was rewritten. Where
two rows share a display name both stay, and both carry an `identity_note` saying so - because identity is not
established and this file does not claim it. One such name exists (manubrium, `v45:FJ3290` and
`served:skel-manubrium`), and two rows carry the note.

## What it buys

Coverage, and the end of the "6 muscles" hole:

| system | union rows |
|---|---|
| muscles | 417 |
| arteries | 403 |
| veins | 211 |
| bones | 208 |
| organs | 196 |
| nerves | 98 |
| unclassified | 68 |
| cartilage | 52 |
| teeth | 48 |
| joints | 22 |
| fat / fascia | 2 |
| skin | 2 |
| surface | 1 |
| **total** | **1,728** |

Per row: `source`, `source_index`, `source_id`, `provenance` (the dataset, publisher, licence and, for the
v4.5 rows, the region evidence), `licence`, and `identity_note` where a name is shared.

## What the checks enforce

- every row carries source, index, id, licence and provenance
- rows with no name in their source are counted rather than hidden (28)
- union ids are unique; the row count matches the declared count; every source row is present
- shared display names are kept and noted, not silently merged
- every row is CC-BY-4.0
- the file states in its own note that it is not a merge and not a dedup

## What it does not do

- It does not prove identity for the manubrium pair, and it does not remove either row.
- It does not carry the served set's geometry: the union records its mesh paths, and those meshes live in the
  served build, not in this tree.
- It does not fill anything. The families missing from **both** indexes are listed in `COMPLETENESS.md` and
  are still missing.
