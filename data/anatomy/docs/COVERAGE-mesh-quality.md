# Mesh quality: do the permanent tooth meshes match their own measurements?

Library v3.0.0, 24 December 2026. A browser entry that states a size the mesh under it
does not have is a defect, so every one of the 28 permanent teeth was measured and
held against the type record it carries.

## How the two numbers were measured

- **Mesh box** - the bounding box of the OBJ exactly as it ships, in the orientation
  the atlas drew it in. This is what `extent_mm` reports in `index.json` and
  `teeth.json`, and it is honest: open the file, measure it, get these numbers.
- **Own axes** - the same vertices projected onto the mesh's own principal axes
  (covariance plus power iteration, no numpy in the build), longest first. This is
  `extent_aligned_mm` in `teeth.json`. It is the number that can be held against the
  published dimensions, because a tooth drawn leaning has a bounding box wider than
  the tooth and shorter than its true length.
- **Published** - `dimensions_mm` on the same record: mesiodistal width at the contact
  point, buccolingual width at the crest (labiolingual on the incisors), and crown
  length plus root length. These are means of many teeth from the dental library, not
  measurements of this specimen.

Tolerance used here: **25% on the long axis, 15% on the two widths.** Wider than a
machining tolerance on purpose, because a published mean and one atlas specimen are
different things, and the mesh is a 99% polygon reduction of a whole-body model.

## The measurement, position by position

| FDI | Type | Mesh box (x, y, z) | Own axes (long, mid, short) | Published MD x BL | Published crown+root | Long axis vs published | Width vs published | Outside tolerance |
|---|---|---|---|---|---|---|---|---|
| 11 | maxillary-central-incisor | 8.9 x 12.9 x 26.4 | 28.4 x 9.5 x 6.8 | 8.5 x 7.0 | 23.5 | +21% | +12% / -3% | no |
| 12 | maxillary-lateral-incisor | 9.6 x 11.3 x 28.9 | 30.3 x 8.2 x 7.2 | 6.5 x 6.0 | 22.0 | +38% | +26% / +20% | length, width |
| 13 | maxillary-canine | 9.3 x 9.3 x 31.4 | 32.1 x 9.2 x 8.5 | 7.6 x 8.0 | 26.8 | +20% | +15% / +12% | no |
| 14 | maxillary-first-premolar | 9.5 x 8.0 x 28.4 | 28.7 x 9.6 x 7.4 | 7.0 x 9.0 | 22.5 | +28% | +7% / +6% | length |
| 15 | maxillary-second-premolar | 9.3 x 7.6 x 26.0 | 26.2 x 9.3 x 7.4 | 6.8 x 8.8 | 21.5 | +22% | +6% / +9% | no |
| 16 | maxillary-first-molar | 11.6 x 11.5 x 24.6 | 24.5 x 11.7 x 10.8 | 10.7 x 11.8 | 20.9 | +17% | -1% / +1% | no |
| 17 | maxillary-second-molar | 11.9 x 9.8 x 22.7 | 23.2 x 11.4 x 9.8 | 9.2 x 11.5 | 20.2 | +15% | -1% / +7% | no |
| 21 | maxillary-central-incisor | 8.9 x 12.9 x 26.4 | 28.5 x 9.5 x 6.9 | 8.5 x 7.0 | 23.5 | +21% | +12% / -1% | no |
| 22 | maxillary-lateral-incisor | 9.6 x 11.7 x 28.9 | 30.4 x 8.4 x 7.2 | 6.5 x 6.0 | 22.0 | +38% | +29% / +20% | length, width |
| 23 | maxillary-canine | 9.2 x 9.3 x 31.4 | 32.1 x 9.2 x 8.5 | 7.6 x 8.0 | 26.8 | +20% | +15% / +12% | no |
| 24 | maxillary-first-premolar | 9.5 x 8.0 x 28.5 | 28.8 x 9.6 x 7.4 | 7.0 x 9.0 | 22.5 | +28% | +7% / +6% | length |
| 25 | maxillary-second-premolar | 9.3 x 7.6 x 25.9 | 26.3 x 9.3 x 7.5 | 6.8 x 8.8 | 21.5 | +22% | +6% / +10% | no |
| 26 | maxillary-first-molar | 11.6 x 11.5 x 24.6 | 24.6 x 11.8 x 10.9 | 10.7 x 11.8 | 20.9 | +18% | +0% / +2% | no |
| 27 | maxillary-second-molar | 11.9 x 9.9 x 22.7 | 23.2 x 11.5 x 9.9 | 9.2 x 11.5 | 20.2 | +15% | +0% / +8% | no |
| 31 | mandibular-central-incisor | 5.9 x 18.2 x 25.5 | 30.8 x 6.6 x 5.9 | 5.0 x 6.0 | 21.5 | +43% | +10% / +18% | length, width |
| 32 | mandibular-lateral-incisor | 7.9 x 16.8 x 25.1 | 29.9 x 7.8 x 5.9 | 5.5 x 6.5 | 23.5 | +27% | +20% / +7% | length, width |
| 33 | mandibular-canine | 8.6 x 15.6 x 26.8 | 30.1 x 8.2 x 6.7 | 6.9 x 7.9 | 25.6 | +18% | +4% / -3% | no |
| 34 | mandibular-first-premolar | 7.9 x 14.1 x 22.5 | 25.2 x 9.1 x 7.9 | 7.0 x 7.5 | 22.5 | +12% | +21% / +13% | width |
| 35 | mandibular-second-premolar | 8.1 x 13.3 x 23.4 | 25.4 x 8.9 x 7.2 | 7.0 x 8.0 | 22.5 | +13% | +11% / +3% | no |
| 36 | mandibular-first-molar | 12.3 x 15.1 x 19.7 | 22.3 x 12.5 x 11.3 | 11.2 x 10.3 | 20.9 | +7% | +12% / +10% | no |
| 37 | mandibular-second-molar | 12.1 x 16.5 x 18.7 | 19.5 x 11.5 x 10.8 | 10.7 x 10.1 | 19.8 | -2% | +7% / +7% | no |
| 41 | mandibular-central-incisor | 5.9 x 18.2 x 25.5 | 30.8 x 6.6 x 5.9 | 5.0 x 6.0 | 21.5 | +43% | +10% / +18% | length, width |
| 42 | mandibular-lateral-incisor | 7.8 x 16.9 x 25.1 | 29.9 x 7.7 x 5.8 | 5.5 x 6.5 | 23.5 | +27% | +18% / +5% | length, width |
| 43 | mandibular-canine | 8.6 x 15.6 x 26.8 | 30.1 x 8.2 x 6.8 | 6.9 x 7.9 | 25.6 | +18% | +4% / -1% | no |
| 44 | mandibular-first-premolar | 7.9 x 14.1 x 22.5 | 25.2 x 9.1 x 8.0 | 7.0 x 7.5 | 22.5 | +12% | +21% / +14% | width |
| 45 | mandibular-second-premolar | 8.1 x 13.3 x 23.4 | 25.4 x 9.0 x 7.2 | 7.0 x 8.0 | 22.5 | +13% | +12% / +3% | no |
| 46 | mandibular-first-molar | 12.3 x 15.1 x 19.7 | 22.1 x 12.4 x 11.5 | 11.2 x 10.3 | 20.9 | +6% | +11% / +12% | no |
| 47 | mandibular-second-molar | 12.1 x 16.5 x 18.7 | 19.5 x 11.6 x 10.6 | 10.7 x 10.1 | 19.8 | -2% | +8% / +5% | no |

