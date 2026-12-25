// Atlas accounts: one account, one membership per site, one session per site.
//
// The shape is a tenant, not a role. A person has one account (email, name, organisation,
// password) and a membership in each site they have chosen to join. Signing in to Customs
// gives a Customs session and nothing else: the cookie is per tenant, the session record is
// per tenant, and every read of a site's data goes through that site's tenant id.
//
// What this store holds, and what it must never hold: account and usage data. An email, a
// name, an organisation, when someone signed in, and which of a fixed set of actions they
// took. It never holds a patient record, a scan, a symptom, a test result, or free text of
// any kind, because there is no field for one and `kind` is checked against a fixed list.
import {
  b64url, fromB64url, json, fail, randomToken, randomId, sha256Hex, sign, verify,
  hashPassword, newSalt, timingSafeEqualHex, readJson, sameOrigin, clientKey, StoreMissing,
  guard as baseGuard,
} from '../homz/_lib.mjs';
import { RESET_TTL_MS, newToken as resetToken } from '../../../lib/clinic-reset.mjs';

export { json, fail, randomId, sha256Hex, readJson, sameOrigin, clientKey, hashPassword, newSalt, timingSafeEqualHex };

/* The owner's token, compared the way every owner-only route compares it. One body: this was copied
 * into two routes and the two copies had already drifted apart by a String() cast, which is the
 * third case the function-body gate exists to catch. A deployment with no token set refuses
 * everything rather than opening. */
export async function ownerOnly(env, request) {
  const configured = env && env.ATLAS_OWNER_TOKEN;
  if (!configured) return false;
  const given = request.headers.get('x-owner-token');
  if (!given) return false;
  return timingSafeEqualHex(await sha256Hex(String(given)), await sha256Hex(String(configured)));
}

/* The six sites, each its own tenant. The id is what appears in a key, in a cookie name and
 * in an event, so it is short and stable and never renamed. */
export const TENANTS = {
  innovator: { id: 'innovator', name: 'Innovator', path: '/innovator/' },
  genopedia: { id: 'genopedia', name: 'GenoPedia', path: '/genopedia/' },
  customs: { id: 'customs', name: 'Customs Compass', path: '/customs/' },
  procad: { id: 'procad', name: 'ProCAD', path: '/procad/' },
  homzdoctor: { id: 'homzdoctor', name: 'HomzDoctor', path: '/homzdoctor/' },
  dentaloop: { id: 'dentaloop', name: 'DentaLoop', path: '/dentaloop/' },
};

export function tenantOf(id) {
  return Object.prototype.hasOwnProperty.call(TENANTS, String(id || '')) ? TENANTS[String(id)] : null;
}

/* An enabled tenant is explicit. A shared flag must never open another site's signup. */
export function signupOpen(env, tenantId) {
  return Boolean(tenantOf(tenantId) && String(env?.ATLAS_SIGNUP_TENANTS ?? '')
    .split(',').map(value => value.trim()).includes(tenantId));
}

/* Roles are per site. Only DentaLoop has two, because it has two sides: a clinic files a case
 * and a lab receives it. Everywhere else a member is a member. A role is chosen once, at
 * signup, and is not changed afterwards: an account that could switch sides would be able to
 * read the other side's cases by editing one field. */
export const ROLES = { dentaloop: ['clinic', 'lab'], homzdoctor: ['patient', 'doctor', 'reviewer'] };

/* A patient and a doctor may choose their side at signup; a reviewer may not. The role decides
 * who can make a clinical output count, so it is appointed by the owner after the account exists
 * and the licence is checked - never picked on a form. */
export const SIGNUP_ROLES = { dentaloop: ['clinic', 'lab'], homzdoctor: ['patient', 'doctor'] };

export function rolesFor(tenantId) { return ROLES[tenantId] || ['member']; }
export function isReviewer(membership) { return Boolean(membership && membership.role === 'reviewer'); }
export function roleFor(tenantId, asked) {
  const list = SIGNUP_ROLES[tenantId] || ['member'];
  const value = String(asked || '').trim().toLowerCase();
  if (list.length === 1) {
    // Nothing to choose. A request for a role this site does not offer at signup is refused
    // rather than quietly turned into the only one, so nobody signs up believing they are a
    // reviewer when they are not.
    if (value && !list.includes(value)) return null;
    return list[0];
  }
  return list.includes(value) ? value : null;
}

export const SESSION_DAYS = 30;
/* An account session lasts thirty days at most and twelve hours without a request. The thirty days
 * were always there; the idle window is what was missing, and it is the same defect the audit named
 * on the clinician cookie: a signed cookie with an expiry is not a policy about a session somebody
 * walked away from. Twelve hours rather than the clinician's thirty minutes because this is the
 * cookie a person uses across the day, on their own account. */
