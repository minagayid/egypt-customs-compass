#!/usr/bin/env node
// Owner-run password reset for an Atlas account.
//
// The same shape as the clinic reset: one link, its hash stored, thirty minutes, single use, and
// every session everywhere stops the moment it is redeemed. There is no public forgot-password
// form and no email sending; the owner issues a link when someone asks.
//
// The token row goes into D1, which is where the reset route claims it: a token written anywhere
// else is a link that answers token_not_usable, at the one moment the person is already locked out.
//
// The account routes are per tenant - /<tenant>/account/ - and there is no root /account/. Any URL
// this tooling hands out must name a tenant, and the tenant must be one the account is actually a
// member of: a link that 404s reaches a person at the one moment they are already locked out,
// which is worse than an error here.
//
// Usage:
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_D1_ID=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-reset.mjs --email m@example.com --tenant customs \
//       --reason "asked by email" --by "Mina"
//
// The account is found from the address; --user-id is accepted for older runbooks and is checked
// against the address rather than trusted.

import { pathToFileURL } from 'node:url';
import { findUserByEmail, getSiteRole, issueAccountReset, normaliseEmail, tenantOf, TENANTS } from '../functions/api/auth/_lib.mjs';
import { storeFromEnv, accountsEnv } from './owner-store.mjs';

const SITE = 'https://atlasworkbench.pages.dev';

export function resetLink(tenant, token) {
  return `${SITE}/${tenant}/account/?reset=${token}`;
}

/* Issue the link. The membership is confirmed before anything is written, because a link to a site
   the account has not joined lands on a page that does not exist for them. */
export async function issueReset(store, input, now = Date.now()) {
  const email = normaliseEmail(input.email || '');
  const reason = String(input.reason || '').trim();
  const by = String(input.by || '').trim();
  if (!email.includes('@')) throw new Error('--email is the account address');
  if (reason.length < 8) throw new Error('--reason is the record of why this reset happened');
  if (by.length < 2) throw new Error('--by is your name, so the audit line says who issued it');
  const tenant = tenantOf(input.tenant)?.id;
  if (!tenant) throw new Error(`--tenant is required, because the account routes are per site: ${Object.keys(TENANTS).join(', ')}`);

  /* The token row is D1's; the audit line that says who issued this link is the namespace's. Both
     are required, and a run missing either is refused here rather than half-written. */
  if (!store.kv) throw new Error('ATLAS_ACCOUNTS_NAMESPACE is required: the reset writes an audit line to the namespace as well as the token row to D1');
  const env = accountsEnv(store);
  const user = await findUserByEmail(env, email);
  if (!user) throw new Error('No account with that address');
  const asked = String(input['user-id'] || '').trim();
  if (asked && asked !== user.id) throw new Error(`--user-id ${asked} is not the id for ${email} (${user.id}); no link issued`);
  if (!(await getSiteRole(env, tenant, user.id)))
    throw new Error(`${email} is not a member of ${tenant}; that site's account page would 404, so no link is issued`);

  const { token, hash, record } = await issueAccountReset(env, { email, reason, issuedBy: by, userId: user.id, now });
  return {token, hash, record, userId: user.id, tenant};
}

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) throw new Error(`Unexpected argument: ${k}`);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`Missing value for ${k}`);
    out[k.slice(2)] = v;
    i += 1;
  }
  return out;
}
const die = (m) => { console.error(`\n  ${m}\n`); process.exit(1); };

async function main() {
  const args = parse(process.argv.slice(2));
  const issued = await issueReset(storeFromEnv(), args);
  const link = resetLink(issued.tenant, issued.token);
  console.log('\n  Atlas account reset\n');
  console.log(`  Account    ${args.email}  (${issued.userId})`);
  console.log(`  Site       ${issued.tenant}`);
  console.log(`  Reason     ${args.reason}`);
  console.log(`  Issued by  ${args.by}`);
  console.log(`  Expires    ${new Date(issued.record.expires_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} Cairo\n`);
  console.log('  The token row is in D1 (reset_tokens), where the reset route claims it. Nothing else to store.\n');
  console.log('  Send this link:\n');
  console.log(`     ${link}\n`);
  console.log('  Redeeming it sets the password, signs the account out on every site, and cancels');
  console.log('  any other outstanding link for the same account.\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => die(error.message));
}
