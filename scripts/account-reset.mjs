#!/usr/bin/env node
// Owner-run password reset for an Atlas account.
//
// The same shape as the clinic reset: one link, its hash stored, thirty minutes, single use,
// and every session everywhere stops the moment it is redeemed. There is no public forgot-
// password form and no email sending; the owner issues a link when someone asks.
//
// Usage:
//   node scripts/account-reset.mjs --email m@example.com --reason "asked by email" --by "Mina" \
//     [--namespace <ATLAS_ACCOUNTS_KV id>]

import { issueAccountReset } from '../functions/api/auth/_lib.mjs';

const SITE = 'https://atlasworkbench.pages.dev';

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

const args = parse(process.argv.slice(2));
const email = String(args.email || '').trim().toLowerCase();
const reason = String(args.reason || '').trim();
const by = String(args.by || '').trim();
const namespace = String(args.namespace || process.env.ATLAS_ACCOUNTS_NAMESPACE || '').trim();
if (!email.includes('@')) die('--email is the account address');
if (reason.length < 8) die('--reason is the record of why this reset happened');
if (by.length < 2) die('--by is your name, so the audit line says who issued it');

// This script does not touch the network: it needs the account to exist, so it is run where
// the store is reachable, and it prints the command that writes the record.
const store = new Map();
const kv = {
  async get(k) { return store.get(k) ?? null; },
  async put(k, v) { store.set(k, v); },
  async delete(k) { store.delete(k); },
  async list({ prefix = '' } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
};
// The lookup needs the account, which this offline script cannot see. So it takes the user id
// directly when the account exists, and says so rather than pretending to have checked.
const userId = String(args['user-id'] || '').trim();
if (!userId) die('--user-id is the account id. Find it with: npx wrangler kv key list --namespace-id <id> | grep email: , then read user:<id>.');

const { token, hash, record } = await issueAccountReset(kv, { email, reason, issuedBy: by, userId });
const link = `${SITE}/account/?reset=${token}`;
const ns = namespace || '<ATLAS_ACCOUNTS_KV namespace id>';
console.log('\n  Atlas account reset\n');
console.log(`  Account    ${email}  (${userId})`);
console.log(`  Reason     ${reason}`);
console.log(`  Issued by  ${by}`);
console.log(`  Expires    ${new Date(record.expires_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} Cairo\n`);
console.log('  1. Store the hash (the token itself is never stored):\n');
console.log(`     npx wrangler kv key put --namespace-id ${ns} --remote 'accreset:${hash}' '${JSON.stringify(record)}' --expiration-ttl 1800\n`);
console.log('  2. Send this link:\n');
console.log(`     ${link}\n`);
console.log('  Redeeming it sets the password, signs the account out on every site, and cancels');
console.log('  any other outstanding link for the same account.\n');
