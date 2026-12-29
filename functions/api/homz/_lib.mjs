// HomzDoctor case service. Shared helpers for the /api/homz/* functions.
//
// What is real here: server-side storage in Cloudflare KV, password-hashed
// clinician accounts, signed session cookies, lab values interpreted against
// published adult reference intervals, medicine names resolved through the
// NLM RxNav service with an interaction check, and a review record written by
// the clinician. Nothing here diagnoses. It prepares a case for a clinician.

import { listKeyNames, forget } from '../_list-cache.mjs';

const DAY = 60 * 60 * 24;
export const CASE_TTL = DAY * 120;
export const DEFAULT_RETENTION_DAYS = CASE_TTL / DAY;
/* Retention is a mechanism with a period that can be set, because the period itself is still
   undecided: HOMZ_RETENTION_DAYS moves it without a code change, and the storage layer's own
   expiry is what erases the case and its images. The checklist this comes from is on Notion; it is
   cited, not restated, here. */
export function retentionDays(env) {
  const days = Number(env && env.HOMZ_RETENTION_DAYS);
  return Number.isFinite(days) && days >= 1 && days <= 3650 ? Math.floor(days) : DEFAULT_RETENTION_DAYS;
}
export function retainUntil(now, days) {
  const start = Date.parse(now);
  /* DAY is in seconds, because the storage TTL is: a retention date is the same period in
     milliseconds. */
  return Number.isFinite(start) ? new Date(start + days * DAY * 1000).toISOString() : null;
}


export class StoreMissing extends Error {}

// Compare two hex digests without leaking where they differ.
export function timingSafeEqualHex(a, b) {
  const left = String(a == null ? '' : a);
  const right = String(b == null ? '' : b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

export function getKV(env) {
  const kv = env && (env.HOMZ_PILOT_MODE === 'synthetic-only' ? env.HOMZ_PILOT_KV : env.HOMZ_KV);
  if (!kv || typeof kv.get !== 'function') throw new StoreMissing('storage-not-configured');
  return kv;
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

let serverFailureCount = 0;

/* A short string that identifies one failure on both sides of the wire. */
export function serverReference(now = Date.now()) {
  serverFailureCount += 1;
  return 'HD-' + Number(now).toString(36).toUpperCase().slice(-5) + '-SRV-' + serverFailureCount;
}

export function fail(status, code, message) {
  return json({ error: code, message }, status);
}

export function guard(error) {
  if (error instanceof StoreMissing) {
    return fail(503, 'storage_not_configured', 'Case storage is not bound on this deployment yet.');
  }
  if (error instanceof DemoReadOnly) return demoRefusal();
  if (error instanceof BadInput) return fail(400, error.code || 'bad_input', error.message);
  if (error instanceof TooLarge) return fail(413, 'too_large', error.message);
  /* An unexpected failure is logged before it is answered, because the answer a person gets is
     deliberately uninformative: "the case service could not finish this request" says nothing
     about what broke, and without a line here nothing anywhere does. The line carries the error's
     own name and message and nothing from the request, so a case id or a person's words cannot
     reach a log through it. */
  /* The line carries a reference, and the answer carries the same one. A reference a person can
     quote is only useful if the person taking the support call can find it, and they cannot read a
     console they do not have: so the server writes the reference it hands back, and the page shows
     the one the server made rather than inventing its own. Two failures never share a reference,
     and nothing from the request is in the line. */
  const reference = serverReference();
  console.error('homz: unhandled ' + reference, (error && error.name) || 'Error', (error && error.message) || '');
  return json({ error: 'server_error', message: 'The case service could not finish this request.', reference }, 500);
}

// What this deployment is allowed to do with a patient's case.
//
// The public site is a demonstration and must not become a store of real people's
// words, so the default is demo: a deployment that has not said otherwise writes
// nothing. Only an explicit HOMZ_MODE=clinic turns storage on, which is a separate
// deployment behind its own session.
export const HOMZ_MODES = ['demo', 'clinic'];
export function homzMode(env) {
  const raw = String((env && env.HOMZ_MODE) || '').trim().toLowerCase();
  return HOMZ_MODES.includes(raw) ? raw : 'demo';
}
export const isDemo = (env) => homzMode(env) !== 'clinic';

/* Releasing clinical records is a per-deployment declaration, and a deployment that does not
   declare it is shut.
 *
 * The declaration has exactly one legal value. Anything else - including the tempting "on" or
 * "true" - releases nothing, because a value that reads like a switch invites being set by
 * accident. It also only counts on an isolated fictional pilot: the same separate fixture store
 * the homz middleware already requires, with a different KV from the main one. A declaration
 * pasted onto a normal deployment releases nothing there.
 *
 * Prescribing is a second declaration. Clinical records opening does not open prescription
 * decisions, and a deployment that wants both has to say so twice. */
export const CLINICAL_RELEASE_DECLARATION = 'synthetic-pilot-only';
export function clinicalRelease(env) {
  const declared = String((env && env.HOMZ_CLINICAL_RELEASE) || '').trim().toLowerCase();
  const isolated = Boolean(env) && env.HOMZ_PILOT_MODE === 'synthetic-only' &&
    Boolean(env.HOMZ_PILOT_KV) && env.HOMZ_PILOT_KV !== env.HOMZ_KV;
  const clinical = isolated && declared === CLINICAL_RELEASE_DECLARATION;
  const prescription = clinical &&
    String((env && env.HOMZ_PRESCRIPTION_RELEASE) || '').trim().toLowerCase() === CLINICAL_RELEASE_DECLARATION;
  return { clinical, prescription };
}

// The refusal every write path answers with on a demonstration deployment. Typed,
// because a silent success would be the page claiming to have kept something it
// threw away.
export class DemoReadOnly extends Error {}
export function demoRefusal() {
  return fail(403, 'demo_read_only', 'This deployment is a demonstration: it does not store cases, so nothing was saved. Run it with HOMZ_MODE=clinic to keep a case.');
}

/* A refusal a person may read, so it carries a code as well as a sentence. The code is what the
   page translates; the sentence is the English the operator and the logs read. A page that shows
   the sentence to a German visitor is the leak this code exists to stop. */
export class BadInput extends Error {
  constructor(message, code = 'bad_input') {
    super(message);
    this.code = code;
  }
}
export class TooLarge extends Error {}

/* ---------------------------------------------------------------- crypto */

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(text) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 24) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function randomId() {
  return crypto.randomUUID();
}

export async function sha256Hex(input) {
  const data = typeof input === 'string' ? enc.encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function sign(secret, message) {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(message));
  return b64url(new Uint8Array(sig));
}

export async function verify(secret, message, signature) {
  try {
    const expected = fromB64url(await sign(secret, message));
    const given = fromB64url(signature);
    if (expected.length !== given.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ given[i];
    return diff === 0;
  } catch {
    return false;
  }
}

// PBKDF2-SHA256. Workers caps the iteration count at 100,000.
export async function hashPassword(password, saltHex, iterations = 100000) {
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newSalt() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ---------------------------------------------------------------- request */

export async function readJson(request, limit = 1600000) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > limit) throw new TooLarge('That submission is larger than the case form allows.');
  const text = await request.text();
  if (text.length > limit) throw new TooLarge('That submission is larger than the case form allows.');
  try {
    return JSON.parse(text);
  } catch {
    throw new BadInput('The request body was not valid JSON.', 'body_not_json');
  }
}

export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true; // same-origin fetches may omit it; cookies are SameSite=Lax
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export function clientKey(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown';
}

/* ---------------------------------------------------------------- storage */

/* A listing is a lookup, not a scan.
 *
 * `functions/api/_list-cache.mjs` already holds key names for twenty seconds, which took a listing
 * from one list per page view to one per window per isolate. That is the right fix for a page that
 * polls, and it is not the whole of it here: a queue left open still spends a list every twenty
 * seconds - 4,320 a day against an allowance of 1,000 - and the cache cannot stop an account's own
 * listing reading every case in the store, because it holds key names and not who filed them.
 *
 * So the case listing is an index. `idx:cases` is one KV value holding the cases that exist, written
 * wherever a case is written and edited where one is deleted. A listing reads that value and fetches
 * the records it names: no list operation at all, and an account's own listing reads only its own
 * records. The cache stays, and stays in use: it is what the rebuild below reads key names through
 * when the index is missing, so the one-time rebuild is a cached listing rather than a fresh scan.
 *
 * What the index can be wrong about, said plainly rather than left to be discovered:
 *  - KV is eventually consistent, so a listing can miss a case written a moment ago in another colo.
 *    The scan and the cache had the same window.
 *  - Two writes at the same instant both read the index and both write it back, so one entry can be
 *    lost. The case itself is untouched and still opens by its link, and the index is rebuilt from
 *    the store by deleting `idx:cases` - or automatically, by the next write or listing that finds
 *    no index at all.
 *  - A stale entry is dropped when its record reads back empty, which is what a case at the end of
 *    its retention already looked like. A stale index never erases a case.
 */
const CASE_INDEX = 'idx:cases';
/* The same ceiling the scan had, so a listing cannot grow without bound. A store with more cases
 * than this lists the newest 400, as it did before. */
const CASE_INDEX_MAX = 400;

function caseEntry(record) {
  return {
    id: record.id,
    created_at: record.created_at || new Date().toISOString(),
    by_user: record.by_user || null,
  };
}

export async function readCaseIndex(env) {
  const raw = await getKV(env).get(CASE_INDEX);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((entry) => entry && typeof entry.id === 'string');
  } catch {
    return null;
  }
}

async function writeCaseIndex(env, entries) {
  await getKV(env).put(CASE_INDEX, JSON.stringify(entries.slice(0, CASE_INDEX_MAX)), {
    expirationTtl: DAY * retentionDays(env),
  });
}

/* The index for a store that predates it: key names through the listing cache, one read per case,
   and the answer is written down so the next listing does not repeat it. */
export async function rebuildCaseIndex(env) {
  const kv = getKV(env);
  const names = await listKeyNames(kv, 'case:');
  const keys = names.slice(0, CASE_INDEX_MAX).map((name) => name.slice(5));
  const records = (await Promise.all(keys.map((id) => getCase(env, id)))).filter(Boolean);
  const entries = records.map(caseEntry).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  await writeCaseIndex(env, entries);
  return entries;
}

async function indexedCases(env) {
  const index = await readCaseIndex(env);
  return index || rebuildCaseIndex(env);
}

async function rememberCase(env, record) {
  try {
    const entries = await indexedCases(env);
    const kept = entries.filter((entry) => entry.id !== record.id);
    kept.unshift(caseEntry(record));
    kept.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    await writeCaseIndex(env, kept);
  } catch {
    /* An index that could not be written is rebuilt by the next listing. Failing the write the
       person asked for, because the listing's bookkeeping failed, would lose the case. */
  }
}

async function forgetCase(env, id) {
  try {
    const entries = await readCaseIndex(env);
    if (!entries) return;
    const kept = entries.filter((entry) => entry.id !== id);
    if (kept.length !== entries.length) await writeCaseIndex(env, kept);
  } catch {
    /* An entry left behind names a case that reads back empty, and the listing drops it. */
  }
}

export async function putCase(env, record) {
  // The one place every case write goes through, whatever route or stale client asked
  // for it. On a demonstration deployment this is where the write stops.
  if (isDemo(env)) throw new DemoReadOnly('case-write');
  const kv = getKV(env);
  await kv.put('case:' + record.id, JSON.stringify(record), { expirationTtl: DAY * retentionDays(env) });
  /* The listing holds key names for a window; a case filed now must not wait for it to lapse. */
  forget(kv, 'case:');
  // And the index, written here so a case written by any route is listable without a scan.
  await rememberCase(env, record);
  return record;
}

export async function getCase(env, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ''))) return null;
  const raw = await getKV(env).get('case:' + id);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/* Whether a case is bound to the account that filed it. Off by default: an existing case is
 * a link, and turning this on adds an account-scoped way to read and list without taking the
 * link away from anyone. Mina turns it on; the code does not decide it. */
