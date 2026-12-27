# What each project takes, what it gives back, and what was actually run

Measured on 27 December 2026 against the live build (`3fc24411`) with a headless browser, and
against the four repository-only projects on a local clone. Every "came out" below is copied from
the page or the program, not summarised from the copy.

The question this answers is not whether a project has an input box. It is whether the thing that
comes out is the thing the page says it produces.

## The six published projects

| project | declared in one line | what was put in | what came out | verdict |
| --- | --- | --- | --- | --- |
| Atlas Workbench (hub) | six cards naming each tool's input and result | nothing: the page has no input, textarea or select, only the theme toggle | the six cards, each with its input and result line, each linking to its tool | cards match; the headline promised to find a tool for *your* input and was changed to say what the page does |
| HomzDoctor | fictional symptoms in, a structured summary for review out, no prescription | "sore throat and fever for three days, worse when swallowing", 18–64, 1–7 days, severity 5 | "In their words", Presentation Revision 1, "9 of 9 details still to add", the questions to bring to the visit, a STEP/SOURCE/RESULT table, a handover sheet ending "Not a prescription" | matches |
| HomzDoctor, emergency | a warning sign is flagged at the top | "crushing chest pain and shortness of breath that started an hour ago", 65+, under 24 hours, severity 8 | "Get emergency help now / Call your local emergency number, or go to the nearest emergency department…" above everything else | matches, except the location: the banner names no place, and the page cannot know the country |
| DentaLoop, file check | an STL is read in the browser and checked | a 10×10×10 closed box, 12 facets | "STL-1 · ASCII STL, 12 facets, 1 KB. Extent 10.0 × 10.0 × 10.0 mm." and "Structural check only. STL units are assumed to be millimetres." | matches |
| DentaLoop, crown | an intraoral scan in, a crown STL out | the built-in worked example | "Crown designed." with ten measurements and a binary STL, 2,304 triangles, saved as `dentaloop-demo-not-for-machining.stl` | matches from the example only |
| DentaLoop, crown from a real scan | as above | my own STL; the site's own licensed specimen | "This scan has no open margin ring, so a crown has nothing to sit on: nothing is designed and nothing can be downloaded." The licensed specimen is refused for being uncropped | no real scan produced a crown; the card now says the export comes from the worked example |
| Customs Compass | a commodity code or product text in, the published line and an Egypt estimate out, with a worksheet and a line note | "wireless earbuds, 40 dollars, from China" (Egypt) | line 8518309010, the published Arabic description, "Import duty 30%, Fixed charge 10%, VAT 14%", three alternative lines, "An estimate from the published line. It is not a declaration and it is not a ruling." | matches for the line and the rate |
| Customs Compass, downloads | worksheet CSV and line note .txt | "cotton t-shirts, 200 pieces, from Turkey" | a 982-byte note with the code, the rate, the read date and the customs.gov.eg record URL; an 862-byte CSV with the same fields | matches |
| Customs Compass, limits | an Egypt estimate | the same line, no invoice entered | the worksheet writes `customs_value 0.00` and leaves `charges`, `total_charges` and `landed_total` empty; the note says "The duty amount is not calculated here." | the card said "estimate" and now says "rate"; a medicine description ("paracetamol 500 mg, 120 boxes") is refused as unreadable |
| Innovator, search | a topic in, source-linked records out | "passive cooling buildings" | 153 rows with DOIs, and "Crossref: 446776 records · OpenAlex: 268376 records · arXiv: 35 records · DataCite: did not answer" | matches |
| Innovator, dossier | the ticked records export | one record added | "1 in dossier", and a 966-byte .txt with the DOI, record id, source, published date and date evidence, ending "This dossier is not a comprehensive patent search." | matches |
| Innovator, studio | ticked records in, three to five concepts out | three records ticked | "3 concepts, built from the ticked prior art. · 3s", each with an abstract, ordered build steps, a parts list, a labelled illustrative schematic and "Novelty not assessed. Freedom to operate not assessed." | matches |
| ProCAD, mesh | an STL or OBJ in, measurements out | a 10×10×10 closed box OBJ, 12 triangles | "X extent 10.0, Y extent 10.0, Z extent 10.0. Model units, not millimetres… Triangles 12, closed mesh." The CSV says volume 1000.0, area 600.0, slice height 5.0, area at the slice 100.0, perimeter 40.0 | matches, and the arithmetic is right for that box |
| ProCAD, radiographs | two views of one tooth in, a research shape out | the bundled ACTA-DIRECT sample pair | an OBJ of 65,472 bytes, header "ProCAD research estimate. Not for clinical use. / grid 32 x 32 x 32; coordinates normalized and dimensionless" | matches |
| GenoPedia | a protein name or UniProt ID in, the entry, sequence and available structures out | `P02144` | "Myoglobin", the UniProt function paragraph with PubMed references, "Where it sits: Cytoplasm, sarcoplasm", 154 residues, 17,184 Da, pI 7.86, GRAVY −0.476, the canonical sequence, and AlphaFold and RCSB PDB references | matches |

