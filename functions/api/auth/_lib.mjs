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
import {
  SITE_ROLES, defaultRoleForSite, rolesForSite, selfServiceForSite, unverifiedForSite,
} from '../../../lib/atlas-roles.mjs';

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

/* Roles are per site, and they come from one table: lib/atlas-roles.mjs. A role exists where a
 * site really has two kinds of person - a clinic and a lab on DentaLoop, a patient, a clinic, a
 * doctor and a reviewer on HomzDoctor, four sides on Customs, an inventor and a researcher on
 * Innovator. GenoPedia and ProCAD have one kind of user today and therefore no roles: a label
 * with nothing behind it is worse than no label. */
export const ROLES = Object.fromEntries(Object.entries(SITE_ROLES)
  .filter(([, entry]) => entry.roles.length)
  .map(([tenant, entry]) => [tenant, entry.roles.slice()]));

/* A patient and a doctor may choose their side at signup; a reviewer may not. The role decides
 * who can make a clinical output count, so it is appointed by the owner after the account exists
 * and the licence is checked - never picked on a form.
 *
 * This list is deliberately narrower than ROLES: sign-up asks for a side only on the two sites
 * that have always asked, so adding a role to a site never changes what its sign-up form demands
 * or refuses. Everywhere else the side is chosen on the account page, after the account exists. */
export const SIGNUP_ROLES = { dentaloop: ['clinic', 'lab'], homzdoctor: ['patient', 'doctor'] };

export function rolesFor(tenantId) { return rolesForSite(tenantId); }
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

/* Accounts, memberships and provider links are rows in D1. Sessions, events, reset tokens and
 * pending links stay in KV above. The split exists for one reason: KV has no conditional put, so
 * "this address already has an account" was a read followed by a write, and two presses of the
 * button could both pass the read. A database refuses the second row. */
export function getAccountsDb(env) {
  const db = env && env.ATLAS_ACCOUNTS_DB;
  if (!db || typeof db.prepare !== 'function') throw new StoreMissing('accounts-db-not-configured');
  return db;
}

const USER_COLUMNS = 'id,email,name,org,salt,iterations,hash,epoch,created_at,verified_at,reset_at';
/* The same fields plus the address hash, which is what uniqueness is enforced on. */
const USER_INSERT_COLUMNS = 'id,email,email_hash,name,org,salt,iterations,hash,epoch,created_at,verified_at,reset_at';
const USER_INSERT_PLACEHOLDERS = '?,?,?,?,?,?,?,?,?,?,?,?';
function userFromRow(row) {
  if (!row) return null;
  return {
    id: row.id, email: row.email, name: row.name == null ? '' : row.name, org: row.org == null ? '' : row.org,
    salt: row.salt == null ? null : row.salt, iterations: row.iterations == null ? null : Number(row.iterations),
    hash: row.hash == null ? null : row.hash, epoch: Number(row.epoch || 0),
    created_at: row.created_at, verified_at: row.verified_at == null ? null : row.verified_at,
    ...(row.reset_at ? { reset_at: row.reset_at } : {}),
  };
}
/* The role row, in the shape the routes already read. joined_at keeps its name on the way out so
 * a page that shows "member since" does not need to learn a new word; the column is first_used_at
 * because that is what it now means. */
const roleFromRow = (row) => row ? {
  tenant: row.tenant, user_id: row.user_id, role: row.role, status: row.status,
  licence_no: row.licence_no, licence_country: row.licence_country,
  verified_at: row.verified_at, verified_by: row.verified_by, joined_at: row.first_used_at,
} : null;

/* A constraint failure is the answer, not an accident: it means the address is taken. Anything
 * else is a real error and must not be turned into a friendly sentence. */
export function isEmailTaken(error) {
  return /UNIQUE constraint failed: users\.email_hash/i.test(String(error && error.message));
}

