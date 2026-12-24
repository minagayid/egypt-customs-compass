# The parametric layer

The library is not only meshes. It carries the standards as data, so a structure can be
generated from a specification instead of only downloaded as a file.

## What is parametric, and what is measured

| Layer | File | What it holds |
|---|---|---|
| Tooth types | `params/tooth-types.json` | 26 types (16 permanent, 10 primary): crown and root dimensions in millimetres, root and canal counts with named canals, canal angulation where the literature gives it, chronology, FDI/Universal/Palmer identifiers. Every value carries a source id and a locator inside that source. |
| Landmarks | `params/landmarks.json` | 32 cephalometric and dental landmarks, each with a definition and a source. |
| Reference planes | `params/reference-planes.json` | 9 planes (Frankfort horizontal and the rest), defined from those landmarks. |
| Skeleton | `params/skeleton-parameters.json` | Per structure: measured bounding-box extent in millimetres, triangle and vertex counts, read from the shipped mesh. Plus the counts the files themselves prove: 7 cervical, 12 thoracic and 5 lumbar vertebrae, 24 ribs, 16 carpal bones, 14 tarsal bones, 10 metacarpals, 10 metatarsals, 28 hand phalanges, 28 foot phalanges, 22 intervertebral discs, 14 costal cartilages, 28 teeth. |
| Segmentation vocabulary | `params/totalsegmentator-crosswalk.json` | Which of these structures an open CT segmentation model already names, and the library id each class maps to (123 of 284 structures covered). |

## Generating a structure from a specification

A tooth is fully specified by its type record plus its position. The record gives the
dimensions, the canal count and the chronology; the index gives the mesh that matches that
type; the FDI code gives the position.

```python
import json
lib = "anatomy-library-v1.0"
index = json.load(open(f"{lib}/index.json"))
types = json.load(open(f"{lib}/params/tooth-types.json"))

row = next(s for s in index["structures"] if s.get("fdi") == "16")
spec = types[row["tooth_type"]]
print(row["name_en"], row["name_ar"])          # Maxillary right first molar / الضرس الأول العلوي الأيمن
print(spec["crown"]["dimensions_mm"])           # crown, root and overall lengths in mm
print(spec["counts"]["canals"])                 # typical, range, named canals
print(row["file"])                              # geometry/dentition-bodyparts3d-b3d.zip!FJ1276.b3d
```

A skeleton region is specified by its counts and its member structures:

```python
region = [s for s in index["structures"] if s["region"] == "Thorax"]
print(len(region), sum(s["triangles"] for s in region))
```

## What the parametric layer does not have

**No per-bone population norms.** The skeleton entries carry measured geometry, not the
mean length of a femur in a population, and the `norms` field in
`skeleton-parameters.json` is explicitly `null` with that note. Filling it needs a citable
anthropometric source per bone; nothing in the sources used here gives one, and a guessed
number in a library other people build on is worse than an empty field.

**No canal centre-lines or cross-sections.** The tooth records give canal counts, names and
some angulations; they give no path along the root. Endodontic planning needs that path and
it is not in open atlas data.

**No soft-tissue parameters.** Muscle, vessel and nerve data are absent from v1.0 entirely.
