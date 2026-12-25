#!/usr/bin/env node
// Give an existing account a membership in another site.
//
// The account model is one account with one membership per site, so a person who should be a
// member of four sites gets four membership records, not four accounts - four accounts would
// each need their own password and their own Google link, and the same person would appear
// twice in every count.
//
// The membership is written to D1, which is the store the product reads. The legacy KV key is
// written afterwards and only when a namespace is configured.
//
// Dry run (default):
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_D1_ID=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-add-membership.mjs --email someone@example.com --tenant customs
// Apply: add --apply
//
// A site with more than one role needs --role, because the script will not pick a side for
// someone: DentaLoop has clinic and lab, and a membership is a claim about which side of the
// product the person belongs to.

import { pathToFileURL } from 'node:url';
import {
  memberKey, normaliseEmail, rolesFor, tenantOf, validEmail, findUserByEmail, getSiteRole, addSiteRole,
} from '../functions/api/auth/_lib.mjs';
import { storeFromEnv, accountsEnv } from './owner-store.mjs';

/* The whole decision, so it can be driven without the network. `store` is {db, kv?}: the D1
   database the product reads, and the optional legacy namespace for the mirror. */
export async function addMembership(store, input, now = new Date().toISOString()) {
  const email = normaliseEmail(input.email);
  const tenant = tenantOf(input.tenant)?.id;
  if (!validEmail(email) || !tenant) throw new Error('Invalid email or tenant');

  const env = accountsEnv(store);
  const user = await findUserByEmail(env, email);
  if (!user) throw new Error('No account with that address');
  const id = user.id;

  const allowed = rolesFor(tenant);
  const asked = String(input.role || '').trim().toLowerCase();
  if (!asked && allowed.length > 1) throw new Error(`${tenant} has more than one role: ${allowed.join(', ')}`);
  const role = asked || allowed[0];
  if (!allowed.includes(role)) throw new Error(`${tenant} roles are: ${allowed.join(', ')}`);

  /* A re-run must not quietly change a role: the same command run twice is the same request, and
     a role is a decision, not a default. */
  if (await getSiteRole(env, tenant, id)) throw new Error('Already a member of ' + tenant + '; no changes made');

  await addSiteRole(env, tenant, id, role);

  /* The membership is in D1; a failed mirror is a warning on a successful run, never a failure. */
  let mirrorError = null;
  if (store.kv) {
    try { await store.kv.put(memberKey(tenant, id), JSON.stringify({tenant, user_id: id, role, joined_at: now})); }
    catch (error) { mirrorError = error.message; }
  }
  return {id, tenant, role, mirrored: Boolean(store.kv) && !mirrorError, mirrorError};
}

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--apply') { out.apply = true; continue; }
    if (!['--email', '--tenant', '--role'].includes(flag)) throw new Error('Unknown option ' + flag);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error('Missing value for ' + flag);
    out[flag.slice(2)] = value;
    i += 1;
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = parse(process.argv.slice(2));
    const store = storeFromEnv();
    if (!args.apply) {
      const user = await findUserByEmail(accountsEnv(store), normaliseEmail(args.email || ''));
      if (!user) throw new Error('No account with that address');
      const allowed = rolesFor(tenantOf(args.tenant)?.id);
      const role = String(args.role || '').trim().toLowerCase() || (allowed.length === 1 ? allowed[0] : '');
      console.log(`${args.email} on ${args.tenant}: would add membership as ${role || '(choose --role: ' + allowed.join(', ') + ')'} (not written; add --apply)`);
      process.exit(0);
    }
    const result = await addMembership(store, args);
    console.log(`${result.tenant}: membership added as ${result.role}${result.mirrored ? ', legacy KV key mirrored' : ''}. The account keeps its password, its Google link and its sessions.`);
    if (result.mirrorError) console.error(`Warning: the legacy KV mirror did not complete (${result.mirrorError}). The membership exists in D1; do not re-run.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
