---
title: ProCAD Tooth Shape Research
emoji: 🦷
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
pinned: false
license: cc-by-nc-sa-4.0
---

# ProCAD Tooth Shape Research

**Experimental research only. Not a medical device, diagnostic tool, or CT replacement.** This Space runs a 32³ ONNX occupancy checkpoint in the browser and estimates a normalized external tooth surface from up to three same-size grayscale radiographs. It does not reconstruct CT attenuation, bone density, calibrated dimensions, or a patient-specific clinical 3D volume.

## Open the review build

Extract the archive, enter its directory, and run `python3 -m http.server 8000 --bind 127.0.0.1`. Open http://127.0.0.1:8000/ in Chromium or Chrome. The prebuilt page uses locally bundled software, the published ONNX checkpoint and the public ACTA-DIRECT training example. To rebuild it from source, run `npm ci` followed by `npm run build`.

## Guided capture protocol — 2 views, 3 at most

Two radiographs are the default; the third is optional. The Space guides the capture on the page (angle presets, positioning steps, a schematic, and framing checks).

1. **Isolate one tooth.** Crown up, long axis vertical, tooth centred and fully inside the frame with margin on all sides. Same tooth, same position in every view.
2. **Move the tube, never the tooth.** Same source–detector distance and exposure for all views; no movement between exposures.
3. **View A — mesial, −10°.** Tilt the tube 10° toward the mesial side.
4. **View C — distal, +10°.** Tilt the tube 10° toward the distal side. This is the second and last required view.
5. **Optional view B — straight, 0°.** Used for three-view and straight-only modes. Two-view mode ignores B.

The operator must verify specimen identity. The app checks matching image dimensions, angles within ±2° of nominal, and framing (it warns if the tooth is clipped at the frame edge or fills less than 15% of the frame).

## Historical model input comparison

The 20-tooth benchmark used image B to determine the crop in both arms. It cannot establish the accuracy of the current A/C-only pathway. The stored 20 matched tooth scores yielded a mean of 0.73451 and a descriptive tooth-level 95% bootstrap interval of 0.69638–0.76540 (20,000 resamples, seed 20261212). Donor identity and registration are unverified.

Ground truth, extended ACTA-DIRECT pilot (published training-run metrics, model repo `acta-direct-extended-research-pilot/metrics.json`):

| set | 2-view Dice | 3-view Dice | difference in model inputs |
|---|---|---|---|
| Initial test (n = 16) | 0.768 | 0.778 | −0.010 |
| Fresh test (n = 20, specimens 161–180) | 0.7345 | 0.7414 | −0.007 |

Independent check on the bundled example (specimen 0058, current served ONNX, output-vs-output — no ground truth available for this specimen): 2-view output agrees with the 3-view output at Dice 0.962 when the straight view is used as the crop reference, and at Dice 0.948 with the true 2-images-only path (crop from A + C, no straight view at all). The blank control stays at Dice ≈ 0.24 vs the matched output, so the 2-view path is still input-sensitive.

## Current input contract

Use same-size grayscale radiographs of one isolated extracted tooth, captured with the guided protocol above. View A corresponds to nominal −10°, B to 0° and C to +10°. Two-view mode (default) uses A and C; the crop always uses A and C alone, even when B is supplied — verified on the bundled example (Dice 0.948 vs the 3-view output). Three-view mode uses A, B and C, with B as the crop reference. Straight-only mode uses B.

The demo accepts single-channel TIFF with intensities in the expected range. Eight-bit PNG/JPEG offers exploratory input. It records the entered angles and optional distances and spacing. Backprojection uses fixed assumed geometry and the exported OBJ uses dimensionless coordinates. The JSON manifest records the supplied angles, used views, crop reference, grid size, model fingerprint and mesh counts.

## What the evidence supports

The bundled ONNX checkpoint is identified in Space revision 2d87cdb516496c8c3d2eb617213715bb505ebed9 as an export of the extended ACTA-DIRECT extracted-tooth pilot. Its bytes are unchanged at the audited revision. The model was trained with 88 extracted teeth, selected with 16 validation teeth, and evaluated on 16 initial test teeth plus a further 20 previously unevaluated teeth. On that final set, two-view normalized mask Dice was 0.7345 matched, 0.6283 shuffled, and 0.2668 with zero intensities. The mean training-shape baseline was 0.6679. Donor identity, camera-to-CT registration, and physical scale are unverified. These are research pilot results. The earlier Space revision reports Python/browser checks, which this local correction does not independently reproduce. See the pinned model evidence at https://huggingface.co/minagayid/procad-toothfairy2-sparse-view/tree/589b719b8e1a6033768cd453e88f08225c4cc8cb/acta-direct-extended-research-pilot.

