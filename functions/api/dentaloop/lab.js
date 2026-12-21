// Seeding the reference lab, once, inside a tenant.
//
// The reference lab is a lab like any other except in name: it belongs to the site's tenant,
// it has a claim token stored as a hash, and a second seed of the same slug is refused so a
// stranger cannot take it over. It is labelled on both sides as a reference lab and no
// customer work goes to it.

import { tenantKey, makeToken, findLab } from './case.js';

const TENANTS = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];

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

function slugify(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const slug = slugify(url.searchParams.get('slug') || '');
    const tenant = TENANTS.includes(String(url.searchParams.get('tenant') || 'dentaloop')) ? String(url.searchParams.get('tenant') || 'dentaloop') : 'dentaloop';
    if (!slug) return json({ ok: false, code: 'no_lab' }, 400);
    const foundLab = await findLab(kvOf(env), tenant, slug);
    if (!foundLab) return json({ ok: false, code: 'no_lab' }, 404);
    const lab = foundLab.lab;
    return json({ ok: true, lab: { slug: lab.slug, name: lab.name, kind: lab.kind, reference: lab.kind === 'reference' }, tenant });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const kv = kvOf(env);
    const tenant = TENANTS.includes(String(body.tenant || 'dentaloop')) ? String(body.tenant || 'dentaloop') : null;
    if (!tenant) return json({ ok: false, code: 'unknown_tenant' }, 400);
    const slug = slugify(body.slug || body.name || '');
    const name = String(body.name || '').trim().slice(0, 120);
    const secret = String(body.token || '').trim();
    if (!slug || !name) return json({ ok: false, code: 'no_lab_name' }, 400);
    if (secret.length < 20) return json({ ok: false, code: 'weak_token', message: 'The claim token needs at least 20 characters.' }, 400);
    if (String(body.kind || '') !== 'reference') return json({ ok: false, code: 'reference_only', message: 'Only the reference lab is seeded here; a clinic nominates any other lab by submitting a case to it.' }, 400);
    // A lab that already exists, under this build's key or an older one, is not seeded
    // again: a second seed would mint a second token and kill a link someone is holding.
    if (await findLab(kv, tenant, slug)) return json({ ok: false, code: 'already_seeded' }, 409);
    const lab = {
      slug, name, tenant,
      email: String(body.email || '').trim().slice(0, 160),
      city: String(body.city || '').trim().slice(0, 120),
      kind: 'reference',
      created_at: new Date().toISOString(),
      token_hash: await sha256Hex(secret),
      claimed_at: null,
    };
    await kv.put(tenantKey(tenant, 'lab', slug), JSON.stringify(lab));
    return json({ ok: true, lab: { slug, name, kind: 'reference' }, tenant, token: makeToken(tenant, secret) });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String((error && error.message) || error) }, 503);
  }
}
