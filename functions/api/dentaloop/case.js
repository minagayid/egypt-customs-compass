// DentaLoop cases: submit, read a lab's queue, list a clinic's own cases.
//
// Everything here belongs to one tenant. A case, its scan, the lab it was addressed to and
// the claim link that opens that lab's queue all live under `dl:<tenant>:…`, and a token
// carries its tenant in its own value (`<tenant>.<secret>`), so a token from one tenant
// cannot address a row in another: the lookup is built from the token, not from anything the
// caller says.
//
// A submission is anonymous only on the site's own tenant (the public lab page). Any other
// tenant requires a session that is a member of it, which is checked against the accounts
// store, so a signed-in clinic cannot write into a tenant it does not belong to.

import { dropCase } from './scan.js';
import { currentUser } from '../auth/_lib.mjs';

const TENANTS = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];
const SITE_TENANT = 'dentaloop';
const MAX_BODY = 400000;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

export function tenantKey(tenant, kind, rest) {
  return 'dl:' + tenant + ':' + kind + ':' + rest;
}

export function parseToken(value) {
  const raw = String(value || '');
  const dot = raw.indexOf('.');
  if (dot < 1) return null;
  const tenant = raw.slice(0, dot);
  const secret = raw.slice(dot + 1);
  if (!TENANTS.includes(tenant) || secret.length < 20) return null;
  return { tenant, secret };
}

export function makeToken(tenant, secret) {
  return tenant + '.' + secret;
}

function kvOf(env) {
  const kv = env && (env.ATLAS_ACCOUNTS_KV || env.KV);
  if (!kv || typeof kv.get !== 'function') throw new Error('no store');
  return kv;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* One lab, one token, one key. A store change adopts the record rather than writing a new
   one: the token hash travels with it, so a link that worked before the change still works
   after it. Nothing here mints a token. */
export async function findLab(kv, tenant, slug) {
  const current = tenantKey(tenant, 'lab', slug);
  const raw = await kv.get(current);
  if (raw) return { lab: JSON.parse(raw), key: current, migrated: false };
  const legacyKey = 'dl:lab:' + slug;
  const legacy = await kv.get(legacyKey);
  if (!legacy) return null;
  const lab = JSON.parse(legacy);
  lab.tenant = tenant;
  await kv.put(current, JSON.stringify(lab));
  await kv.delete(legacyKey);
  return { lab, key: current, migrated: true };
}

export function slugify(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

function reference() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'DL-' + Array.from(bytes).map((b) => a[b % a.length]).join('');
}

function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function versionOf(order, previous, actor, at) {
  const TRACKED = ['dentist', 'practice', 'contact', 'lab', 'sent', 'due', 'appointment', 'urgency',
    'indication', 'stage', 'material', 'shade_system', 'shade', 'delivery', 'delivery_address',
    'notes', 'substitution', 'attested'];
  const before = (previous && previous.order) || {};
  const moved = TRACKED.filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(order[k] ?? null));
  const teeth = Array.isArray(order.case_teeth) ? order.case_teeth.slice().sort() : [];
  return {
    n: ((previous && previous.versions && previous.versions.length) || 0) + 1,
    at: at || new Date().toISOString(),
    by: String(actor || '').slice(0, 120),
    moved,
    teeth,
    units: Array.isArray(order.units) ? order.units.length : 0,
  };
}

// Which tenant a write is for, and who is writing. Anonymous is allowed only on the site's
// own tenant; every other tenant needs a session that is a member of it.
export async function resolveWriter(request, env, url, body) {
  const asked = String((url && url.searchParams.get('tenant')) || (body && body.tenant) || SITE_TENANT);
  const tenant = TENANTS.includes(asked) ? asked : null;
  if (!tenant) return { ok: false, code: 'unknown_tenant' };
  let user = null;
  try { user = await currentUser(env, request, tenant); } catch (e) { user = null; }
  if (tenant !== SITE_TENANT) return user ? { ok: true, tenant, user } : { ok: false, code: 'sign_in_required', tenant };

  /* The site's own tenant takes anonymous submissions, because the lab page is public and a
     clinic can prepare a case before it has an account. What it does not do is let a session
     from another tenant write here as if it were anonymous: someone signed in elsewhere gets
     told so, rather than having their case filed as nobody's. */
  if (!user) {
    for (const other of TENANTS) {
      if (other === tenant) continue;
      let elsewhere = null;
      try { elsewhere = await currentUser(env, request, other); } catch (e) { elsewhere = null; }
      if (elsewhere) return { ok: false, code: 'wrong_tenant', tenant: other, message: 'This session belongs to ' + other + '. Sign in to ' + tenant + ' to record a case here, or sign out.' };
    }
  }
  return { ok: true, tenant, user };
}

