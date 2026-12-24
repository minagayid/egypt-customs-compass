# Dentition coverage: which positions have geometry, and what was checked

Library v3.0.0, 24 December 2026. This file exists so nobody has to guess why a
tooth position has no mesh.

## What ships

| Positions | Count | Geometry source | Licence |
|---|---|---|---|
| Permanent, FDI 11–48 less the third molars | 28 | BodyParts3D 4.0, one mesh per position, 99% polygon reduction | CC BY 4.0 |
| Primary, FDI 51–85 | 0 | none | — |
| Third molars, FDI 18, 28, 38, 48 | 0 | none | — |

The 26 tooth types — 16 permanent and 10 primary — all keep their parametric
records (crown and root dimensions, root and canal counts, chronology, FDI /
Universal / Palmer identifiers). A primary tooth has a record and no mesh; the
library says so rather than showing a permanent tooth in its place.

## What was searched for primary-tooth meshes, and what each search found

1. **BodyParts3D 4.0** — the library's geometry source. It is a model of one adult
   male: 28 permanent teeth, no primary dentition, no third molars.
2. **dental-anatomy-library v0.5.1** — the library's parameter source. It ships the
   same 28 permanent BodyParts3D meshes and states that primary meshes are absent.
3. **University of Dundee, School of Dentistry, on Sketchfab** — a "Primary
   dentition" collection of 10 models, one per position on the left side (FDI 61–65
   and 71–75). Each model's own metadata says CC BY 4.0 and names Dundee as the
   author. This is the one source that matches what a library needs: per position,
   openly licensed, from a dental school. **It cannot be fetched without a signed-in
   Sketchfab account**: the public download endpoint answers HTTP 401, and the
   library has no Sketchfab login. No account was created for this work.
4. **A GitHub mirror of those same models** (`sameralseedbth-Dental/dental-3d-models`)
   — 10 primary `.glb` files named by FDI, each carrying the Dundee author, CC BY
   4.0 and the Sketchfab source URL inside the glTF asset metadata, so the
   attribution is verifiable. Downloaded and decoded: the files are heavy
   simplifications (342 triangles for a primary incisor against 24,896 faces on the
   original) and **their scales are not consistent with each other or with
   millimetres** — a primary lower first molar measures 7.63 units along its long
   axis while a maxillary third molar from the same set measures 1.54 units, and a
   primary incisor's width comes out at 1.7 units against a published 5 mm. A mesh
   whose unit is unknown cannot carry a measured extent in millimetres, and rescaling
   it to the published crown dimensions would be inventing geometry. **Not used.**
5. **"A 3D Model of the Jaw Applied to Paediatric Dentistry", Bioengineering 2022,
   9(4):143** — the paper's data statement says data is available on reasonable
   request to the corresponding author. No supplementary model files are published.
6. **NIH 3D** — has "Upper dental tooth model" and "Lower dental tooth model", both
   generic arch-level models, not per-position primary teeth.
7. **Third molars** — the same picture. BodyParts3D ships none; the only openly
   licensed models found are one maxillary and one mandibular third molar in the
   same mirror set, with the same scale problem as the primary teeth.

## What would close the gap

- A Sketchfab account (free) used once to download the Dundee primary-dentition
  models in their original format. That is a decision for Mina, not for the library:
  it is an account on his behalf.
- Or a licensed micro-CT archive of primary teeth with a stated licence.
- Or a scan of primary teeth in house under a data agreement.

Until one of those exists, the 20 primary positions and the 4 third molars stay
without meshes, and this file is the record of why.

The pipeline for the moment a source lands is in place and tested: drop the scans in
`geometry/dentition-primary/` with a `provenance.json` as its README describes, and the
build adds `tooth-51` … `tooth-85`, mirrors the right side into its own records with
`mirrored: true` and the source model id, measures every extent from the mesh, and counts
scanned and mirrored separately.
