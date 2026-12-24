# Primary dentition: the drop-in point for real scans

This directory is empty on purpose. No openly licensed scan of a primary tooth was
found for the library (the search is in `data/anatomy/docs/COVERAGE-dentition.md`), so
the 20 primary positions are generated from the published type records instead, and
labelled `parametric` everywhere they appear.

Drop scans here and the build picks them up in place of the generated shapes. The gate
is `provenance.json`: without it the directory is ignored and the parametric set ships.

## `provenance.json`

```json
{
  "licence": "CC-BY-4.0",
  "author": "University of Dundee, School of Dentistry",
  "source_url": "https://sketchfab.com/3d-models/...",
  "retrieved": "2026-12-24",
  "models": [
    {"fdi": "61", "file": "tooth-61.obj", "title": "Primary upper right central incisor",
     "tooth_type": "maxillary-primary-central-incisor",
     "source_model": "sketchfab:<model-id>", "source_url": "https://..."}
  ]
}
```

- `models[].fdi` must be one of the ten left-side positions: 61-65 and 71-75. The
  right side (51-55, 81-85) is built as a mirror, never as a second scan.
- `models[].file` is an OBJ in **millimetres**, in this directory.
- Every model needs its own `source_model` and `source_url` so the record can say where
  the mesh came from, and the licence has to be one the library may redistribute
  (public domain or an open licence with attribution).

## What the build does with them

- Adds `tooth-51` ... `tooth-85`, ten scanned records and ten mirrored ones.
- Marks each mirror `mirrored: true` with `mirrored_from: tooth-<fdi>`, keeps the
  source's licence and author, and counts scanned and mirrored apart
  (`primary_scanned`, `primary_mirrored`) so a mirror is never counted as a specimen.
- Stops generating the parametric shapes for the positions it now has scans for.
- Measures every extent from the mesh: `extent_mm` in the axes it arrives in,
  `extent_aligned_mm` along the mesh's own axes.

The pipeline is covered by `tests/test_anatomy_library.py::PrimaryDentition`, which
builds a library from a fixture directory of this shape and checks the counts, the ids
and the mirror fields.
