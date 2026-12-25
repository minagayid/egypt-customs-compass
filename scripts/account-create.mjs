#!/usr/bin/env node
// Owner-only provisioning. The account is written to D1, which is the store the product reads;
// the legacy KV keys are written afterwards and only when a namespace is configured.
// Inject CLOUDFLARE_API_TOKEN and ATLAS_ACCOUNT_PASSWORD from an approved secret store.
// Account, database and namespace IDs: CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_D1_ID and,
// optionally for the mirror, ATLAS_ACCOUNTS_NAMESPACE.
// Example: node scripts/account-create.mjs --email name@example.test --name Reviewer --tenant customs
// A site with more than one side and no default needs --role: the script will not pick a side for
// someone, and 'member' is not a role on HomzDoctor or DentaLoop.
import { pathToFileURL } from 'node:url';
import {
  emailKey, userKey, memberKey, sha256Hex, hashPassword, ITERATIONS,
  newSalt, normaliseEmail, randomId, validEmail, MIN_PASSWORD, tenantOf,
  createAccount, findUserByEmail, isEmailTaken, rolesFor, DEFAULT_ROLE,
} from '../functions/api/auth/_lib.mjs';
import { storeFromEnv, accountsEnv, cloudflareKV } from './owner-store.mjs';

export { cloudflareKV };

function parse(argv) {
  const args = new Map();
  /* --no-password is a bare switch, not a pair: it says this account has no password at all, so
     there is no secret to supply and none to handle. Everything else takes a value. */
  const rest = [];
  for (const arg of argv) {
    if (arg === '--no-password') args.set('--no-password', 'true');
    else rest.push(arg);
  }
  argv = rest;
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], value = argv[i + 1];
    if (!['--email', '--name', '--org', '--tenant', '--role'].includes(flag) || args.has(flag) ||
        typeof value !== 'string' || value.startsWith('--')) throw new Error('Invalid account options');
    args.set(flag, value);
  }
  return Object.fromEntries([...args].map(([key, value]) => [key.slice(2), value]));
}

export async function provisionAccount(store, input, password) {
  const email = normaliseEmail(input.email);
  const name = String(input.name ?? '').trim();
  const org = String(input.org ?? '').trim();
  const tenant = tenantOf(input.tenant)?.id;
  if (!validEmail(email) || name.length < 2 || name.length > 120 || org.length > 120 || !tenant)
    throw new Error('Invalid email, name, organisation or tenant');
  /* No password means no password field: not an empty string and not a placeholder hash, because
     the sign-in route reads an absent hash as "no password" and claims the account on a verified
     Google address instead. A hash of an empty password would be a real password. */
  const passwordless = input['no-password'] === 'true';
  if (!passwordless && (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 256))
    throw new Error('Password does not meet the account limits');

  const env = accountsEnv(store);
  /* The product's own lookup decides whether the address is taken: D1 first, and the legacy KV
     keys only as the fallback for accounts made before the move. */
  if (await findUserByEmail(env, email)) throw new Error('Account already indexed; no changes made');

  /* The role comes from the server's own table, the way signup does it: a site with one side never
     asks, HomzDoctor's unchosen account is a patient, and DentaLoop has no default because a clinic
     and a lab see different cases. Writing 'member' on a site that has no such role made an account
     that could sign in and then be refused by every route that asks for a side. */
  const allowed = rolesFor(tenant);
  const asked = String(input.role || '').trim().toLowerCase();
  const role = asked || DEFAULT_ROLE[tenant] || (allowed.length === 1 ? allowed[0] : '');
  if (!role) throw new Error(`${tenant} has more than one role: ${allowed.join(', ')}; pass --role`);
  if (!allowed.includes(role)) throw new Error(`${tenant} roles are: ${allowed.join(', ')}`);

  const id = randomId(), salt = newSalt(), now = new Date().toISOString();
  const user = passwordless
    ? {id, email, name, org, epoch: 0, created_at: now, verified_at: null}
    : {id, email, name, org, salt, iterations: ITERATIONS,
       hash: await hashPassword(password, salt), epoch: 0, created_at: now, verified_at: null};

  try {
    await createAccount(env, user, tenant, role);
  } catch (error) {
    /* A uniqueness failure is the store's answer that the address is taken, which is the same
       outcome as the lookup above. Anything else: say which half landed instead of guessing. */
    if (isEmailTaken(error)) throw new Error('Account already indexed; no changes made');
    const landed = await findUserByEmail(env, email).catch(() => null);
    if (landed && landed.id === id)
      throw new Error(`The account row is in D1 but its ${tenant} membership did not land; run scripts/account-add-membership.mjs --apply for that address`);
    throw new Error('Provisioning did not complete in D1 and nothing was confirmed written');
  }

  /* The mirror is optional, comes second, and never decides the outcome: the account is in D1
     either way, so a failed mirror is reported as a warning on a successful run. Re-running create
     would be refused, and an exit code that said "failed" would invite exactly that. */
  let mirrorError = null;
  if (store.kv) {
    try {
      await store.kv.put(userKey(id), JSON.stringify(user));
      await store.kv.put(memberKey(tenant, id), JSON.stringify({tenant, user_id: id, role, joined_at: now}));
      await store.kv.put(emailKey(await sha256Hex(email)), id);
    } catch (error) { mirrorError = error.message; }
  }
  return {id, tenant, role, mirrored: Boolean(store.kv) && !mirrorError, mirrorError};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const store = storeFromEnv();
    const result = await provisionAccount(store, parse(process.argv.slice(2)), process.env.ATLAS_ACCOUNT_PASSWORD);
    console.log(`Account written to D1 with a ${result.tenant} membership as ${result.role}${result.mirrored ? ', legacy KV keys mirrored' : ', no KV mirror configured'}.`);
    if (result.mirrorError) console.error(`Warning: the legacy KV mirror did not complete (${result.mirrorError}). The account exists in D1; do not re-run create.`);
    console.log('Verify the sign-in on the site itself before telling anyone the account is ready.');
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
