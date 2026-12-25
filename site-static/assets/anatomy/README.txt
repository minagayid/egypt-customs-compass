Atlas anatomy gallery: educational reference meshes, not case outputs.

Credit: BodyParts3D 4.0, © The Database Center for Life Science (DBCLS), licensed
Creative Commons Attribution 4.0 International.
https://creativecommons.org/licenses/by/4.0/  ·  licence page: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html

These seven samples are taken from this repository's own anatomy library, the same
CC BY 4.0 meshes served under /assets/anatomy/library/mesh/. They replaced, on
25 December 2026, seven copies that came from Wikimedia Commons, a GitHub mirror of
BodyParts3D 3.0 and the dental library, all of which carried CC BY-SA 2.1 Japan. The
library's meshes are CC BY 4.0 - the licensor's notice of 26 November 2026 says the
CC BY-SA 2.1 Japan text still found in some old OBJ headers is superseded - so the page
now carries one licence instead of two that disagreed.

skull.obj: the library's 22 skull bones (cranial and facial) assembled in anatomical
  position. It is an assembly, not a single BodyParts3D skull object; the 4.0 archive we
  use has no such object. Each bone is its own OBJ object group, named with its library id,
  its FMA id and its English name - "o skel-frontal-bone FMA52734 Frontal_bone" - so the
  file itself carries which 22 bones it holds rather than flattening them into one unnamed
  mesh. Reduced for the web by vertex-cluster decimation to 40,444 triangles, 2.38 mm cell.
tibia.obj: right tibia, skel-right-tibia, FMA24477.
molar.obj: upper right first permanent molar, tooth-16.
tooth-incisor.obj: upper right central incisor, tooth-11.
tooth-canine.obj: upper right canine, tooth-13.
tooth-maxillary-molar.obj: upper left first molar, tooth-26.
tooth-mandibular-molar.obj: lower left first molar, tooth-36.

Transformations: copied from the library mesh unchanged apart from a recentring of
coordinates; the skull assembly is additionally decimated as stated above. Each file's
own header records the same. The renderer normalizes display size, so no sample is shown
to scale, and none is suitable for measurement, diagnosis or manufacturing.

The matching .webp files are rendered stills of these same meshes, regenerated on
25 December 2026 from the CC BY 4.0 samples above, and carry the same credit.

upper-arch.obj and its still were removed on 25 December 2026: they were a CC BY-SA 2.1
Japan copy from the pinned BodyParts3D 3.0 mirror, nothing in the site referenced them,
and leaving share-alike geometry in the deployment would have kept the contradiction
this change exists to remove.