export const ownershipOn = (env) => String((env && env.HOMZ_CASE_OWNERSHIP) || '').toLowerCase() === 'on';

export async function listCasesFor(env, userId) {
  // The index says which cases are this account's, so the account's own listing reads only its own
  // records. The key-name cache cannot do this: it holds names, not who filed them.
  const entries = await indexedCases(env);
  const mine = entries.filter((entry) => entry.by_user && entry.by_user === userId);
  const records = await Promise.all(mine.map((entry) => getCase(env, entry.id)));
  return records.filter(Boolean).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
}

export async function listCases(env) {
  const entries = await indexedCases(env);
  const records = await Promise.all(entries.map((entry) => getCase(env, entry.id)));
  return records.filter(Boolean).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
}

export async function putImage(env, caseId, index, bytes, mime) {
  if (isDemo(env)) throw new DemoReadOnly('image-write');
  await getKV(env).put(`img:${caseId}:${index}`, bytes, {
    expirationTtl: DAY * retentionDays(env),
    metadata: { mime: mime || 'application/octet-stream' },
  });
}

export async function getImage(env, caseId, index) {
  const kv = getKV(env);
  const { value, metadata } = await kv.getWithMetadata(`img:${caseId}:${index}`, 'arrayBuffer');
  if (!value) return null;
  return { bytes: value, mime: (metadata && metadata.mime) || 'application/octet-stream' };
}

export async function deleteCase(env, id) {
  if (isDemo(env)) throw new DemoReadOnly('case-delete');
  const kv = getKV(env);
  const key = String(id || '');
  // The photographs are deleted by prefix, not from the record's own list. A delete
  // that has to read the case first leaves every photograph behind when the read
  // fails, which is the one case where someone believes their photographs are gone.
  /* This listing is deliberately not cached. It is one list per delete, not per view, and a cached
     copy would leave a person's photographs in the store after they deleted the case - the one
     outcome the sentence above exists to prevent. */
  const page = await kv.list({ prefix: `img:${key}:` });
  for (const entry of page.keys || []) await kv.delete(entry.name);
  await kv.delete('case:' + key);
  forget(kv, 'case:');
  await forgetCase(env, key);
}

/* ---------------------------------------------------------------- sessions */

const COOKIE = 'homz_clinic';
/* A session lasts ten hours at most and thirty minutes without a request. The ten hours were
 * always there; the idle window is new, and so is the record that makes either of them
 * enforceable. A signed cookie alone cannot be taken back: the only way to end one was to change
 * the account's password, which is not what "sign out" means and not what someone whose laptop was
 * left open needs. */
