# Bones: the 206, the 206th, and the seven that are not in

Library 3.0.1, 25 December 2026. Mina asked for the skeleton to be complete, not just the
part that was already live. This note is the audit that follows from that: the count the
library is held against, what it now holds, and every position that is still empty with the
reason it is empty.

## The count

The adult skeleton is **206 bones** by the count this library uses:

| Group | Bones |
|---|---|
| Skull: 8 cranial, 14 facial, 6 auditory ossicles | 28 |
| Hyoid | 1 |
| Spine: 24 vertebrae, sacrum, coccyx | 26 |
| Thorax: sternum, 24 ribs | 25 |
| Shoulder girdle: 2 clavicles, 2 scapulae | 4 |
| Upper limb | 60 |
| Pelvis: 2 hip bones | 2 |
| Lower limb | 60 |
| **Total** | **206** |

## What the library holds

**206 bone rows, every one with a real mesh.** The build refuses a structure with no mesh,
so a row is never a name standing in for geometry. The rows are not one-to-one with the 206:

- **199 canonical bones** are in, each a single row.
- **The sternum is three rows**, not one: manubrium (FMA10483), body (FMA7487) and, from this
  version, xiphoid process (FMA7488). That is two rows more than the canonical count and it
  is deliberate: the three parts ossify separately, are taught separately, and a reader
  looking for the xiphoid should find it by name.
- **Four foot sesamoids** are extra rows that the 206 does not count (sesamoids vary by
  person and are conventionally left out of the total).
- **The hyoid is two rows** for one bone. See below.

So 199 + 2 (sternum split) + 4 (sesamoids) + 1 (hyoid duplicate) = 206.

## Added in this version: the xiphoid process

`skel-xiphoid-process`, FMA7488, BodyParts3D 4.0 object `FJ3153.obj`, CC BY 4.0, 922
triangles, 495 vertices, bounding box 20.9 × 14.8 × 20.5 mm. It is the smallest part of the
sternum and the last of it to ossify, which is why it is a separate FMA entity and why it was
missing from a sternum that was otherwise complete. The Arabic name is الناتئ الرهابي, the
term the Arabic medical dictionaries carry (Altibbi, WIPO Pearl); الناتئ الخنجري is the same
bone under its other name and is not used here.

## Still missing: seven positions

**Six auditory ossicles** (malleus, incus, stapes, left and right) and **the coccyx**.

Neither is in BodyParts3D 4.0. The full IS-A archive (2,234 OBJ files) and the part-of
archive were both searched for `malleus`, `incus`, `stapes`, `ossicle`, `tympan` and
`coccyx`: no matches. That archive is the source of every bone in this library, so the gap
is a gap in the source, not an oversight in the build.

Sources that were checked for these seven, and why none of them is in the library:

| Source | What it holds | Licence | Outcome |
|---|---|---|---|
| BodyParts3D 4.0 | no ossicles, no coccyx | CC BY 4.0 | the source of the rest of the skeleton; holds neither |
| Z-Anatomy | skeleton including ossicles and coccyx | CC BY-SA 4.0 | rejected: share-alike would force the library's own terms to share-alike, which is Mina's decision and not an agent's |
| University of Antwerp, BIMEF (De Greef et al. 2014, 2015) | the right data: separate malleus, incus and stapes STL from micro-CT at 18 µm voxel size, one 75-year-old male donor | **no licence stated**; the page offers the files "to the scientific community" with no terms | rejected: freely downloadable is not openly licensed |
| Auditory Biophysics Laboratory, Western University | ossicle surfaces from synchrotron phase-contrast imaging, the dataset behind a 2021 statistical shape model paper | **no licence stated**; access is by a form that emails a download link | rejected: same reason, plus access is gated per request |
| Sketchfab, "Ossicles" by jeb246 | 251,245 triangles | CC BY 4.0 | rejected: no stated provenance and one fused chain, not three bones with a side |
| Thingiverse, "Human ossicles (ear bones) ~10X" by neurothing | a print model of the chain at 10× | CC BY per the marketplace listing | rejected: one fused chain, no side, and a scaled print model rather than a scan |
| Sketchfab, "Human Ear Bones" by PARSONSARTS | malleus, incus, stapes | not offered for download; carries a NoAI restriction | rejected: no download, and the restriction is not one to build on |
| Sketchfab, "Coccyx" by Oregon State University Ecampus | 69,902 triangles, CC BY 4.0, offered for download | CC BY 4.0 | **licence is right; the file needs a Sketchfab account to download.** Not in the library yet: see below |
| AnatomyTOOL, "Elon – 3D model Sacrum and Coccyx" | sacrum and coccyx fused in one mesh | CC BY 4.0 | rejected: the coccyx is not separable from a sacrum the library already has from BodyParts3D |
| embodi3D | coccyx, male and female | paid files behind an account | rejected: nothing paid |
| Wikimedia Commons, STL files of skeletons / body parts | 98 + 106 files | free licences | searched: no human coccyx, no ossicles; the skeleton files are animal museum scans |
| NIH 3D, Zenodo, figshare, GitHub | searched for ossicle and coccyx meshes | – | nothing openly licensed that is a human ossicle or coccyx mesh; the figshare hits are landmark coordinates, not geometry |

### The one open lead

The Oregon State University Ecampus coccyx on Sketchfab is CC BY 4.0 and downloadable, which
would close one of the seven positions. It is not in the library because Sketchfab only
serves a download to a signed-in account, and this library has never asked Mina for an
account anywhere. If he wants that position filled, the step is to sign in on the browser and
take the file; the record would then say plainly that the source is a university 3D model
whose page states no imaging provenance, and that the mesh is not from the same BodyParts3D
dataset as the rest of the skeleton.

The ossicles have no equivalent. The two datasets that hold them properly (Antwerp, Western)
state no licence, and the openly licensed copies are fused print models. The honest state is
therefore: **six ossicles and the coccyx are named here and left out**, and the count of
bones in the library stays 206 rows against a canonical 206 with those seven positions empty.

## The hyoid, twice

`skel-hyoid-bone` (FJ2772) and `skel-hyoid-bone-2` (FJ3201) both carry FMA52749. They are not
two views of the bone: they are the same surface. Both files hold 1,196 triangles and 687
vertices, and the vertex sets match to 0.01 mm. BodyParts3D's IS-A tree lists the hyoid under
two object ids, so the archive carries the surface twice.

Both rows are kept. Which of the two is the better mesh is not a question with an answer:
there is no better one, they are the same geometry. The one difference is that
`skel-hyoid-bone` is the row other structures link to, so if one row is ever retired it
should be `skel-hyoid-bone-2`. Retiring it is Mina's call, not a silent edit: the library
does not drop a row to make a count look tidy.
