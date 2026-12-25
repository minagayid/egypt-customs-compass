# Licences

## Sources used

### BodyParts3D 4.0 (20130619) — `bp3d-4.0`
- **What it is**: a 3D whole-body model of an adult human male, one mesh per anatomical
  concept, published as OBJ polygon meshes at 99% polygon reduction.
- **Publisher**: Database Center for Life Science (DBCLS), Japan, through the LSDB Archive.
- **Downloaded from**: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- **Files used**: partof_BP3D_4.0_obj_99.zip (bones and cartilages), isa_BP3D_4.0_obj_99.zip (muscles and the skin surface, taken 24 December 2026)
- **Licence**: **CC BY 4.0** — https://creativecommons.org/licenses/by/4.0/
  (licence page https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html, last updated
  2025-02-27)
- **Commercial use**: yes. **Attribution**: required. **Share-alike**: no.
- **Attribution string required by the licensor**: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International
- **Structures in this library from it**: all 256 bones and cartilages, and the
  28 tooth meshes (the teeth are the same dataset, reused from the dental library's conversion).
- **Licence question, settled at the primary source (25 December 2026)**: the licensor's own
  notice, "Important Notice on BodyParts3D License Information" (LSDB Archive, created
  2026-11-26, https://dbarchive.biosciencedbc.jp/update_histories/180, and repeated on the
  archive home page) says: *"The BodyParts3D download data provided through this system have
  been updated to CC BY 4.0 (Creative Commons Attribution 4.0 International). Although some
  OBJ files still contain header comments stating CC BY-SA 2.1 Japan, the currently effective
  license is CC BY 4.0."* The licence page itself (lic.html, last updated 2025-02-27)
  specifies CC BY 4.0 and grants access, redistribution and the creation and distribution of
  derivative works on one condition, attribution.
- **So: CC BY 4.0, attribution only, no share-alike.** The CC BY-SA 2.1 Japan wording survives
  in older BodyParts3D release files, in third-party copies and mirrors, and in the
  Anatomography renders on the old site; for this data it is superseded, and the licensor says
  so itself. The 4.0 files this library ships carry no BY-SA line: their header points at
  lic.html.
- **What that means for someone building on these meshes**: they may copy, remesh, decimate,
  fit and sell work built on them, including the decimated meshes in this library and their own
  derivatives of them, as long as the attribution sentence travels with the geometry. They do
  not inherit a share-alike obligation, and neither do our derivatives. Anyone who instead
  takes an Anatomography render or an old 3.0-era file inherits the old terms; do not mix the
  two.

### dental-anatomy-library v0.5.1 — `dental-v0.5.1`
- **What it is**: 26 tooth types with morphology, root and canal counts, millimetre
  dimensions, chronology and FDI/Universal/Palmer identifiers; jaw bone references; 32
  landmarks; 9 reference planes; an eight-language viewer; schemas and a validator.
- **Built**: 18 December 2026, for Mina.
- **Licence**: mixed by record. 19 sources, each with its own licence and locator, recorded
  per value in its `manifest.sources.json`; 7 candidate sources were excluded for being
  non-commercial or no-derivatives. Its own BodyParts3D meshes are the same CC BY 4.0 data.
- **Structures in this library from it**: the parametric record of every one of the
  28 teeth, the landmarks, the reference planes, and the tooth meshes' conversion to B3D1.

## Reading the pages for licence strings

A grep for `CC BY-SA` over `/dentaloop/anatomy/` in any of the eight locales finds exactly one
hit, and it should be there: it is the terms sentence on the library card, "Older BodyParts3D
files whose header says CC BY-SA 2.1 Japan are superseded by the licensor's own notice of
26 November 2026". That is a statement about the licence, not a licence claim over a file.
Every mesh the page serves is CC BY 4.0, and each gallery button's `data-credit-text` is
derived at build time from the first header line of the `.obj` its `data-mesh` names, so a
credit cannot drift from the file it describes. If you are auditing this page: check the
`data-credit-text` against the `.obj` header, not the presence of the string.

## Sources examined and not used

| Source | Licence | Why it is not here |
|---|---|---|
| Z-Anatomy | CC BY-SA 4.0 | A Blender remix of the same BodyParts3D meshes. Adding it would duplicate identical anatomy under a share-alike licence and force that licence onto the whole library. |
| NIH 3D Print Exchange | per model | Models exist, but no candidate carried a licence statement that could be read from the model record itself. A structure whose licence cannot be named does not go in. |
| OpenAnatomy | per atlas | Downloads are Slicer `.mrb` scene bundles; the licence is not stated per structure in the bundle, so a per-structure row could not be filled honestly. |
| TotalSegmentator | Apache-2.0 (code) | Used only as a cross-check vocabulary (`params/totalsegmentator-crosswalk.json`). No geometry is taken from it, so no structure row depends on it. Its model weights carry their own terms and are not redistributed here. |
| Wikimedia Commons BodyParts3D | CC BY-SA 2.1 JP | A different version (4.3) under share-alike. Not used, to keep the library CC BY 4.0. |

## What each licence permits, per structure

Every row in `index.json` carries `licence`, `licence_name` and `licence_permits`:

```json
"licence": "CC-BY-4.0",
"licence_name": "CC BY 4.0",
"licence_permits": {"commercial_use": true, "attribution_required": true, "share_alike": false}
```

So a consumer can filter mechanically: everything with `commercial_use: true` is safe in a
product, everything with `attribution_required: true` needs the sentence above, and nothing
here imposes share-alike on a derivative.
