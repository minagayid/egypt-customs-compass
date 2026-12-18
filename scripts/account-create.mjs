#!/usr/bin/env node
// Owner-run: create one Atlas account and its membership in one site.
//
// This is how an account exists while public registration is closed. The password is read
// from ATLAS_ACCOUNT_PASSWORD, never printed, never in shell history.
//
// Usage:
//   ATLAS_ACCOUNT_PASSWORD='...' node scripts/account-create.mjs \
//     --email m@example.com --name "Mina" --org "Atlas" --tenant customs [--namespace <id>]

import { addMembership, hashPassword, ITERATIONS, newSalt, normaliseEmail, randomId, validEmail, MIN_PASSWORD } from '../functions/api/auth/_lib.mjs';

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) throw new Error(`Unexpected argument: ${k}`);
    const v = argv[i + 1];
    if (v === undefined) throw new Error(`Missing value for ${k}`);
    out[k.slice(2)] = v; i += 1;
  }
  return out;
}
const die = (m) => { console.error(`\n  ${m}\n`); process.exit(1); };

const args = parse(process.argv.slice(2));
const email = normaliseEmail(args.email);
const name = String(args.name || '').trim();
const org = String(args.org || '').trim();
const tenant = String(args.tenant || '').trim();
const namespace = String(args.namespace || process.env.ATLAS_ACCOUNTS_NAMESPACE || '').trim();
const password = String(process.env.ATLAS_ACCOUNT_PASSWORD || '');
if (!validEmail(email)) die('--email is the account address');
if (name.length < 2) die('--name is the name to show on the account');
if (!tenant) die('--tenant is one of innovator, genopedia, customs, procad, homzdoctor');
if (password.length < MIN_PASSWORD) die(`Set ATLAS_ACCOUNT_PASSWORD to at least ${MIN_PASSWORD} characters; it is read from the environment and never printed.`);

const salt = newSalt();
const id = randomId();
const now = new Date().toISOString();
const user = { id, email, name, org, salt, iterations: ITERATIONS, hash: await hashPassword(password, salt), epoch: 0, created_at: now, verified_at: null };
const membership = { tenant, user_id: id, role: 'member', joined_at: now };
const ns = namespace || '<ATLAS_ACCOUNTS_KV namespace id>';
const put = (key, value) => `npx wrangler kv key put --namespace-id ${ns} --remote '${key}' '${JSON.stringify(value)}'`;

console.log('\n  Atlas account\n');
console.log(`  Account   ${email}  ${name}${org ? '  (' + org + ')' : ''}`);
console.log(`  Site      ${tenant}`);
console.log(`  Id        ${id}\n`);
console.log('  1. Store the account and its one membership (the password is in neither record):\n');
console.log(`     ${put('user:' + id, user)}\n`);
console.log(`     ${put('member:' + tenant + ':' + id, membership)}\n`);
console.log('  2. Hand the password over directly, not in a message that is kept.\n');
console.log('  3. Registration stays closed until ATLAS_SIGNUP is set on the deployment.\n');
