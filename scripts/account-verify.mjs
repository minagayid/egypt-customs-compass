#!/usr/bin/env node
// Mark one account's address as confirmed, by the owner, without sending anything.
//
// This is an assertion, not a proof. users.verified_at means "the owner is satisfied this address
// belongs to this person"; the proof would be a link opened from a message sent to the address, and
// this site cannot send mail yet (functions/api/auth/_sender.mjs waits for ATLAS_MAIL_SENDER).
// So the record this writes is only as good as the person who asserted it, and the reason is
// required and kept for that reason:
//
//   verified_at is set only for the owner's own address, and only where the owner has stated that
//   address as their own, and never for a third party, because the owner can speak for an address
//   he owns and cannot assert that somebody else owns one.
//
// One route asks for it: filing a case into a lab queue, because that is the only write that puts a
// row in front of another person. Nothing else in the product needs a confirmed address.
//
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_D1_ID=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/account-verify.mjs --email m@example.com --reason "the owner's own address" \
//       --by "Mina" [--apply]
//
// Dry run by default: it says what it would set and changes nothing.

import { pathToFileURL } from 'node:url';
import { findUserByEmail, normaliseEmail } from '../functions/api/auth/_lib.mjs';
import { storeFromEnv, accountsEnv } from './owner-store.mjs';

export const ASSERTION = 'verified_at is an assertion by the account owner, not a proof of ownership: '
  + 'it is set only for the owner\'s own address, where the owner has stated that address as their own, and never for a third party.';

export async function confirmAddress(store, input, {apply = false, now = new Date()} = {}) {
  const email = normaliseEmail(input.email || '');
  const reason = String(input.reason || '').trim();
  const by = String(input.by || '').trim();
  if (!email.includes('@')) throw new Error('--email is the account address');
  if (reason.length < 8) throw new Error('--reason records why the owner is asserting this, and is required');
  if (by.length < 2) throw new Error('--by is your name, so the record says who asserted it');

  const env = accountsEnv(store);
  const user = await findUserByEmail(env, email);
  if (!user) throw new Error('No account with that address');
  if (user.verified_at) return {id: user.id, email, changed: false, verified_at: user.verified_at};

  if (apply) {
    await env.ATLAS_ACCOUNTS_DB.prepare('UPDATE users SET verified_at = ? WHERE id = ? AND verified_at IS NULL')
      .bind(now.toISOString(), user.id).run();
    /* Read back through the same lookup the product uses: a write that reported success and left
       the column empty would otherwise be announced as done. */
    const after = await findUserByEmail(env, email);
    if (!after || !after.verified_at) throw new Error('The address was not marked confirmed; nothing changed');
    if (store.kv) {
      try {
        await store.kv.put(`audit:${now.toISOString()}:account.verify:${user.id}`, JSON.stringify({
          action: 'account.verify', email, actor: by, reason, at: now.toISOString(), assertion: ASSERTION,
        }));
      } catch { /* the audit line is a record, not the change: the column is what matters */ }
    }
    return {id: user.id, email, changed: true, verified_at: after.verified_at};
  }
  return {id: user.id, email, changed: false, verified_at: null, wouldSet: now.toISOString()};
}

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--apply') { out.apply = true; continue; }
    if (!['--email', '--reason', '--by'].includes(flag)) throw new Error('Unknown option ' + flag);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error('Missing value for ' + flag);
    out[flag.slice(2)] = value;
    i += 1;
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = parse(process.argv.slice(2));
    const result = await confirmAddress(storeFromEnv(), args, {apply: Boolean(args.apply)});
    if (!result.changed && result.verified_at) {
      console.log(`${result.email} was already confirmed at ${result.verified_at}. Nothing to do.`);
    } else if (!result.changed) {
      console.log(`${result.email} would be marked confirmed at ${result.wouldSet} (not written; add --apply).`);
      console.log(ASSERTION);
    } else {
      console.log(`${result.email} is marked confirmed at ${result.verified_at}.`);
      console.log(ASSERTION);
      console.log('This is what filing a case into a lab queue needs, and nothing else does.');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