## The four repository-only projects

| project | declared in one line | what was run | what came out | verdict |
| --- | --- | --- | --- | --- |
| robotic-surgery | a procedure id in, a simulated case plan out | `python -m robotic_surgery procedures` and `case --procedure dental_implant` | three procedure packs, then a plan carrying its own caveats ("Simulated patient side… no biomechanical validation") and a 9,977-byte PNG render | matches; simulated throughout and says so |
| ACIS | a dog vocalisation in, a context label with uncertainty out | `measure` on a generated 500 ms WAV; `train` and `evaluate` on the shipped fixture | features: peak 406.25 Hz, centroid 419.995 Hz, energy −22.9 dB, voiced fraction 1.0. Train and evaluate refuse without `--allow-synthetic`, then record `"dataset_status": "synthetic_fixture"`; evaluation reports majority accuracy 0.25 | the feature half runs on real audio; the label half runs only on the synthetic fixture, and the repo refuses to pretend otherwise |
| Companion | text or voice in, a streamed in-character reply out, with the provider named | `python3 start.py` with no key | "No key given, so running the local model. It needs about 4 GB of free memory and downloads the model on first start", then it began installing `llama-cpp-python` | not run here: the default path needs a free Groq key, and the no-key path needs 4 GB and a llama.cpp install |
| instant-sign-language-interpreter | webcam frames in, on-screen text out | the "no webcam, run a clip" path: `POST /translate-video?lang=asl` with a 4-second synthetic clip of a moving test pattern, no signer in it | 100 frames at 25 fps, `glosses: []`, `words: []`, `text: ""`, inference 2.04 ms mean and 2.46 ms p95, and a per-frame timeline that goes `warming_up`, then `idle` at 0.094, then a candidate at 0.135–0.148 marked `uncertain` with empty text | matches, and the abstention is the point: nothing was committed as a word below the 70% gate, which is what the README promises for out-of-vocabulary input |

## What this says about the four repos against the site cards

The four repository projects describe themselves more narrowly than the six site cards did, and the
two that were over-claiming have been changed. ACIS says in its own README that it "does not translate
animal language, infer private emotions, or generate animal signals", Companion calls itself an
experimental game, and the sign-language repo prints 55% top-1 over 48 ASL signs before any demo. A
card that says "six working tools" is accurate; a card that said "Egypt estimate" or "a crown STL
export" from any scan was not, and those are the two that changed.

## One page that produced nothing in seven languages

Found by applying the patches to a clean tree and running the language-parity check on the whole
bundle, not by looking for it.

`/homzdoctor/model-lab/` declares "2 · Model output (research only)" and, in Arabic, Spanish, German,
French, Russian, Hindi and Chinese, produced no output at all. The English page loads `lab.js` as a
module; the other seven loaded it with `defer`, so the browser threw
`SyntaxError: Cannot use import statement outside a module` and nothing after that line ran. The
fixture list stayed empty, the Run button stayed disabled, and the status line stayed on "loading"
forever. Measured on the live build: English ready with six fixtures, Arabic and German stuck.

Two further faults sat behind the first, and each one only appeared once the one before it was fixed:
`setTitle()` wrote into two span ids that only the English page carried, so it threw on boot in the
other seven; and the Arabic heading string was empty, so an Arabic reader would have been shown an
English heading.

All three are fixed, and the parity check now passes on 149 language pages where it failed on seven.
The check itself was not changed: `ALLOWED` is still empty and the expected set is still whatever the
English page carries, because a check that goes green by moving its expectation is worse than a red
one.

Not fixed, and named rather than left: the status line under that heading is still English on every
page, because `lab.js` carries its own five status strings rather than reading the per-language
dictionaries the tool pages use. That is the one line a reader sees before anything happens, so it is
worth its own commit.
