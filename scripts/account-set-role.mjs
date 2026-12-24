#!/usr/bin/env node
// Change one account's role on DentaLoop, for the person who picked the wrong side at signup.
//
// The role is written once, at signup, and is deliberately not a setting the account can
// change: an account that could switch sides could read the other side's cases by editing one
// field. So the fix is an owner action, not a recreate. This script changes the membership
// record and nothing else: the account, its password and its sessions are untouched, and the
// person does not have to sign up again.
//
// Dry run (default):
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-set-role.mjs --email someone@example.com --role lab
// Apply: add --apply
//
// The tenant is dentaloop by default; pass --tenant to change another site's membership role,
// though only DentaLoop has more than one.

import { createHash } from 'node:crypto';

import { rolesFor } from '../functions/api/auth/_lib.mjs';

const TENANTS = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];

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

function config() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN are required');
  }
  return { root: `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`, token };
}

async function kvCall(kv, method, path, value) {
  const res = await fetch(kv.root + path, {
    method,
    headers: { Authorization: `Bearer ${kv.token}`, ...(method === 'PUT' ? { 'content-type': 'text/plain; charset=utf-8' } : {}) },
    ...(method === 'PUT' ? { body: value } : {}),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`KV ${method} ${path} failed (${res.status})`);
  return method === 'PUT' ? null : res.text();
}

const sha256Hex = (text) => createHash('sha256').update(String(text)).digest('hex');

try {
  const args = parse(process.argv.slice(2));
  const email = String(args.email || '').trim().toLowerCase();
  const tenant = String(args.tenant || 'dentaloop');
  const role = String(args.role || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('--email must be a real address');
  if (!TENANTS.includes(tenant)) throw new Error('Unknown tenant ' + tenant);
  /* The roles come from the server's own table, not a copy: this script carried
     { dentaloop: ['clinic', 'lab'] } and so refused `--role reviewer`, which the
     server has allowed for homzdoctor since the reviewer path was built. A setup
     step that cannot perform the setup is worse than none, because the failure
     reads as the role not existing (register #18). */
  const allowed = rolesFor(tenant);
  if (!allowed.includes(role)) throw new Error(`${tenant} roles are: ${allowed.join(', ')}`);

  const kv = config();
  const id = await kvCall(kv, 'GET', '/values/' + encodeURIComponent('email:' + sha256Hex(email)));
  if (!id) throw new Error('No account with that address');
  const key = 'member:' + tenant + ':' + id;
  const raw = await kvCall(kv, 'GET', '/values/' + encodeURIComponent(key));
  if (!raw) throw new Error('That account is not a member of ' + tenant);

  const membership = JSON.parse(raw);
  if (membership.role === role) {
    console.log(`Already ${role} on ${tenant}. Nothing to do.`);
    process.exit(0);
  }
  const next = { ...membership, role, role_changed_at: new Date().toISOString() };
  if (args.apply) await kvCall(kv, 'PUT', '/values/' + encodeURIComponent(key), JSON.stringify(next));
  console.log(`${email} on ${tenant}: ${membership.role || 'member'} -> ${role}${args.apply ? '' : ' (not written; add --apply)'}`);
  if (args.apply) console.log('Done. The account keeps its password and its sessions; the new role applies on the next request.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
