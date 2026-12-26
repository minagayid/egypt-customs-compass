// Delete the rows that have expired, in bounded batches, for the owner.
//
// Nothing here decides anything: a row past its expiry is already refused by the routes that read
// it (an expired session, an expired reset token, an expired challenge are all rejected before use).
// This is the other half of that - the rows going away - and it is bounded on purpose: each
// statement deletes at most BATCH rows and the loop stops after MAX_BATCHES, so one call cannot hold
// the database for a long time, and a large backlog drains over several calls rather than in one
// unbounded DELETE.
//
// Cloudflare Pages has no cron trigger, so nothing calls this by itself. Until a scheduled caller
// exists (the repo's GitHub Actions workflows are the candidate), expired rows accumulate: they are
// refused, they are not removed. That sentence belongs in the audit row next to this route.
//
//   POST /api/auth/sweep            with x-owner-token
//   {"deleted": {"sessions": 12, "resetTokens": 0, "emailChallenges": 3, "attempts": 40}, "done": true}
import { fail, guard, json, ownerOnly, getAccountsDb, sameOrigin } from './_lib.mjs';

export const BATCH = 500;
export const MAX_BATCHES = 20;

/* One table at a time, one bounded statement per pass. The condition is the expiry column, which
 * each of these tables has, and the row count is what says whether there is more to do. */
const SWEEPS = [
  ['sessions', 'DELETE FROM sessions WHERE expires_at < ?'],
  ['resetTokens', 'DELETE FROM reset_tokens WHERE expires_at < ?'],
  ['emailChallenges', 'DELETE FROM email_challenges WHERE expires_at < ?'],
  /* Attempt counters are not expiring rows in the same sense: a window that has ended is spent and
   * carries no meaning, so it goes the same way. */
  ['attempts', 'DELETE FROM auth_limits WHERE window_start < ?'],
];

export async function sweepExpired(env, now = new Date()) {
  const db = getAccountsDb(env);
  const cutoff = now.toISOString();
  const deleted = {};
  let done = true;
  for (const [name, sql] of SWEEPS) {
    let removed = 0;
    for (let pass = 0; pass < MAX_BATCHES; pass += 1) {
      /* D1's DELETE takes no LIMIT in a portable way, so the batch is bounded by a subquery on the
         primary key instead: at most BATCH rows per statement. */
      const statement = sql.includes('sessions')
        ? 'DELETE FROM sessions WHERE sid_hash IN (SELECT sid_hash FROM sessions WHERE expires_at < ? LIMIT ' + BATCH + ')'
        : sql.includes('reset_tokens')
          ? 'DELETE FROM reset_tokens WHERE token_hash IN (SELECT token_hash FROM reset_tokens WHERE expires_at < ? LIMIT ' + BATCH + ')'
          : sql.includes('email_challenges')
            ? 'DELETE FROM email_challenges WHERE token_hash IN (SELECT token_hash FROM email_challenges WHERE expires_at < ? LIMIT ' + BATCH + ')'
            : 'DELETE FROM auth_limits WHERE key_hash IN (SELECT key_hash FROM auth_limits WHERE window_start < ? LIMIT ' + BATCH + ')';
      const result = await db.prepare(statement).bind(cutoff).run();
      const changed = Number((result && result.meta && result.meta.changes) || 0);
      removed += changed;
      if (changed < BATCH) break;
      if (pass === MAX_BATCHES - 1) done = false;
    }
    deleted[name] = removed;
  }
  return { deleted, done, cutoff };
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  if (!(await ownerOnly(env, request))) return fail(403, 'owner_only', 'This route is for the site owner.');
  try {
    return json(await sweepExpired(env));
  } catch (error) {
    return guard(error);
  }
}