export async function submitCase(body, env, now = new Date(), tenant = SITE_TENANT, user = null) {
  const kv = kvOf(env);
  const order = body && body.order;
  if (!order || typeof order !== 'object') return { ok: false, code: 'no_case', message: 'There is no case in this request.' };

  const asked = body.lab || {};
  const slug = slugify(asked.slug || asked.name || '');
  if (!slug) return { ok: false, code: 'no_lab', message: 'A case has to be addressed to a lab.' };

  let lab = null;
  let invite = null;
  const existing = await findLab(kv, tenant, slug);
  if (existing) {
    lab = existing.lab;
  } else {
    const name = String(asked.name || '').trim().slice(0, 120);
    if (!name) return { ok: false, code: 'no_lab_name', message: 'A nominated lab needs a name.' };
    const fresh = secret();
    lab = {
      slug, name, tenant,
      email: String(asked.email || '').trim().slice(0, 160),
      city: String(asked.city || '').trim().slice(0, 120),
      kind: 'nominated',
      created_at: now.toISOString(),
      token_hash: await sha256Hex(fresh),
      claimed_at: null,
    };
    await kv.put(tenantKey(tenant, 'lab', slug), JSON.stringify(lab));
    invite = makeToken(tenant, fresh);
  }

  const ref = reference();
  const versions = [versionOf(order, null, order.dentist || '', now.toISOString())];
  const record = {
    reference: ref, tenant,
    lab_slug: lab.slug, lab_name: lab.name, lab_kind: lab.kind,
    created_at: now.toISOString(), status: 'submitted',
    by_user: user ? user.id : null,
    order, versions,
    demo: body.demo === true,
    scan: body.scan && typeof body.scan === 'object'
      ? { name: 'scan.stl', bytes: Number(body.scan.bytes) || 0, sha256: '', stored: false }
      : null,
  };
  const upload = secret();
  record.upload_hash = await sha256Hex(upload);
  await kv.put(tenantKey(tenant, 'case', lab.slug + ':' + ref), JSON.stringify(record), { metadata: { at: record.created_at } });
  await kv.put(tenantKey(tenant, 'ref', ref), JSON.stringify({ lab_slug: lab.slug }), { expirationTtl: 400 * 86400 });

  return {
    ok: true, reference: ref, tenant,
    lab: { slug: lab.slug, name: lab.name, kind: lab.kind, reference: lab.kind === 'reference' },
    versions: versions.length, recorded_at: record.created_at,
    upload: { token: makeToken(tenant, upload), path: '/api/dentaloop/scan?ref=' + encodeURIComponent(ref) },
    invite: invite ? { token: invite, path: '/dentaloop/lab/queue/' } : null,
  };
}

export async function loadCase(kv, tenant, ref) {
  const pointer = await kv.get(tenantKey(tenant, 'ref', String(ref || '').trim()));
  if (!pointer) return null;
  const { lab_slug: slug } = JSON.parse(pointer);
  const raw = await kv.get(tenantKey(tenant, 'case', slug + ':' + ref));
  if (!raw) return null;
  return { record: JSON.parse(raw), slug };
}

export async function queueFor(slug, token, env, opts = {}) {
  const kv = kvOf(env);
  const parsed = parseToken(token);
  if (!parsed) return { ok: false, code: 'need_token', message: 'This queue opens with the claim link the lab was sent.' };
  const clean = slugify(slug || '');
  if (!clean) return { ok: false, code: 'no_lab', message: 'Name the lab whose queue you are opening.' };
  const found = await findLab(kv, parsed.tenant, clean);
  if (!found) return { ok: false, code: 'no_lab', message: 'No such lab.' };
  const lab = found.lab;
  if (await sha256Hex(parsed.secret) !== lab.token_hash) return { ok: false, code: 'bad_token', message: 'That claim link does not open this queue.' };

  const list = await kv.list({ prefix: tenantKey(parsed.tenant, 'case', clean + ':') });
  const cases = [];
  for (const key of list.keys || []) {
    const got = await kv.get(key.name);
    if (!got) continue;
    const c = JSON.parse(got);
    /* A demonstration case is not a lab job. It stays in the store, with its scan and its
       reference, and it is reachable with ?demo=1, but it never appears in the queue a
       clinic or a lab opens. */
    if (c.demo === true && !opts.includeDemo) continue;
    cases.push({
      reference: c.reference, created_at: c.created_at, status: c.status, lab_kind: c.lab_kind,
      teeth: (c.order && c.order.case_teeth) || [],
      material: (c.order && c.order.material) || '',
      shade: (c.order && c.order.shade) || '',
      due: (c.order && c.order.due) || '',
      urgency: (c.order && c.order.urgency) || '',
      units: (c.order && Array.isArray(c.order.units)) ? c.order.units.length : 0,
      versions: (c.versions || []).length,
      last_version: (c.versions || [])[(c.versions || []).length - 1] || null,
      scan: c.scan || null, demo: c.demo === true,
      dentist: (c.order && c.order.dentist) || '',
      practice: (c.order && c.order.practice) || '',
    });
  }
  cases.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return { ok: true, lab: { slug: lab.slug, name: lab.name, kind: lab.kind }, cases };
}