export const SESSION_HOURS = 10;
export const SESSION_IDLE_MINUTES = 30;

export function sessionKey(sid) {
  return 'sess:' + sid;
}

async function sessionSecret(env) {
  const kv = getKV(env);
  let secret = await kv.get('meta:session_key');
  if (!secret) {
    secret = randomToken(32);
    await kv.put('meta:session_key', secret);
  }
  return secret;
}

export async function issueSession(env, account) {
  const secret = await sessionSecret(env);
  const now = Date.now();
  /* The session id is what makes a session a thing that exists on the server: it can be found,
   * it can be seen to have gone quiet, and it can be deleted. It is random and it is stored under
   * its own value, so a stolen cookie cannot be turned into a list of other sessions. */
  const sid = randomToken(18);
  const claims = {
    sub: account.email,
    name: account.name,
    sid,
    // The account's epoch at the moment of signing. A password reset bumps it, which is how
    // every session that existed before the reset stops working.
    ep: Number(account.epoch || 0),
    exp: now + SESSION_HOURS * 3600 * 1000,
  };
  await getKV(env).put(sessionKey(sid), JSON.stringify({
    email: String(account.email || '').toLowerCase(), sid, created_at: now, seen_at: now,
  }), { expirationTtl: SESSION_HOURS * 3600 });
  const payload = b64url(enc.encode(JSON.stringify(claims)));
  const signature = await sign(secret, payload);
  const maxAge = SESSION_HOURS * 3600;
  return `${COOKIE}=${payload}.${signature}; HttpOnly; Secure; SameSite=Lax; Path=/api/homz/clinic; Max-Age=${maxAge}`;
}

/* Ending the session the request carries. The record goes, so the cookie that carries it stops
 * working even if it is replayed from somewhere else; clearing the browser's copy alone was a
 * request to forget, not a revocation. */
export async function endSession(env, request) {
  const claims = await claimsOf(env, request, { verifyOnly: true });
  if (!claims || !claims.sid) return { revoked: false };
  await getKV(env).delete(sessionKey(claims.sid));
  return { revoked: true };
}

