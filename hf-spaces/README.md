# Hugging Face Spaces that this site also deploys

Each directory here is a copy of a Space that exists on huggingface.co, kept so the source is not
only there. A Space is a second deployment of something this site already serves, and a deployment
nobody has the source for is one bad click away from being unrecoverable.

## procad-tooth-shape-research

https://huggingface.co/spaces/minagayid/procad-tooth-shape-research
Served app: https://minagayid-procad-tooth-shape-research.static.hf.space/

Copied on 25 December 2026, when Mina asked for one ProCAD deployment instead of two. It holds the
source (build.mjs, app.js, the .mjs modules, the two Rust crates it compiles to wasm), the ONNX
checkpoint it loads, the three example radiographs it ships, its README, and every third-party
licence its build pulls in.

It is not built by this repository and nothing here reads it: the site serves the same tool at
/procad/scan/ in all eight languages, and the install pages open that page. The directory is kept
as the record of what the Space was, so the Space can be deleted without losing anything.

To rebuild it as it was: `npm install esbuild onnxruntime-web geotiff`, then `node build.mjs` with
`rustc` and the wasm32-unknown-unknown target present.
