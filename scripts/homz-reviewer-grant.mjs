#!/usr/bin/env node
// The reviewer's grant, derived from the account that was created rather than typed by hand.
//
// A reviewer needs two things that have to agree: the account, whose id is generated when it is
// created, and a grant entry in HOMZ_CLINIC_GRANTS whose `clinicianId` is that same id. The id a
// review records is the account id, so if the grant carries anything else the two halves describe
// different people: he signs in, and the reviewer route answers as though the account were broken.
//
// So the id is read out of the store, never typed. This script does two things and nothing else:
//
//   derive   reads the account id for an address, prints the grant entry (and, given the current
//            value, the whole HOMZ_CLINIC_GRANTS value with that entry merged in).
//   check    reads the account id for an address and the value that is about to be deployed, and
//            says whether the pair matches, before anyone is told the account is ready.
//
// Both are read-only against the store. Nothing here writes a secret or redeploys: the value is
// pasted into HOMZ_CLINIC_GRANTS and deployed by whoever owns the deployment.
//
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/homz-reviewer-grant.mjs derive --email him@example.com \
//       --cases <case-id>,<case-id> [--current current-grants.json] [--tenant tenant-a]
//
//   ... node scripts/homz-reviewer-grant.mjs check --email him@example.com \
//       --value grants-to-deploy.json
//
// `--value -` reads the value from stdin. Exit code 1 means the pair does not match, and the
// message says which half is wrong.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { clinicGrants } from '../functions/api/homz/clinic/_access.mjs';

const sha256Hex = (text) => createHash('sha256').update(String(text)).digest('hex');
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;
const TENANT = /^[a-z][a-z0-9-]{0,47}$/;
const CASE_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export function parseArgs(argv) {
  const out = { mode: argv[0] };
  for (let i = 1; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!['--email', '--tenant', '--cases', '--current', '--value'].includes(flag)) throw new Error('Unknown option ' + flag);
    const value = argv[i + 1];
    if (value === undefined || (value.startsWith('--') && value !== '-')) throw new Error('Missing value for ' + flag);
    out[flag.slice(2)] = value;
    i += 1;
  }
  if (!['derive', 'check'].includes(out.mode)) throw new Error('First argument is derive or check');
  const email = String(out.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error('--email must be a real address');
  const tenant = String(out.tenant || 'tenant-a');
  if (!TENANT.test(tenant)) throw new Error('--tenant is not a tenant id');
  return { ...out, email, tenant };
}

export function caseIds(raw) {
  const list = String(raw || '').split(',').map((x) => x.trim()).filter(Boolean);
  for (const id of list) if (!CASE_ID.test(id)) throw new Error('Not a case id: ' + id);
  return [...new Set(list)];
}

/* The grant entry, built from the id the store holds. `clinicianId` is the account id: a review
   records that id, so the grant has to name the same one. */
export function grantEntry({ email, accountId, tenant, cases }) {
  if (typeof accountId !== 'string' || !accountId) throw new Error('No account id to derive the grant from');
  return { email, clinicianId: accountId, tenant, cases: [...cases] };
}

/* Merge one entry into a value that already has entries, keeping the others as they are. An
   address that is already present is replaced rather than duplicated: a second entry for the
   same person is refused by the store's own validation, so writing one would break the list. */
export function mergeGrant(current, entry) {
  const value = current && typeof current === 'object' && Array.isArray(current.grants)
    ? current
    : { version: 1, grants: [] };
  const grants = value.grants.filter((g) => String(g && g.email).toLowerCase() !== entry.email);
  grants.push(entry);
  return { version: 1, grants };
}

/* Does the value that is about to be deployed name this account, with this id? Returns the plain
   facts so the caller can say which half is wrong instead of "invalid". */
export function checkPair({ email, accountId, value }) {
  const parsed = clinicGrants(typeof value === 'string' ? value : JSON.stringify(value));
  if (!parsed) return { ok: false, code: 'value_invalid', message: 'HOMZ_CLINIC_GRANTS would be rejected as a whole: no reviewer or clinic grant in it would work. Check every entry, not only this one.' };
  const grant = parsed.get(email);
  if (!grant) return { ok: false, code: 'no_entry', message: 'No grant entry for ' + email + ', so the reviewer route would refuse the account as not_reviewer.' };
  if (grant.clinicianId !== accountId) {
    return {
      ok: false,
      code: 'id_mismatch',
      message: 'The grant names clinicianId ' + grant.clinicianId + ' and the account id is ' + accountId + '. He would sign in and then be refused as a reviewer.',
      grant_id: grant.clinicianId,
      account_id: accountId,
    };
  }
  return { ok: true, code: 'match', clinicianId: grant.clinicianId, tenant: grant.tenant, cases: [...grant.ids] };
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

async function readValue(kv, key) {
  const res = await fetch(kv.root + '/values/' + encodeURIComponent(key), {
    headers: { Authorization: `Bearer ${kv.token}` }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`KV read ${key} failed (${res.status})`);
  return res.text();
}

/* The account id, from the address. This is the only source of it: a typed id is what this
   script exists to avoid. */
export async function accountIdFor(kv, email) {
  const id = await readValue(kv, 'email:' + sha256Hex(email));
  if (!id) throw new Error('No account with that address. Create the account first.');
  return String(id).trim();
}

export async function roleFor(kv, tenant, id) {
  const raw = await readValue(kv, 'member:' + tenant + ':' + id);
  if (!raw) return null;
  try { return JSON.parse(raw).role || 'member'; } catch { return null; }
}

function readFileOrStdin(path) {
  if (path === '-') return readFileSync(0, 'utf8');
  return readFileSync(path, 'utf8');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const kv = config();
  const accountId = await accountIdFor(kv, args.email);

  if (args.mode === 'derive') {
    const cases = caseIds(args.cases);
    const entry = grantEntry({ email: args.email, accountId, tenant: args.tenant, cases });
    const current = args.current ? JSON.parse(readFileOrStdin(args.current)) : null;
    const value = mergeGrant(current, entry);
    const role = await roleFor(kv, 'homzdoctor', accountId);
    console.log('account id: ' + accountId);
    console.log('membership role on homzdoctor: ' + (role || 'not a member'));
    if (role !== 'reviewer') console.log('not the reviewer role yet: run scripts/account-set-role.mjs --role reviewer --apply');
    const text = JSON.stringify(value);
    const pair = checkPair({ email: args.email, accountId, value: text });
    console.log('check on the derived value: ' + (pair.ok ? 'match' : pair.code + ' - ' + pair.message));
    console.log('HOMZ_CLINIC_GRANTS=' + text);
    if (!pair.ok) process.exitCode = 1;
    return;
  }

  const text = readFileOrStdin(args.value);
  const pair = checkPair({ email: args.email, accountId, value: text });
  console.log('account id: ' + accountId);
  if (pair.ok) {
    console.log('the grant names this account: clinicianId ' + pair.clinicianId + ', tenant ' + pair.tenant + ', ' + pair.cases.length + ' case(s)');
  } else {
    console.log(pair.code + ': ' + pair.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
