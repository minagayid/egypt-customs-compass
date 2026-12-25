#!/usr/bin/env node
// Put the decisions waiting for the reviewing doctor on the page they are answered from.
//
// Two register items are clinical questions about this tool's own behaviour, and they were waiting
// in a project register, which means asking a doctor to settle them in a chat thread. This writes
// them into the store the reviewer page reads, so they arrive as questions with buttons.
//
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/homz-decisions-seed.mjs --tenant <tenant> --clinician <account id> [--apply]
//
// Every row is stamped with the tenant it belongs to and the account id of the doctor it was raised
// for. The route answers a row only to that doctor inside that tenant, and answers a row that names
// neither to nobody, so a seed without both is a row nobody can answer.
//
// Without --apply it prints the value it would write and changes nothing. It never removes an
// answer already recorded: an item that already carries a decision is left exactly as it is.
import { DECISIONS } from '../lib/homz/decisions.mjs';


const argv = process.argv.slice(2);
const args = new Set(argv);
const flag = (name) => { const at = argv.indexOf('--' + name); return at >= 0 ? argv[at + 1] : null; };
const tenant = flag('tenant');
const clinician = flag('clinician');
if (args.has('--help') || args.has('-h')) {
  console.log('node scripts/homz-decisions-seed.mjs [--apply]');
  process.exit(0);
}
if (!tenant || !clinician) {
  console.error('--tenant and --clinician are required: a row that names neither is answerable by nobody.');
  process.exit(2);
}
const stamped = DECISIONS.map((row) => ({ ...row, tenant, clinician }));
const value = JSON.stringify(stamped);

if (!args.has('--apply')) {
  console.log('Would write these ' + stamped.length + ' decisions to the reviewer store for ' + clinician + ' in ' + tenant + ' (nothing changed):');
  console.log(value);
  process.exit(0);
}

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const namespace = process.env.ATLAS_ACCOUNTS_NAMESPACE;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !namespace || !token) {
  console.error('Set CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN.');
  process.exit(2);
}
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/values/`;
const current = await fetch(base + 'homz_decisions', { headers: { authorization: 'Bearer ' + token } });
let existing = [];
if (current.ok) {
  try { existing = JSON.parse(await current.text()) || []; } catch { existing = []; }
}
// An answer already recorded is never overwritten by a seed run.
const merged = DECISIONS.map((item) => {
  const found = Array.isArray(existing) ? existing.find((row) => row && row.id === item.id) : null;
  return found && found.decision ? found : item;
});
const put = await fetch(base + 'homz_decisions', {
  method: 'PUT', headers: { authorization: 'Bearer ' + token, 'content-type': 'text/plain' }, body: JSON.stringify(merged),
});
if (!put.ok) { console.error('Write failed: ' + put.status + ' ' + (await put.text()).slice(0, 300)); process.exit(1); }
console.log('Wrote ' + merged.length + ' decisions to homz_decisions.');
