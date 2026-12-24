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
- **One licence question, answered**: the older BodyParts3D information page still describes
  site content, including Anatomography renders, as CC BY-SA 2.1 Japan. The LSDB licence page
  and the archive README (both updated 2025) state CC BY 4.0 for the database itself. This
  library uses only the downloaded data, not any render from the old site, so CC BY 4.0
  applies and nothing here is share-alike. Anyone who takes a picture from the Anatomography
  site instead inherits the share-alike terms; do not mix the two.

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