export const ACCOUNT_IDLE_HOURS = 12;
// Twelve, and it is the number the credential screens show: a label promising twelve over a
// server accepting ten is a page contradicting itself. It governs what can be created or
// changed, not what signs in, so an account with a shorter password still works - sign-in
// checks the hash.
export const MIN_PASSWORD = 12;
export const ITERATIONS = 100000;

/* Usage kinds, fixed per tenant. A kind is a word from this list or the request is refused,
 * which is how "no free text" is enforced rather than promised. */
export const KINDS = {
  innovator: ['signin', 'search', 'draft', 'concept', 'export'],
  genopedia: ['signin', 'lookup', 'structure', 'export'],
  customs: ['signin', 'estimate', 'worksheet', 'export'],
  procad: ['signin', 'upload', 'view', 'export'],
  homzdoctor: ['signin', 'intake', 'screening'],
  dentaloop: ['signin', 'case', 'order'],
};

/* --------------------------------------------------------------- storage */

export function getKV(env) {
  const kv = env && env.ATLAS_ACCOUNTS_KV;
  if (!kv || typeof kv.get !== 'function') throw new StoreMissing('storage-not-configured');
  return kv;
}

export function guard(error) {
  if (error instanceof StoreMissing) {
    return fail(503, 'storage_unavailable',
      'Accounts are not available right now. Nothing has been deleted: ask the site owner to restore the binding.');
  }
  return baseGuard(error);
}

export const userKey = (id) => 'user:' + id;
/* A Google identity is not a name and not an address: it is the provider's own stable id for
 * the person. The key names the provider and the project, so the same Google account on
 * another Firebase project is a different identity rather than a silent match. */
export const providerKey = (provider, projectId, subject) => `idp:${provider}:${projectId}:${subject}`;
export const emailKey = (hash) => 'email:' + hash;
export const memberKey = (tenant, userId) => `member:${tenant}:${userId}`;
export const sessionKey = (tenant, sid) => `session:${tenant}:${sid}`;
export const eventKey = (tenant, at, id) => `event:${tenant}:${at}:${id}`;
export const cookieName = (tenant) => 'atlas_' + tenant;

/* ----------------------------------------------------------------- users */

export async function findUserByEmail(env, email) {
  const hash = await sha256Hex(String(email || '').trim().toLowerCase());
  const id = await getKV(env).get(emailKey(hash));
  if (!id) return null;
  const raw = await getKV(env).get(userKey(id));
  return raw ? JSON.parse(raw) : null;
}

/* Whether the store holds any account at all. A sign-in page that answers "wrong
   password" when no account has ever been created tells the person they mistyped
   something, which is not what happened. */
export async function accountsExist(env) {
  const page = await getKV(env).list({ prefix: 'user:', limit: 1 });
  return Boolean(page && page.keys && page.keys.length);
}

/* Whether an account can be entered with a password. This is decided from the stored fields,
 * not from a flag a writer could set inconsistently: a usable hash is a non-empty string of the
 * length the hash function produces, beside a salt. An account with no hash, a null hash, an
 * empty-string hash or no salt has no way in that is not Google, whatever else the record says.
 * A hash OF an empty password is still a hash, and that account still has a password. */
export function hasPassword(user) {
  if (!user) return false;
  const hash = user.hash;
  const salt = user.salt;
  return typeof hash === 'string' && hash.trim().length >= 32
    && typeof salt === 'string' && salt.trim().length > 0;
}

export async function putUser(env, user) {
  const kv = getKV(env);
  await kv.put(userKey(user.id), JSON.stringify(user));
  await kv.put(emailKey(await sha256Hex(user.email)), user.id);
  return user;
}

/* ------------------------------------------------------------- google config */

/* One place that says which variables hold the Google sign-in configuration, so the page and
 * the route cannot disagree. The site-specific names are the ones the Pages project already
 * carries for Firebase; the generic names are an override for a deployment that has not got
 * them yet. Two copies of a project id is how one of them goes stale, so the specific name
 * wins and the generic one is only a fallback. */
