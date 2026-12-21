// POST /api/dentaloop/lab/rotate?lab=<slug>   a lab replaces its own claim link
//
// A claim link that has been through a video pipeline, a shared screen or a chat is a link
// that may be in someone else's hands. The lab rotates it: the old link stops opening the
// queue the moment the new hash is stored, the cases stay, and the new link is returned
// once, to whoever presented the old one.
//
// The old link is required to rotate, which is what makes this safe to expose: holding the
// link is already enough to read the queue, and rotating is strictly less than that.

const PREFIX_LAB = 'dl:lab:';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

function kvOf(env) {
  const kv = env && (env.ATLAS_ACCOUNTS_KV || env.KV);
  if (!kv || typeof kv.get !== 'function') throw new Error('no store');
  return kv;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function slugify(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export async function onRequestPost({ request, env }) {
  try {
    const url = new URL(request.url);
    const slug = slugify(url.searchParams.get('lab') || '');
    const presented = request.headers.get('x-lab-token') || '';
    if (!slug) return json({ ok: false, code: 'no_lab' }, 400);
    const kv = kvOf(env);
    const raw = await kv.get(PREFIX_LAB + slug);
    if (!raw) return json({ ok: false, code: 'no_lab' }, 404);
    const lab = JSON.parse(raw);
    if (!presented) return json({ ok: false, code: 'need_token' }, 401);
    if (await sha256Hex(String(presented)) !== lab.token_hash) return json({ ok: false, code: 'bad_token' }, 401);

    const fresh = newToken();
    lab.token_hash = await sha256Hex(fresh);
    lab.rotated_at = new Date().toISOString();
    await kv.put(PREFIX_LAB + slug, JSON.stringify(lab));
    return json({
      ok: true,
      lab: { slug: lab.slug, name: lab.name },
      token: fresh,
      path: '/dentaloop/lab/queue/?lab=' + encodeURIComponent(lab.slug) + '#t=' + fresh,
      note: 'The old link no longer opens this queue. The cases are unchanged.',
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
