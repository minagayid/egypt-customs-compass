# MedGemma 2 E4B benchmark: one command, one JSON

This measures whether MedGemma 2 E4B runs on a machine at all, and if it does, how fast. It is not an
accuracy test: the image is a synthetic pattern, so any reading of it says something about the plumbing,
not about chest X-rays.

    MODEL=/models/medgemma-2-E4B-it-UD-Q4_K_XL.gguf \
    MMPROJ=/models/mmproj-F16.gguf \
    ./tools/medgemma-bench/run.sh

`--dry-run` checks the inputs and prints the exact command without loading anything, so it can be
verified on a machine that cannot hold the model.

## What to point it at

| what | file | size on disk |
| --- | --- | --- |
| weights, 4-bit (recommended balance) | `medgemma-2-E4B-it-UD-Q4_K_XL.gguf` | 5.13 GB |
| weights, 2-bit (smallest published) | `medgemma-2-E4B-it-UD-IQ2_M.gguf` | 3.55 GB |
| vision projector, required for the image | `mmproj-F16.gguf` | 0.99 GB |
| reference, 16-bit | `medgemma-2-E4B-it-BF16.gguf` | 15.05 GB |

Google's own guidance, from the MedGemma 2 get-started page: the 4-bit/8-bit `.litertlm` build needs
about 4-5 GB of inference memory and recommends 12 GB+ of machine memory, targeting phones, tablets and
desktops on CPU, GPU and Pixel TPU; the 16-bit build needs about 18 GB and recommends 24 GB+.

The script refuses to start when the machine has less memory than the files need, rather than thrashing
for an hour and reporting a number that means nothing.

## What it writes

One file, `runs/bench-<host>-<utc>.json`, schema `medgemma-bench/1`:

- `host`: hostname, machine, cpu count, RAM, platform - so two runs are comparable.
- `model`: file name, bytes, projector name and bytes - so nobody has to remember which quantisation.
- `result`: exit status, wall seconds, load seconds, first-token seconds, eval tokens, eval seconds,
  tokens per second, and the answer verbatim.
- `not_measured`: clinical correctness, memory high-water mark, thermal throttling.

`tokens_per_second` comes from llama.cpp's own timing line when it prints one, and the wall clock is
always recorded beside it so a missing timing line is visible rather than silently zero.

## What it does not do

It does not judge the answer. It does not compare two machines automatically - put two JSON files side
by side and read `result.tokens_per_second` and `host.ram_mb`. It does not accept the model's licence on
anyone's behalf: the official artefacts are gated behind the Health AI Developer Foundations terms, and
downloading them is the owner's decision, not a step in this script.
