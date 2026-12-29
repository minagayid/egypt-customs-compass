# Is the library complete? No. Here is what is missing, by name.

29 December 2026. Written because a count is not coverage.

## What each index holds, by system

| system | v4.5 (this package) | served library (718) |
|---|---|---|
| arteries | 403 | 0 |
| veins | 211 | 0 |
| organs | 196 | 0 |
| nerves | 98 | 0 |
| joints | 22 | 0 |
| muscles | 6 (mostly tendons) | 411 |
| bones | 1 (manubrium) | 207 |
| cartilage | 1 (intervertebral disk) | 51 |
| teeth | 0 | 48 |
| fat / fascia | 2 (iliotibial tract) | 0 |
| skin | 2 (hair of head, pubic hair) | 1 (surface) |
| unclassified | 68 | 0 |
| **total** | **1,010** | **718** |

The two indexes are complementary, not duplicates: `COVERAGE-VS-SERVED.md` finds one shared display name out
of 718. Together they are 1,728 row ids. **They are not merged**, and dot has ruled that they are not to be.

## Missing by name

Probed against both indexes by name. A zero in both columns means the structure is not in either.

| structure or family | v4.5 | served | where it stands |
|---|---|---|---|
| heart | 0 | 0 | **missing from both** |
| lungs (parenchyma) | 0 | 0 | **missing from both** - airways exist (bronchial tree), the lung itself does not |
| uterus | 0 | 0 | **missing from both** |
| ovaries | 0 | 0 | **missing from both** |
| larynx | 0 | 0 | **missing from both** |
| vagus nerve | 0 | 0 | **missing from both** |
| facial nerve | 0 | 0 | **missing from both** |
| sciatic nerve | 0 | 0 | **missing from both** |
| brachial plexus | 0 | 0 | **missing from both** |
| lymphatics (vessels, nodes, thoracic duct) | 0 | 0 | **missing from both** |
| fascia (beyond the iliotibial tract) | 0 | 0 | **missing from both** |
| menisci | 0 | 0 | **missing from both** |
| skull as a structure | 0 | 0 | **missing from both** (its bones are in the served set individually) |
| teeth | 0 | 48 | served set only |
| femur, mandible, sternum, clavicle, humerus | 0 each | 2, 1, 1, 2, 2 | served set only |
| muscles (411 named) | 6 | 411 | served set only |

Present in v4.5 and absent from the served set: the whole vascular tree, 98 nerves, 196 organs, 22 joints.

## The plain answer

**Not complete.** Not as one artifact, and not as the union of the two.

- As one artifact: v4.5 holds the vascular, nervous and organ content and almost none of the skeleton or
  musculature. On its own it is not a body.
- As a union: bones, muscles, teeth, vessels, nerves and organs would be covered, but the heart, the lungs,
  the uterus and ovaries, the larynx, the major named nerves and plexuses, the lymphatics, the fascia and the
  menisci are in neither index.
- On evidence: 778 of 973 regions rest on the English name alone, 28 structures have no name at all, and 5
  Arabic terms are disputed and awaiting a clinician.

## The coverage union, and why it still is not completeness

`union-coverage-2026-12-29.json` holds both indexes as 1,728 rows with provenance per row, no merge and no
dedup: muscles 417, arteries 403, veins 211, bones 208, organs 196, nerves 98, cartilage 52, teeth 48, joints
22. That closes the six-muscle hole and the missing bones, because those rows come from the served set.

It does not close the list above. Heart, lungs, uterus, ovaries, larynx, the named nerves and plexuses, the
lymphatics, the fascia and the menisci are in neither index, so they are in neither the union nor this file's
counts.

## What would close the gap

1. A second open source publishing the missing families (heart, lungs, reproductive organs, lymphatics,
   fascia) under a permissive licence, mapped to the same region vocabulary.
2. The served set and this one brought together under one index - a decision, not a build.
3. A clinician's pass over the five disputed Arabic terms and over the 778 name-only regions.
