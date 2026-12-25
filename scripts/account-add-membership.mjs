#!/usr/bin/env node
// Give an existing account a membership in another site.
//
// The account model is one account with one membership per site, so a person who should be a
// member of four sites gets four membership records, not four accounts - four accounts would
// each need their own password and their own Google link, and the same person would appear
// twice in every count.
//
// Dry run (default):
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-add-membership.mjs --email someone@example.com --tenant customs
// Apply: add --apply
//
// A site with more than one role needs --role, because the script will not pick a side for
// someone: DentaLoop has clinic and lab, and a membership is a claim about which side of the
// product the person belongs to.

import { createHash } from 'node:crypto';

import { memberKey, normaliseEmail, rolesFor, tenantOf, validEmail } from '../functions/api/auth/_lib.mjs';

const sha256Hex = (text) => createHash('sha256').update(String(text)).digest('hex');

/* The whole decision, so it can be driven without the network. `store` is the same shape the
   provisioning script uses: get(key) and put(key, value). */
export async function addMembership(store, input, now = new Date().toISOString()) {
  const email = normaliseEmail(input.email);
  const tenant = tenantOf(input.tenant)?.id;
  if (!validEmail(email) || !tenant) throw new Error('Invalid email or tenant');

  const id = await store.get('email:' + sha256Hex(email));
  if (!id) throw new Error('No account with that address');

  const allowed = rolesFor(tenant);
  const asked = String(input.role || '').trim().toLowerCase();
  if (!asked && allowed.length > 1) throw new Error(`${tenant} has more than one role: ${allowed.join(', ')}`);
  const role = asked || allowed[0];
  if (!allowed.includes(role)) throw new Error(`${tenant} roles are: ${allowed.join(', ')}`);

  const key = memberKey(tenant, id);
  const existing = await store.get(key);
  /* A re-run must not quietly change a role: the same command run twice is the same request,
     and a role is a decision, not a default. */
  if (existing) throw new Error('Already a member of ' + tenant + '; no changes made');

  const membership = { tenant, user_id: id, role, joined_at: now };
  await store.put(key, JSON.stringify(membership));
  return { id, tenant, role };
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

function cloudflareKV() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token)
    throw new Error('CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN are required');
  const root = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/values/`;
  async function call(method, key, value) {
    const res = await fetch(root + encodeURIComponent(key), {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(method === 'PUT' ? { 'content-type': 'text/plain; charset=utf-8' } : {}) },
      ...(method === 'PUT' ? { body: value } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (method === 'GET' && res.status === 404) return null;
    if (!res.ok) throw new Error(`KV ${method} failed (${res.status})`);
    return method === 'PUT' ? null : res.text();
  }
  return { get: (key) => call('GET', key), put: (key, value) => call('PUT', key, value) };
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  try {
    const args = parse(process.argv.slice(2));
    const store = cloudflareKV();
    if (!args.apply) {
      const id = await store.get('email:' + sha256Hex(normaliseEmail(args.email || '')));
      if (!id) throw new Error('No account with that address');
      const allowed = rolesFor(tenantOf(args.tenant)?.id);
      const role = String(args.role || '').trim().toLowerCase() || (allowed.length === 1 ? allowed[0] : '');
      console.log(`${args.email} on ${args.tenant}: would add membership as ${role || '(choose --role: ' + allowed.join(', ') + ')'} (not written; add --apply)`);
      process.exit(0);
    }
    const result = await addMembership(store, args);
    console.log(`${result.tenant}: membership added as ${result.role}. The account keeps its password, its Google link and its sessions.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
