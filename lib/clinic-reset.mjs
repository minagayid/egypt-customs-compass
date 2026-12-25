// Owner-run password reset for the HomzDoctor clinician account.
//
// The model, from the spec Mina's agent wrote:
//   - there is no public self-service reset and no shared password;
//   - an owner issues a reset on their own machine, for a named clinician, with a reason;
//   - the token is 32 random bytes, shown once, and only its SHA-256 hash is stored;
//   - it expires in thirty minutes, it is single use, and redeeming it signs out every
//     existing session and cancels every other outstanding token for that account;
//   - redemption is a POST, it does not sign the person in, and it never locks the account.
//
// What this module cannot promise, and says so rather than pretending: KV has no
// compare-and-swap, so two redemptions of the same token in the same instant are not
// serialised by the store. The token is deleted as the first write, which closes the window
// to a single request in practice; the real fix is to move these records to D1 and claim
// them with an UPDATE ... WHERE used_at IS NULL, which lands with the account deploy.
// Nothing else about the flow depends on that.

export const RESET_TTL_MS = 30 * 60 * 1000;
// Twelve, the same floor the credential screens ask for. This flow keeps its own constant
// because it is its own endpoint with its own copy - the clinic page and the reset link it
// issues - and the account it protects reads cases, so it is the one flow where a lower floor
// would be learned wrong.
export const RESET_MIN_PASSWORD = 12;

const enc = new TextEncoder();

export async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(input)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const resetKey = (hash) => 'reset:' + hash;
const auditKey = (at, id) => `audit:${at}:${id}`;

async function audit(kv, entry) {
  const at = entry.at;
  await kv.put(auditKey(at, entry.id || newToken().slice(0, 12)), JSON.stringify(entry), {
    expirationTtl: 60 * 60 * 24 * 400,
  });
}

// The owner's side: one record per issued token, and one audit line saying who asked, for
// whom, why and when. The token itself is never stored.
export async function issueReset(kv, { email, reason, issuedBy, now = Date.now(), token = newToken() }) {
  const address = String(email || '').trim().toLowerCase();
  if (!address.includes('@')) throw new Error('a real email address is required');
  if (!String(reason || '').trim()) throw new Error('a reason is required');
  if (!String(issuedBy || '').trim()) throw new Error('who is issuing it is required');
  const hash = await sha256Hex(token);
  const record = {
    email: address,
    hash,
    issued_by: String(issuedBy).trim().slice(0, 120),
    reason: String(reason).trim().slice(0, 300),
    issued_at: new Date(now).toISOString(),
    expires_at: new Date(now + RESET_TTL_MS).toISOString(),
    used_at: null,
  };
  await kv.put(resetKey(hash), JSON.stringify(record), { expirationTtl: Math.floor(RESET_TTL_MS / 1000) });
  await audit(kv, {
    id: 'issue:' + hash.slice(0, 12),
    at: new Date(now).toISOString(),
    action: 'reset.issue',
    email: address,
    actor: record.issued_by,
    reason: record.reason,
    expires_at: record.expires_at,
  });
  return { token, hash, record };
}

// Every other live token for the same address is cancelled when one is redeemed, so a
// second link that was sent earlier cannot be used afterwards.
async function cancelOtherTokens(kv, email, keepHash) {
  const listed = await kv.list({ prefix: 'reset:' });
  let cancelled = 0;
  for (const key of listed.keys || []) {
    if (key.name === resetKey(keepHash)) continue;
    const raw = await kv.get(key.name);
    if (!raw) continue;
    let record;
    try { record = JSON.parse(raw); } catch { continue; }
    if (record.email === email) { await kv.delete(key.name); cancelled += 1; }
  }
  return cancelled;
}

// The redemption side. Returns a code, never a session: the person signs in afterwards.
export async function redeemReset(kv, { token, password, now = Date.now(), hashPassword, newSalt, client = null }) {
  const bad = (code) => ({ ok: false, code });
  const given = String(token || '').trim();
  if (!given) return bad('token_missing');
  if (String(password || '').length < RESET_MIN_PASSWORD) return bad('weak_password');
  const hash = await sha256Hex(given);
  const raw = await kv.get(resetKey(hash));
  if (!raw) return bad('token_not_usable');
  let record;
  try { record = JSON.parse(raw); } catch { return bad('token_not_usable'); }
  if (!record || record.used_at) return bad('token_not_usable');
  if (Date.parse(record.expires_at) <= now) {
    await kv.delete(resetKey(hash));
    return bad('token_expired');
  }
  const accountRaw = await kv.get('clinic:' + record.email);
  if (!accountRaw) return bad('token_not_usable');
  let account;
  try { account = JSON.parse(accountRaw); } catch { return bad('token_not_usable'); }

  // Single use, claimed by the first write: the token key goes before the password does.
  await kv.delete(resetKey(hash));

  const salt = newSalt();
  const updated = {
    ...account,
    salt,
    iterations: 100000,
    hash: await hashPassword(String(password), salt),
    // Bumping the epoch signs out every session that exists now, including one an attacker
    // may hold. Sessions carry the epoch they were issued under.
    epoch: Number(account.epoch || 0) + 1,
    reset_at: new Date(now).toISOString(),
  };
  await kv.put('clinic:' + record.email, JSON.stringify(updated));
  const cancelled = await cancelOtherTokens(kv, record.email, hash);

  await audit(kv, {
    id: 'redeem:' + hash.slice(0, 12),
    at: new Date(now).toISOString(),
    action: 'reset.redeem',
    email: record.email,
    actor: 'clinician',
    issued_by: record.issued_by,
    reason: record.reason,
    sessions_revoked: true,
    tokens_cancelled: cancelled,
    client,
  });
  return { ok: true, code: 'reset', email: record.email, tokensCancelled: cancelled };
}
