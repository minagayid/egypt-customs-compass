// POST /api/dentaloop/lab   seed the reference lab, once
// GET  /api/dentaloop/lab?slug=reference-lab   what the page may say about a lab
//
// The reference lab exists so the submit path has somewhere to land. It is not a
// customer and both sides say so. Seeding happens once, with a claim token chosen by
// whoever seeds it; the token is stored as a hash and only ever travels to the inbox
// that owns the queue. A second seed is refused, so a stranger cannot overwrite the
// reference lab's link.

import { slugify } from './case.js';

const PREFIX_LAB = 'dl:lab:';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  },
});

function kvOf(env) {
  const kv = env && (env.ATLAS_ACCOUNTS_KV || env.KV);
  if (!kv || typeof kv.get !== 'function') throw new Error('no store');
  return kv;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const slug = slugify(url.searchParams.get('slug') || '');
    if (!slug) return json({ ok: false, code: 'no_lab' }, 400);
    const raw = await kvOf(env).get(PREFIX_LAB + slug);
    if (!raw) return json({ ok: false, code: 'no_lab' }, 404);
    const lab = JSON.parse(raw);
    // Never the token, never the hash, never the address: a page may know a lab exists
    // and whether it is the reference lab, and nothing else about it.
    return json({ ok: true, lab: { slug: lab.slug, name: lab.name, kind: lab.kind, reference: lab.kind === 'reference' } });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const kv = kvOf(env);
    const slug = slugify(body.slug || body.name || '');
    const name = String(body.name || '').trim().slice(0, 120);
    const secret = String(body.token || '').trim();
    if (!slug || !name) return json({ ok: false, code: 'no_lab_name' }, 400);
    if (secret.length < 20) return json({ ok: false, code: 'weak_token', message: 'The claim token needs at least 20 characters.' }, 400);
    if (String(body.kind || '') !== 'reference') return json({ ok: false, code: 'reference_only', message: 'Only the reference lab is seeded here; a clinic nominates any other lab by submitting a case to it.' }, 400);
    if (await kv.get(PREFIX_LAB + slug)) return json({ ok: false, code: 'already_seeded' }, 409);
    const lab = {
      slug,
      name,
      email: String(body.email || '').trim().slice(0, 160),
      city: String(body.city || '').trim().slice(0, 120),
      kind: 'reference',
      created_at: new Date().toISOString(),
      token_hash: await sha256Hex(secret),
      claimed_at: null,
    };
    await kv.put(PREFIX_LAB + slug, JSON.stringify(lab));
    return json({ ok: true, lab: { slug, name, kind: 'reference' } });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String(error && error.message || error) }, 503);
  }
}