export function clearSession() {
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/api/homz/clinic; Max-Age=0`;
}

/* The signed claims and nothing else: the signature, the shape, the expiry. Kept apart from the
 * session record because ending a session needs the claims of a session that may already be
 * unusable for every other purpose. */
async function claimsOf(env, request, { readOnly = false } = {}) {
  const cookie = request.headers.get('cookie') || '';
  const match = cookie.match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  if (!match) return null;
  const [payload, signature] = match[1].split('.');
  if (!payload || !signature) return null;
  const secret = readOnly ? await getKV(env).get('meta:session_key') : await sessionSecret(env);
  if (!secret || !(await verify(secret, payload, signature))) return null;
  let claims;
  try {
    claims = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  } catch {
    return null;
  }
  if (!claims || typeof claims.exp !== 'number' || claims.exp < Date.now()) return null;
  return claims;
}

export async function currentClinician(env, request, { readOnly = false } = {}) {
  const claims = await claimsOf(env, request, { readOnly });
  if (!claims) return null;
  /* A cookie signed before sessions were recorded carries no session id, and there is no record
   * that could end it. It is refused rather than trusted: the person signs in once more. */
  if (!claims.sid) return null;
  const kv = getKV(env);
  const raw = await kv.get(sessionKey(claims.sid));
  if (!raw) return null;
  let record;
  try { record = JSON.parse(raw); } catch { return null; }
  if (!record || String(record.email) !== String(claims.sub || '').toLowerCase()) return null;
  const now = Date.now();
  /* The idle window. A session that has not been used for SESSION_IDLE_MINUTES is over, and its
   * record is removed on the way out, so the cookie cannot be brought back by using it again. */
  if (now - Number(record.seen_at || 0) > SESSION_IDLE_MINUTES * 60000) {
    await kv.delete(sessionKey(claims.sid));
    return null;
  }
  const account = await getAccount(env, claims.sub);
  if (!account) return null;
  // A session signed before the account's last reset is refused, even though its signature
  // is still valid and its expiry has not passed.
  if (Number(claims.ep || 0) !== Number(account.epoch || 0)) return null;
  // Reading a case is a use of the session, so the window slides on a read too, but a read-only
  // caller does not write: the routes that only look never change the store.
  if (!readOnly) {
    await kv.put(sessionKey(claims.sid), JSON.stringify({ ...record, seen_at: now }), { expirationTtl: SESSION_HOURS * 3600 });
  }
  return { email: account.email, name: account.name, sid: claims.sid };
}

/* ---------------------------------------------------------------- accounts */

export async function getAccount(env, email) {
  const key = 'clinic:' + String(email || '').toLowerCase();
  const raw = await getKV(env).get(key);
  return raw ? JSON.parse(raw) : null;
}

export async function putAccount(env, account) {
  await getKV(env).put('clinic:' + account.email.toLowerCase(), JSON.stringify(account));
}

export async function accountCount(env) {
  /* Same reason as listCases: the count is asked on page views, and a list per view is a list the
     deployment cannot afford. The answer was capped at 20 before and still is. */
  const names = await listKeyNames(getKV(env), 'clinic:');
  return Math.min(names.length, 20);
}

export async function tooManyAttempts(env, key, limit = 8) {
  const kv = getKV(env);
  const name = 'rl:login:' + key;
  const current = Number((await kv.get(name)) || 0);
  if (current >= limit) return true;
  await kv.put(name, String(current + 1), { expirationTtl: 600 });
  return false;
}

export async function clearAttempts(env, key) {
  await getKV(env).delete('rl:login:' + key);
}

/* ---------------------------------------------------------------- intake */

export const AGE_BANDS = ['0-1', '2-11', '12-17', '18-64', '65+'];
export const SEXES = ['f', 'm', 'n'];
export const DURATIONS = ['d1', 'd2', 'd3', 'd4'];
export const ONSETS = ['sudden', 'gradual'];
export const SYMPTOMS = ['fever', 'cough', 'swelling', 'rash', 'dizzy', 'vomit', 'tired'];
export const HAVE = ['photos', 'labs', 'meds', 'history'];

const text = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
const lines = (value, max) => String(value == null ? '' : value).split(/\r?\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, max);

// A date the person gave for an appointment they already hold. Kept as a plain
// YYYY-MM-DD so it cannot drift with a timezone, and refused rather than
// coerced when it is not a real date.
function appointmentDate(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return '';
  if (date.toISOString().slice(0, 10) !== value) return '';
  return value;
}

// A description is a person thinking out loud, and 1,200 characters is about two
// paragraphs. The cap is higher now, and when it is hit the record says so, so a
// clinician is never handed a shortened story that looks complete.
export const STORY_MAX = 4000;

// A demonstration reads the age band, the duration and the severity out of the
// sentence, because the landing page has one field. It only fills what the person
// left empty, and it never invents a value: a sentence with none of the three still
// fails validation, so the person is asked rather than given a number nobody chose.
// A clinic case is not built this way.
export function demoIntakeFill(input, read) {
  const source = input && typeof input === 'object' ? { ...input } : {};
  const parsed = read && typeof read === 'object' ? read : {};
  if (!source.age && parsed.age && parsed.age.band && AGE_BANDS.includes(parsed.age.band)) source.age = parsed.age.band;
  if (!source.duration && parsed.duration && parsed.duration.band && DURATIONS.includes(parsed.duration.band)) source.duration = parsed.duration.band;
  if ((source.severity == null || source.severity === '') && parsed.severity && Number.isFinite(parsed.severity.value)) source.severity = parsed.severity.value;
  return source;
}


/* Zero is a real severity and must not be the fallback for "not given". Anything that is
   not a number the person supplied comes back as null, so validation asks for it. */
function severityValue(raw) {
  if (raw == null || raw === '' || raw === false) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(10, Math.round(n)));
}

export function validateIntake(input) {
  const source = input && typeof input === 'object' ? input : {};
  const storyRaw = String(source.story == null ? '' : source.story).replace(/\s+/g, ' ').trim();
  const intake = {
    story: storyRaw.slice(0, STORY_MAX),
    story_length: storyRaw.length,
    story_truncated: storyRaw.length > STORY_MAX,
    appointment: appointmentDate(source.appointment),
    no_appointment: Boolean(source.no_appointment),
    age: AGE_BANDS.includes(source.age) ? source.age : '',
    sex: SEXES.includes(source.sex) ? source.sex : '',
    main: text(source.main, 240),
    duration: DURATIONS.includes(source.duration) ? source.duration : '',
    // A severity nobody gave is null, not zero: Number(null) is 0 and is finite, so the
    // plain coercion turned "not answered" into a real answer of 0 and the card printed
    // "0 / 10" beside a sentence that said 7.
    severity: severityValue(source.severity),
    onset: ONSETS.includes(source.onset) ? source.onset : '',
    worse: text(source.worse, 160),
    better: text(source.better, 160),
    symptoms: Array.isArray(source.symptoms) ? [...new Set(source.symptoms.filter((s) => SYMPTOMS.includes(s)))] : [],
    meds: lines(source.meds, 12),
    allergies: text(source.allergies, 200),
    history: text(source.history, 240),
    have: Array.isArray(source.have) ? [...new Set(source.have.filter((s) => HAVE.includes(s)))] : [],
  };
  if (!intake.main && intake.story) intake.main = intake.story.slice(0, 240);
  if (!intake.main) throw new BadInput('A main concern is required.', 'main_required');
  if (!intake.age) throw new BadInput('Choose an age band.', 'age_required');
  if (!intake.duration) throw new BadInput('Choose how long the concern has been going on.', 'duration_required');
  if (intake.severity === null) throw new BadInput('Set how bad it is on the 0 to 10 scale.', 'severity_required');
  return intake;
}

// Digits and separators as they arrive from an Arabic keyboard or an Egyptian
// report: ٤٠٠ is four hundred, ٩٫١ is nine point one, ١٬٢٠٠ is one thousand two
// hundred. They are translated before parsing, not refused.
const ARABIC_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
function normalizeLabNumber(raw) {
  return String(raw == null ? '' : raw)
    .replace(/[٠-٩]/g, (digit) => ARABIC_DIGITS[digit])
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',')
    .replace(/[\u200e\u200f]/g, '')
    .trim();
}

// 1,200 is one thousand two hundred; 9,1 is nine point one. Only a single comma
// followed by one or two digits is a decimal separator. Anything else that is not
// a plain number is refused rather than coerced, so a wrong number is never read.
function parseLabNumber(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) return Number(value.replace(/,/g, ''));
  if (/^[+-]?\d+,\d{1,2}$/.test(value)) return Number(value.replace(',', '.'));
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return Number(value);
  return NaN;
}

// A reference interval the report printed itself, when it sent one. Kept off the
// row entirely when absent, so a row without one looks exactly as it did before.
function optionalNumber(raw) {
  if (raw == null || raw === '' || !['string','number'].includes(typeof raw)) return null;
  const value = parseLabNumber(normalizeLabNumber(raw));
  return Number.isFinite(value) ? value : null;
}

// The report's own H/L marker, when it carries one.
function optionalMarker(raw) {
  const marker = String(raw == null ? '' : raw).trim().toLowerCase();
  if (['h', 'high', 'عالي', 'مرتفع', 'زائد'].includes(marker)) return 'high';
  if (['l', 'low', 'منخفض', 'ناقص'].includes(marker)) return 'low';
  return null;
}

export function validateLabs(input) {
  if (!Array.isArray(input)) return [];
  const rows = [];
  for (const row of input.slice(0, 12)) {
    const name = text(row && row.name, 60);
    const supplied = row && row.value;
    if (name && supplied != null && !['string','number'].includes(typeof supplied)) throw new BadInput('Value is not a number for ' + name + '.', 'lab_row');
    const raw = normalizeLabNumber(supplied);
    if (!name || !raw) continue;
    const value = parseLabNumber(raw);
    if (!Number.isFinite(value)) throw new BadInput(`"${raw}" is not a number for ${name}.`, 'lab_row');
    const out = { name, value, unit: text(row && row.unit, 24) };
    const rawLow = row && (row.ref_low != null ? row.ref_low : row.report_low);
    const rawHigh = row && (row.ref_high != null ? row.ref_high : row.report_high);
    const rawUnit = row && (row.ref_unit != null ? row.ref_unit : row.report_unit);
    const hasInput = v => v != null && (typeof v !== 'string' || v.trim() !== '');
    const inputText = v => !hasInput(v) ? '' : ['string','number'].includes(typeof v) ? String(v).slice(0,60) : '[invalid]';
    const low = optionalNumber(rawLow), high = optionalNumber(rawHigh);
    const explicitRange = [rawLow,rawHigh,rawUnit].some(hasInput);
    if (explicitRange) {
      out.refInput = { low: inputText(rawLow), high: inputText(rawHigh), unit: inputText(rawUnit) };
      if (low != null && high != null && low < high) {
        out.refLow = low; out.refHigh = high;
      } else out.refInvalid = true;
    }
    const marker = optionalMarker(row && row.marker);
    if (marker) out.marker = marker;
    rows.push(out);
  }
  return rows;
}

/* ------------------------------------------------------------ lab ranges */

// Typical adult reference intervals, as published in standard laboratory
// references. A laboratory's own interval governs its own report, so these are
// shown with that caveat and are not applied to anyone under 18.
const LABS = [
  { key: 'hemoglobin', aliases: ['hemoglobin', 'haemoglobin', 'hb', 'hgb', 'hemoglobin (hb)', 'haemoglobin (hb)', 'hemoglobin (hgb)', 'total hemoglobin', 'total haemoglobin', 'hemoglobin [mass/volume] in blood', 'hemoglobin, blood', 'هيموجلوبين', 'الهيموجلوبين', 'هيموغلوبين', 'الهيموغلوبين'], unit: 'g/dL', si: 'g/L', factor: 10, low: { m: 13.5, f: 12.0, n: 12.0 }, high: { m: 17.5, f: 15.5, n: 16.0 } },
  { key: 'wbc', aliases: ['wbc', 'white blood cells', 'white blood cell count', 'white blood cells count', 'wbc count', 'leukocytes', 'leucocytes', 'كريات بيضاء', 'كريات الدم البيضاء', 'عدد كريات الدم البيضاء'], unit: '10^9/L', si: '10^9/L', factor: 1, low: { m: 4.0, f: 4.0, n: 4.0 }, high: { m: 11.0, f: 11.0, n: 11.0 } },
  { key: 'platelets', aliases: ['platelets', 'plt', 'platelet count', 'platelets count', 'صفائح'], unit: '10^9/L', si: '10^9/L', factor: 1, low: { m: 150, f: 150, n: 150 }, high: { m: 400, f: 400, n: 400 } },
  { key: 'crp', aliases: ['crp', 'c-reactive protein', 'سي ار بي'], unit: 'mg/L', si: 'mg/L', factor: 1, low: null, high: { m: 5, f: 5, n: 5 } },
  { key: 'glucose', noDefaultRange: true, aliases: ['glucose', 'blood glucose', 'plasma glucose', 'random glucose', 'random plasma glucose', 'postprandial glucose', 'جلوكوز', 'سكر عشوائي'], unit: 'mg/dL', si: 'mmol/L', factor: 1 / 18.018, low: null, high: null },
  { key: 'glucose', label: 'fasting', aliases: ['fasting glucose', 'glucose fasting', 'fasting blood glucose', 'fasting plasma glucose', 'fbg', 'fpg', 'سكر صائم', 'السكر الصائم'], unit: 'mg/dL', si: 'mmol/L', factor: 1 / 18.018, low: { m: 70, f: 70, n: 70 }, high: { m: 99, f: 99, n: 99 } },
  { key: 'hba1c', aliases: ['hba1c', 'hb a1c', 'hgb a1c', 'hb-a1c', 'a1c', 'hemoglobin a1c', 'haemoglobin a1c', 'hemoglobin a1c (hba1c)', 'haemoglobin a1c (hba1c)', 'hemoglobin a1c/hemoglobin.total in blood', 'glycated hemoglobin', 'glycated haemoglobin', 'سكر تراكمي', 'السكر التراكمي'], unit: '%', si: '%', factor: 1, low: { m: 4.0, f: 4.0, n: 4.0 }, high: { m: 5.6, f: 5.6, n: 5.6 } },
  { key: 'creatinine', aliases: ['creatinine', 'serum creatinine', 'creatinine, serum', 'plasma creatinine', 'creatinine level', 'كرياتينين'], unit: 'mg/dL', si: 'umol/L', factor: 88.4, low: { m: 0.74, f: 0.59, n: 0.6 }, high: { m: 1.35, f: 1.04, n: 1.2 } },
  { key: 'tsh', aliases: ['tsh', 'thyroid stimulating hormone', 'thyroid-stimulating hormone', 'هرمون منبه الدرقية', 'الهرمون المنبه للغدة الدرقية'], unit: 'mIU/L', si: 'mIU/L', factor: 1, low: { m: 0.4, f: 0.4, n: 0.4 }, high: { m: 4.0, f: 4.0, n: 4.0 } },
  { key: 'ferritin', aliases: ['ferritin', 'فيريتين'], unit: 'ng/mL', si: 'ng/mL', factor: 1, low: { m: 30, f: 15, n: 20 }, high: { m: 400, f: 150, n: 250 } },
  { key: 'sodium', aliases: ['sodium', 'serum sodium', 'plasma sodium', 'صوديوم'], unit: 'mmol/L', si: 'mmol/L', factor: 1, low: { m: 135, f: 135, n: 135 }, high: { m: 145, f: 145, n: 145 } },
  { key: 'potassium', aliases: ['potassium', 'serum potassium', 'plasma potassium', 'بوتاسيوم'], unit: 'mmol/L', si: 'mmol/L', factor: 1, low: { m: 3.5, f: 3.5, n: 3.5 }, high: { m: 5.1, f: 5.1, n: 5.1 } },
  { key: 'alt', aliases: ['alt', 'sgpt', 'alanine aminotransferase', 'ألانين أمينوترانسفيراز'], unit: 'U/L', si: 'U/L', factor: 1, low: null, high: { m: 56, f: 45, n: 50 } },
];

// Match complete, explicitly supported names, not any word inside a name.
// Hb A1c, Hb F and total Hb are distinct assays. Specimens, ratios, panels,
// qualifiers and combined names must not silently inherit another interval.
// Do not erase '/', '+', numbers or parentheses to manufacture an exact match.
const labNameKey = (value) => String(value ?? '').normalize('NFC').toLowerCase()
  .replace(/[‐‑]/g, '-').replace(/[ً-ٰٟـ]/g, '')
  .trim().replace(/\s+/g, ' ');
const LAB_NAME_INDEX = new Map();
for (const lab of LABS) {
  for (const alias of lab.aliases) {
    const key = labNameKey(alias);
    if (!LAB_NAME_INDEX.has(key)) LAB_NAME_INDEX.set(key, lab);
    else if (LAB_NAME_INDEX.get(key) !== lab) LAB_NAME_INDEX.set(key, null);
  }
}
function matchLab(name) {
  return LAB_NAME_INDEX.get(labNameKey(name)) || null;
}

// The unit a value was given in decides the comparison. Values are compared in
// the unit the reference interval is published in.
// Spellings that mean the same unit. Only the names differ; the arithmetic below
// is unchanged.
const UNIT_SPELLINGS = new Map([
  ['k/ul', '10^9/l'], ['x10^9/l', '10^9/l'], ['10*9/l', '10^9/l'], ['1000/ul', '10^9/l'], ['10^3/ul', '10^9/l'],
  ['uiu/ml', 'miu/l'], ['iu/l', 'u/l'], ['µmol/l', 'umol/l'], ['μmol/l', 'umol/l'],
  /* The percent sign has spellings, and the HbA1c row is the one that reads in percent. A person
     who types "5.6 percent" is giving the same unit as "5.6 %"; refusing it would hide a real
     HbA1c behind a message about the unit, which is the other half of the same failure. */
  ['%', '%'], ['percent', '%'], ['pct', '%'], ['٪', '%'],
]);
function canonicalUnit(unit) {
  /* A micro sign is the same unit as a letter u, and a report is as likely to print µ as u. Without
     this fold every "10^3/µL" and "/µL" a lab actually prints fell through to "unit not recognised",
     which is the quiet failure: the row is shown, the flag says unknown, and a platelet count of 40
     never reaches the person as low. */
  const key = String(unit || '').toLowerCase().replace(/\s+/g, '').replace(/[µμ]/g, 'u');
  return UNIT_SPELLINGS.get(key) || key;
}

const precise = v => Number.isFinite(v) ? Number(v.toPrecision(12)) : null;
// Only numerical floating-point error is tolerated, never rounding to the printed decimal places.
const below = (a,b) => a < b && b-a > Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b)) * 4;
// A range that differs between the sexes cannot be applied to a blank sex.
const sexSplit = lab => Boolean((lab.low && lab.low.m !== lab.low.f) || (lab.high && lab.high.m !== lab.high.f));

function convert(value, givenUnit, lab) {
  const unit = canonicalUnit(givenUnit);
  if (!unit) return { value: null, converted: false, unit: lab.unit, unknown_unit: true };
  const si = canonicalUnit(lab.si);
  const usual = canonicalUnit(lab.unit);
  if (unit === usual) return { value, converted: false, unit: lab.unit };
  if (unit === si || unit === si.replace('umol', 'µmol')) return { value: value / lab.factor, converted: true, unit: lab.unit };
  // g/L for haemoglobin, x10^9/L spelled differently, and so on.
  if (lab.key === 'hemoglobin' && (unit === 'g/l' || unit === 'gl')) return { value: value / 10, converted: true, unit: lab.unit };
  if (lab.key === 'glucose' && (unit === 'mmol/l' || unit === 'mmoll')) return { value: value * 18.018, converted: true, unit: lab.unit };
  if (lab.key === 'creatinine' && (unit === 'umol/l' || unit === 'µmol/l')) return { value: value / 88.4, converted: true, unit: lab.unit };
  /* The spellings labs print that mean exactly the unit in the table, or a decimal shift of it.
     Each is a published equivalence, not a guess:
       ferritin  µg/L is ng/mL, the same unit, so the number is unchanged;
       CRP       mg/dL is 10 mg/L;
       absolute cell counts /µL divide by 1000; 10^3/µL already equals 10^9/L;
       potassium mEq/L is mmol/L, because potassium is a monovalent ion. */
  if (lab.key === 'ferritin' && unit === 'ug/l') return { value, converted: false, unit: lab.unit };
  if (lab.key === 'crp' && unit === 'mg/dl') return { value: value * 10, converted: true, unit: lab.unit };
  if (['platelets','wbc'].includes(lab.key) && unit === '/ul') return { value: value / 1000, converted: true, unit: lab.unit };
  if (lab.key === 'potassium' && unit === 'meq/l') return { value, converted: false, unit: lab.unit };
  return { value: null, converted: false, unit: lab.unit, unknown_unit: true };
}

export function interpretLabs(rows, intake) {
  const adult = intake.age === '18-64' || intake.age === '65+';
  const sex = intake.sex === 'm' || intake.sex === 'f' ? intake.sex : 'n';
  const out = [];
  for (const row of rows) {
    const lab = matchLab(row.name);
    // Keep the original report interval separately from any canonical values.
    // A partial or inconsistent range is a failed comparison, not permission
    // to substitute a typical range. The report and result must use the same unit.
    const reportRequested = Boolean(row.refInput || row.refInvalid || row.refLow != null || row.refHigh != null);
    const intervalUnit = row.refInput?.unit || row.unit || '';
    const reportRange = reportRequested && !row.refInvalid && Number.isFinite(row.refLow)
      && Number.isFinite(row.refHigh) && row.refLow < row.refHigh
      && canonicalUnit(intervalUnit) === canonicalUnit(row.unit);
    const source = {
      ...(reportRange ? { report_interval: {low:row.refLow, high:row.refHigh, unit:intervalUnit} } : {}),
      ...(reportRequested && !reportRange ? {report_interval_input: row.refInput || {low:String(row.refLow ?? ''),high:String(row.refHigh ?? ''),unit:intervalUnit} } : {}),
      ...(row.marker ? {report_marker:row.marker} : {}),
    };
    if (!lab) {
      out.push({
        name: row.name, key: null, value: row.value, given_unit: row.unit || '',
        value_usual: null, unit: row.unit || '', low: null, high: null,
        flag: 'unknown', note: 'not-in-table', ...source,
      });
      continue;
    }
    const converted = convert(row.value, row.unit, lab);
    const usable = !converted.unknown_unit && Number.isFinite(row.value) && Number.isFinite(converted.value);
    const split = usable && !reportRequested && sex === 'n' && sexSplit(lab);
    const low = !usable || (reportRequested && !reportRange) ? null
      : reportRange ? convert(row.refLow, row.unit, lab).value : (split ? null : (lab.low ? lab.low[sex] : null));
    const high = !usable || (reportRequested && !reportRange) ? null
      : reportRange ? convert(row.refHigh, row.unit, lab).value : (split ? null : (lab.high ? lab.high[sex] : null));
    // Compare report values in their original, shared scale; canonical values
    // are for presentation/export only. Never round a value across a boundary.
    const cmpValue = reportRange ? row.value : converted.value;
    const cmpLow = reportRange ? row.refLow : low;
    const cmpHigh = reportRange ? row.refHigh : high;
    let flag = 'unknown';
    let note = '';
    if (!adult) note = 'under-18';
    else if (!String(row.unit ?? '').trim()) note = 'unit-required';
    else if (!usable) note = 'unit-not-recognised';
    else if (reportRequested && !reportRange) note = 'report-range-invalid';
    else if (split) note = 'sex-range';
    else if (lab.noDefaultRange && !reportRequested) note = 'fasting-status-required';
    else if (![cmpLow,cmpHigh].some(Number.isFinite) || (low != null && !Number.isFinite(low)) || (high != null && !Number.isFinite(high))) note = 'report-range-invalid';
    else {
      if (Number.isFinite(cmpLow) && below(cmpValue,cmpLow)) flag = 'low';
      else if (Number.isFinite(cmpHigh) && below(cmpHigh,cmpValue)) flag = 'high';
      else flag = 'normal';
      if (reportRange) note = 'report-range';
    }
    if (converted.converted && usable) note = note ? note + '+converted' : 'converted';
    if (row.marker && flag !== 'unknown' && row.marker !== flag) {
      note = note ? note + '+report-marks-' + row.marker : 'report-marks-' + row.marker;
    }
    out.push({
      name: row.name,
      key: lab.key,
      value: row.value,
      given_unit: row.unit || '',
      value_usual: usable ? precise(converted.value) : null,
      unit: lab.unit,
      low: precise(low), high: precise(high),
      interval_label: reportRequested ? '' : lab.label || '',
      range_m: split ? { low:lab.low?.m ?? null, high:lab.high?.m ?? null } : null,
      range_f: split ? { low:lab.low?.f ?? null, high:lab.high?.f ?? null } : null,
      flag,
      note,
      ...source,
    });
  }
  const counts = { low: 0, high: 0, normal: 0, unknown: 0 };
  for (const row of out) counts[row.flag] = (counts[row.flag] || 0) + 1;
  return { rows: out, counts, adult, reference: 'typical-adult-intervals' };
}

/* ------------------------------------------------------------- medicines */

async function timedFetch(url, ms = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

// A lookup that cannot hold the case hostage.
//
// This used to run one medicine at a time with a five-second timeout each and a
// seven-second timeout per label, so a slow NLM day could keep the create request
// open for minutes. The case is the product; the medicine check is an addition to
// it. So the names are resolved in parallel, the whole lookup has a hard wall, and
// the result says whether the check finished instead of the request staying open.
export const MEDICINE_BUDGET_MS = 6000;
const NAME_TIMEOUT_MS = 2500;
const LABEL_TIMEOUT_MS = 2500;

/* A name is compared the way a person would compare it: case, spacing and punctuation are not
   part of the name. */
const normaliseName = (value) => String(value == null ? '' : value)
  .toLowerCase()
  .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
  .trim();

/* RxNav's approximateTerm answers with guesses, scored, best first. Asking it for one guess and
   calling that a match is how a wrong drug name comes to look certain: the score is thrown away,
   the alternatives are never seen, and the row says "matched" whether the name was in the list or
   merely nearest to it. That matters here more than in a search box, because the name decides
   which label the interaction check reads.
 *
 * So the answer keeps three facts apart:
 *   status 'matched'  - a candidate whose name is the name that was asked for
 *   status 'closest'  - no such candidate; the nearest one, with its score and the others kept
 *   status 'not-found' - the service answered and knows nothing like it
 * and 'unavailable' when the service did not answer at all. */
async function resolveName(name, row, state) {
  const asked = String(name).split(/\s+\d/)[0].slice(0, 60);
  const term = encodeURIComponent(asked);
  const result = await timedFetch(`https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${term}&maxEntries=8`, NAME_TIMEOUT_MS);
  if (!result.ok) {
    row.status = 'unavailable';
    state.steps.push({ step: 'rxnav-name', ok: false, detail: `${name}: ${result.status || 'no answer'}` });
    return;
  }
  const group = result.data && result.data.approximateGroup;
  const list = group && Array.isArray(group.candidate) ? group.candidate.filter((item) => item && item.rxcui) : [];
  const wanted = normaliseName(asked);
  const exact = list.find((item) => normaliseName(item.name) === wanted) || null;
  if (exact) {
    row.status = 'matched';
    row.rxcui = String(exact.rxcui);
    row.name = exact.name || asked;
    row.score = exact.score == null ? null : Number(exact.score);
    row.alternatives = [];
    state.steps.push({ step: 'rxnav-name', ok: true, detail: `${name}: ${row.rxcui}` });
    return;
  }
  if (list.length) {
    const nearest = list[0];
    row.status = 'closest';
    row.rxcui = String(nearest.rxcui);
    row.name = nearest.name || asked;
    row.score = nearest.score == null ? null : Number(nearest.score);
    row.alternatives = list.slice(1, 5).map((item) => ({
      rxcui: String(item.rxcui),
      name: item.name || '',
      score: item.score == null ? null : Number(item.score),
    }));
    state.steps.push({ step: 'rxnav-name', ok: true, detail: `${name}: closest ${row.rxcui}${row.score == null ? '' : ' score ' + row.score}, ${row.alternatives.length} other${row.alternatives.length === 1 ? '' : 's'}` });
    return;
  }
  row.status = 'not-found';
  state.steps.push({ step: 'rxnav-name', ok: true, detail: `${name}: no-match` });
}

async function runLookup(names, state, startedAt, budgetMs) {
  const remaining = () => budgetMs - (Date.now() - startedAt);
  await Promise.all(names.map((name) => {
    const row = state.rows.find((candidate) => candidate.input === name);
    return resolveName(name, row, state);
  }));

  /* A nearest candidate is used to look for interactions, because refusing to look would leave a
     person with nothing - but every interaction says which kind of name found it, so a guess is
     never read as a certainty. */
  const labels = state.rows.filter((row) => row.status === 'matched' || row.status === 'closest');
  if (labels.length < 2) {
    state.steps.push({ step: 'fda-interactions', ok: true, detail: 'skipped-fewer-than-two' });
    return;
  }
  if (remaining() <= 0) {
    state.steps.push({ step: 'fda-interactions', ok: false, detail: 'skipped-budget' });
    return;
  }

  const perLabel = Math.max(800, Math.min(LABEL_TIMEOUT_MS, Math.floor(remaining() / labels.length)));
  const labelResults = await Promise.all(labels.map(async (row) => {
    let label = await timedFetch(`https://api.fda.gov/drug/label.json?search=openfda.generic_name:%22${encodeURIComponent(row.name)}%22&limit=1`, perLabel);
    if (!label.ok || !label.data || !Array.isArray(label.data.results) || !label.data.results.length) {
      label = await timedFetch(`https://api.fda.gov/drug/label.json?search=openfda.substance_name:%22${encodeURIComponent(row.name)}%22&limit=1`, perLabel);
    }
    return { row, label };
  }));

  let checked = 0;
  for (const { row, label } of labelResults) {
    if (!label.ok || !label.data || !Array.isArray(label.data.results) || !label.data.results.length) {
      state.steps.push({ step: 'fda-label', ok: false, detail: `${row.name}: ${label.status || 'no result'}` });
      continue;
    }
    checked += 1;
    const record = label.data.results[0];
    const fields = ['drug_interactions', 'warnings', 'warnings_and_cautions'];
    const text = fields.map((f) => (Array.isArray(record[f]) ? record[f].join(' ') : '')).join(' ').replace(/\s+/g, ' ');
    for (const other of labels) {
      if (other === row) continue;
      const needle = String(other.name || '').split(/[\s/]/)[0];
      if (needle.length < 4) continue;
      const pattern = new RegExp('\\b' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      const hit = pattern.exec(text);
      if (!hit) continue;
      const from = Math.max(0, hit.index - 200);
      const to = Math.min(text.length, hit.index + 200);
      state.interactions.push({
        pair: [row.name, other.name],
        source: 'openFDA label for ' + row.name,
        excerpt: (from > 0 ? '... ' : '') + text.slice(from, to).trim().slice(0, 420),
        // Which of the two names was exact, and which was the nearest candidate to what was typed.
        matched: {
          [row.name]: row.status === 'matched' ? 'exact' : 'closest',
          [other.name]: other.status === 'matched' ? 'exact' : 'closest',
        },
      });
    }
    state.steps.push({ step: 'fda-label', ok: true, detail: `${row.name}: ${row.status}` });
  }
  state.steps.push({ step: 'fda-interactions', ok: checked > 0, detail: String(state.interactions.length) });
}

