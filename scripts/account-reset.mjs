#!/usr/bin/env node
// Owner-run password reset for an Atlas account.
//
// The same shape as the clinic reset: one link, its hash stored, thirty minutes, single use,
// and every session everywhere stops the moment it is redeemed. There is no public forgot-
// password form and no email sending; the owner issues a link when someone asks.
//
// The account routes are per tenant - /<tenant>/account/ - and there is no root /account/.
// Any URL this tooling hands out must name a tenant, and the tenant must be one the account is
// actually a member of: a link that 404s reaches a person at the one moment they are already
// locked out, which is worse than an error here.
//
// Usage:
//   node scripts/account-reset.mjs --email m@example.com --user-id <id> --tenant customs \
//     --reason "asked by email" --by "Mina" [--namespace <ATLAS_ACCOUNTS_KV id>]
//
// Needs CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN to confirm the
// membership before it issues anything.

import { issueAccountReset, memberKey, tenantOf, TENANTS } from '../functions/api/auth/_lib.mjs';

const SITE = 'https://atlasworkbench.pages.dev';

export function resetLink(tenant, token) {
  return `${SITE}/${tenant}/account/?reset=${token}`;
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

function kvReader() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token) return null;
  const root = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/values/`;
  return async (key) => {
    const res = await fetch(root + encodeURIComponent(key), {
      headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`KV read failed (${res.status})`);
    return res.text();
  };
}

async function main() {
  const args = parse(process.argv.slice(2));
  const email = String(args.email || '').trim().toLowerCase();
  const reason = String(args.reason || '').trim();
  const by = String(args.by || '').trim();
  const namespace = String(args.namespace || process.env.ATLAS_ACCOUNTS_NAMESPACE || '').trim();
  if (!email.includes('@')) die('--email is the account address');
  if (reason.length < 8) die('--reason is the record of why this reset happened');
  if (by.length < 2) die('--by is your name, so the audit line says who issued it');

  const tenant = tenantOf(args.tenant)?.id;
  if (!tenant) die(`--tenant is required, because the account routes are per site: ${Object.keys(TENANTS).join(', ')}`);

  const userId = String(args['user-id'] || '').trim();
  if (!userId) die('--user-id is the account id. Find it with: npx wrangler kv key list --namespace-id <id> | grep email: , then read user:<id>.');

  /* Confirm the membership before issuing. An account that is not a member of this site has no
     account page there, so the link would 404 - and the person following it is already locked out. */
  const read = kvReader();
  if (!read) die('CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN are needed to confirm the membership before a link is issued');
  const membership = await read(memberKey(tenant, userId));
  if (!membership) die(`${email} is not a member of ${tenant}; that site's account page would 404, so no link is issued`);

  const store = new Map();
  const kv = {
    async get(k) { return store.get(k) ?? null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  };

  const { token, hash, record } = await issueAccountReset(kv, { email, reason, issuedBy: by, userId });
  const link = resetLink(tenant, token);
  const ns = namespace || '<ATLAS_ACCOUNTS_KV namespace id>';
  console.log('\n  Atlas account reset\n');
  console.log(`  Account    ${email}  (${userId})`);
  console.log(`  Site       ${tenant}`);
  console.log(`  Reason     ${reason}`);
  console.log(`  Issued by  ${by}`);
  console.log(`  Expires    ${new Date(record.expires_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} Cairo\n`);
  console.log('  1. Store the hash (the token itself is never stored):\n');
  console.log(`     npx wrangler kv key put --namespace-id ${ns} --remote 'accreset:${hash}' '${JSON.stringify(record)}' --expiration-ttl 1800\n`);
  console.log('  2. Send this link:\n');
  console.log(`     ${link}\n`);
  console.log('  Redeeming it sets the password, signs the account out on every site, and cancels');
  console.log('  any other outstanding link for the same account.\n');

}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) await main();