export function googleConfig(env, tenantId) {
  const suffix = String(tenantId || '').toUpperCase();
  const pick = (...names) => names
    .map(name => String((env && env[name]) || '').trim())
    .find(Boolean) || '';
  return {
    clientId: pick('ATLAS_GOOGLE_CLIENT_ID', 'ATLAS_PROD_GOOGLE_CLIENT_ID_' + suffix),
    projectId: pick('ATLAS_GOOGLE_FIREBASE_PROJECT', 'ATLAS_PROD_FIREBASE_PROJECT_ID_' + suffix,
      'ATLAS_PROD_FIREBASE_PROJECT_ID'),
    webApiKey: pick('ATLAS_GOOGLE_FIREBASE_KEY', 'ATLAS_PROD_FIREBASE_WEB_API_KEY_' + suffix,
      'ATLAS_PROD_FIREBASE_WEB_API_KEY'),
  };
}

/* --------------------------------------------------------- provider links */

export async function findUserByProvider(env, provider, projectId, subject) {
  const id = await getKV(env).get(providerKey(provider, projectId, String(subject || '')));
  if (!id) return null;
  const raw = await getKV(env).get(userKey(id));
  return raw ? JSON.parse(raw) : null;
}

export async function linkProvider(env, provider, projectId, subject, userId) {
  await getKV(env).put(providerKey(provider, projectId, String(subject)), userId);
}

/* ------------------------------------------------------------ membership */

export async function getMembership(env, tenant, userId) {
  const raw = await getKV(env).get(memberKey(tenant, userId));
  return raw ? JSON.parse(raw) : null;
}

/* A clinician starts unverified and a patient does not: there is nothing to check about a person
 * joining to see their own cases, and there is a licence and an identity to check before a doctor
 * or a reviewer may release one. The state lives on the membership, so a route that asks "may this
 * account approve?" has one place to look. */
export const UNVERIFIED_ROLES = Object.freeze(['doctor', 'reviewer']);
export const MEMBERSHIP_STATUS = Object.freeze({ invited: 'invited', active: 'active', suspended: 'suspended' });

export function statusFor(role) {
  return UNVERIFIED_ROLES.includes(role) ? MEMBERSHIP_STATUS.invited : MEMBERSHIP_STATUS.active;
}
export function isVerifiedMember(membership) {
  return Boolean(membership && membership.status === MEMBERSHIP_STATUS.active);
}

export async function addMembership(env, tenant, userId, role = 'member', extra = {}) {
  const kv = getKV(env);
  const existing = await getMembership(env, tenant, userId);
  if (existing) return existing;
  const record = {
    tenant, user_id: userId, role,
    status: statusFor(role),
    licence_no: null, licence_country: null,
    verified_at: null, verified_by: null,
    joined_at: new Date().toISOString(),
    ...extra,
  };
  await kv.put(memberKey(tenant, userId), JSON.stringify(record));
  return record;
}

/* The one writer of "this account has been checked". Called by the owner-only route and by nothing
 * else: a clinician cannot verify themselves, and no session route may reach it. */
export async function verifyMembership(env, tenant, userId, details = {}) {
  const kv = getKV(env);
  const membership = await getMembership(env, tenant, userId);
  if (!membership) return null;
  if (!UNVERIFIED_ROLES.includes(membership.role)) return null;
  const record = {
    ...membership,
    status: MEMBERSHIP_STATUS.active,
    licence_no: String(details.licence_no || membership.licence_no || '').slice(0, 40) || null,
    licence_country: String(details.licence_country || membership.licence_country || '').trim().slice(0, 40) || null,
    verified_at: new Date().toISOString(),
    verified_by: String(details.by || 'owner').slice(0, 40),
  };
  await kv.put(memberKey(tenant, userId), JSON.stringify(record));
  return record;
}

/* -------------------------------------------------------------- sessions */

async function sessionSecret(env) {
  const kv = getKV(env);
  let secret = await kv.get('meta:session_key');
  if (!secret) {
    secret = randomToken(32);
    await kv.put('meta:session_key', secret);
  }
  return secret;
}

