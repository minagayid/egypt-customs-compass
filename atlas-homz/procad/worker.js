// Runs the ProCAD research checkpoint off the main thread. The weights are the
// published checkpoint from minagayid/procad-tooth-shape-research, converted to
// a flat float32 file; the forward pass is model.mjs.
import { parseWeights, runModel } from './model.mjs';

let weights = null;

async function load() {
  if (weights) return weights;
  const [blob, meta] = await Promise.all([
    fetch('/procad/weights.bin', { cache: 'force-cache' }).then((r) => {
      if (!r.ok) throw new Error('weights ' + r.status);
      return r.arrayBuffer();
    }),
    fetch('/procad/weights.json', { cache: 'force-cache' }).then((r) => r.text()),
  ]);
  blob.meta = meta;
  weights = parseWeights(blob);
  return weights;
}

self.addEventListener('message', async (event) => {
  const { features, fdi, id } = event.data || {};
  try {
    const w = await load();
    const logits = runModel(w, new Float32Array(features), fdi || 5);
    self.postMessage({ id, logits }, [logits.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String((error && error.message) || error) });
  }
});
