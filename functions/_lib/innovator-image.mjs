/** Generate the concept illustration with Workers AI; otherwise keep the schematic. */

import { aiReady, aiRun } from './innovator-ai.mjs';

export const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const MAX_PROMPT = 900;
const IMAGE_STEPS = 4;

/** A prompt built only from what the concept itself says.
 *
 * Measured on 24 December, looking at the pixels: the old prompt called this a
 * "technical illustration ... every named part visible, clean engineering sketch,
 * no lettering, no labels, no text". Flux ignores the negatives and draws what the
 * positives describe, so it produced an isometric drawing covered in leader lines
 * and nonsense words ("Frord Pante", "Cerry wing"). A photograph is described by
 * what is in it, has no callouts to draw, and came back clean. The concept's title
 * is left out too: a title like "CSP Helio-Clean Scheduler" pushed the model into
 * printing a nameplate and a readout. The parts and the use carry the meaning.
 */
export function imagePrompt(concept) {
  /* A part is either a string or the {name, material, size, role} object the
     compose step returns. String(object) is "[object Object]", which reached
     the image prompt as literal text on the live build of 20 December. */
  const parts = (Array.isArray(concept?.parts) ? concept.parts : [])
    .map((p) => (p && typeof p === 'object' ? String(p.name || p.title || '') : String(p || '')))
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean).slice(0, 6);
  const use = String(concept?.use || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const sentence = [
    'A clean product photograph of one industrial device',
    parts.length ? `built from ${parts.join(', ')}` : '',
    use ? `used for ${use}` : '',
    'three-quarter view from slightly above on a plain pale grey studio background, soft even daylight, the whole device in frame and uncropped, matte metal casing with a smooth blank front panel, neutral industrial colours, sharp focus.',
  ].filter(Boolean).join(', ');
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

/* The third free route, and the one that answers today. Workers AI's neurons run out for
   the day and Pollinations allows one image per network every 45 seconds; the public
   FLUX.1-schnell Space on Hugging Face draws with no key, no account and no card, which
   matters because the Hugging Face inference API itself now answers 402 until a card is
   on the account. The Space is a ZeroGPU Space: anonymous calls from a datacenter are
   refused with "event: error" in a fifth of a second, and a Hugging Face token of any
   kind makes it draw, which is what env.HF_TOKEN is for. Measured on 24 December: 768x512 in 9.3 seconds. Gradio's call API is
   two requests - POST the prompt, then read the event stream for the file URL - and the
   bytes still come back through this Worker. */
export const SPACE = 'https://black-forest-labs-flux-1-schnell.hf.space';
export const SPACE_MODEL = 'hf-space/flux-1-schnell';
const SPACE_BUDGET_MS = 15000;

export async function spaceImage(prompt, seed, fetcher = fetch, token = '') {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => { try { ctl && ctl.abort(); } catch { /* already gone */ } }, SPACE_BUDGET_MS);
  try {
    const call = await fetcher(SPACE + '/gradio_api/call/infer', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({ data: [prompt, seed, false, 768, 512, 4] }),
      signal: ctl ? ctl.signal : undefined,
    });
    if (!call.ok) return { kind: 'none', reason: call.status === 429 ? 'queue' : 'model_failed', waitSeconds: call.status === 429 ? 30 : 0 };
    const posted = await call.json().catch(() => ({}));
    const eventId = posted && posted.event_id;
    if (!eventId) return { kind: 'none', reason: 'model_failed' };
    const stream = await fetcher(SPACE + '/gradio_api/call/infer/' + encodeURIComponent(eventId), { headers: token ? { authorization: 'Bearer ' + token } : {}, signal: ctl ? ctl.signal : undefined });
    const text = await stream.text();
    const found = String(text).match(/"url"\s*:\s*"(https:[^"]+)"/);
    if (!found) {
      /* Its own stream says whether it is waiting its turn or refusing, and when it
         refuses the stream sometimes says why. That text is the difference between
         "the Space is busy" and "the Space never got the token", and without it the
         answer is a guess. */
      const refused = /event:\s*error/i.test(text);
      const detail = String(text).replace(/\s+/g, ' ').trim().slice(0, 160);
      return { kind: 'none', reason: refused ? 'model_failed' : 'queue', waitSeconds: refused ? 0 : 30, detail };
    }
    const file = await fetcher(found[1].replace(/\\u002F/g, '/'), { signal: ctl ? ctl.signal : undefined });
    const type = String(file.headers.get('content-type') || '').toLowerCase();
    if (!file.ok || type.indexOf('image/') !== 0) return { kind: 'none', reason: 'model_failed' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength < 4096) return { kind: 'none', reason: 'empty_image' };
    const mime = type.split(';')[0].trim();
    return { kind: 'hf_space', model: SPACE_MODEL, seed, dataUrl: 'data:' + mime + ';base64,' + toBase64(bytes) };
  } catch {
    return { kind: 'none', reason: 'no_answer' };
  } finally {
    clearTimeout(timer);
  }
}

