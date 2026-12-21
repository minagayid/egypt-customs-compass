/** Generate the concept illustration with Workers AI; otherwise keep the schematic. */

import { aiReady, aiRun } from './innovator-ai.mjs';

export const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const MAX_PROMPT = 900;
const IMAGE_STEPS = 4;

/** A prompt built only from what the concept itself says. */
export function imagePrompt(concept) {
  const title = String(concept?.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  /* A part is either a string or the {name, material, size, role} object the
     compose step returns. String(object) is "[object Object]", which reached
     the image prompt as literal text on the live build of 20 December. */
  const parts = (Array.isArray(concept?.parts) ? concept.parts : [])
    .map((p) => (p && typeof p === 'object' ? String(p.name || p.title || '') : String(p || '')))
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean).slice(0, 6);
  const use = String(concept?.use || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const sentence = [
    'Technical illustration of a single invention',
    title ? `called ${title}` : '',
    parts.length ? `made of ${parts.join(', ')}` : '',
    use ? `used for ${use}` : '',
    'isometric view, plain light background, every named part visible, clean engineering sketch, no lettering, no labels, no text',
  ].filter(Boolean).join('. ');
  return sentence.replace(/\s+/g, ' ').slice(0, MAX_PROMPT);
}

/** A stable seed, so the same concept keeps the same picture between reloads. */
export function seedFor(text) {
  let h = 2166136261;
  const s = String(text || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 2147483647;
}

const limitReason = (message) => {
  const m = String(message || '').toLowerCase();
  if (m.includes('neuron') || m.includes('allocation') || m.includes('quota') || m.includes('limit')) return 'allowance_used';
  return 'model_failed';
};

/**
 * Resolve one image. Never throws: the caller gets a kind and, when there is a
 * reason, a reason the page can translate.
 */
export async function generateImage(input, env) {
  const prompt = String(input?.prompt || imagePrompt(input?.concept || {})).replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT);
  if (prompt.length < 20) return { kind: 'none', reason: 'prompt_too_short' };
  const seed = Number.isInteger(input?.seed) ? input.seed : seedFor(prompt);

  if (aiReady(env)) {
    try {
      /* No seed on the wire. The model's input schema rejects it - the live
         failure was "5006: Additional or unevaluated properties '/seed' at '/'
         not allowed" - so every image attempt has been failing on a schema
         error that read as a generic failure. The seed still travels in the
         answer, because it is what makes the same concept reproducible if the
         model ever takes it. */
      const out = await aiRun(env, IMAGE_MODEL, { prompt, steps: IMAGE_STEPS });
      const base64 = typeof out?.image === 'string' ? out.image : '';
      if (base64 && base64.length > 512) {
        return { kind: 'workers_ai', model: IMAGE_MODEL, seed, dataUrl: `data:image/jpeg;base64,${base64}` };
      }
      return { kind: 'none', seed, reason: 'empty_image' };
    } catch (error) {
      const reason = limitReason(error && error.message);
      /* "model_failed" on its own does not say what to fix. The provider's own
         words travel with it, so one call names the cause. */
      const detail = String((error && error.message) || error).replace(/\s+/g, ' ').trim().slice(0, 200);
      return { kind: 'none', seed, reason, detail };
    }
  }

  /* Two different facts, said differently: the deployment has no binding, or the
     binding is there and Workers AI is switched off on purpose. The second one is
     what this deployment is doing on 21 December 2026. */
  const hasBinding = Boolean(env && env.AI && typeof env.AI.run === 'function');
  return { kind: 'none', seed, reason: hasBinding ? 'workers_ai_disabled' : 'no_model_binding' };
}
