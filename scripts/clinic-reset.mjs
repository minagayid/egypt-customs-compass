#!/usr/bin/env node
// Owner-run password reset for the HomzDoctor clinic.
//
// There is no public "forgot my password" form on purpose: the clinic owner is the only
// issuer, and every reset leaves a record of who asked for it and why. This script mints
// one reset token and prints the three things the owner needs:
//
//   1. the link to send the clinician,
//   2. the exact wrangler command that stores the token's hash in the HOMZ_KV namespace,
//   3. the message text to send with the link.
//
// The token itself is printed once and never written to disk. Only its SHA-256 hash goes
// into the KV record, so a copy of the namespace cannot be used to reset anything.
//
// Usage:
//   node scripts/clinic-reset.mjs --email dr.ahmed@example.com --reason "forgot password, called the clinic" --by "Mina"
//   node scripts/clinic-reset.mjs ... --namespace <HOMZ_KV namespace id>   # also prints the ready command
//
// Set HOMZ_KV_NAMESPACE in the environment instead of passing --namespace if you prefer.

import { issueReset } from '../lib/clinic-reset.mjs';

const SITE = 'https://atlasworkbench.pages.dev';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    const name = key.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${name}`);
    out[name] = value;
    i += 1;
  }
  return out;
}

function die(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const email = String(args.email || '').trim().toLowerCase();
const reason = String(args.reason || '').trim();
const issuedBy = String(args.by || '').trim();
const namespace = String(args.namespace || process.env.HOMZ_KV_NAMESPACE || '').trim();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) die('--email must be the clinician account address, e.g. --email dr.ahmed@example.com');
if (reason.length < 8) die('--reason is the record of why this reset happened. Write at least a few words, e.g. --reason "forgot password, asked at the desk".');
if (issuedBy.length < 2) die('--by is your name, so the audit line says who issued it.');

// An in-memory stand-in: this script does not touch the network. It mints the record and
// prints the command that stores it, so the owner sees exactly what is being written.
const store = new Map();
const kv = {
  async get(key) { return store.get(key) ?? null; },
  async put(key, value) { store.set(key, value); },
  async delete(key) { store.delete(key); },
};

const { token, hash, record } = await issueReset(kv, { email, reason, issuedBy });
const link = `${SITE}/homzdoctor/clinic/?reset=${token}`;
const key = `reset:${hash}`;
const payload = JSON.stringify(record);

const line = (label, value) => console.log(`  ${label.padEnd(11)} ${value}`);

console.log('\n  HomzDoctor clinic - password reset\n');
line('Account', email);
line('Reason', reason);
line('Issued by', issuedBy);
line('Expires', `${new Date(record.expires_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} Cairo (30 minutes)`);
line('Token hash', hash);
console.log('\n  1. Store the hash in the HOMZ_KV namespace (the token itself is never stored):\n');
if (namespace) {
  console.log(`     npx wrangler kv key put --namespace-id ${namespace} --remote '${key}' '${payload}' --expiration-ttl 1800\n`);
} else {
  console.log(`     npx wrangler kv key put --namespace-id <HOMZ_KV namespace id> --remote '${key}' '${payload}' --expiration-ttl 1800\n`);
  console.log('     (pass --namespace or set HOMZ_KV_NAMESPACE to have this line filled in)\n');
}
console.log('  2. Send the clinician this link, on the channel you already use for them:\n');
console.log(`     ${link}\n`);
console.log('  3. Message text:\n');
console.log(`     Hey - here is a link to set a new password for the clinic account (${email}).`);
console.log('     It works once and expires in 30 minutes. Open it, choose a password of at least');
console.log('     10 characters, and everything else that was signed in gets signed out.\n');
console.log('  The link is shown only here. Opening it changes nothing until the clinician submits');
console.log('  the form, and every other signed-in browser is signed out the moment they do.\n');
console.log('  Both steps are audited: issuing writes reset.issue with your name and the reason,');
console.log('  redeeming writes reset.redeem with the account and the number of tokens cancelled.');
console.log('  Audit lines are kept for 400 days, longer than the 120-day case retention.\n');