export async function issueSession(env, user, tenant) {
  const kv = getKV(env);
  const sid = randomId();
  const now = Date.now();
  await kv.put(sessionKey(tenant, sid), JSON.stringify({
    sid, tenant, user_id: user.id, created_at: new Date(now).toISOString(),
    last_seen: new Date(now).toISOString(), revoked_at: null,
  }), { expirationTtl: SESSION_DAYS * 86400 });
  const secret = await sessionSecret(env);
  const payload = b64url(new TextEncoder().encode(JSON.stringify({
    sid, tenant, sub: user.id, ep: Number(user.epoch || 0), exp: now + SESSION_DAYS * 86400000,
  })));
  const signature = await sign(secret, payload);
  return `${cookieName(tenant)}=${payload}.${signature}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
}

export function clearSession(tenant) {
  return `${cookieName(tenant)}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

function readCookie(request, name) {
  const cookie = request.headers.get('cookie') || '';
  const match = cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return match ? match[1] : null;
}

/* The session is only valid for its own tenant: a Customs cookie presented to HomzDoctor
 * finds no cookie of that name at all. */
export async function currentUser(env, request, tenant) {
  const raw = readCookie(request, cookieName(tenant));
  if (!raw) return null;
  const [payload, signature] = raw.split('.');
  if (!payload || !signature) return null;
  const secret = await sessionSecret(env);
  if (!(await verify(secret, payload, signature))) return null;
  let claims;
  try { claims = JSON.parse(new TextDecoder().decode(fromB64url(payload))); } catch { return null; }
  if (!claims || claims.tenant !== tenant) return null;
  if (typeof claims.exp !== 'number' || claims.exp < Date.now()) return null;
  const record = await getKV(env).get(sessionKey(tenant, claims.sid));
  if (!record) return null;
  const session = JSON.parse(record);
  if (session.revoked_at) return null;
  const key = sessionKey(tenant, claims.sid);
  const created = Date.parse(session.created_at || '') || 0;
  const seen = Date.parse(session.last_seen || '') || created;
  /* The idle window, enforced here because this is the only place every authenticated request
   * passes through. A session that has gone quiet is ended rather than left to its absolute
   * expiry: the record is marked revoked, so the cookie cannot come back by being presented
   * again after the window. */
  if (!seen || Date.now() - seen > ACCOUNT_IDLE_HOURS * 3600 * 1000) {
    await getKV(env).put(key, JSON.stringify({ ...session, revoked_at: new Date().toISOString(), revoked_why: 'idle' }));
    return null;
  }
  /* Sliding the window costs a write, so it is done at most once a minute per session rather than
   * on every request. The remaining lifetime of the record is preserved: a put without an expiry
   * would quietly turn a thirty-day session into a forever one. */
  if (Date.now() - seen > 60000 && created) {
    const remaining = Math.max(60, Math.floor((created + SESSION_DAYS * 86400000 - Date.now()) / 1000));
    await getKV(env).put(key, JSON.stringify({ ...session, last_seen: new Date().toISOString() }), { expirationTtl: remaining });
  }
  const userRaw = await getKV(env).get(userKey(claims.sub));
  if (!userRaw) return null;
  const user = JSON.parse(userRaw);
  if (Number(claims.ep || 0) !== Number(user.epoch || 0)) return null;
  const membership = await getMembership(env, tenant, user.id);
  if (!membership) return null;
  // Touching last_seen is what an idle timeout would read later; it costs one write a request.
  return { user, membership, session };
}

export async function revokeSession(env, request, tenant) {
  const raw = readCookie(request, cookieName(tenant));
  if (!raw) return false;
  const [payload] = raw.split('.');
  try {
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    if (!claims || !claims.sid) return false;
    const key = sessionKey(tenant, claims.sid);
    const record = await getKV(env).get(key);
    if (!record) return false;
    const session = JSON.parse(record);
    await getKV(env).put(key, JSON.stringify({ ...session, revoked_at: new Date().toISOString() }));
    return true;
  } catch { return false; }
}

/* ---------------------------------------------------------------- events */

/* One line per thing someone did, with no free text and no identifiers beyond the account.
 * This is the data a YC application can count. */
export async function recordEvent(env, tenant, user, kind) {
  const allowed = KINDS[tenant] || [];
  if (!allowed.includes(kind)) return null;
  const at = new Date().toISOString();
  const id = randomId();
  const event = { tenant, kind, user_id: user.id, org: user.org || '', at };
  await getKV(env).put(eventKey(tenant, at, id), JSON.stringify(event), { expirationTtl: 400 * 86400 });
  return event;
}

/* Counts for one tenant: how many people, how many events of each kind. This is the query
 * the YC application needs, and it is a prefix list, not a scan of everything. */
export async function tenantCounts(env, tenant) {
  const kv = getKV(env);
  const counts = { members: 0, events: {} };
  let cursor;
  do {
    const page = await kv.list({ prefix: `member:${tenant}:`, cursor });
    counts.members += (page.keys || []).length;
    cursor = page.list_complete === false ? page.cursor : null;
  } while (cursor);
  cursor = undefined;
  do {
    const page = await kv.list({ prefix: `event:${tenant}:`, cursor });
    for (const entry of page.keys || []) {
      const raw = await kv.get(entry.name);
      if (!raw) continue;
      const event = JSON.parse(raw);
      counts.events[event.kind] = (counts.events[event.kind] || 0) + 1;
    }
    cursor = page.list_complete === false ? page.cursor : null;
  } while (cursor);
  return counts;
}

/* ------------------------------------------------------------------ input */

export function normaliseEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export const enc = new TextEncoder();


/* ------------------------------------------------------------ password reset */

/* The same flow the clinic already uses, pointed at an account instead of a clinician: the
 * owner mints one link, only its hash is stored, it works once, it expires in thirty
 * minutes, and redeeming it bumps the account's epoch so every session everywhere stops.
 *
 * There is no public "forgot password" form and no email sending. At pilot size the owner
 * issues a link when someone asks, which is the same thing the clinic does today. */
export const resetKey = (hash) => 'accreset:' + hash;

export async function issueAccountReset(kv, { email, reason, issuedBy, now = Date.now(), token = resetToken(), userId = null }) {
  const address = normaliseEmail(email);
  if (!validEmail(address)) throw new Error('a real email address is required');
  if (!String(reason || '').trim()) throw new Error('a reason is required');
  if (!String(issuedBy || '').trim()) throw new Error('who is issuing it is required');
  // The owner script runs offline, so it passes the id it read from the store; the endpoint
  // path looks the account up. Either way the record names the account it belongs to.
  let id = userId;
  if (!id) {
    const user = await findUserByEmail({ ATLAS_ACCOUNTS_KV: kv }, address);
    if (!user) throw new Error('no account with that address');
    id = user.id;
  }
  const hash = await sha256Hex(token);
  const record = {
    email: address, user_id: id, hash,
    issued_by: String(issuedBy).trim().slice(0, 120),
    reason: String(reason).trim().slice(0, 300),
    issued_at: new Date(now).toISOString(),
    expires_at: new Date(now + RESET_TTL_MS).toISOString(),
    used_at: null,
  };
  await kv.put(resetKey(hash), JSON.stringify(record), { expirationTtl: Math.floor(RESET_TTL_MS / 1000) });
  await kv.put(`audit:${new Date(now).toISOString()}:reset.issue:${hash.slice(0, 12)}`, JSON.stringify({
    action: 'account.reset.issue', email: address, actor: record.issued_by, reason: record.reason, at: record.issued_at,
  }), { expirationTtl: 400 * 86400 });
  return { token, hash, record };
}

export async function redeemAccountReset(kv, { token, password, now = Date.now() }) {
  const bad = (code) => ({ ok: false, code });
  const given = String(token || '').trim();
  if (!given) return bad('token_missing');
  if (String(password || '').length < MIN_PASSWORD) return bad('weak_password');
  const hash = await sha256Hex(given);
  const raw = await kv.get(resetKey(hash));
  if (!raw) return bad('token_not_usable');
  let record;
  try { record = JSON.parse(raw); } catch { return bad('token_not_usable'); }
  if (!record || record.used_at) return bad('token_not_usable');
  if (Date.parse(record.expires_at) <= now) {
    await kv.delete(resetKey(hash));
    return bad('token_expired');
  }
  const userRaw = await kv.get(userKey(record.user_id));
  if (!userRaw) return bad('token_not_usable');
  const user = JSON.parse(userRaw);
  // Single use is claimed by the first write.
  await kv.delete(resetKey(hash));
  const salt = newSalt();
  const updated = {
    ...user,
    salt, iterations: ITERATIONS,
    hash: await hashPassword(String(password), salt),
    // The epoch is what signs out every session on every site: each session carries the
    // epoch it was issued under, and currentUser refuses a session whose epoch has moved.
    epoch: Number(user.epoch || 0) + 1,
    reset_at: new Date(now).toISOString(),
  };
  await kv.put(userKey(user.id), JSON.stringify(updated));
  // Any other outstanding link for this account is cancelled.
  let cancelled = 0;
  const page = await kv.list({ prefix: 'accreset:' });
  for (const entry of page.keys || []) {
    if (entry.name === resetKey(hash)) continue;
    const otherRaw = await kv.get(entry.name);
    if (!otherRaw) continue;
    try {
      const other = JSON.parse(otherRaw);
      if (other.user_id === user.id) { await kv.delete(entry.name); cancelled += 1; }
    } catch (e) { /* an unreadable record is left for its own TTL */ }
  }
  await kv.put(`audit:${new Date(now).toISOString()}:reset.redeem:${hash.slice(0, 12)}`, JSON.stringify({
    action: 'account.reset.redeem', email: user.email, at: new Date(now).toISOString(),
    sessions_revoked: true, tokens_cancelled: cancelled,
  }), { expirationTtl: 400 * 86400 });
  return { ok: true, code: 'reset', email: user.email, tokensCancelled: cancelled };
}
