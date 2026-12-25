// Naming a lab member, and withdrawing their link.
//
// A lab's queue used to open with one secret for the whole lab: every person who had the link was
// the same actor, nothing recorded which person opened a case, and a person who left could only be
// cut off by reissuing the link to everyone else. This route gives one person one token.
//
// It is an owner action, not a lab one: it opens only with the owner token, which is a secret on
// the deployment and is never handed to a lab. With no token set it refuses everything, the same
// way destroying a case does.

import { tenantKey, findLab, parseToken, makeToken, addLabMember, revokeLabMember } from './case.js';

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

function timingSafeEqualHex(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function ownerOnly(env, request) {
  const configured = env && env.ATLAS_OWNER_TOKEN;
  if (!configured) return false;
  const given = request.headers.get('x-owner-token');
  if (!given) return false;
  return timingSafeEqualHex(await sha256Hex(String(given)), await sha256Hex(String(configured)));
}

function slugify(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export async function onRequestPost({ request, env }) {
  try {
    if (!(await ownerOnly(env, request))) return json({ ok: false, code: 'owner_only' }, 403);
    const body = await request.json().catch(() => ({}));
    const slug = slugify(body.lab || '');
    const name = String(body.name || '').trim().slice(0, 80);
    if (!slug || name.length < 2) return json({ ok: false, code: 'bad_member' }, 400);
    const parsed = parseToken(body.token);
    if (!parsed) return json({ ok: false, code: 'need_token' }, 401);
    const kv = kvOf(env);
    const foundLab = await findLab(kv, parsed.tenant, slug);
    if (!foundLab) return json({ ok: false, code: 'no_lab' }, 404);
    const lab = foundLab.lab;
    // Naming a member is a change to the lab, so it takes the lab's own link as well as the owner
    // token: the owner can act on a lab they hold a link for, and on no other.
    if ((await sha256Hex(parsed.secret)) !== lab.token_hash) return json({ ok: false, code: 'bad_token' }, 401);

    const id = 'm-' + fresh().slice(0, 12);
    const secret = fresh();
    const at = new Date().toISOString();
    const next = addLabMember(lab, { id, name, tokenHash: await sha256Hex(secret), at });
    if (!next.ok) return json({ ok: false, code: next.code, message: next.message }, 409);
    await kv.put(tenantKey(parsed.tenant, 'lab', slug), JSON.stringify(next.lab));
    return json({
      ok: true,
      member: { id, name, added_at: at },
      token: makeToken(parsed.tenant, secret),
      note: 'This lab now opens its queue with member tokens. The lab-wide link stops working for the queue, the scan and the state change.',
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    if (!(await ownerOnly(env, request))) return json({ ok: false, code: 'owner_only' }, 403);
    const url = new URL(request.url);
    const slug = slugify(url.searchParams.get('lab') || '');
    const id = String(url.searchParams.get('member') || '');
    const parsed = parseToken(request.headers.get('x-lab-token'));
    if (!slug || !id) return json({ ok: false, code: 'bad_member' }, 400);
    if (!parsed) return json({ ok: false, code: 'need_token' }, 401);
    const kv = kvOf(env);
    const foundLab = await findLab(kv, parsed.tenant, slug);
    if (!foundLab) return json({ ok: false, code: 'no_lab' }, 404);
    if ((await sha256Hex(parsed.secret)) !== foundLab.lab.token_hash) return json({ ok: false, code: 'bad_token' }, 401);
    const at = new Date().toISOString();
    const next = revokeLabMember(foundLab.lab, id, at);
    if (!next.ok) return json({ ok: false, code: next.code }, 404);
    await kv.put(tenantKey(parsed.tenant, 'lab', slug), JSON.stringify(next.lab));
    return json({ ok: true, member: { id, revoked_at: at } });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
