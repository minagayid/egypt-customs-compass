#!/usr/bin/env node
// Put the decisions waiting for the reviewing doctor on the page they are answered from.
//
// Two register items are clinical questions about this tool's own behaviour, and they were waiting
// in a project register, which means asking a doctor to settle them in a chat thread. This writes
// them into the store the reviewer page reads, so they arrive as questions with buttons.
//
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/homz-decisions-seed.mjs [--apply]
//
// Without --apply it prints the value it would write and changes nothing. It never removes an
// answer already recorded: an item that already carries a decision is left exactly as it is.
import { DECISIONS } from '../lib/homz/decisions.mjs';


const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log('node scripts/homz-decisions-seed.mjs [--apply]');
  process.exit(0);
}
const value = JSON.stringify(DECISIONS);

if (!args.has('--apply')) {
  console.log('Would write these ' + DECISIONS.length + ' decisions to the reviewer store (nothing changed):');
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