export async function lookupMedicines(names, { budgetMs = MEDICINE_BUDGET_MS } = {}) {
  const startedAt = Date.now();
  const list = names.slice(0, 6);
  const state = {
    rows: list.map((name) => ({ input: name, status: 'pending', rxcui: null, name: null })),
    steps: [],
    interactions: [],
  };

  // The wall. Every fetch inside has its own timeout, but a fetch that ignores an
  // abort would still hold the request open, so the lookup itself is raced against
  // the budget and answers with what it has.
  let timer = null;
  const deadline = new Promise((resolve) => { timer = setTimeout(() => resolve('deadline'), budgetMs); });
  let outcome = 'done';
  try {
    outcome = await Promise.race([runLookup(list, state, startedAt, budgetMs).then(() => 'done'), deadline]);
  } catch (error) {
    outcome = 'failed';
    state.steps.push({ step: 'medicines-lookup', ok: false, detail: String((error && error.message) || error) });
  } finally {
    clearTimeout(timer);
  }

  const timedOut = outcome !== 'done';
  if (timedOut) {
    for (const row of state.rows) {
      if (row.status === 'pending') row.status = 'unconfirmed';
    }
    state.steps.push({ step: 'medicines-budget', ok: false, detail: outcome === 'deadline' ? 'ran out of its budget' : 'the lookup failed' });
  }

  return {
    rows: state.rows,
    interactions: state.interactions.slice(0, 8),
    steps: state.steps,
    timed_out: timedOut,
    budget_ms: budgetMs,
    elapsed_ms: Date.now() - startedAt,
  };
}

