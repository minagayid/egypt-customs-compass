# Real-image validation and adaptation report

## Dataset actually acquired

DenPAR was downloaded from the public Zenodo record and verified as a clean ZIP. The archive contains 1,000 intraoral periapical radiographs with tooth-wise masks, radiograph-wise masks, keypoint annotations, bone-level annotations, JSON/COCO annotations, and metadata. The archive’s published MD5 is `4fcecde6bfa4dc47daec83b1f7856c7f`; the clean local archive passed `unzip -t` with no errors.

## Current-checkpoint screen

A held-out screen was run on the first 60 DenPAR testing cases. For each case, the largest annotated tooth mask was used only to define an oracle crop. The real 8-bit image was normalized into the model’s expected intensity range, supplied as a straight-view-only input, and the predicted 3D occupancy was projected back into a 2D silhouette. This is an out-of-distribution engineering screen, not a clinical validation and not a paired multi-view reconstruction test.

Results: mean projected silhouette Dice **0.6813**, median **0.7167**, standard deviation **0.1034**, minimum **0.4327**, maximum **0.8355** across 60 cases. The result is conditional on oracle tooth localization and a duplicated/straight-view-only input contract. It therefore cannot be interpreted as evidence that the model reconstructs patient-specific 3D anatomy from ordinary radiographs.

## Adaptation made

The browser input pipeline now accepts 8-bit PNG/JPEG images in addition to grayscale TIFF. TIFF remains the calibrated path. PNG/JPEG mode is explicitly marked exploratory, normalizes intensities into the model range, reports image format and dynamic range, and warns when pixel spacing or source/detector geometry are missing. The model still rejects view angles outside the trained −10°, 0°, +10° range within ±2°.

This is a preprocessing/domain adaptation, not a claim of supervised 3D retraining. Public sources found during the survey did not provide verified, openly downloadable paired real multi-angle dental radiographs and registered CBCT volumes. DenPAR has real 2D masks but no paired CBCT; ToothFairy/ToothFairy2 and STS-Tooth provide 3D CBCT resources but no documented patient-level paired radiographs and may require account-gated or very large downloads. A valid 3D fine-tune still requires paired registered data or a documented synthetic DRR generation protocol with held-out real-domain testing.

## Reproducibility

The evaluation implementation is in `eval_denpar_current.py`. It uses the downloaded DenPAR testing split, the existing ONNX checkpoint, oracle tooth masks for crop localization, and a fixed projection of the predicted occupancy. The reported metric is a silhouette overlap screen only.
