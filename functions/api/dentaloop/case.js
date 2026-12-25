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
import { checkOrder } from '../../_lib/dentaloop-order-check.mjs';
import { listKeyNames, forget } from '../_list-cache.mjs';
import { currentUser } from '../auth/_lib.mjs';

const TENANTS = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];
const SITE_TENANT = 'dentaloop';

/* A case is in exactly one state, and the state is what a lab queue filters on. Nothing is
   ever deleted by a state change: junk and archived keep the row, the chart and the scan.

     unclaimed  filed before anyone signed in. It exists, but no lab queue shows it until an
                account claims it, which is what stops a case sitting in a queue as nobody's.
     open       claimed by a clinic and waiting for the lab.
     demo       a test case. Ours are all demo; a lab can hide them in one click.
     junk       filed by mistake. Kept, never deleted.
     archived   finished. Kept. */
export const STATES = ['unclaimed', 'open', 'demo', 'junk', 'archived'];
export const LAB_SETTABLE = ['demo', 'junk', 'archived', 'open'];

/* Old rows have no `state`. They get one from what they already carry, so a record written
   before this change reads correctly instead of being invisible or mislabelled. */
export function stateOf(record) {
  if (record && STATES.includes(record.state)) return record.state;
  if (record && record.demo === true) return 'demo';
  return record && record.by_user ? 'open' : 'unclaimed';
}
const MAX_BODY = 400000;

/* How long a case lives. The reference pointer used to carry 400 days and the case record and its
   scan carried nothing, so the pointer expired and the case and the scan stayed for ever. One
   number now applies to all three, and it is the number the site tells people (400 days). */
export const CASE_TTL_SECONDS = 400 * 86400;

/* The hash of the order as it stands. A revision record stores this, so a later reader can tell
   whether the case in the store is still the case that revision describes. */