/* ------------------------------------------------------------- prepared */

// Each lookup records the service that answered it, so the page can say where
// every line came from.
// A slow medicine check is delayed, not lost: after the case is answered, one
// retry runs in the background and writes its result into the case. It can only
// ever replace an unfinished check with a finished one, on a case no clinician has
// reviewed yet, so nothing partial ever arrives looking like a result.
export function lateMedicineMerge(record, meds, now) {
  if (!record || !meds) return null;
  if (meds.timed_out) return null;                                        // a partial check is not an answer
  const unfinished = record.medicines && (record.medicines.timed_out || record.medicines.pending);
  if (!unfinished) return null;                                           // nothing to repair
  if (record.review) return null;                                         // a clinician already decided on what they had
  return {
    ...record,
    medicines: { ...meds, late: Boolean(record.medicines.timed_out), completed_at: now },
    updated_at: now,
    provenance: [
      ...(record.provenance || []),
      {
        step: 'medicines-late',
        source: 'rxnav.nlm.nih.gov',
        at: now,
        ok: true,
        detail: 'the check finished after the case was sent; the interactions are confirmed now',
      },
    ],
  };
}

// The shape a case carries while the medicine check has not run yet. The page shows
// the case with this in it, so the case is on screen in a couple of hundred
// milliseconds instead of waiting for a lookup, and the check fills itself in
// afterwards.
export function deferredMedicines() {
  return {
    rows: [],
    interactions: [],
    steps: [{ step: 'medicines-deferred', ok: true, detail: 'the check runs after the case is answered' }],
    timed_out: false,
    pending: true,
  };
}

