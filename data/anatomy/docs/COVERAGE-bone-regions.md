# Bone library coverage: atlas geometry only

Human anatomy library v2.0.0, 19 December 2026.

**What this table says.** The index proves, per structure, that a mesh exists with a hash, an
FMA-backed identifier and a licence. It proves nothing about radiographic projection: no
projection geometry, no view or angle set, no calibration, no scale reference and no projection
test is recorded anywhere in the library. Every row below therefore reads *atlas-only* on
projection, calibration and test evidence, because that is the true state, not because the
column was left blank by accident.

**What "atlas-only" means here.** The geometry is the BodyParts3D 4.0 atlas, published at 99%
polygon reduction: a generic average shape, not one person's anatomy and not derived from any
radiograph. Millimetre dimensions are the source dataset's coordinates. Nothing in the library
ties a mesh to a detector, a beam, a patient position or a pixel spacing.

| Region | Structures in the library | Projection or view available | Calibration or scale evidence | Evidence source |
|---|---|---|---|---|
| Skull | 22 bones, 5 cartilages | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Spine | 25 bones, 22 cartilages | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Thorax | 26 bones, 14 cartilages | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Shoulder girdle | 4 bones | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Upper limb | 60 bones | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Pelvis | 2 bones, 1 cartilage | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Lower limb | 64 bones | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| Neck | 2 bones, 9 cartilages | none — no projection, view set or angle recorded | not evidenced — no calibration, scale reference or detector geometry | none in the library |
| **Total, bone regions** | **205 bones, 51 cartilages** | **none** | **not evidenced** | **none** |

The 28 permanent teeth in the same library are a separate table: they are dentition, not bone,
and their canal geometry is generated reference geometry, not traced from imaging.

## What would move a row off "none"

Each of these is missing entirely, and none can be inferred from the meshes:

- **A projection definition**: which view, which angle, whether it is a plain radiograph,
  fluoroscopy, CT or CBCT projection, and the geometry that produced it.
- **Calibration**: a scale reference (a marker of known size, a detector pixel spacing, a DICOM
  spacing field) tying millimetres in the mesh to millimetres in an image.
- **A projection test**: any recorded comparison between a rendered or projected mesh and an
  image of a real bone, with the error measured rather than asserted.

Until one of those exists with a source, every row stays atlas-only, and no claim about
radiographic accuracy should be made from this library.
