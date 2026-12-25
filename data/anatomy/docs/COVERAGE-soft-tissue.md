# Soft tissue: what is in the library, and why fat and fascia are not

Library v3.0.1, 25 December 2026. Mina widened the library from bone to the whole body on
24 December: muscles, soft tissue and the external surface form join the bones. This note
records what that produced and what it could not.

## What ships

| Set | Count | Source | Licence |
|---|---|---|---|
| Muscles | 411 | BodyParts3D 4.0, IS-A tree (`isa_BP3D_4.0_obj_99.zip`), 99% polygon reduction | CC BY 4.0 |
| Skin surface | 1 | same archive, FMA7163 | CC BY 4.0 |

Each row carries its FMA id, the source concept name it was named from, its region and its
side. The muscle archive is not committed: `scripts/fetch-muscle-geometry.py` downloads the
release, takes exactly the 412 meshes the index names and verifies every one against the
SHA-256 in the index.

## Fat and fascia: not in the library, and why

- **BodyParts3D 4.0** publishes no adipose or fascia meshes. Its full IS-A archive (2,234
  OBJ files) was downloaded and searched: it carries bones, cartilages, muscles, vessels,
  nerves, organs and one skin surface, and nothing for fat, fascia or the integument beyond
  that surface.
- **Z-Anatomy** was checked as a lead and does not hold up, for two independent reasons.
  Its licence is **CC BY-SA 4.0**, share-alike: adding its meshes would force the library's
  own terms to share-alike, which is a decision for Mina and not for an agent. And its model
  files carry no fat, fascia or integument at all: the nine systems it ships are
  CardioVascular, Joints, LymphoidOrgans, MuscularSystem, NervousSystem, References,
  Regions, SkeletalSystem and VisceralSystem. The 324 paths whose names mention fat or fascia
  are description text, not meshes.
- **The Dundee Sketchfab set** is single-surface captures of primary teeth, not soft tissue.
- **NIH 3D** and the MDPI paediatric-dentistry paper hold no soft-tissue geometry.

So "soft tissue" in this library means the muscle set and the skin surface. Fat and fascia
are absent, and no geometry was invented to fill the gap. This search is closed, not pending:
do not reopen it without a new source that is openly licensed, share-alike free and actually
carries the meshes.

## Arabic names

All 412 rows carry an Arabic name. It is a translation of the source concept, not a sourced
Arabic glossary: Wikidata holds Arabic labels for only 6 of the 412 FMA ids. The side is
marked in the name and agrees with the noun. Where a term is genuinely contested the record
keeps the note rather than a guess.
