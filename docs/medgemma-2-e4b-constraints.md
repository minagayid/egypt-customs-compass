# MedGemma 2 E4B: what is published, what it needs, and the constraints that are decisions

Recorded 27 December 2026 from Google's own pages and the Hugging Face API. Every number here was read
from the source named beside it, not inferred.

## What is published, and at what size

| artefact | file | size | gated |
| --- | --- | --- | --- |
| google/medgemma-2-E4B-it | `model.safetensors` (bfloat16) | 15.99 GB | yes - auto |
| unsloth/medgemma-2-E4B-it-GGUF | `-UD-IQ2_M` | 3.55 GB | no |
| | `-UD-Q2_K_XL` | 3.72 GB | no |
| | `-UD-IQ3_XXS` | 3.76 GB | no |
| | `-UD-Q3_K_XL` | 4.59 GB | no |
| | `-UD-Q4_K_XL` | 5.13 GB | no |
| | `-UD-Q5_K_XL` | 6.66 GB | no |
| | `-UD-Q6_K_XL` | 7.42 GB | no |
| | `-UD-Q8_K_XL` | 8.71 GB | no |
| | `mmproj-F16` (vision projector, required for images) | 0.99 GB | no |
| litert-community/medgemma-2-e4b-it-litert-lm | `.litertlm` | 4.69 GB / 6.10 GB (Tensor G6) | yes - auto |

Sizes from the Hugging Face model API with blob metadata, 27 December 2026.

## The gate, which is a decision and not a detail

Every official artefact reports `gated: auto`: downloading it means accepting the Health AI Developer
Foundations terms of use on the account doing the download. The unsloth GGUFs download without that
click, but the weights are still under those terms - **the mirror changes the click, not the licence.**
The owner's standing instruction is that a route involving money, an indemnity or accepting terms is
left alone, so the route to these weights runs through his acceptance. Nobody accepts it on his behalf.

## What it needs to run

Google's get-started page, in its own table:

| | MedGemma 2 26B (bf16) | MedGemma 2 E4B 16-bit | MedGemma 2 E4B 4/8-bit `.litertlm` |
| --- | --- | --- | --- |
| Inference memory | ~58 GB | ~18 GB | ~4-5 GB |
| Recommended hardware memory | 80 GB+ | 24 GB+ | 12 GB+ |
| Target hardware | servers, cloud | single GPU 24 GB+ or PC/Mac workstation | phones, tablets, desktops on CPU, GPU, Pixel TPU |

So the 12 GB figure is Google's, and it belongs to the 4-bit build that is meant to run on a CPU. That is
the build the owner is describing.

## What it is for, quoted, because this is a constraint on whether it can be the engine

- The image encoder is "specifically pre-trained on a variety of de-identified medical data, including
  chest X-rays, dermatology images, ophthalmology images, and histopathology slides".
- The models are "intended solely as a starting point for further adaptation before any clinical use".
- Outputs "are not intended to directly inform clinical diagnosis, patient management decisions,
  treatment recommendations, clinical calculations".
- Evaluations "included primarily English language prompts".

The last line is not a footnote for an Arabic-first product: the model's own card says its evaluations
were mostly English, so its behaviour on Egyptian Arabic is not something its card claims.

## Measured on the machine this was written on

1,992 MB total RAM, 1,730 MB available, no swap, one vCPU (Xeon 6975P-C). The smallest published
artefacts that include vision - IQ2_M plus the F16 projector - total 4.54 GB, which is more than twice
this machine's entire memory before anything is loaded. Against the 4-5 GB inference memory of the 4-bit
build it is roughly a sixth. It cannot run here, and no published quantisation closes that gap.

Tokens per second: not measured, and not published anywhere I could find on Google's pages. The benchmark
in `tools/medgemma-bench/` produces that number on any machine that can hold the files; until it has been
run on such a machine, any figure is an expectation rather than a measurement.