export async function orderHash(order) {
  const canonical = JSON.stringify(order || {}, Object.keys(order || {}).sort());
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* A revision is an immutable row, never an overwrite: `dl:<tenant>:rev:<lab>:<ref>:<n>`. The case
   record carries the head revision number and hash, so a write that names an older base is
   refused rather than silently replacing what a lab already received. */
export function revKey(tenant, slug, ref, n) {
  return tenantKey(tenant, 'rev', slug + ':' + ref + ':' + n);
}

/* Naming a member of a lab. A member is a person with their own token, so a queue can say who
   opened a case and a link can be withdrawn from one person without reissuing it to the lab. */
export function addLabMember(lab, { id, name, tokenHash, at }) {
  const members = Array.isArray(lab.members) ? lab.members.slice() : [];
  if (members.length >= 25) return { ok: false, code: 'too_many_members', message: 'A lab can name up to 25 members.' };
  if (members.some((m) => m && m.id === id)) return { ok: false, code: 'member_exists' };
  members.push({ id, name: String(name || '').slice(0, 80), token_hash: tokenHash, added_at: at, revoked_at: null });
  return { ok: true, lab: { ...lab, members } };
}

/* Withdrawing one member's token. The person's row stays, with the date, so the record says who
   could open the queue and until when. */
export function revokeLabMember(lab, id, at) {
  const members = Array.isArray(lab.members) ? lab.members : [];
  const found = members.find((m) => m && m.id === id && !m.revoked_at);
  if (!found) return { ok: false, code: 'no_member' };
  return { ok: true, lab: { ...lab, members: members.map((m) => (m && m.id === id ? { ...m, revoked_at: at } : m)) } };
}

/* Which lab member, if any, a lab token belongs to.
 *
 * A queue token used to be one secret for the whole lab: everyone who had the link was the same
 * actor, and no record could say which person opened a case. A lab that has members named takes
 * only a member's own token, and the lab-wide token stops opening it. A lab with no members named
 * keeps its single token, which is how the reference lab and every existing link still work. */
export async function labFor(parsed, lab) {
  if (!parsed || !lab) return { ok: false, code: 'bad_token' };
  const digest = await sha256Hex(parsed.secret);
  for (const member of lab.members || []) {
    if (member && !member.revoked_at && member.token_hash === digest) {
      return { ok: true, member: { id: member.id, name: member.name }, lab };
    }
  }
  if ((lab.members || []).length) return { ok: false, code: 'member_token_required', message: 'This lab opens its queue with a named member token, not the lab link.' };
  if (digest === lab.token_hash) return { ok: true, member: null, lab };
  return { ok: false, code: 'bad_token', message: 'That claim link does not open this queue.' };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

export function tenantKey(tenant, kind, rest) {
  return 'dl:' + tenant + ':' + kind + ':' + rest;
}

/* Every write to a case row goes through here, so the two listings that read case rows are
   forgotten in one place rather than at each of the four call sites: a case filed or moved now
   shows up at once in this isolate, and every other isolate inside the listing window (see
   functions/api/_list-cache.mjs). */
async function putCaseRow(kv, tenant, slug, record) {
  await kv.put(tenantKey(tenant, 'case', slug + ':' + record.reference), JSON.stringify(record), { metadata: { at: record.created_at }, expirationTtl: CASE_TTL_SECONDS });
  forget(kv, tenantKey(tenant, 'case', slug + ':'));
  forget(kv, tenantKey(tenant, 'case', ''));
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
  let who = null;
  try { who = await currentUser(env, request, tenant); } catch (e) { who = null; }
  const user = who ? who.user : null;
  const membership = who ? who.membership : null;
  if (tenant !== SITE_TENANT) return user ? { ok: true, tenant, user, membership } : { ok: false, code: 'sign_in_required', tenant };

  /* The site's own tenant used to take anonymous submissions, on the reasoning that the lab page
     is public. It does not any more. A case is a real order addressed to a lab, and an anonymous
     person could file one with no verified account behind it: nobody to hold it, nobody to be
     answerable for what it says, and an ownerless row that the next account to type its reference
     could take. A submission that is not explicitly a demonstration now needs a session that is a
     member of this tenant. The demonstration path stays open because it stores no case.

     What it also does not do is let a session from another tenant write here as if it were
     anonymous: someone signed in elsewhere is told so, rather than having their case filed as
     nobody's. */
  const demonstration = Boolean(body && body.demo === true);
  if (!user) {
    for (const other of TENANTS) {
      if (other === tenant) continue;
      let elsewhere = null;
      try { elsewhere = await currentUser(env, request, other); } catch (e) { elsewhere = null; }
      if (elsewhere) return { ok: false, code: 'wrong_tenant', tenant: other, message: 'This session belongs to ' + other + '. Sign in to ' + tenant + ' to record a case here, or sign out.' };
    }
    if (!demonstration) return { ok: false, code: 'sign_in_required', tenant, message: 'A case is sent from a clinic account. Sign in, or make one, and send it from this page.' };
  }
  return { ok: true, tenant, user, membership, demonstration };
}

/* Claiming and state, both of which change a case without ever deleting one. */

/* A case filed before signing in has no author. The first clinic that signs in and claims it
   becomes its author and it becomes open. Only those two facts are written, so a claim can
   never destroy a case, and a case already claimed by someone else is refused rather than
   taken. */
export async function claimCase(ref, tenant, user, env, now = new Date(), claimToken = null) {
  const kv = kvOf(env);
  const found = await loadCase(kv, tenant, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const { record, slug } = found;
  if (record.by_user === user.id) return { ok: true, reference: record.reference, state: stateOf(record), already: true };
  if (record.by_user) return { ok: false, code: 'already_claimed' };
  if (stateOf(record) !== 'unclaimed') return { ok: false, code: 'not_claimable' };
  /* A reference is not a capability. It is printed on the case, shared with a lab, and short
     enough to read out loud; anyone who has it could otherwise become the author of somebody
     else's case by signing in. A claim now needs the secret minted when the case was filed, and
     the secret is spent by the claim.
     A case filed before this rule carries no secret. It is not claimable, by anyone, and the owner
     can delete it. There is no real case in that position. */
  if (!record.claim_hash) {
    return { ok: false, code: 'no_claim_secret', message: 'This case carries no claim secret, so no account can take it. The owner can delete it.' };
  }
  const parsed = claimToken ? parseToken(claimToken) : null;
  if (!parsed || parsed.tenant !== tenant || (await sha256Hex(parsed.secret)) !== record.claim_hash) {
    return { ok: false, code: 'bad_claim_secret', message: 'That claim secret does not belong to this case.' };
  }
  record.by_user = user.id;
  record.claimed_at = now.toISOString();
  record.state = 'open';
  record.claim_hash = null;
  record.claimed_with_secret_at = record.claimed_at;
  await putCaseRow(kv, tenant, slug, record);
  return { ok: true, reference: record.reference, state: 'open' };
}

/* Moving a case between states. The author may do it, and so may the lab that holds the claim
   token. Nothing is deleted: a state is a label on a row that stays, with its chart and scan. */
export async function setState(ref, wanted, { user = null, labToken = null } = {}, env) {
  const kv = kvOf(env);
  const state = String(wanted || '').toLowerCase();
  if (!LAB_SETTABLE.includes(state)) return { ok: false, code: 'bad_state' };
  const parsed = labToken ? parseToken(labToken) : null;
  const tenant = parsed ? parsed.tenant : SITE_TENANT;
  const found = await loadCase(kv, tenant, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const { record, slug } = found;
  let allowed = Boolean(user && record.by_user && record.by_user === user.id);
  let actor = allowed ? { account: user.id } : null;
  if (!allowed && parsed) {
    const foundLab = await findLab(kv, parsed.tenant, record.lab_slug);
    if (foundLab) {
      const who = await labFor(parsed, foundLab.lab);
      if (who.ok) { allowed = true; actor = { lab: who.member ? who.member.id : 'lab_link' }; }
    }
  }
  if (!allowed) return { ok: false, code: 'not_allowed' };
  if (!record.by_user) return { ok: false, code: 'unclaimed' };
  record.state = state;
  record.state_at = new Date().toISOString();
  // Who moved it, not only when: a named member token is recorded as that member, the lab-wide
  // link as the link, the author as the account.
  record.state_by = actor;
  await putCaseRow(kv, tenant, slug, record);
  return { ok: true, reference: record.reference, state };
}

export async function submitCase(body, env, now = new Date(), tenant = SITE_TENANT, user = null) {
  const kv = kvOf(env);
  const order = body && body.order;
  if (!order || typeof order !== 'object') return { ok: false, code: 'no_case', message: 'There is no case in this request.' };

  /* Fail closed, here, before a lab is created or a row is written. The form refuses a bad
     order, but the form is not the only way in: a POST that never touched the page stored
     whatever it was handed, so an order the form would have blocked reached a lab's queue
     as a record to make a device from. The rule set is the form's own, code for code
     (functions/_lib/dentaloop-order-check.mjs), and the two are compared by a test. */
  const check = checkOrder(order, now.toISOString().slice(0, 10));
  if (!check.ok) {
    return {
      ok: false,
      code: 'invalid_order',
      message: 'The order was not stored. ' + check.errors.length +
        (check.errors.length === 1 ? ' thing has' : ' things have') + ' to be fixed first.',
      errors: check.errors,
    };
  }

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
    // A signed-in clinic's case is open. A case filed before signing in is unclaimed until
    // an account claims it. A demo case says so from the first write.
    state: body.demo === true ? 'demo' : (user ? 'open' : 'unclaimed'),
    claimed_at: user ? now.toISOString() : null,
    order, versions,
    demo: body.demo === true,
    scan: body.scan && typeof body.scan === 'object'
      ? { name: 'scan.stl', bytes: Number(body.scan.bytes) || 0, sha256: '', stored: false }
      : null,
  };
  const upload = secret();
  record.upload_hash = await sha256Hex(upload);
  record.revision = 1;
  record.head_hash = await orderHash(order);
  record.scan_sha256 = '';
  /* A case filed with no account is the only kind that can be claimed, and it carries the one
     secret that makes the claim possible. Nothing today files that way: a submission that is not a
     demonstration needs a session, and a demonstration stores no case. The path stays because it is
     the only safe way back to anonymous filing, and it is tested. */
  const claimSecret = user ? null : secret();
  if (claimSecret) record.claim_hash = await sha256Hex(claimSecret);
  await putCaseRow(kv, tenant, lab.slug, record);
  await kv.put(revKey(tenant, lab.slug, ref, 1), JSON.stringify({
    n: 1, at: record.created_at, by: record.by_user, case_hash: record.head_hash, scan_sha256: null,
  }), { expirationTtl: CASE_TTL_SECONDS });
  await kv.put(tenantKey(tenant, 'ref', ref), JSON.stringify({ lab_slug: lab.slug }), { expirationTtl: CASE_TTL_SECONDS });

  return {
    ok: true, reference: ref, tenant,
    lab: { slug: lab.slug, name: lab.name, kind: lab.kind, reference: lab.kind === 'reference' },
    versions: versions.length, recorded_at: record.created_at,
    upload: { token: makeToken(tenant, upload), path: '/api/dentaloop/scan?ref=' + encodeURIComponent(ref) },
    // Handed to the person who filed it, once, and never returned by any read.
    claim: claimSecret ? { token: makeToken(tenant, claimSecret), path: '/api/dentaloop/case?claim=' + encodeURIComponent(ref) } : null,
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
  const who = await labFor(parsed, lab);
  if (!who.ok) return { ok: false, code: who.code, message: who.message || 'That claim link does not open this queue.' };

  /* What this queue shows. `state` names one state; `all` means every state except
     unclaimed, which belongs to nobody; `demo=1` is the older way of asking for demos and
     still works. With neither, a queue shows open work, and a demonstration case is not a
     lab job: it stays in the store, with its scan and its reference, and it never appears in
     the queue a clinic or a lab opens. */
  const show = String((opts && opts.state) || (opts && opts.includeDemo ? 'all' : '')).toLowerCase();
  const allowed = show === 'all'
    ? STATES.filter((x) => x !== 'unclaimed')
    : (LAB_SETTABLE.includes(show) ? [show] : ['open']);
  /* Key names from the listing cache: a lab that leaves the queue open was spending a list
     operation on every poll, and a poll is every few seconds. */
  const names = await listKeyNames(kv, tenantKey(parsed.tenant, 'case', clean + ':'));
  const cases = [];
  for (const name of names) {
    const got = await kv.get(name);
    if (!got) continue;
    const c = JSON.parse(got);
    if (!allowed.includes(stateOf(c))) continue;
    cases.push({
      reference: c.reference, created_at: c.created_at, status: c.status, lab_kind: c.lab_kind,
      state: stateOf(c), author: c.by_user || null, claimed_at: c.claimed_at || null,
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
  return {
    ok: true, lab: { slug: lab.slug, name: lab.name, kind: lab.kind }, state: show,
    opened_by: who.member ? { member: who.member.name } : { lab_link: true },
    cases,
  };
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
  /* The same cache as the queue: this listing runs on every visit to a clinic's own case list. */
  const names = await listKeyNames(kv, tenantKey(tenant, 'case', ''));
  const out = [];
  for (const name of names) {
    const got = await kv.get(name);
    if (!got) continue;
    const c = JSON.parse(got);
    if (c.by_user !== userId) continue;
    out.push({
      reference: c.reference, tenant: c.tenant, created_at: c.created_at, lab: c.lab_name,
      state: stateOf(c), demo: c.demo === true, scan: c.scan || null,
    });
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
    /* Filing a case is the one write in this product that puts a row in front of another person: a
       lab reads it and works on it. So it is the one write an account must have proved its address
       for. Everything else an account does - its own page, its role, its usage events, its Google
       link, deleting itself - stays open to an unconfirmed address, because those touch nobody else.
       verified_at is an assertion, not a proof: it is set by the owner for an address the account
       holder says they own (see scripts/account-verify.mjs), and a real proof needs a link sent to
       the address, which this site cannot send yet. */
    if (who.user && !who.user.verified_at) {
      return json({
        ok: false, code: 'address_unconfirmed',
        message: 'This account\'s address is not confirmed yet, so it cannot file a case into a lab queue. Confirming it means opening a link sent to that address, and this site cannot send mail yet: ask the site owner to confirm it for you.',
      }, 403);
    }
    /* A lab account receives cases; it does not file them. Saying so beats filing a case
       under an account that will never look at it. */
    if (who.user && who.membership && who.membership.role === 'lab') {
      return json({ ok: false, code: 'lab_account_cannot_file', message: 'This is a lab account. A lab receives cases; filing one needs a clinic account.' }, 403);
    }
    const claimRef = url.searchParams.get('claim');
    if (claimRef) {
      if (!who.user) return json({ ok: false, code: 'sign_in_required' }, 401);
      const claimed = await claimCase(claimRef, who.tenant, who.user, env, new Date(),
        request.headers.get('x-claim-secret') || (body && body.claim_secret) || null);
      return json(claimed, claimed.ok ? 200 : (claimed.code === 'already_claimed' ? 409 : claimed.code === 'bad_claim_secret' || claimed.code === 'no_claim_secret' ? 403 : 404));
    }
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
    const out = await queueFor(url.searchParams.get('lab'), request.headers.get('x-lab-token'), env, {
      includeDemo: url.searchParams.get('demo') === '1',
      state: url.searchParams.get('state'),
    });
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
  const who = await labFor(parsed, lab.lab);
  if (!who.ok) return { ok: false, code: who.code, message: who.message || 'That claim link does not open this queue.' };
  const record = found.record;
  const wanted = demo !== false;
  if (record.demo !== wanted) {
    record.demo = wanted;
    // The state follows the mark, so the two can never disagree.
    record.state = wanted ? 'demo' : (record.by_user ? 'open' : 'unclaimed');
    record.demo_marked_at = new Date().toISOString();
    record.demo_marked_by = who.member ? { member: who.member.id } : { lab_link: true };
    await putCaseRow(kv, parsed.tenant, found.slug, record);
  }
  return { ok: true, reference: record.reference, demo: record.demo === true, state: stateOf(record) };
}

export async function onRequestPatch({ request, env }) {
  try {
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    /* Two jobs, one route. Naming a state moves the case between states; naming nothing
       keeps the older behaviour and sets or clears the demonstration mark. */
    if (body && body.state) {
      let who = null;
      try { who = await currentUser(env, request, SITE_TENANT); } catch (e) { who = null; }
      const out = await setState(url.searchParams.get('ref'), body.state, {
        user: who ? who.user : null, labToken: request.headers.get('x-lab-token'),
      }, env);
      return json(out, out.ok ? 200 : (out.code === 'not_allowed' ? 403 : out.code === 'bad_state' ? 400 : 404));
    }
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
    const out = await dropCase(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env,
      request.headers.get('x-owner-token'));
    if (out.code === 'owner_only') return json(out, 403);
    return json(out, out.ok ? 200 : out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