/* The two doors behind Workers AI, asked in the order that actually draws today: the
   Space answers in about ten seconds, Pollinations mostly answers with its 45-second
   queue. Each is asked once, and the answer names the route that drew the figure. */
async function afterWorkersAi(prompt, seed, fetcher, token) {
  const space = await spaceImage(prompt, seed, fetcher, token);
  if (space.kind !== 'none') return { drawn: space };
  const second = await pollinationsImage(prompt, seed, fetcher);
  if (second.kind !== 'none') return { drawn: second };
  return { space, second };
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

/* Twenty-nine image generations cost 5,011 of the 10,000 free neurons on 25 December - more
   than a hundred and sixty-six text calls - because every view of a concept asked for a new
   picture. Three things bound that now, and they are all in one place so the route cannot
   forget one of them:
   - the same concept is drawn once: the key is the whole prompt and the seed, so the same
     words never spend a second generation;
   - the day has a ceiling, counted in the deployment's KV, so a busy day cannot spend the
     allowance on pictures alone;
   - a refusal names which of the two it was, so the page can say "already at today's
     ceiling" instead of "the model failed". */
/* 20, not 40. One flux image costs 172.80 neurons (measured from Cloudflare's own analytics for
   25 December: 20 calls, 3,456.00 neurons), so forty pictures is 6,912 neurons - 69% of the
   whole account's daily allowance, reachable in five requests of eight items. A visitor looking
   at pictures could starve a person filling in a clinical case, and the picture is the least
   load-bearing output on the site. Twenty is about a third, two full eight-item requests still
   work, and the Pollinations and ZeroGPU routes still draw when the allowance is gone. */
export const IMAGE_DAY_CAP = 20;
export const IMAGE_KEEP_DAYS = 7;
export function imageCacheKey(prompt, seed) {
  const text = String(prompt || '') + '|' + String(seed == null ? '' : seed);
  let h1 = 2166136261, h2 = 5381;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 ^= c; h1 = Math.imul(h1, 16777619);
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  return 'img:v1:' + (h1 >>> 0).toString(36) + ':' + h2.toString(36) + ':' + text.length;
}
export function imageDayKey(now = new Date()) {
  return 'img:count:' + now.toISOString().slice(0, 10);
}
/* The decision, separate from the storing, so it can be tested without a network or a KV. */
export function imageBudget(count, cap = IMAGE_DAY_CAP) {
  const used = Number(count) > 0 ? Number(count) : 0;
  return { used, cap, allowed: used < cap, left: Math.max(0, cap - used) };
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
      const fallback = await afterWorkersAi(prompt, seed, input?.fetcher, env && env.HF_TOKEN);
      if (fallback.drawn) return fallback.drawn;
      return {
        kind: 'none', seed, reason, detail,
        second: fallback.space.reason,
        secondDetail: fallback.space.detail || '',
        third: fallback.second.reason,
        waitSeconds: fallback.second.waitSeconds || fallback.space.waitSeconds || 0,
        /* A boolean, never the value: whether this deployment has the token at all.
           On 24 December the Space refused from the Worker while the same call with
           the token drew in three seconds, and nothing in the answer said which of
           the two it was. */
        token: Boolean(env && env.HF_TOKEN),
      };
    }
  }

  /* Two different facts, said differently: the deployment has no binding, or the
     binding is there and Workers AI is switched off on purpose. Either way the
     second free route is still worth asking before the page says there is no picture. */
  const hasBinding = Boolean(env && env.AI && typeof env.AI.run === 'function');
  const fallback = await afterWorkersAi(prompt, seed, input?.fetcher, env && env.HF_TOKEN);
  if (fallback.drawn) return fallback.drawn;
  return {
    kind: 'none', seed,
    reason: hasBinding ? 'workers_ai_disabled' : 'no_model_binding',
    second: fallback.space.reason,
    third: fallback.second.reason,
    waitSeconds: fallback.second.waitSeconds || fallback.space.waitSeconds || 0,
  };
}
