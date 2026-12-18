/**
 * An illustration of the concept, generated on the free allowance.
 *
 * The picture is a picture of the idea, not a drawing of it. Every surface that
 * shows one carries the same line: an illustration, not an engineering drawing,
 * not to scale. The exact figures stay the source documents' own references.
 *
 * Order of attempts:
 *   1. Workers AI, flux-1-schnell, through the AI binding the concept step already
 *      uses. Free allocation is 10,000 neurons a day; this model costs 4.80
 *      neurons per 512x512 tile plus 9.60 per step, so four steps is about 43
 *      neurons, roughly 230 images a day before the text generation is counted.
 *   2. The model failed, returned nothing, or has no binding: hand back a
 *      Pollinations URL for the browser to load from the visitor's own address.
 *      No key, one image every 45 seconds per network.
 *   3. Only a prompt too short to draw: say so, and the page keeps its schematic.
 */

import { gatewayId } from './innovator-ai.mjs';

export const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const MAX_PROMPT = 900;
const IMAGE_STEPS = 4;

/** A prompt built only from what the concept itself says. */
export function imagePrompt(concept) {
  const title = String(concept?.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const parts = (Array.isArray(concept?.parts) ? concept.parts : [])
    .map((p) => String(p || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 6);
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

export function pollinationsUrl(prompt, seed) {
  const url = new URL(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`);
  url.searchParams.set('width', '768');
  url.searchParams.set('height', '512');
  url.searchParams.set('seed', String(seed));
  url.searchParams.set('nologo', 'true');
  return url.toString();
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
export async function generateImage(input, env, options = {}) {
  const prompt = String(input?.prompt || imagePrompt(input?.concept || {})).replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT);
  if (prompt.length < 20) return { kind: 'none', reason: 'prompt_too_short' };
  const seed = Number.isInteger(input?.seed) ? input.seed : seedFor(prompt);

  if (env && env.AI && typeof env.AI.run === 'function') {
    try {
      const out = await env.AI.run(IMAGE_MODEL, { prompt, seed, steps: IMAGE_STEPS }, { gateway: { id: gatewayId(env) } });
      const base64 = typeof out?.image === 'string' ? out.image : '';
      if (base64 && base64.length > 512) {
        return { kind: 'workers_ai', model: IMAGE_MODEL, seed, dataUrl: `data:image/jpeg;base64,${base64}` };
      }
      // An empty answer is a failed attempt, not the end of the road.
      return { kind: 'pollinations', url: pollinationsUrl(prompt, seed), seed, reason: 'empty_image' };
    } catch (error) {
      const reason = limitReason(error && error.message);
      /* The bound model is the first try, not the only one. The no-key service
         needs no allowance and is loaded from the visitor's own address, so any
         failure of the model hands back that URL and the reason stays on the
         answer for anyone reading it. */
      return { kind: 'pollinations', url: pollinationsUrl(prompt, seed), seed, reason };
    }
  }

  return { kind: 'pollinations', url: pollinationsUrl(prompt, seed), seed, reason: 'no_model_binding' };
}
