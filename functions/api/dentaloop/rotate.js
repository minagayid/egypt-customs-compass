// A lab replaces its own claim link. The token carries its tenant, so a lab in one tenant can
// only ever rotate a lab in that same tenant.

import { tenantKey, parseToken, findLab, makeToken } from './case.js';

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

function fresh() {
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
    const parsed = parseToken(request.headers.get('x-lab-token'));
    if (!slug) return json({ ok: false, code: 'no_lab' }, 400);
    if (!parsed) return json({ ok: false, code: 'need_token' }, 401);
    const kv = kvOf(env);
    const foundLab = await findLab(kv, parsed.tenant, slug);
    if (!foundLab) return json({ ok: false, code: 'no_lab' }, 404);
    const lab = foundLab.lab;
    if ((await sha256Hex(parsed.secret)) !== lab.token_hash) return json({ ok: false, code: 'bad_token' }, 401);
    /* A lab that opens its queue with member tokens has no lab-wide link to replace: rotating this
       one would change a secret nothing uses and print "the old link no longer opens this queue"
       about a link that already did not open it. Withdraw the member instead. */
    if ((lab.members || []).length) {
      return json({ ok: false, code: 'member_tokens', message: 'This lab opens its queue with member tokens. Withdraw a member instead of rotating the lab link.' }, 409);
    }

    const secret = fresh();
    lab.token_hash = await sha256Hex(secret);
    lab.rotated_at = new Date().toISOString();
    await kv.put(tenantKey(parsed.tenant, 'lab', slug), JSON.stringify(lab));
    const token = makeToken(parsed.tenant, secret);
    return json({
      ok: true, lab: { slug: lab.slug, name: lab.name }, tenant: parsed.tenant, token,
      path: '/dentaloop/lab/queue/?lab=' + encodeURIComponent(lab.slug) + '#t=' + token,
      note: 'The old link no longer opens this queue. The cases are unchanged.',
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
