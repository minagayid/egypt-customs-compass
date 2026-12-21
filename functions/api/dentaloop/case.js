// POST /api/dentaloop/case   submit a case to a lab
// GET  /api/dentaloop/case   a lab's queue, opened with that lab's claim token
//
// A case that is prepared on the lab page has to arrive somewhere. This is where it
// arrives: the case is stored with the version that was current when the clinic
// recorded it, under the lab it was addressed to, and the lab opens its queue with the
// claim token it was given. The token is sent in a header, never in the URL, so it does
// not land in a log or a referrer.
//
// Storage is the site's existing KV binding. Nothing here sends mail and nothing here
// creates an account: a lab that was nominated by a clinic is opened by its claim link,
// which is weaker than a sign-in and is labelled that way on both sides.

import { dropCase } from './scan.js';

const PREFIX_LAB = 'dl:lab:';
const PREFIX_CASE = 'dl:case:';
const PREFIX_REF = 'dl:ref:';
const MAX_BODY = 400000;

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

export function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function reference() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'DL-' + Array.from(bytes).map((b) => a[b % a.length]).join('');
}

function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A version is recorded here, on the server, at the moment the clinic records it: the
// fields that moved, who moved them and when. The page keeps its own copy for display;
// this is the one that survives the tab closing.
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

export async function submitCase(body, env, now = new Date()) {
  const kv = kvOf(env);
  const order = body && body.order;
  if (!order || typeof order !== 'object') return { ok: false, code: 'no_case', message: 'There is no case in this request.' };

  const asked = body.lab || {};
  let slug = slugify(asked.slug || asked.name || '');
  let lab = null;
  let invite = null;

  if (!slug) return { ok: false, code: 'no_lab', message: 'A case has to be addressed to a lab.' };

  const raw = await kv.get(PREFIX_LAB + slug);
  if (raw) {
    lab = JSON.parse(raw);
  } else {
    // A lab that is not in the directory: the clinic nominated it. It gets a claim token
    // and the clinic forwards the link; nothing is sent to an address we have not verified.
    const name = String(asked.name || '').trim().slice(0, 120);
    if (!name) return { ok: false, code: 'no_lab_name', message: 'A nominated lab needs a name.' };
    const secret = token();
    lab = {
      slug,
      name,
      email: String(asked.email || '').trim().slice(0, 160),
      city: String(asked.city || '').trim().slice(0, 120),
      kind: 'nominated',
      created_at: now.toISOString(),
      token_hash: await sha256Hex(secret),
      claimed_at: null,
    };
    await kv.put(PREFIX_LAB + slug, JSON.stringify(lab));
    invite = secret;
  }

  const ref = reference();
  const versions = [versionOf(order, null, order.dentist || '', now.toISOString())];
  const record = {
    reference: ref,
    lab_slug: lab.slug,
    lab_name: lab.name,
    lab_kind: lab.kind,
    created_at: now.toISOString(),
    status: 'submitted',
    order,
    versions,
    demo: body.demo === true,
    scan: body.scan && typeof body.scan === 'object'
      ? { name: String(body.scan.name || '').slice(0, 200), bytes: Number(body.scan.bytes) || 0, sha256: String(body.scan.sha256 || '').slice(0, 64) }
      : null,
  };
  await kv.put(PREFIX_CASE + lab.slug + ':' + ref, JSON.stringify(record), { metadata: { at: record.created_at } });
  await kv.put(PREFIX_REF + ref, JSON.stringify({ lab_slug: lab.slug }), { expirationTtl: 400 * 86400 });

  const upload = token();
  record.upload_hash = await sha256Hex(upload);
  await kv.put(PREFIX_CASE + lab.slug + ':' + ref, JSON.stringify(record), { metadata: { at: record.created_at } });

  return {
    ok: true,
    reference: ref,
    upload: { token: upload, path: '/api/dentaloop/scan?ref=' + encodeURIComponent(ref) },
    lab: { slug: lab.slug, name: lab.name, kind: lab.kind, reference: lab.kind === 'reference' },
    versions: versions.length,
    recorded_at: record.created_at,
    invite: invite ? { token: invite, path: '/dentaloop/lab/queue/' } : null,
  };
}

export async function queueFor(slug, secret, env) {
  const kv = kvOf(env);
  const clean = slugify(slug || '');
  if (!clean) return { ok: false, code: 'no_lab', message: 'Name the lab whose queue you are opening.' };
  const raw = await kv.get(PREFIX_LAB + clean);
  if (!raw) return { ok: false, code: 'no_lab', message: 'No such lab.' };
  const lab = JSON.parse(raw);
  if (!secret) return { ok: false, code: 'need_token', message: 'This queue opens with the claim link the lab was sent.' };
  const hash = await sha256Hex(String(secret));
  if (hash !== lab.token_hash) return { ok: false, code: 'bad_token', message: 'That claim link does not open this queue.' };

  const list = await kv.list({ prefix: PREFIX_CASE + clean + ':' });
  const cases = [];
  for (const key of list.keys || []) {
    const got = await kv.get(key.name);
    if (!got) continue;
    const c = JSON.parse(got);
    cases.push({
      reference: c.reference,
      created_at: c.created_at,
      status: c.status,
      lab_kind: c.lab_kind,
      teeth: (c.order && c.order.case_teeth) || [],
      material: (c.order && c.order.material) || '',
      shade: (c.order && c.order.shade) || '',
      due: (c.order && c.order.due) || '',
      urgency: (c.order && c.order.urgency) || '',
      units: (c.order && Array.isArray(c.order.units)) ? c.order.units.length : 0,
      versions: (c.versions || []).length,
      last_version: (c.versions || [])[(c.versions || []).length - 1] || null,
      scan: c.scan || null,
      demo: c.demo === true,
      dentist: (c.order && c.order.dentist) || '',
      practice: (c.order && c.order.practice) || '',
    });
  }
  cases.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return { ok: true, lab: { slug: lab.slug, name: lab.name, kind: lab.kind }, cases };
}

export async function onRequestPost({ request, env }) {
  try {
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return json({ ok: false, code: 'too_big' }, 413);
    const body = await request.json();
    const out = await submitCase(body, env);
    return json(out, out.ok ? 200 : 400);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String(error && error.message || error) }, 503);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const out = await queueFor(url.searchParams.get('lab'), request.headers.get('x-lab-token'), env);
    return json(out, out.ok ? 200 : out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String(error && error.message || error) }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const url = new URL(request.url);
    const out = await dropCase(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env);
    return json(out, out.ok ? 200 : out.code === 'bad_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
