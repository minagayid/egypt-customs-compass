// Reading a photograph into words a classifier can use.
//
// Two ways, both free-tier: Workers AI on the same account, or an
// OpenAI-compatible endpoint (Groq) with a vision model. Neither is called
// unless a binding or key is present; with neither, the route says so instead
// of pretending it read the picture.
//
// This path is written but not run here: it needs a deploy with the binding.

const PROMPT = [
  'You are reading a photograph of a product that someone is importing.',
  'Say what the product is in one sentence, then list what it is made of, what it does,',
  'and any model number, capacity or size printed on it or its box.',
  'Use plain words a customs classifier can match to a tariff line.',
  'No marketing language, no price, no opinion. If the picture does not show a product, say "not a product".',
].join(' ');

function dataUrlToBytes(dataUrl) {
  const m = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime: m[1], bytes };
}

export async function describeImage(imageDataUrl, env = {}) {
  const parsed = dataUrlToBytes(imageDataUrl);
  if (!parsed) return { ok: false, reason: 'the image must arrive as a base64 data URL' };
  if (parsed.bytes.length > 6 * 1024 * 1024) return { ok: false, reason: 'the image is too large' };

  if (env.AI && typeof env.AI.run === 'function') {
    for (const model of ['@cf/meta/llama-3.2-11b-vision-instruct', '@cf/llava-hf/llava-1.5-7b-hf']) {
      try {
        const out = await env.AI.run(model, {
          image: [...parsed.bytes],
          prompt: PROMPT,
          max_tokens: 220,
        });
        const text = (out && (out.description || out.response || out.text)) || '';
        if (text) return { ok: true, description: String(text).trim(), provider: `workers-ai:${model}` };
      } catch { /* try the next model */ }
    }
  }

  const key = env.GROQ_API_KEY || env.VISION_API_KEY;
  const base = env.VISION_BASE_URL || 'https://api.groq.com/openai/v1';
  if (key) {
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: env.VISION_MODEL || 'llama-3.2-11b-vision-preview',
          max_tokens: 220,
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: PROMPT },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          }],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content;
        if (text) return { ok: true, description: String(text).trim(), provider: 'groq-vision' };
      }
      return { ok: false, reason: `the vision service answered HTTP ${res.status}` };
    } catch {
      return { ok: false, reason: 'the vision service could not be reached' };
    }
  }

  return {
    ok: false,
    reason: 'no vision model is configured for this deployment',
    needs: 'a Workers AI binding (env.AI) or a vision key, or the product described in words',
  };
}