// One retry, off the request path. It re-reads the case before writing, because
// the person may have edited it or a clinician may have reviewed it in the
// meantime.
export async function scheduleMedicineRetry(env, id, waitUntil) {
  if (typeof waitUntil !== 'function') return false;
  waitUntil((async () => {
    try {
      const first = await getCase(env, id);
      if (!first || first.review || !first.medicines) return;
      if (!first.medicines.timed_out && !first.medicines.pending) return;
      const meds = await lookupMedicines(first.intake.meds, { budgetMs: 20000 });
      if (meds.timed_out) return;
      const fresh = await getCase(env, id);
      const merged = lateMedicineMerge(fresh, meds, new Date().toISOString());
      if (!merged) return;
      await putCase(env, merged);
    } catch { /* a delayed nicety must never become an error */ }
  })());
  return true;
}

export function medicineProvenance(steps, at) {
  return steps.map((step) => ({
    ...step,
    source: String(step.step).startsWith('fda') ? 'api.fda.gov' : 'rxnav.nlm.nih.gov',
    at,
  }));
}

export function completeness(intake, labs, images) {
  const missing = [];
  if (!intake.sex) missing.push('sex');
  if (!intake.onset) missing.push('onset');
  if (!intake.symptoms.length) missing.push('symptoms');
  if (!intake.worse && !intake.better) missing.push('triggers');
  if (!intake.meds.length) missing.push('meds');
  if (!intake.allergies) missing.push('allergies');
  if (!intake.history) missing.push('history');
  if (!labs.length) missing.push('labs');
  if (!images.length) missing.push('images');
  const total = 9;
  return { missing, filled: total - missing.length, total };
}