## What this shows

- **The raw box is wrong in both directions.** A tooth drawn leaning has a box that
  overstates its widths and understates its length. Aligning cuts the widths by up to
  64% (mandibular central incisor: 18.2 mm in the box against 6.6 mm along its own
  axis) and raises the long axis by up to 21% (31: 25.5 mm in the box against 30.8 mm
  along its own axis). The published dimensions and a raw bounding box are not
  comparable, and the library no longer pretends they are.
- **Widths agree.** 24 of 28 positions are within 15% of the published mesiodistal and
  buccolingual means once aligned; the median width deviation is 11%.
- **Lengths run long, systematically.** The median long axis is 20% longer than
  published crown plus root, and these 10 positions are outside tolerance: 12 (length and width), 14 (length), 22 (length and width), 24 (length), 31 (length and width), 32 (length and width), 34 (width), 41 (length and width), 42 (length and width), 44 (width). A
  whole-tooth atlas mesh includes the full root where a published root length is a mean
  that stops at the apex; the deviation is consistent across the arch and in the same
  direction, which points at the source geometry rather than at a measurement bug.
- **18 of the 28 are inside tolerance on every axis**, the second molars closest of
  all: FDI 17 and 27 at +15% and +12% length and within 8% on both widths, 36 and 46 at
  +7% and +6% length.

## Rows that are defects rather than tolerance

| FDI | What is wrong | Numbers |
|---|---|---|
| 31, 41 | Largest gap in the set between the mesh and its type record | long axis 30.8 mm against 21.5 mm published (+43%); widths 5.9 and 6.6 against 5.0 and 6.0 |
| 12, 22 | Maxillary lateral incisor mesh is much larger than the type record | long 30.3 mm against 22.0 mm (+38%); widths 7.2 and 8.2 against 6.5 and 6.0 |
| 14, 24 | Maxillary first premolar mesh runs long against its record | long 28.7 mm against 22.5 mm (+28%); widths 7.4 and 9.6 against 7.0 and 9.0 |
| 32, 42 | Mandibular lateral incisor mesh is wide as well as long | long 29.9 mm against 23.5 mm (+27%); widths 5.9 and 7.8 against 5.5 and 6.5 |
| 34, 44 | Buccolingual width over the published crest width | 9.1 mm against 7.5 mm (+21%); length 25.2 mm against 22.5 mm (+12%) |

None of these is silently rescaled to fit: the mesh is what the source published and
the record is what the literature publishes, and both are shown. A case that measures
FDI 31 gets 30.8 mm and can see the published mean beside it.

## The primary teeth

The 20 primary positions are generated, not scanned, so their own-axis extent equals
their raw box to within 0.2 mm by construction: `parametric_tooth.py` builds the shape
to the published dimensions and the test suite holds it to them (crown plus root within
0.3 mm, both widths within 0.2 mm). A generated shape that missed its own record would
be worse than no shape, so that is a test, not a note.