The bundled ACTA-DIRECT example is a training example, not an independent demonstration of generalization. Do not upload patient data. Do not use the output for diagnosis, treatment planning, surgical navigation, implant planning, orthodontics, measurements, or any other clinical decision.

## What is still required for X-ray workstation integration

A practical workstation service should ingest DICOM rather than TIFF; preserve detector pixel spacing, orientation, exposure, timestamps, and source/detector geometry; register the views to a common patient/tooth coordinate frame; identify the tooth or bone region with an independently validated locator; and reject acquisitions with missing or inconsistent geometry. The model must be retrained or adapted on paired real radiographs and registered CBCT/micro-CT references. Evaluation should report Dice/IoU, surface distance, Hausdorff/HD95, calibration error, failure rates, uncertainty, and performance by tooth type, projection angle, device, and patient subgroup.

A safe deployment path is: offline synthetic DRR baseline; retrospective paired radiograph–CBCT validation; prospective multi-device validation; DICOM/PACS/RIS integration in a nonclinical research mode; cybersecurity and audit logging; then regulatory and clinical review. “CT-like” visualization must not be marketed as diagnostic CT without that evidence.

## Longer-term expansion (ProCAD → MedCAD)

Do not jump directly from teeth to all human bones. First validate small, well-defined regions with manageable occlusion, such as a knee or elbow, using CT-derived DRRs plus real paired radiographs. Then expand to larger bones and multi-region studies. The whole-body goal requires region-specific models or a geometry-aware shared model, explicit occlusion handling, anatomical priors, uncertainty estimates, and a failure policy. Ordinary radiographs are projections and do not uniquely determine 3D anatomy; priors can make a plausible estimate without guaranteeing that it is the patient’s true anatomy.

**What generalizes from the 2–3-view guided capture, and what does not.** The capture pattern generalizes: a small angular baseline (±10° around a straight view), a fixed protocol (move the tube, never the anatomy; same distance and exposure; a centred, fully framed, isolated region), and a framing/angle check before reconstruction. Those are anatomy-independent. What is dental-specific in this Space and must be replaced per region: the 32³ grid over a 36 mm field, the single isolated tooth input contract, the FDI-16 shape prior baked into the checkpoint, the assumed −10°/0°/+10° cone-beam geometry with a 220 mm source distance, and the absence of occlusion handling — a jaw, chest, or limb view contains overlapping structures that a tooth view does not. Each new region needs its own paired radiograph–CT data, its own checkpoint, and its own validation; the guided-capture UI is the reusable shell, not the model.

## Credits and reuse

The included sample radiographs are from ACTA-DIRECT v2 by Ricardo E. Gonzalez Valenzuela and collaborators, Vrije Universiteit Amsterdam, [DOI:10.48338/VU01-H5ALYJ](https://doi.org/10.48338/VU01-H5ALYJ), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The research checkpoint and demo code are distributed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). See `THIRD_PARTY_NOTICES.md` for software licenses. See the [checkpoint model card](https://huggingface.co/minagayid/procad-toothfairy2-sparse-view/tree/589b719b8e1a6033768cd453e88f08225c4cc8cb/acta-direct-extended-research-pilot) for the reported pilot results and limitations.


## Research progress: LMU bitewing preflight (2026-12-04)

**Research only. No anatomical or diagnostic accuracy was measured.** The existing ONNX checkpoint processed one measured bitewing from Ludwig-Maximilians-Universität München (LMU), a separate deposit from ACTA-DIRECT. We matched the bitewing specimen identifier to its crown micro-CT file and verified the ISQ header: 1024 × 1024 × 520 voxels at 20.48 µm isotropic spacing (corrected 2026-12-04; an earlier version of this note said 1000 × 1000 × 520 at 20 µm). The 20.48 µm figure is the CT voxel spacing, not model accuracy. No CT voxels, reference contours, scans or meshes were uploaded.

The single-view run emitted a finite mesh with 3,316 triangles and 2,384 occupied voxels in the model’s dimensionless 32³ grid. Blank input also yielded 247 occupied voxels, so mesh generation alone does not establish input validity. The CT covers the crown, not the roots; image-to-CT registration, complete training exclusion for this exact checkpoint, and anatomical accuracy remain unverified. The next benchmark needs independently fixed alignment, crown contours, and blank, wrong-image and mean-shape controls before reporting geometry scores.

Sources: Heck, Litzenburger and Kunzelmann (Open Data LMU, 2024), [measured bitewings](https://doi.org/10.5282/ubm/data.444) and [crown micro-CT](https://doi.org/10.5282/ubm/data.445), both [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This documentation update leaves the demo and model unchanged.
