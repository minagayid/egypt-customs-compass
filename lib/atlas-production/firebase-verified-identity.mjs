// Server-only adapter. Authorities: Firebase Auth REST accounts.lookup and Identity Platform.
const ENDPOINT = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function claimsHint(value) {
  if (typeof value !== 'string' || value.length > 12000) return null;
  const chunks = value.split('.');
  if (chunks.length !== 3 || chunks.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return null;
  try {
    const bytes = Uint8Array.from(atob(chunks[1].replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const claim = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return claim && typeof claim === 'object' ? claim : null;
  } catch { return null; }
}

/* `allowProviders` is the caller's own rule about how the person signed in. It defaults to the
 * password provider, so the verified production lane keeps exactly the behaviour it had; a
 * caller that wants a Google sign-in to count says so, and only it is widened. */
export async function lookupVerifiedIdentity({ projectId, webApiKey, idToken, now = Date.now(), request = fetch, allowProviders = ['password'] }) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId ?? '') || !/^[A-Za-z0-9_-]{20,100}$/.test(webApiKey ?? '')) {
    return { status: 'unavailable' };
  }
  // This is only an early rejection filter. Nothing decoded here can authorize a session.
  const claim = claimsHint(idToken), seconds = Math.floor(now / 1000);
  if (!claim || claim.iss !== 'https://securetoken.google.com/' + projectId || claim.aud !== projectId ||
      typeof claim.sub !== 'string' || !claim.sub || claim.sub.length > 128 ||
      !Number.isInteger(claim.exp) || claim.exp <= seconds ||
      !Number.isInteger(claim.auth_time) || claim.auth_time > seconds + 30 ||
      claim.firebase?.tenant != null || !allowProviders.includes(claim.firebase?.sign_in_provider)) return { status: 'denied' };
  let res, data;
  try {
    res = await request(ENDPOINT + '?key=' + encodeURIComponent(webApiKey), {
      method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', redirect: 'manual',
      body: JSON.stringify({ idToken }), signal: AbortSignal.timeout(6500),
    });
    if (res.status === 400 || res.status === 401) return { status: 'denied' };
    if (!res.ok) return { status: 'unavailable' };
    data = await res.json();
  } catch { return { status: 'unavailable' }; }
  if (!Array.isArray(data?.users) || data.users.length !== 1) return { status: 'denied' };
  const user = data.users[0];
  if (!user || user.disabled === true || user.localId !== claim.sub || user.tenantId != null) return { status: 'denied' };
  const validSince = user.validSince == null ? 0 : Number(user.validSince);
  if (!Number.isInteger(validSince) || validSince < 0 || claim.auth_time < validSince) return { status: 'denied' };
  const email = typeof user.email === 'string' ? user.email.toLowerCase().trim() : '';
  if (user.emailVerified !== true || !emailPattern.test(email) || email.length > 254) return { status: 'unverified' };
  // The name the provider holds is carried for display only; it decides nothing.
  const name = typeof user.displayName === 'string' ? user.displayName.trim().slice(0, 80) : '';
  return { status: 'verified', identity: { provider: 'firebase', projectId, subject: user.localId, email, name, validSince } };
}