export function guard(error) {
  if (error instanceof StoreMissing) {
    return fail(503, 'storage_unavailable',
      'Accounts are not available right now. Nothing has been deleted: ask the site owner to restore the binding.');
  }
  /* The account routes answer in their own words. They used to fall through to the case service's
   * catch-all, so a failed sign-in read "The case service could not finish this request" - a
   * sentence about a different product, on a page that has nothing to do with a case. */
  const reference = 'AC-' + randomId().slice(0, 8).toUpperCase() + '-SRV';
  console.error('auth: unhandled ' + reference, (error && error.name) || 'Error', (error && error.message) || '');
  return json({ error: 'server_error', message: 'The account service could not finish this request. Nothing was changed.', reference }, 500);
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

/* Read-both: while the migration window is open a row that D1 has not got yet is still read from
 * KV, so a sign-in that lands mid-move works. The KV side is read-only here and is removed with
 * the window. */
async function legacyByEmail(env, hash) {
  try {
    const id = await getKV(env).get(emailKey(hash));
    if (!id) return null;
    return await legacyById(env, id);
  } catch { return null; }
}
async function legacySession(env, tenant, sid) {
  try {
    const raw = await getKV(env).get(sessionKey(tenant, sid));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

async function legacyById(env, id) {
  try {
    const raw = await getKV(env).get(userKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function findUserByEmail(env, email) {
  const hash = await sha256Hex(String(email || '').trim().toLowerCase());
  /* A missing binding must not take sign-in down with it. Reads fall back to what KV still holds -
     during the migration window that is every account - and only a write that needs the database
     refuses. On 25 December the database could not be created at all: the account is at D1's
     ten-database limit, so a build carrying this without the binding would have answered 503 to
     every sign-in on six sites. */
  let row = null;
  try {
    row = await getAccountsDb(env).prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email_hash = ?`).bind(hash).first();
  } catch (error) {
    if (!(error instanceof StoreMissing)) throw error;
  }
  if (row) return userFromRow(row);
  return legacyByEmail(env, hash);
}

export async function findUserById(env, id) {
  let row = null;
  try {
    row = await getAccountsDb(env).prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(String(id || '')).first();
  } catch (error) {
    if (!(error instanceof StoreMissing)) throw error;
  }
  if (row) return userFromRow(row);
  return legacyById(env, id);
}

/* Whether the store holds any account at all. A sign-in page that answers "wrong
   password" when no account has ever been created tells the person they mistyped
   something, which is not what happened. */
export async function accountsExist(env) {
  let row = null;
  try {
    row = await getAccountsDb(env).prepare('SELECT id FROM users LIMIT 1').first();
  } catch (error) {
    if (!(error instanceof StoreMissing)) throw error;
  }
  if (row) return true;
  try {
    const page = await getKV(env).list({ prefix: 'user:', limit: 1 });
    if (!Array.isArray(page?.keys)) return null;
    return page.keys.length ? true : (page.list_complete === false ? null : false);
  } catch { return null; } // A LIST failure cannot establish an empty store.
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

/* Upsert by id. A different account already holding the address is a constraint failure, which
 * is what makes the second sign-up impossible rather than merely unlikely. */
export async function putUser(env, user) {
  const emailHash = await sha256Hex(normaliseEmail(user.email));
  await getAccountsDb(env).prepare(
    `INSERT INTO users (${USER_INSERT_COLUMNS}) VALUES (${USER_INSERT_PLACEHOLDERS})
     ON CONFLICT(id) DO UPDATE SET email=excluded.email, email_hash=excluded.email_hash,
       name=excluded.name, org=excluded.org, salt=excluded.salt, iterations=excluded.iterations,
       hash=excluded.hash, epoch=excluded.epoch, verified_at=excluded.verified_at,
       reset_at=excluded.reset_at`
  ).bind(
    user.id, user.email, emailHash, user.name == null ? null : user.name, user.org == null ? null : user.org,
    user.salt == null ? null : user.salt, user.iterations == null ? null : Number(user.iterations),
    user.hash == null ? null : user.hash, Number(user.epoch || 0), user.created_at,
    user.verified_at == null ? null : user.verified_at, user.reset_at == null ? null : user.reset_at,
  ).run();
  return user;
}

/* The account and the membership it was made for, in one transaction. A D1 batch is all-or-
 * nothing, so an account cannot exist without the membership it signed up for. */
export async function createAccount(env, user, tenant, role = null, extra = {}) {
  const db = getAccountsDb(env);
  const emailHash = await sha256Hex(normaliseEmail(user.email));
  const siteRole = role ? {
    tenant, user_id: user.id, role, status: statusFor(role),
    licence_no: null, licence_country: null, verified_at: null, verified_by: null,
    joined_at: new Date().toISOString(), ...extra,
  } : null;
  try {
    await db.batch([
      db.prepare(`INSERT INTO users (${USER_INSERT_COLUMNS}) VALUES (${USER_INSERT_PLACEHOLDERS})`).bind(
        user.id, user.email, emailHash, user.name == null ? null : user.name, user.org == null ? null : user.org,
        user.salt == null ? null : user.salt, user.iterations == null ? null : Number(user.iterations),
        user.hash == null ? null : user.hash, Number(user.epoch || 0), user.created_at,
        user.verified_at == null ? null : user.verified_at, user.reset_at == null ? null : user.reset_at,
      ),
      ...(siteRole ? [db.prepare(`INSERT INTO site_roles (tenant,user_id,role,status,licence_no,licence_country,verified_at,verified_by,first_used_at)
                  VALUES (?,?,?,?,?,?,?,?,?)`).bind(
        siteRole.tenant, siteRole.user_id, siteRole.role, siteRole.status,
        siteRole.licence_no, siteRole.licence_country, siteRole.verified_at, siteRole.verified_by,
        siteRole.joined_at,
      )] : []),
    ]);
  } catch (error) {
    if (isEmailTaken(error)) {
      const taken = new Error('email-taken');
      taken.code = 'email_taken';
      throw taken;
    }
    throw error;
  }
  return { user, role: siteRole };
}

/* The owner's list: every account, and how many sites it is a member of. One query, where KV
 * needed a listing of every key and a read per record. */
export async function listAccounts(env) {
  const result = await getAccountsDb(env).prepare(
    `SELECT u.id, u.email, u.name, u.created_at, COUNT(r.tenant) AS sites, GROUP_CONCAT(r.tenant) AS tenants
       FROM users u LEFT JOIN site_roles r ON r.user_id = u.id
      GROUP BY u.id ORDER BY u.created_at`
  ).all();
  return (result.results || []).map((row) => ({
    id: row.id, email: row.email, name: row.name || '', created_at: row.created_at,
    sites: Number(row.sites || 0), tenants: row.tenants ? String(row.tenants).split(',') : [],
  }));
}

/* ------------------------------------------------------------- google config */

/* One place that says which variables hold the Google sign-in configuration, so the page and
 * the route cannot disagree. The site-specific names are the ones the Pages project already
 * carries for Firebase; the generic names are an override for a deployment that has not got
 * them yet. Two copies of a project id is how one of them goes stale, so the specific name
 * wins and the generic one is only a fallback. */
/* Three groups of names, and a tuple is taken whole from one of them or not at all.
 *
 *   site-specific  ATLAS_PROD_GOOGLE_CLIENT_ID_<SITE>, ATLAS_PROD_FIREBASE_PROJECT_ID_<SITE>,
 *                  ATLAS_PROD_FIREBASE_WEB_API_KEY_<SITE>
 *   canonical      ATLAS_GOOGLE_CLIENT_ID, ATLAS_GOOGLE_FIREBASE_PROJECT, ATLAS_GOOGLE_FIREBASE_KEY
 *   legacy         ATLAS_PROD_GOOGLE_CLIENT_ID, ATLAS_PROD_FIREBASE_PROJECT_ID,
 *                  ATLAS_PROD_FIREBASE_WEB_API_KEY
 *
 * The first group with any value set decides the answer. If it is not complete, the answer is empty -
 * the next group is not consulted, because a client id from one project with a project id from
 * another signs a person into a project whose tokens this site cannot verify. A partial improvement
 * that fell back per value was reviewed and rejected for exactly that reason: a canonical project with
 * a legacy key is a mixture, not a configuration. */
export function googleConfig(env, tenantId) {
  const suffix = String(tenantId || '').toUpperCase();
  const value = (name) => String((env && env[name]) || '').trim();
  const empty = { clientId: '', projectId: '', webApiKey: '' };
  /* The six sites are named here, so a tenant that is not one of them is never answered with whatever
     generic configuration happens to be set. Nothing is routed by resemblance. */
  const SITES = ['CUSTOMS', 'DENTALOOP', 'GENOPEDIA', 'HOMZDOCTOR', 'INNOVATOR', 'PROCAD'];
  if (!SITES.includes(suffix)) return empty;

  const groups = [
    {
      clientId: value('ATLAS_PROD_GOOGLE_CLIENT_ID_' + suffix),
      projectId: value('ATLAS_PROD_FIREBASE_PROJECT_ID_' + suffix),
      webApiKey: value('ATLAS_PROD_FIREBASE_WEB_API_KEY_' + suffix),
    },
    {
      clientId: value('ATLAS_GOOGLE_CLIENT_ID'),
      projectId: value('ATLAS_GOOGLE_FIREBASE_PROJECT'),
      webApiKey: value('ATLAS_GOOGLE_FIREBASE_KEY'),
    },
    {
      clientId: value('ATLAS_PROD_GOOGLE_CLIENT_ID'),
      projectId: value('ATLAS_PROD_FIREBASE_PROJECT_ID'),
      webApiKey: value('ATLAS_PROD_FIREBASE_WEB_API_KEY'),
    },
  ];

  for (const group of groups) {
    const present = Boolean(group.clientId || group.projectId || group.webApiKey);
    if (!present) continue;
    const complete = Boolean(group.clientId && group.projectId && group.webApiKey);
    return complete ? group : empty;
  }
  return empty;
}

/* --------------------------------------------------------- provider links */

export async function findUserByProvider(env, provider, projectId, subject) {
  const row = await getAccountsDb(env).prepare(
    'SELECT user_id FROM provider_links WHERE provider = ? AND project_id = ? AND subject = ?'
  ).bind(String(provider), String(projectId), String(subject || '')).first();
  if (row) return findUserById(env, row.user_id);
  try {
    const id = await getKV(env).get(providerKey(provider, projectId, String(subject || '')));
    return id ? await legacyById(env, id) : null;
  } catch { return null; }
}

/* The first link wins. An identity is never silently moved from one account to another: the
 * route that offers the connection asks the person first, and this refuses to overwrite. */
export async function linkProvider(env, provider, projectId, subject, userId, email = null) {
  await getAccountsDb(env).prepare(
    `INSERT INTO provider_links (provider,project_id,subject,user_id,email,linked_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(provider,project_id,subject) DO NOTHING`
  ).bind(String(provider), String(projectId), String(subject || ''), String(userId),
    email ? normaliseEmail(email) : null, new Date().toISOString()).run();
}

/* Which identities this account already carries on one project. The question "is this account
 * connected to a different Google account?" is a query on the links, not a field on the person:
 * the field could only ever hold one, and a subject means nothing outside its project. */
export async function providerLinksForAccount(env, userId, projectId) {
  const result = await getAccountsDb(env).prepare(
    'SELECT provider,project_id,subject,user_id,email,linked_at FROM provider_links WHERE user_id = ? AND project_id = ?'
  ).bind(String(userId), String(projectId)).all();
  return result.results || [];
}

/* ------------------------------------------------------------- site roles */

export const getMembership = getSiteRole;
export const addMembership = addSiteRole;
export const verifyMembership = verifySiteRole;

export async function getSiteRole(env, tenant, userId) {
  const row = await getAccountsDb(env).prepare(
    'SELECT tenant,user_id,role,status,licence_no,licence_country,verified_at,verified_by,first_used_at FROM site_roles WHERE tenant = ? AND user_id = ?'
  ).bind(String(tenant), String(userId)).first();
  if (row) return roleFromRow(row);
  try {
    const raw = await getKV(env).get(memberKey(tenant, userId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/* A clinician starts unverified and a patient does not: there is nothing to check about a person
 * joining to see their own cases, and there is a licence and an identity to check before a doctor
 * or a reviewer may release one. The state lives on the membership, so a route that asks "may this
 * account approve?" has one place to look. */
export const UNVERIFIED_ROLES = Object.freeze([...new Set(Object.keys(SITE_ROLES)
  .flatMap((tenant) => unverifiedForSite(tenant)))]);
export const MEMBERSHIP_STATUS = Object.freeze({ invited: 'invited', active: 'active', suspended: 'suspended' });

export function statusFor(role) {
  return UNVERIFIED_ROLES.includes(role) ? MEMBERSHIP_STATUS.invited : MEMBERSHIP_STATUS.active;
}
export function isVerifiedMember(membership) {
  return Boolean(membership && membership.status === MEMBERSHIP_STATUS.active);
}

/* The roles a person may choose for themselves, on every site that has sides. A reviewer is never
 * among them: a role that decides who may make a clinical output count is appointed by the owner,
 * and this list is also what stops a page from overwriting such an appointment. A site with no
 * entry here has one kind of account, and the role route says so instead of guessing. */
export const SELF_SERVICE_ROLES = Object.freeze(Object.fromEntries(Object.entries(SITE_ROLES)
  .filter(([, entry]) => entry.self.length)
  .map(([tenant, entry]) => [tenant, entry.self.slice()])));

/* Change the side a person is on, from the page, with no owner in the loop. The licence is a claim
 * the owner checks, so choosing doctor lands the account unverified rather than active. */
export async function setSiteRole(env, tenant, userId, role, extra = {}) {
  const allowed = SELF_SERVICE_ROLES[tenant] || [];
  if (!allowed.includes(role)) return null;
  const record = {
    tenant, user_id: userId, role, status: statusFor(role),
    licence_no: null, licence_country: null, verified_at: null, verified_by: null,
    joined_at: new Date().toISOString(), ...extra,
  };
  await getAccountsDb(env).prepare(
    `INSERT INTO site_roles (tenant,user_id,role,status,licence_no,licence_country,verified_at,verified_by,first_used_at)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(tenant,user_id) DO UPDATE SET role=excluded.role, status=excluded.status,
       licence_no=excluded.licence_no, licence_country=excluded.licence_country,
       verified_at=NULL, verified_by=NULL`
  ).bind(record.tenant, record.user_id, record.role, record.status, record.licence_no,
    record.licence_country, record.verified_at, record.verified_by, record.joined_at).run();
  return getSiteRole(env, tenant, userId);
}

/* One role per account per site, enforced by the primary key. Adding one that exists returns the
 * one that is there rather than replacing it: a person using a site twice does not change the side
 * they picked the first time, and a role is never silently upgraded. */
export async function addSiteRole(env, tenant, userId, role = 'member', extra = {}) {
  const record = {
    tenant, user_id: userId, role,
    status: statusFor(role),
    licence_no: null, licence_country: null,
    verified_at: null, verified_by: null,
    joined_at: new Date().toISOString(),
    ...extra,
  };
  await getAccountsDb(env).prepare(
    `INSERT INTO site_roles (tenant,user_id,role,status,licence_no,licence_country,verified_at,verified_by,first_used_at)
     VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant,user_id) DO NOTHING`
  ).bind(record.tenant, record.user_id, record.role, record.status, record.licence_no,
    record.licence_country, record.verified_at, record.verified_by, record.joined_at).run();
  return (await getMembership(env, tenant, userId)) || record;
}

/* The one writer of "this account has been checked". Called by the owner-only route and by nothing
 * else: a clinician cannot verify themselves, and no session route may reach it. */
export async function verifySiteRole(env, tenant, userId, details = {}) {
  const membership = await getMembership(env, tenant, userId);
  if (!membership) return null;
  if (!UNVERIFIED_ROLES.includes(membership.role)) return null;
  const licenceNo = String(details.licence_no || membership.licence_no || '').slice(0, 40) || null;
  const licenceCountry = String(details.licence_country || membership.licence_country || '').trim().slice(0, 40) || null;
  const verifiedAt = new Date().toISOString();
  const verifiedBy = String(details.by || 'owner').slice(0, 40);
  await getAccountsDb(env).prepare(
    `UPDATE site_roles SET status = ?, licence_no = ?, licence_country = ?, verified_at = ?, verified_by = ?
      WHERE tenant = ? AND user_id = ? AND role IN (${UNVERIFIED_ROLES.map(() => '?').join(',')})`
  ).bind(MEMBERSHIP_STATUS.active, licenceNo, licenceCountry, verifiedAt, verifiedBy,
    String(tenant), String(userId), ...UNVERIFIED_ROLES).run();
  return getMembership(env, tenant, userId);
}

/* --------------------------------------------------- the account's KV keys */

/* One row per KV key that belongs to an account, written where the key is written. This is what
 * makes a delete a lookup: the alternative is listing the namespace, and a list per prefix per
 * delete is how KV List operations reached 747 of the 1,000 free daily allowance. A D1 write costs
 * nothing that is scarce (100,000 a day); a KV list does. */
export async function rememberKey(env, userId, key, kind) {
  try {
    await getAccountsDb(env).prepare(
      'INSERT INTO account_keys (user_id, key, kind, created_at) VALUES (?,?,?,?) ON CONFLICT(user_id, key) DO NOTHING'
    ).bind(String(userId), String(key), String(kind), new Date().toISOString()).run();
  } catch {
    /* A key that was not indexed is found by the fallback sweep in deleteAccount. Failing a
       sign-in or an event because the index could not be written would be worse than a slower
       delete. */
  }
}

export async function forgetKey(env, userId, key) {
  try {
    await getAccountsDb(env).prepare('DELETE FROM account_keys WHERE user_id = ? AND key = ?').bind(String(userId), String(key)).run();
  } catch { /* the row is harmless if it stays: the delete tolerates a key that is already gone */ }
}

/* ------------------------------------------------------- confirming an address */

export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

/* The challenge is a row, so claiming it is one conditional write and cannot be done twice. The
 * token itself is never stored: only its sha256, the same rule as a reset link. */
export async function issueEmailChallenge(env, user, { now = Date.now(), token = resetToken(), purpose = 'verify' } = {}) {
  const hash = await sha256Hex(token);
  const expiresAt = new Date(now + VERIFY_TTL_MS).toISOString();
  await getAccountsDb(env).prepare(
    `INSERT INTO email_challenges (token_hash, user_id, email, purpose, created_at, expires_at, used_at)
     VALUES (?,?,?,?,?,?,NULL) ON CONFLICT(token_hash) DO NOTHING`
  ).bind(hash, String(user.id), normaliseEmail(user.email), purpose, new Date(now).toISOString(), expiresAt).run();
  return { token, hash, expiresAt };
}

/* Claim it, and mark the account confirmed in the same breath. Returns the code the page shows. */
export async function redeemEmailChallenge(env, { token, now = Date.now() }) {
  const db = getAccountsDb(env);
  const given = String(token || '').trim();
  if (!given) return { ok: false, code: 'token_missing' };
  const hash = await sha256Hex(given);
  const claimed = await db.prepare(
    'UPDATE email_challenges SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'
  ).bind(new Date(now).toISOString(), hash, new Date(now).toISOString()).run();
  const changed = Number((claimed && claimed.meta && claimed.meta.changes) || 0);
  if (changed === 0) {
    const row = await db.prepare('SELECT used_at, expires_at FROM email_challenges WHERE token_hash = ?').bind(hash).first();
    if (row && row.used_at) return { ok: false, code: 'token_not_usable' };
    if (row) return { ok: false, code: 'token_expired' };
    return { ok: false, code: 'token_not_usable' };
  }
  const row = await db.prepare('SELECT user_id, email FROM email_challenges WHERE token_hash = ?').bind(hash).first();
  const user = await findUserById(env, row.user_id);
  if (!user) return { ok: false, code: 'token_not_usable' };
  await putUser(env, { ...user, verified_at: new Date(now).toISOString() });
  return { ok: true, code: 'verified', email: user.email };
}

/* --------------------------------------------------------- deleting an account */

/* What a deletion removes, in the order it is removed. Everything that names the account goes:
 * the row (which takes the role rows and the provider links with it), the sessions on every site,
 * the usage events that carry the account, the outstanding reset tokens and any pending Google
 * link. What is left is nothing that identifies the person, and the counts are returned so the
 * page can say what happened rather than "deleted".
 *
 * Cost, said plainly: this reads every session, event and reset key in the namespace, because KV
 * has no query and the account id is inside the value. At pilot size that is a few hundred reads;
 * it is not a per-request path and it is the only way to be sure the account is gone. */
export async function deleteAccount(env, userId, tenant) {
  const db = getAccountsDb(env);
  const kv = getKV(env);
  const removed = { roles: 0, links: 0, sessions: 0, events: 0, resetTokens: 0, pendingLinks: 0, intents: 0, swept: false };

  const user = await findUserById(env, userId);
  const linkRows = (await db.prepare('SELECT provider, project_id, subject FROM provider_links WHERE user_id = ?').bind(userId).all()).results || [];
  const roleRows = (await db.prepare('SELECT tenant FROM site_roles WHERE user_id = ?').bind(userId).all()).results || [];
  removed.roles = roleRows.length;
  removed.links = linkRows.length;

  /* The KV mirrors of the account itself go first: the user record, the email index, the provider
   * links and the membership rows. They are what the read-both window falls back to, so leaving
   * them behind means a deleted account still resolves - which is the defect the audit found. This
   * is a handful of deletes, not a list. */
  if (user) {
    await kv.delete(userKey(userId));
    await kv.delete(emailKey(await sha256Hex(normaliseEmail(user.email))));
  }
  for (const link of linkRows) await kv.delete(providerKey(link.provider, link.project_id, link.subject));
  for (const role of roleRows) await kv.delete(memberKey(role.tenant, userId));

  /* Sessions and reset tokens are rows now, so they are deleted with the account rather than
   * looked for in KV. */
  const sessionsGone = await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  removed.sessions = Number((sessionsGone && sessionsGone.meta && sessionsGone.meta.changes) || 0);
  await db.prepare('DELETE FROM reset_tokens WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM site_roles WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM provider_links WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();

  /* The indexed path: one query, then a delete per key the account owns. No lists at all. */
  const indexed = await db.prepare('SELECT key, kind FROM account_keys WHERE user_id = ?').bind(userId).all();
  const rows = indexed.results || [];
  for (const row of rows) {
    await kv.delete(row.key);
    if (String(row.kind).startsWith('event')) removed.events += 1;
    else if (row.kind === 'reset') removed.resetTokens += 1;
    else if (row.kind === 'linkpending') removed.pendingLinks += 1;
    else if (row.kind === 'gintent') removed.intents += 1;
  }
  await db.prepare('DELETE FROM account_keys WHERE user_id = ?').bind(userId).run();

  /* The fallback, for an account created before the index existed: no rows means no record of its
   * keys, so this one account is swept. It is the only path that lists, it is marked in the result,
   * and it disappears as the old accounts go. Intents are matched by account, never by tenant: an
   * intent in the same tenant may belong to somebody else. */
  if (!rows.length) {
    removed.swept = true;
    const sweep = async (prefix, match) => {
      let cursor;
      let count = 0;
      do {
        const page = await kv.list({ prefix, cursor });
        for (const entry of page.keys || []) {
          const raw = await kv.get(entry.name);
          if (!raw) continue;
          let record;
          try { record = JSON.parse(raw); } catch { continue; }
          if (!match(record)) continue;
          await kv.delete(entry.name);
          count += 1;
        }
        cursor = page.list_complete === false ? page.cursor : undefined;
      } while (cursor);
      return count;
    };
    removed.sessions = await sweep('session:', (record) => record.user_id === userId);
    removed.resetTokens = await sweep('accreset:', (record) => record.user_id === userId);
    removed.pendingLinks = await sweep('linkpending:', (record) => record.user_id === userId);
    removed.events = await sweep('event:', (record) => record.user_id === userId);
    removed.intents = await sweep(`gintent:${tenant}:`, (record) => record.user_id === userId);
  }

  return { ...removed, deleted: true };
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
  const sid = randomId();
  const now = Date.now();
  await getAccountsDb(env).prepare(
    `INSERT INTO sessions (sid_hash, tenant, user_id, epoch, created_at, last_seen, revoked_at, expires_at)
     VALUES (?,?,?,?,?,?,NULL,?)`
  ).bind(
    await sha256Hex(sid), String(tenant), String(user.id), Number(user.epoch || 0),
    new Date(now).toISOString(), new Date(now).toISOString(),
    new Date(now + SESSION_DAYS * 86400000).toISOString(),
  ).run();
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
/* The session, without asking whether the account is a member of this site. Sign-in issues one
 * to an account that has not joined yet, because joining is now something the person does from
 * the account page; every route that reads or writes a site's data uses currentUser below, which
 * still refuses without a membership. */
export async function sessionFor(env, request, tenant) {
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
  /* The session row, and the one operation KV cannot do: the renewal is a conditional UPDATE that
   * only lands while the session is not revoked, and the number of rows it changed is the answer.
   * A logout that lands between this read and this write wins, so a refresh already in flight
   * cannot bring a revoked session back. */
  const db = getAccountsDb(env);
  const sidHash = await sha256Hex(claims.sid);
  const row = await db.prepare(
    'SELECT sid_hash, tenant, user_id, epoch, created_at, last_seen, revoked_at, expires_at FROM sessions WHERE sid_hash = ?'
  ).bind(sidHash).first();
  if (!row) {
    /* A session issued before this table existed: promote it once, then it is D1's. The identity
     * comes from one source or the session is refused. The record names a user and the cookie names
     * a subject, and they can disagree - a stale record, a rewritten cookie - and a row that says
     * one person while the session answers as another is worse than no session: account deletion
     * removes sessions by user_id, so the wrong person's session would be the one that goes. */
    const legacy = await legacySession(env, tenant, claims.sid);
    if (!legacy) return null;
    if (String(legacy.user_id) !== String(claims.sub)) return null;
    await db.prepare(
      `INSERT INTO sessions (sid_hash, tenant, user_id, epoch, created_at, last_seen, revoked_at, expires_at)
       VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(sid_hash) DO NOTHING`
    ).bind(sidHash, tenant, String(legacy.user_id), Number(claims.ep || 0), legacy.created_at,
      legacy.last_seen || legacy.created_at, legacy.revoked_at || null,
      new Date(Date.parse(legacy.created_at || '') + SESSION_DAYS * 86400000).toISOString()).run();
    /* The KV record goes now that D1 holds the session. Leaving it behind is what would let a
     * revoked session come back: the row is the record, and any future revoke-by-delete - a
     * cleanup, a prune, a migration - would find this key still there and promote the session
     * again on the next request. Deleting it here costs one write per session, once, and it is
     * the difference between "revoked" and "revoked until someone tidies the rows". */
    try { await getKV(env).delete(sessionKey(tenant, claims.sid)); } catch { /* already gone */ }
    return sessionFor(env, request, tenant);
  }
  /* The row and the cookie must name the same person. A row whose user_id is not the cookie's
   * subject is a session that cannot say whose it is - the row is what deletion and the counts act
   * on, the cookie is who the request would answer as, and a session that resolves as one person
   * while its row names another lets one account's action reach another account's session. A
   * session written by issueSession always agrees with itself; anything else is refused. */
  if (String(row.user_id) !== String(claims.sub)) return null;
  /* And the row must name this site. One account spans all six by design, so the person on the
   * wrong tenant is not a stranger - which is exactly why the session must not resolve across
   * tenants: the row is the record of where the session was minted, and a request for one site
   * answered by another site's session is a session that authenticates something it was never
   * issued for. The role is read from the database for the requested site, so this is not a
   * privilege leak today; it is the authentication that must not happen, and it is one comparison
   * away from being the other thing if a route ever trusts the session's tenant. */
  if (String(row.tenant) !== String(tenant)) return null;
  if (row.revoked_at) return null;
  if (Date.parse(row.expires_at || '') <= Date.now()) return null;
  const created = Date.parse(row.created_at || '') || 0;
  const seen = Date.parse(row.last_seen || '') || created;
  /* The idle window, enforced here because this is the only place every authenticated request
   * passes through. A session that has gone quiet is ended rather than left to its absolute expiry,
   * and the revoke is conditional so it cannot overwrite one that already happened. */
  if (!seen || Date.now() - seen > ACCOUNT_IDLE_HOURS * 3600 * 1000) {
    await db.prepare('UPDATE sessions SET revoked_at = ? WHERE sid_hash = ? AND revoked_at IS NULL')
      .bind(new Date().toISOString(), sidHash).run();
    return null;
  }
  /* Sliding the window costs a write, so it is done at most once a minute per session rather than
   * on every request. If the session was revoked while this request was in flight the update
   * changes nothing, and this request is treated as signed out. */
  if (Date.now() - seen > 60000 && created) {
    const renewed = await db.prepare(
      'UPDATE sessions SET last_seen = ? WHERE sid_hash = ? AND revoked_at IS NULL'
    ).bind(new Date().toISOString(), sidHash).run();
    const changed = Number((renewed && renewed.meta && renewed.meta.changes) || 0);
    if (changed === 0) return null;
  }
  const session = {
    sid: claims.sid, tenant: row.tenant, user_id: row.user_id,
    created_at: row.created_at, last_seen: row.last_seen, revoked_at: row.revoked_at,
  };
  const user = await findUserById(env, claims.sub);
  if (!user) return null;
  if (Number(claims.ep || 0) !== Number(user.epoch || 0)) return null;
  const membership = await getMembership(env, tenant, user.id);
  return { user, membership, session };
}

export const currentSession = sessionFor;

/* Which side of a site a person is on when they have not said. HomzDoctor's common case is a
 * patient looking at their own record, so that is what an unchosen account is; DentaLoop has no
 * default, because a clinic and a lab see different cases and guessing would show a person the
 * wrong one. The four sites with one role never ask. */
export const DEFAULT_ROLE = Object.freeze(Object.fromEntries(Object.entries(SITE_ROLES)
  .filter(([, entry]) => entry.fallback)
  .map(([tenant, entry]) => [tenant, entry.fallback])));

/* Signed in is in. On the four single-role sites there is no row to look for and none is made: the
 * session is the whole answer. On HomzDoctor an unchosen account is a patient, which is written
 * once so a doctor path is a deliberate change rather than a guess. DentaLoop has no default: a
 * clinic and a lab see different cases, so a session there is signed in without a side until the
 * person picks one, and the routes that need a side refuse rather than assume. */
export async function currentUser(env, request, tenant) {
  const who = await sessionFor(env, request, tenant);
  if (!who) return null;
  if (who.membership) return who;
  const fallback = DEFAULT_ROLE[tenant];
  if (!fallback) return who;
  return { ...who, membership: await addSiteRole(env, tenant, who.user.id, fallback) };
}

export async function revokeSession(env, request, tenant) {
  const raw = readCookie(request, cookieName(tenant));
  if (!raw) return false;
  const [payload, signature] = raw.split('.');
  if (!payload || !signature) return false;
  /* The signature is checked before anything is written. Without this, any cookie a caller can
   * plant - unsigned, tampered, or carried over from another site or a device backup - names a
   * session it does not hold, and the conditional write below would spend it. Revocation is the
   * one write that has to trust nothing the caller sent. */
  const secret = await sessionSecret(env);
  if (!(await verify(secret, payload, signature))) return false;
  let claims;
  try { claims = JSON.parse(new TextDecoder().decode(fromB64url(payload))); } catch { return false; }
  if (!claims || !claims.sid) return false;
  if (claims.tenant !== tenant) return false;
  const sidHash = await sha256Hex(claims.sid);
  /* One conditional write, and its row count is whether this call was the one that revoked it.
   * A session already revoked stays revoked: the second call reports false rather than renewing
   * anything. The tenant is part of the condition, not only the cookie name: a session belongs to
   * one site, and a write that matched on the session id alone could revoke another site's. */
  const result = await getAccountsDb(env).prepare(
    'UPDATE sessions SET revoked_at = ? WHERE sid_hash = ? AND tenant = ? AND revoked_at IS NULL'
  ).bind(new Date().toISOString(), sidHash, String(tenant)).run();
  const changed = Number((result && result.meta && result.meta.changes) || 0);
  let revoked = changed > 0;
  if (!revoked) {
    /* No row means a session issued before the move, and the UPDATE above matched nothing. The only
     * thing that would end it is deleting the KV key, and a revocation that lives only as long as
     * the key it revokes is not a revocation: the key survives a failed delete, and anything that
     * reads it again brings the session back. So the tombstone is written here and it outlives the
     * key. Do not delete these rows as clutter - they are the revocation. */
    const legacy = await legacySession(env, tenant, claims.sid);
    if (legacy) {
      const createdAt = legacy.created_at || new Date().toISOString();
      await getAccountsDb(env).prepare(
        `INSERT INTO sessions (sid_hash, tenant, user_id, epoch, created_at, last_seen, revoked_at, expires_at)
         VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(sid_hash) DO UPDATE SET revoked_at = excluded.revoked_at`
      ).bind(sidHash, tenant, String(legacy.user_id || claims.sub), Number(claims.ep || 0), createdAt,
        legacy.last_seen || createdAt, new Date().toISOString(),
        new Date(Date.parse(createdAt) + SESSION_DAYS * 86400000).toISOString()).run();
      revoked = true;
    }
  }
  try { await getKV(env).delete(sessionKey(tenant, claims.sid)); } catch { /* the tombstone is what ends it */ }
  return revoked;
}

/* ------------------------------------------------------------- attempt limits */

/* The routes a person can guess at, and how often. Sign-in is the one brute force lands on, reset
 * is the one that mails or issues links, and the verification route redeems a token - all three
 * are answered with 429 and a Retry-After when a window is spent, which is a fact a person can act
 * on, unlike a plain refusal. */
export const AUTH_LIMITS = Object.freeze({
  signin: { limit: 10, windowMs: 10 * 60 * 1000 },
  reset: { limit: 5, windowMs: 60 * 60 * 1000 },
  verify: { limit: 10, windowMs: 60 * 60 * 1000 },
});

/* The key is a hash of the client address, the route and the tenant, with the deployment's own salt
 * when one is bound. Never the address being tried: that would turn the limiter into an oracle for
 * which addresses exist, and would let one person lock another out by failing their address. The
 * raw address is never stored - only this hash, which cannot be walked back to an address without
 * the salt. */
export async function attemptKey(env, request, route, tenant) {
  const salt = String((env && env.ATLAS_LIMIT_SALT) || 'atlas-limits');
  return sha256Hex([salt, clientKey(request), String(route), String(tenant || '')].join('|'));
}

/* Count this attempt and say whether it may proceed. The write is one upsert, so two requests in
 * the same instant cannot both read "under the limit" and both proceed. */
export async function takeAttempt(env, request, route, tenant, now = Date.now()) {
  const rule = AUTH_LIMITS[route];
  if (!rule) throw new Error('Unknown attempt route ' + route);
  const keyHash = await attemptKey(env, request, route, tenant);
  const windowStart = new Date(Math.floor(now / rule.windowMs) * rule.windowMs).toISOString();
  /* A limiter that can break sign-in is worse than no limiter: it turns a missing table, a full
   * disk or a bad binding into "nobody can sign in", which is what happened on 26 December when
   * this table was added to the schema and not to the database. So the counter is best-effort. If
   * it cannot be written or read, the attempt is allowed and one line says so - the credential
   * check below is the thing that decides, and it does not depend on this. */
  let used = 0;
  try {
    const db = getAccountsDb(env);
    await db.prepare(
      'INSERT INTO auth_limits (key_hash, window_start, count) VALUES (?,?,1) ON CONFLICT(key_hash, window_start) DO UPDATE SET count = count + 1'
    ).bind(keyHash, windowStart).run();
    const row = await db.prepare('SELECT count FROM auth_limits WHERE key_hash = ? AND window_start = ?').bind(keyHash, windowStart).first();
    used = Number((row && row.count) || 0);
  } catch (error) {
    console.error('auth: limiter unavailable for ' + route + ', attempt allowed', (error && error.name) || 'Error', (error && error.message) || '');
    return { allowed: true, used: 0, limit: rule.limit, retryAfter: 0, limiter: 'unavailable' };
  }
  const retryAfter = Math.max(1, Math.ceil((Date.parse(windowStart) + rule.windowMs - now) / 1000));
  return { allowed: used <= rule.limit, used, limit: rule.limit, retryAfter };
}

/* The answer when a window is spent: a 429 that says how long to wait, which is the only part of a
 * refusal a person can act on. */
export function tooMany(retryAfter, message = 'Too many attempts. Wait a moment and try again.') {
  const response = fail(429, 'rate_limited', message);
  response.headers.set('retry-after', String(retryAfter));
  response.headers.set('cache-control', 'no-store');
  return response;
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
  await rememberKey(env, user.id, eventKey(tenant, at, id), `event:${kind}`);
  return event;
}

/* Counts for one tenant: how many people, how many events of each kind. There is no membership row
 * to count on the four single-role sites - being signed in is being in - so the people are counted
 * as the distinct accounts in that site's own usage events, which already carry the account. */
export async function tenantCounts(env, tenant) {
  /* Counted from the index, not from the namespace: a list per call is what the free plan cannot
   * afford, and the rows are already there because every event writes one. The row's kind carries
   * the event's kind after a colon, so one query answers both halves of the question. */
  const db = getAccountsDb(env);
  const like = `event:${tenant}:%`;
  const people = await db.prepare(
    "SELECT COUNT(DISTINCT user_id) AS n FROM account_keys WHERE kind LIKE 'event%' AND key LIKE ?"
  ).bind(like).first();
  const kinds = await db.prepare(
    "SELECT kind, COUNT(*) AS n FROM account_keys WHERE kind LIKE 'event%' AND key LIKE ? GROUP BY kind"
  ).bind(like).all();
  const counts = { members: Number((people && people.n) || 0), events: {} };
  for (const row of kinds.results || []) {
    const name = String(row.kind).split(':')[1] || 'event';
    counts.events[name] = Number(row.n || 0);
  }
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

export async function issueAccountReset(env, { email, reason, issuedBy, now = Date.now(), token = resetToken(), userId = null }) {
  const kv = getKV(env);
  const address = normaliseEmail(email);
  if (!validEmail(address)) throw new Error('a real email address is required');
  if (!String(reason || '').trim()) throw new Error('a reason is required');
  if (!String(issuedBy || '').trim()) throw new Error('who is issuing it is required');
  // The owner script runs offline, so it passes the id it read from the store; the endpoint
  // path looks the account up. Either way the record names the account it belongs to.
  let id = userId;
  if (!id) {
    const user = await findUserByEmail(env, address);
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
  /* The token row is D1's, not KV's: redeeming it has to be a single conditional write that says
   * whether this call was the one that spent it, and KV cannot do that. */
  await getAccountsDb(env).prepare(
    `INSERT INTO reset_tokens (token_hash, user_id, email, issued_by, reason, issued_at, expires_at, used_at)
     VALUES (?,?,?,?,?,?,?,NULL) ON CONFLICT(token_hash) DO NOTHING`
  ).bind(hash, String(id), address, record.issued_by, record.reason, record.issued_at, record.expires_at).run();
  await kv.put(`audit:${new Date(now).toISOString()}:reset.issue:${hash.slice(0, 12)}`, JSON.stringify({
    action: 'account.reset.issue', email: address, actor: record.issued_by, reason: record.reason, at: record.issued_at,
  }), { expirationTtl: 400 * 86400 });
  return { token, hash, record };
}

export async function redeemAccountReset(env, { token, password, now = Date.now() }) {
  const kv = getKV(env);
  const db = getAccountsDb(env);
  const bad = (code) => ({ ok: false, code });
  const given = String(token || '').trim();
  if (!given) return bad('token_missing');
  if (String(password || '').length < MIN_PASSWORD) return bad('weak_password');
  const hash = await sha256Hex(given);

  /* Read first, so a link that is already spent or expired is refused without touching the
     account's other links. */
  const record = await db.prepare('SELECT user_id, email, expires_at, used_at FROM reset_tokens WHERE token_hash = ?').bind(hash).first();
  if (!record) return bad('token_not_usable');
  if (record.used_at) return bad('token_not_usable');
  if (Date.parse(record.expires_at || '') <= now) return bad('token_expired');

  /* One conditional write spends every live link for this account at the same instant, and its
     row count decides who won. Claiming by account rather than by token is what makes two distinct
     links a race with one winner: the second request's UPDATE matches no unused row and changes
     nothing. Claiming by token let two different links both win, which meant two password writes
     and whichever landed last owned the account. */
  const stamp = new Date(now).toISOString();
  const claimed = await db.prepare(
    'UPDATE reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL AND expires_at > ?'
  ).bind(stamp, String(record.user_id), stamp).run();
  const changed = Number((claimed && claimed.meta && claimed.meta.changes) || 0);
  if (changed === 0) return bad('token_not_usable');
  /* Our own row has to carry this request's stamp. If it does not, another redemption spent the
     account's links first and this one lost the race. */
  const mine = await db.prepare('SELECT used_at FROM reset_tokens WHERE token_hash = ?').bind(hash).first();
  if (!mine || mine.used_at !== stamp) return bad('token_not_usable');

  const user = await findUserById(env, record.user_id);
  if (!user) return bad('token_not_usable');
  const oldHash = user.hash;
  const salt = newSalt();
  const updated = {
    ...user,
    salt, iterations: ITERATIONS,
    hash: await hashPassword(String(password), salt),
    // The epoch is what signs out every session on every site: each session carries the epoch it
    // was issued under, and the session check refuses one whose epoch has moved.
    epoch: Number(user.epoch || 0) + 1,
    reset_at: stamp,
  };
  /* The links are spent; the password write is the half that can fail. If it does, the link is
     handed back - but only while the password is still the old one. A live token beside a changed
     password is the one state this must never reach, so the un-spend re-reads the account first
     and does nothing if the hash moved. Failing closed here means a person asks for a new link;
     failing open means a link that should be dead still works on an account somebody just reset. */
  try {
    await putUser(env, updated);
  } catch (error) {
    try {
      const after = await findUserById(env, record.user_id);
      if (after && after.hash === oldHash) {
        await db.prepare('UPDATE reset_tokens SET used_at = NULL WHERE user_id = ? AND used_at = ?')
          .bind(String(record.user_id), stamp).run();
      }
    } catch { /* the links stay spent, which is the safe side of this trade */ }
    throw error;
  }
  const tokensCancelled = Math.max(0, changed - 1);
  /* The password is changed and the links are spent by the time this line runs, so a failure here
   * cannot be allowed to become the answer: a person told their reset failed will ask for another
   * link for an account they have already recovered. The audit line is a record of the change, not
   * the change, and its failure is swallowed the same way the owner scripts swallow a mirror. */
  let auditRecorded = false;
  try {
    await kv.put(`audit:${new Date(now).toISOString()}:reset.redeem:${hash.slice(0, 12)}`, JSON.stringify({
      action: 'account.reset.redeem', email: user.email, at: new Date(now).toISOString(),
      sessions_revoked: true, tokens_cancelled: tokensCancelled,
    }), { expirationTtl: 400 * 86400 });
    auditRecorded = true;
  } catch { /* the reset already happened; the record is best-effort */ }
  return { ok: true, code: 'reset', email: user.email, tokensCancelled, audit_recorded: auditRecorded };
}
