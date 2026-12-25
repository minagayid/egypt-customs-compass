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

**207 bone rows, every one with a real mesh.** The build refuses a structure with no mesh,
so a row is never a name standing in for geometry. The rows are not one-to-one with the 206:

- **200 canonical bones** are in, each a single row.
- **The sternum is three rows**, not one: manubrium (FMA10483), body (FMA7487) and, from this
  version, xiphoid process (FMA7488). That is two rows more than the canonical count and it
  is deliberate: the three parts ossify separately, are taught separately, and a reader
  looking for the xiphoid should find it by name.
- **Four foot sesamoids** are extra rows that the 206 does not count (sesamoids vary by
  person and are conventionally left out of the total).
- **The hyoid is two rows** for one bone. See below.

So 200 + 2 (sternum split) + 4 (sesamoids) + 1 (hyoid duplicate) = 207 rows for 200 of the
206, with six positions still empty.

## Added in this version: the xiphoid process

`skel-xiphoid-process`, FMA7488, BodyParts3D 4.0 object `FJ3153.obj`, CC BY 4.0, 922
triangles, 495 vertices, bounding box 20.9 × 14.8 × 20.5 mm. It is the smallest part of the
sternum and the last of it to ossify, which is why it is a separate FMA entity and why it was
missing from a sternum that was otherwise complete. The Arabic name is الناتئ الرهابي, the
term the Arabic medical dictionaries carry (Altibbi, WIPO Pearl); الناتئ الخنجري is the same
bone under its other name and is not used here.

## The coccyx: in, from a different source, and it says so

`skel-coccyx`, FMA20229, 69,902 triangles, 36,488 vertices, Arabic العصعص. It is the one bone
in the library that does not come from BodyParts3D, and everything about the row says so:

- **Source and licence.** "Coccyx" by Oregon State University | Ecampus, published on
  Sketchfab on 26 January 2021, CC BY 4.0 as the model page states and links. The
  attribution string for the whole library now names it next to BodyParts3D.
- **No imaging provenance.** The model page has no description. It states no scanner, no
  donor, no segmentation method, and nothing beyond "Uploaded with Blender". So this is a
  model of a coccyx, and the record does not call it a scan.
- **It looks different, and that is in the record.** The surface is smooth and dense at
  69,902 triangles, where every BodyParts3D bone in this library is a 99%-reduced atlas mesh
  of a few thousand triangles. A reader comparing them will see the difference; the row's
  resolution note names it rather than smoothing it over.
- **The unit is an assumption, recorded.** The glTF declares no unit. The mesh measures
  4.36 × 3.74 × 2.18 model units, and a coccyx is 3-5 cm long, so one unit is read as one
  centimetre and the positions were multiplied by 10 on import. That puts it at
  43.6 × 37.4 × 21.8 mm, in the range an adult coccyx occupies. The geometry is otherwise
  untouched, and the row carries `extent_basis` so the reader sees the assumption next to
  the number instead of having to trust it.

## Still missing: six positions

**Six auditory ossicles** (malleus, incus, stapes, left and right).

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
| Sketchfab, "Coccyx" by Oregon State University Ecampus | 69,902 triangles, CC BY 4.0, offered for download | CC BY 4.0 | **taken, downloaded 25 December 2026 through the account already used for this project; see the section above** |
| AnatomyTOOL, "Elon – 3D model Sacrum and Coccyx" | sacrum and coccyx fused in one mesh | CC BY 4.0 | rejected: the coccyx is not separable from a sacrum the library already has from BodyParts3D |
| embodi3D | coccyx, male and female | paid files behind an account | rejected: nothing paid |
| Wikimedia Commons, STL files of skeletons / body parts | 98 + 106 files | free licences | searched: no human coccyx, no ossicles; the skeleton files are animal museum scans |
| NIH 3D, Zenodo, figshare, GitHub | searched for ossicle and coccyx meshes | – | nothing openly licensed that is a human ossicle or coccyx mesh; the figshare hits are landmark coordinates, not geometry |

### Why the ossicles stay out

The two datasets that hold them properly (Antwerp, Western) state no licence, and every
openly licensed copy found is a fused print model of the chain rather than three bones with
a side. The honest state is therefore: **six ossicles are named here and left out**, and the
library holds 207 rows for 200 of the canonical 206, with those six positions empty.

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
