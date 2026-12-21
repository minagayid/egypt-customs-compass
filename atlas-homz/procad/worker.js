// The browser artifact consists of a float32 weight file and a tensor layout.
// Verify both files before creating any mesh or claiming provenance.
import { parseWeights, runModel } from './model.mjs';

const VERIFIED = Object.freeze({
  weights_sha256: '408f7093b1f78a2f83f516a83a952e50892b9f8491dac343f828889563b8cc5a',
  metadata_sha256: '2e0d75f5b4894f116fe5b15db8ae3a8e77d9ba41e73f63bed14d5104af0b80fc',
});
let weights = null;

async function asset(path, max) {
  const response = await fetch(path, {cache: 'no-cache', signal: AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error('Checkpoint file unavailable.');
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > max) throw new Error('Checkpoint file has an unexpected size.');
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)), (b) => b.toString(16).padStart(2, '0')).join('');
  return {buffer, sha256};
}
async function load() {
  if (weights) return weights;
  const [binary, meta] = await Promise.all([asset('/procad/weights.bin', 1000000), asset('/procad/weights.json', 10000)]);
  if (binary.sha256 !== VERIFIED.weights_sha256 || meta.sha256 !== VERIFIED.metadata_sha256) {
    throw new Error('Checkpoint validation failed. Reload and try the current version.');
  }
  binary.buffer.meta = new TextDecoder('utf-8', {fatal: true}).decode(meta.buffer);
  weights = parseWeights(binary.buffer);
  return weights;
}

self.addEventListener('message', async (event) => {
  const { features, fdi, id } = event.data || {};
  try {
    const w = await load();
    const logits = runModel(w, new Float32Array(features), fdi || 5);
    self.postMessage({ id, logits, checkpoint: VERIFIED }, [logits.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String((error && error.message) || error) });
  }
});
