#!/usr/bin/env node
// Change one account's role on a site, for the person who picked the wrong side at signup.
//
// The role is written once, at signup, and is deliberately not a setting the account can
// change: an account that could switch sides could read the other side's cases by editing one
// field. So the fix is an owner action, not a recreate. This script changes the membership
// record in D1 and nothing else: the account, its password and its sessions are untouched, and
// the person does not have to sign up again.
//
// Dry run (default):
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_D1_ID=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-set-role.mjs --email someone@example.com --role lab
// Apply: add --apply
//
// The tenant is dentaloop by default; pass --tenant to change another site's membership role,
// though only DentaLoop has more than one.

import { pathToFileURL } from 'node:url';
import {
  memberKey, normaliseEmail, rolesFor, statusFor, tenantOf, validEmail,
  findUserByEmail, getSiteRole, getAccountsDb,
} from '../functions/api/auth/_lib.mjs';
import { storeFromEnv, accountsEnv } from './owner-store.mjs';

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--apply') { out.apply = true; continue; }
    if (!['--email', '--role', '--tenant'].includes(flag)) throw new Error('Unknown option ' + flag);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error('Missing value for ' + flag);
    out[flag.slice(2)] = value;
    i += 1;
  }
  return out;
}

/* The change, so it can be driven without the network. `apply: false` reads and reports only. */
export async function changeRole(store, input, {apply = false} = {}) {
  const email = normaliseEmail(input.email);
  const tenant = String(input.tenant || 'dentaloop');
  const role = String(input.role || '').trim().toLowerCase();
  if (!validEmail(email)) throw new Error('--email must be a real address');
  if (!tenantOf(tenant)) throw new Error('Unknown tenant ' + tenant);
  /* The roles come from the server's own table, not a copy: this script carried
     { dentaloop: ['clinic', 'lab'] } and so refused `--role reviewer`, which the server has
     allowed for homzdoctor since the reviewer path was built. A setup step that cannot perform
     the setup is worse than none, because the failure reads as the role not existing. */
  const allowed = rolesFor(tenant);
  if (!allowed.includes(role)) throw new Error(`${tenant} roles are: ${allowed.join(', ')}`);

  const env = accountsEnv(store);
  const user = await findUserByEmail(env, email);
  if (!user) throw new Error('No account with that address');
  const current = await getSiteRole(env, tenant, user.id);
  if (!current) throw new Error('That account is not a member of ' + tenant);
  if (current.role === role) return {id: user.id, tenant, from: current.role, to: role, changed: false};

  let mirrorError = null;
  if (apply) {
    await getAccountsDb(env).prepare(
      'UPDATE site_roles SET role = ?, status = ? WHERE tenant = ? AND user_id = ?'
    ).bind(role, statusFor(role), tenant, user.id).run();
    /* Read back through the same path the product uses: a write that returned success and left
       the old role in place would otherwise be reported as done. */
    const after = await getSiteRole(env, tenant, user.id);
    if (!after || after.role !== role)
      throw new Error(`The role did not change: ${tenant} still reads ${after ? after.role : 'no membership'}`);
    if (store.kv) {
      try { await store.kv.put(memberKey(tenant, user.id), JSON.stringify({...after})); }
      catch (error) { mirrorError = error.message; }
    }
  }
  return {id: user.id, tenant, from: current.role, to: role, changed: apply, mirrorError};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = parse(process.argv.slice(2));
    const result = await changeRole(storeFromEnv(), args, {apply: Boolean(args.apply)});
    if (!result.changed && result.from === result.to) {
      console.log(`Already ${result.to} on ${result.tenant}. Nothing to do.`);
    } else {
      console.log(`${args.email} on ${result.tenant}: ${result.from || 'member'} -> ${result.to}${args.apply ? '' : ' (not written; add --apply)'}`);
      if (args.apply) console.log('Done. The account keeps its password and its sessions; the new role applies on the next request.');
      if (result.mirrorError) console.error(`Warning: the legacy KV mirror did not complete (${result.mirrorError}). The role is written in D1; do not re-run.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