export async function validateImages(input) {
  if (!Array.isArray(input)) return [];
  if (input.length > 2) throw new BadInput('Two photographs is the limit for one case.', 'photos_limit');
  const out = [];
  for (const item of input) {
    const data = String((item && item.data) || '');
    if (!data) continue;
    const base64 = data.includes(',') ? data.split(',').pop() : data;
    if (base64.length > 700000) throw new TooLarge('Each photograph has to be under about half a megabyte after resizing.');
    let bytes;
    try {
      const binary = atob(base64);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    } catch {
      throw new BadInput('One photograph could not be read.', 'photo_unreadable');
    }
    const mime = sniff(bytes);
    if (!mime) throw new BadInput('Photographs have to be PNG or JPEG.');
    out.push({
      name: text(item && item.name, 80) || 'photograph',
      mime,
      bytes: bytes.length,
      width: Number(item && item.width) || null,
      height: Number(item && item.height) || null,
      sha256: await sha256Hex(bytes),
      data: bytes,
    });
  }
  return out;
}

function sniff(bytes) {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  return null;
}

/* Who may release a case, and what a reviewer may do with one. One constant, because the product
   rests on the answer and no route should decide it for itself.

   The assigned doctor releases: the AI drafts, and the specialist doctor reviews and approves
   before any of it appears to the patient. A reviewer holds a veto and an audit view - an
   additional permission after identity and licence verification - not a second key. Setting
   reviewerMayApprove to true would let a verified reviewer release a case with no doctor of the
   clinic having approved it: a different clinical claim and a different consent story, so it is a
   decision rather than a rewrite. */
export const RELEASE = Object.freeze({ reviewerMayApprove: false });

/* The release that lets a draft reach the patient, or null. A draft and a refusal both return null:
   the gate is about what is approved, not about what is not refused. */
export function releasedBy(record) {
  const release = record && record.release;
  if (!release || release.state !== 'approved') return null;
  if (release.role === 'doctor') return release;
  if (release.role === 'reviewer' && RELEASE.reviewerMayApprove) return release;
  return null;
}

/* The patient's payload. A draft no doctor has approved is absent from it, not hidden by the page
   that renders it: a field that is not in the payload cannot be rendered by a page that forgets to
   check. Every patient-facing route builds its case through this function, so the gate is the
   default and a clinician route has to ask for its own view by name. */
export function publicCase(record) {
  const copy = { ...record };
  if (!releasedBy(record)) delete copy.draft;
  delete copy.token_hash;
  if (copy.images) copy.images = copy.images.map(({ data, ...rest }) => rest);
  // The person's page shows who decided and when, and never the reviewer's address. A record
  // written before the reviewer identity existed may still carry one, so it is dropped here rather
  // than trusted to every page that renders the case.
  if (copy.review && copy.review.reviewer) {
    const { id, role, name } = copy.review.reviewer;
    copy.review = { ...copy.review, reviewer: { id, role, name } };
  }
  if (Array.isArray(copy.review_history)) {
    copy.review_history = copy.review_history.map((item) => (item && item.reviewer
      ? { ...item, reviewer: { id: item.reviewer.id, role: item.reviewer.role, name: item.reviewer.name } }
      : item));
  }
  return copy;
}

export function caseSummary(record) {
  const review = record.review || null;
  // A record written before the intake shape existed is still a record the queue has to list. One
  // malformed case must not take the whole waiting list down with a 500, which is what happened the
  // first time the release layer opened on staging: the seeded fixture had no intake at all.
  const intake = record.intake || {};
  return {
    id: record.id,
    created_at: record.created_at,
    updated_at: record.updated_at,
    status: record.status,
    main: intake.main,
    triage: record.triage ? record.triage.level : '',
    assessment: record.assessment ? record.assessment.severity_class : '',
    prescription: record.prescription ? record.prescription.status : '',
    appointment: intake.appointment || '',
    age: intake.age,
    sex: intake.sex,
    duration: intake.duration,
    severity: intake.severity,
    labs_flagged: record.labs && record.labs.counts ? record.labs.counts.low + record.labs.counts.high : 0,
    interactions: record.medicines ? record.medicines.interactions.length : 0,
    images: record.images ? record.images.length : 0,
    completeness: record.completeness,
    reviewer: review && review.reviewer ? { id: review.reviewer.id, role: review.reviewer.role, name: review.reviewer.name } : null,
    decision: review ? review.decision : null,
  };
}
