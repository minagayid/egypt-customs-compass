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


/* The second free route. Workers AI has a daily neuron allocation and it does run out: on
   24 December the image call answered "you have used up your daily free allocation of 10,000
   neurons". Pollinations draws without a key and without an account, and its free limit is one
   image every 45 seconds per network, so it is a slow second door rather than a replacement.
   The bytes come back through this Worker: the page never calls a third party directly, and the
   reader is told which route drew the figure. */
export const POLLINATIONS = 'https://image.pollinations.ai/prompt/';
export const POLLINATIONS_MODEL = 'pollinations/flux';

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function pollinationsImage(prompt, seed, fetcher = fetch) {
  const url = POLLINATIONS + encodeURIComponent(prompt)
    + '?width=768&height=512&nologo=true&model=flux&seed=' + encodeURIComponent(String(seed));
  let res;
  try {
    res = await fetcher(url, { headers: { accept: 'image/jpeg,image/png' }, redirect: 'follow' });
  } catch {
    return { kind: 'none', reason: 'no_answer' };
  }
  const type = String(res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || type.indexOf('image/') !== 0) {
    /* Its refusal is a JSON body naming the limit and the wait, and that wait is
       what the page needs to say instead of "no image today". */
    let reason = 'model_failed';
    let waitSeconds = 0;
    try {
      const body = await res.json();
      const message = String(body?.error?.message || body?.message || '');
      if (/FREE_LIMIT|free limit|45 seconds/i.test(message)) {
        reason = 'queue';
        const m = message.match(/(\d+)\s*second/i);
        waitSeconds = m ? Number(m[1]) : 45;
      }
    } catch {
      /* Its limit answer is not always JSON: a 402 can carry a JPEG banner instead
         of the message. A refusal with an image body is the per-network limit, and
         that is worth saying as a wait rather than as a broken model. */
      if (res.status === 402 || /image\//.test(type)) { reason = 'queue'; waitSeconds = 45; }
    }
    return { kind: 'none', reason, waitSeconds };
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength < 4096) return { kind: 'none', reason: 'empty_image' };
  const mime = type.indexOf('png') === 0 ? 'image/png' : 'image/jpeg';
  return { kind: 'pollinations', model: POLLINATIONS_MODEL, seed, dataUrl: 'data:' + mime + ';base64,' + toBase64(bytes) };
}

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
      /* One allowance spent must not end the page: ask the second free route, and
         only if that fails too does the answer say there is no picture. */
      const second = await pollinationsImage(prompt, seed, input?.fetcher);
      if (second.kind !== 'none') return second;
      return { kind: 'none', seed, reason, detail, second: second.reason, waitSeconds: second.waitSeconds || 0 };
    }
  }

  /* Two different facts, said differently: the deployment has no binding, or the
     binding is there and Workers AI is switched off on purpose. Either way the
     second free route is still worth asking before the page says there is no picture. */
  const hasBinding = Boolean(env && env.AI && typeof env.AI.run === 'function');
  const second = await pollinationsImage(prompt, seed, input?.fetcher);
  if (second.kind !== 'none') return second;
  return { kind: 'none', seed, reason: hasBinding ? 'workers_ai_disabled' : 'no_model_binding', second: second.reason, waitSeconds: second.waitSeconds || 0 };
}
