# The anatomy library, as data

This directory is the source of the anatomy library the site serves. It is the
v2.1 delivery of 19 December 2026, widened from teeth to all human bone, carried
into the repository so a build can serve it and a project can use it instead of a
folder on Drive.

## What is here

| Path | What it holds |
|---|---|
| `index.json` | One row per structure (716: 205 bones, 51 cartilages, 411 muscles, 1 surface, 48 teeth): id, English and Arabic name, region, subregion, side, FMA id, source, licence, mesh file, measured triangle count, measured bounding box in millimetres, mesh hash, and for a tooth its FDI number and type id. 284 rows: 205 bones, 51 cartilages, 28 teeth. |
| `params/tooth-types.json` | 26 tooth types (16 permanent, 10 primary): crown and root dimensions in millimetres, root and canal counts with named canals, chronology, FDI/Universal/Palmer identifiers. Every value carries a source id and a locator inside that source. |
| `params/canal-parameters.json` | The canal records the tooth types point at. |
| `params/skeleton-parameters.json` | Per structure: the measured extent of its mesh, triangle and vertex counts, and the counts the files themselves prove. |
| `params/landmarks.json`, `params/reference-planes.json` | 32 landmarks and the 9 reference planes defined from them. |
| `params/totalsegmentator-crosswalk.json` | Which structures an open CT segmentation model already names, mapped to the library id. |
| `geometry/skeleton-bodyparts3d-obj.zip`, `geometry/cartilage-bodyparts3d-obj.zip` | The published OBJ meshes, one file per structure, at the source's 99% polygon reduction. |
| `geometry/muscle-bodyparts3d-obj.zip` | 411 muscle meshes and the single skin surface, from the same BodyParts3D 4.0 release (its IS-A tree), at the same 99% reduction. CC BY 4.0, same attribution. |
| `geometry/dentition/*.b3d.gz` | The 28 tooth meshes in the library's quantised B3D1 format; the build converts them to OBJ. |
| `docs/` | Licences, attribution, the parametric layer's own description, and the coverage tables that say what the library does not prove: `COVERAGE-bone-regions.md` for the bones, `COVERAGE-dentition.md` for which tooth positions have geometry. |

## What the build does with it

`scripts/build-anatomy-library.py` turns this into the bundle the site serves:

- `assets/anatomy/library/index.json` — every structure with its id, its region, the
  measured extent of its mesh, and the mesh to open;
- `assets/anatomy/library/teeth.json` — the 28 teeth keyed by FDI, with the crown,
  root, canal and cusp records;
- `assets/anatomy/library/tooth-types.json` — the 26 types, trimmed, sources kept;
- `assets/anatomy/library/params/*.json` — the parametric layer as published;
- `assets/anatomy/library/mesh/<id>.obj` — one mesh per structure, 284 in all;
- `assets/anatomy/library/version.json` — the counts this build shipped.

`tests/test_anatomy_library.py` checks that the counts agree with the source, that
every structure has an id and a mesh, that every tooth carries an FDI number and a
dental record, and that a value the sources do not give stays absent.

## What it is not

- **Not a patient.** Every dimension is either the bounding box of a generic atlas
  mesh or a published mean of many teeth. Nothing here is a measurement of a person.
- **Not radiographically calibrated.** There is no projection geometry, no detector
  calibration and no projection test anywhere in the library. `docs/COVERAGE-bone-regions.md`
  says so region by region.
- **Not complete.** No third molars, no canal centre-lines, no primary-tooth meshes,
  no per-bone population norms. The fields are absent rather than guessed.
  `docs/COVERAGE-dentition.md` records, position by position, what geometry ships and
  what was searched for the 20 primary positions and the 4 third molars, including the
  one openly licensed primary set that exists and why it is not used (its models carry
  no consistent unit, so they cannot carry a measured extent).
- **Not for clinical use.** It is reference anatomy for a design tool.

## Licences

Geometry and the index: BodyParts3D 4.0, CC BY 4.0. The attribution sentence the
licensor asks for is carried on every page that shows the geometry:

> BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

The coccyx is the one bone from elsewhere: Coccyx by Oregon State University | Ecampus,
CC BY 4.0, a model whose page states no imaging provenance.

**Licence terms, settled at the primary source.** The licensor's own notice (LSDB Archive,
2026-11-26, `https://dbarchive.biosciencedbc.jp/update_histories/180`) states that the
BodyParts3D download data are CC BY 4.0 and that *"some OBJ files still contain header
comments stating CC BY-SA 2.1 Japan, [but] the currently effective license is CC BY 4.0."*
So the terms are **attribution only, no share-alike**: you may build, remesh, decimate and
sell on these meshes, ours included, provided the sentence above travels with them. Nothing
in the library is share-alike, so no derivative inherits one.

Dental parameters: dental-anatomy-library v0.5.1, mixed by record, each value with
its own source and licence in `docs/` and in the tooth-type records.
