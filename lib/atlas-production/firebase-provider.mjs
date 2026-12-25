const BASE = 'https://identitytoolkit.googleapis.com/v1/';
const PATHS = new Set(['accounts:signUp', 'accounts:sendOobCode', 'accounts:signInWithPassword']);

export async function firebaseCall({path, input, webApiKey, request = fetch}) {
  if (!PATHS.has(path) || !/^[A-Za-z0-9_-]{20,100}$/.test(webApiKey ?? '')) return {status:'unavailable'};
  try {
    const response = await request(BASE + path + '?key=' + encodeURIComponent(webApiKey), {
      method:'POST', headers:{'content-type':'application/json'}, cache:'no-store',
      redirect:'manual', signal:AbortSignal.timeout(6500), body:JSON.stringify(input)
    });
    if (response.status === 429) return {status:'rate_limited'};
    if (response.status >= 500 || response.status === 403 || response.status < 200 || (response.status >= 300 && response.status < 400))
      return {status:'unavailable'};
    const data = await response.json();
    if (!response.ok) {
      if (data?.error?.message === 'TOO_MANY_ATTEMPTS_TRY_LATER') return {status:'rate_limited'};
      return {status:'denied'};
    }
    if (path === 'accounts:sendOobCode') return {status:'ok'};
    return typeof data?.idToken === 'string' && data.idToken.length <= 12000
      ? {status:'ok', idToken:data.idToken,...(path==='accounts:signInWithPassword'&&typeof data.refreshToken==='string'&&data.refreshToken.length<=8192?{refreshToken:data.refreshToken}:{})} : {status:'unavailable'};
  } catch { return {status:'unavailable'}; }
}

export async function requestEmailVerification({action, email, password, webApiKey, request=fetch}) {
  if (action !== 'create' && action !== 'resend') return {status:'denied'};
  const sign = action === 'create' ? 'accounts:signUp' : 'accounts:signInWithPassword';
  const user = await firebaseCall({path:sign, input:{email,password,returnSecureToken:true},webApiKey,request});
  if (user.status !== 'ok') return user;
  // Don't mix Firebase's address verification (VERIFY_EMAIL) with passwordless sign-in (EMAIL_SIGNIN).
  return firebaseCall({path:'accounts:sendOobCode',input:{requestType:'VERIFY_EMAIL',idToken:user.idToken},webApiKey,request});
}

/* The Google provider, server side. The page gets a Google ID token from Google's own
 * sign-in library; this exchanges it for a Firebase token for the same project, so the
 * identity that comes back is one Google has vouched for and Firebase has recorded. The
 * exchange is what makes the "Google" provider in the Firebase project the thing that is
 * actually used, rather than a toggle that does nothing. */
export async function firebaseSignInWithGoogle({ googleIdToken, requestUri, webApiKey, request = fetch }) {
  if (typeof googleIdToken !== 'string' || googleIdToken.length < 100 || googleIdToken.length > 12000) return { status: 'denied' };
  if (typeof requestUri !== 'string' || !/^https:\/\/[^/]+\//.test(requestUri)) return { status: 'denied' };
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(webApiKey ?? '')) return { status: 'unavailable' };
  let response, data;
  try {
    response = await request(BASE + 'accounts:signInWithIdp?key=' + encodeURIComponent(webApiKey), {
      method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(6500),
      body: JSON.stringify({
        postBody: 'id_token=' + encodeURIComponent(googleIdToken) + '&providerId=google.com',
        requestUri, returnSecureToken: true, returnIdpCredential: false,
      }),
    });
  } catch { return { status: 'unavailable' }; }
  if (response.status === 429) return { status: 'rate_limited' };
  if (!response.ok) {
    // A token Google itself refused, or a provider that is not enabled, is a refusal, not an outage.
    if (response.status === 400) return { status: 'denied' };
    return { status: 'unavailable' };
  }
  try { data = await response.json(); } catch { return { status: 'unavailable' }; }
  if (data?.error?.message === 'TOO_MANY_ATTEMPTS_TRY_LATER') return { status: 'rate_limited' };
  if (typeof data?.idToken !== 'string' || data.idToken.length > 12000) return { status: 'unavailable' };
  return { status: 'ok', idToken: data.idToken };
}
