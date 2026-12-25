#!/usr/bin/env node
// Owner-run queue of access requests.
//
// "Ask the site owner" used to end in a sentence and nothing else. A request is now a record in
// the accounts store - the site, the address that asked and the time - and this is how the owner
// reads it and clears it. There is no page for it on purpose: the owner's authority on this
// project is a token, and a token typed into a browser is the one place it does not belong. Same
// shape as scripts/account-reset.mjs, which is the tool the owner already uses.
//
// Usage:
//   node scripts/access-requests.mjs [--tenant <site>]
//   node scripts/access-requests.mjs --done --tenant <site> --email m@example.com [--by "Mina"]
//
// Needs CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN, the same three
// the reset tool needs. Reading is free against the KV read allowance; clearing a request costs
// one delete.

import { TENANTS, tenantOf } from '../functions/api/auth/_lib.mjs';

export const PREFIX = 'access_request:';

export function requestKey(tenant, email) {
  return `${PREFIX}${tenant}:${String(email || '').trim().toLowerCase()}`;
}

/* The queue as the owner reads it: one block per site, oldest request first, because the person
   who has waited longest is the one to answer first. A record that cannot be read is counted
   apart rather than printed as if it were a request. */
export function groupQueue(records) {
  const sites = new Map();
  let unreadable = 0;
  for (const { key, value } of records) {
    let record;
    try {
      record = JSON.parse(value);
    } catch {
      unreadable += 1;
      continue;
    }
    const tenant = String(record.tenant || key.slice(PREFIX.length).split(':')[0]);
    if (!sites.has(tenant)) sites.set(tenant, []);
    sites.get(tenant).push({ email: record.email, at: record.at, key });
  }
  const out = [...sites.entries()].map(([tenant, requests]) => {
    requests.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    return { tenant, name: (tenantOf(tenant) || {}).name || tenant, requests };
  });
  out.sort((a, b) => a.tenant.localeCompare(b.tenant));
  return { sites: out, unreadable };
}

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (!k.startsWith('--')) throw new Error(`Unexpected argument: ${k}`);
    if (k === '--done') { out.done = true; continue; }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`Missing value for ${k}`);
    out[k.slice(2)] = v;
    i += 1;
  }
  return out;
}
const die = (m) => { console.error(`\n  ${m}\n`); process.exit(1); };

function kvClient() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token) {
    die('Set CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN first.');
  }
  const root = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`;
  const headers = { Authorization: `Bearer ${token}` };
  return {
    async list(prefix) {
      const res = await fetch(`${root}/keys?prefix=${encodeURIComponent(prefix)}&limit=1000`, {
        headers, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`KV list failed (${res.status})`);
      const body = await res.json();
      return (body.result || []).map((entry) => entry.name);
    },
    async read(key) {
      const res = await fetch(`${root}/values/${encodeURIComponent(key)}`, {
        headers, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`KV read failed (${res.status})`);
      return res.text();
    },
    async remove(key) {
      const res = await fetch(`${root}/values/${encodeURIComponent(key)}`, {
        method: 'DELETE', headers, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(`KV delete failed (${res.status})`);
      return true;
    },
  };
}

const when = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });

async function main() {
  const args = parse(process.argv.slice(2));
  const only = args.tenant ? tenantOf(args.tenant) : null;
  if (args.tenant && !only) die(`Unknown site: ${args.tenant}. One of ${Object.keys(TENANTS).join(', ')}.`);
  const kv = kvClient();

  if (args.done) {
    if (!only) die('--done needs --tenant, because the same address can ask on more than one site.');
    const email = String(args.email || '').trim().toLowerCase();
    if (!email) die('--done needs --email.');
    const key = requestKey(only.id, email);
    const raw = await kv.read(key);
    if (!raw) die(`No pending request for ${email} on ${only.name}.`);
    const record = JSON.parse(raw);
    await kv.remove(key);
    console.log('\n  Access request cleared\n');
    console.log(`  Site       ${only.name} (${only.id})`);
    console.log(`  Address    ${record.email}`);
    console.log(`  Asked      ${when(record.at)} Cairo`);
    console.log(`  Cleared by ${args.by || '(not named)'}\n`);
    console.log('  The record is deleted, not marked: the queue only holds requests nobody has answered.\n');
    return;
  }

  const prefix = only ? `${PREFIX}${only.id}:` : PREFIX;
  const keys = await kv.list(prefix);
  const records = [];
  for (const key of keys) {
    const value = await kv.read(key);
    if (value !== null) records.push({ key, value });
  }
  const { sites, unreadable } = groupQueue(records);
  console.log('\n  Atlas access requests\n');
  if (!sites.length) console.log('  Nothing pending.\n');
  for (const site of sites) {
    console.log(`  ${site.name} (${site.tenant}) - ${site.requests.length} pending`);
    for (const request of site.requests) console.log(`    ${when(request.at)} Cairo   ${request.email}`);
    console.log('');
  }
  if (unreadable) console.log(`  ${unreadable} record(s) could not be read and are not shown.\n`);
  console.log('  Clear one:  node scripts/access-requests.mjs --done --tenant <site> --email <address> --by "Mina"\n');
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) await main();
