# Prepared-tooth scan: attribution and licence

`prepared-36-G1-R-1-A.stl` is one real prepared-tooth optical scan, used on the
DentaLoop page as a licensed test input for the crown studio.

- Source: He Q, Liu Y, Zhang J, Song S, Bai S, Liu C, Zhao Y. *Per-specimen scan
  data and derived results: accuracy of robotic full-crown preparation and
  preoperative crown fit.* figshare, version 4, 2026-10-18.
  https://doi.org/10.6084/m9.figshare.34067511 (record 34067511), file
  `01_Raw_Scans.zip`, member `01_Raw_Scans/Main_Specimens/G1/G1-R-1-A.stl`.
- Licence: CC BY 4.0 (Attribution 4.0 International). The licence text is at
  https://creativecommons.org/licenses/by/4.0/ ; the authors' own LICENSE file
  ships in the same record.
- What it is: the A scan of specimen G1-R-1, an additively manufactured
  mandibular model of tooth 36 with its neighbours 35 and 37, prepared by a
  robot in the study's G1 (40 µm cement space) group. Binary STL, millimetres,
  82,702 triangles, 4,135,184 bytes.
- Changes: none. The file is served byte-for-byte as published; the filename
  keeps the study's specimen id so it can be traced back.
- Credit on the page: the crown studio names the study and the licence next to
  the button that loads this scan.

## The second file: `prepared-36-G1-R-1-A-36.stl`

Same study, same record, same licence, different member of the same archive: the
study's own segmentation of specimen G1-R-1-A down to tooth 36 alone, which is the
input the distance-field crown is measured on.

- Source: same figshare record (34067511), file `02_Region_Segmentation.zip`, member
  `02_Region_Segmentation/G1/G1-R-1-A-36.stl`.
- Licence: CC BY 4.0, the same as the scan above.
- What it is: the prepared tooth alone, cropped from the same scan by the study's
  semi-automated segmentation. ASCII STL, millimetres, 4,203,098 bytes.
- Changes: none. Served byte-for-byte as published.
- Why both files are here: the whole strip is what the page's "uncropped" button
  loads and what the refusal test uses, because a scan with no margin ring must be
  refused rather than designed on. The single tooth is what the field crown is
  designed and measured from.

If this file is replaced or removed, update the page's credit line and this note
in the same commit.