// A clinic's own cases, for the tenant its session belongs to. This is the read that makes
// the tenant boundary checkable from outside: there is no parameter that reaches another
// tenant's rows, because the tenant comes from the session.
export async function mineFor(tenant, user, env) {
  // Ownerless cases are never clinic-owned. Keep them out of the personal list
  // without migrating, deleting, or assigning records here.
  const userId = user?.id;
  if (typeof userId !== 'string' || !userId.trim()) return { ok: true, tenant, cases: [] };
  const kv = kvOf(env);
  const list = await kv.list({ prefix: 'dl:' + tenant + ':case:' });
  const out = [];
  for (const key of list.keys || []) {
    const got = await kv.get(key.name);
    if (!got) continue;
    const c = JSON.parse(got);
    if (c.by_user !== userId) continue;
    out.push({ reference: c.reference, tenant: c.tenant, created_at: c.created_at, lab: c.lab_name, demo: c.demo === true, scan: c.scan || null });
  }
  return { ok: true, tenant, cases: out };
}

export async function onRequestPost({ request, env }) {
  try {
    const url = new URL(request.url);
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return json({ ok: false, code: 'too_big' }, 413);
    const body = await request.json();
    const who = await resolveWriter(request, env, url, body);
    if (!who.ok) return json({ ok: false, code: who.code, tenant: who.tenant }, who.code === 'sign_in_required' ? 401 : 400);
    const out = await submitCase(body, env, new Date(), who.tenant, who.user);
    return json(out, out.ok ? 200 : 400);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String((error && error.message) || error) }, 503);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get('mine')) {
      const who = await resolveWriter(request, env, url, null);
      if (!who.ok || !who.user) return json({ ok: false, code: 'sign_in_required' }, 401);
      return json(await mineFor(who.tenant, who.user, env));
    }
    const out = await queueFor(url.searchParams.get('lab'), request.headers.get('x-lab-token'), env, { includeDemo: url.searchParams.get('demo') === '1' });
    return json(out, out.ok ? 200 : out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String((error && error.message) || error) }, 503);
  }
}

/* Mark a case as a demonstration, or clear the mark. The claim link that opens the queue is
   the only key that can do this, and it can only reach cases of its own lab. The record, its
   versions, its scan and its reference all stay; only the flag changes. */
export async function markCase(ref, token, env, demo) {
  const kv = kvOf(env);
  const parsed = parseToken(token);
  if (!parsed) return { ok: false, code: 'need_token', message: 'This queue opens with the claim link the lab was sent.' };
  const clean = String(ref || '').trim();
  if (!clean) return { ok: false, code: 'no_case' };
  const found = await loadCase(kv, parsed.tenant, clean);
  if (!found) return { ok: false, code: 'no_case' };
  const lab = await findLab(kv, parsed.tenant, found.slug);
  if (!lab) return { ok: false, code: 'no_lab' };
  if (await sha256Hex(parsed.secret) !== lab.lab.token_hash) return { ok: false, code: 'bad_token', message: 'That claim link does not open this queue.' };
  const record = found.record;
  const wanted = demo !== false;
  if (record.demo !== wanted) {
    record.demo = wanted;
    record.demo_marked_at = new Date().toISOString();
    await kv.put(tenantKey(parsed.tenant, 'case', found.slug + ':' + record.reference), JSON.stringify(record), { metadata: { at: record.created_at } });
  }
  return { ok: true, reference: record.reference, demo: record.demo === true };
}

export async function onRequestPatch({ request, env }) {
  try {
    const url = new URL(request.url);
    const demo = url.searchParams.get('demo') !== '0';
    const out = await markCase(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env, demo);
    return json(out, out.ok ? 200 : out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const url = new URL(request.url);
    const out = await dropCase(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env);
    return json(out, out.ok ? 200 : out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
