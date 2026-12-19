// Staging-only server adapter. Session storage is injected; tests do not touch production.
import { eligibility, verifiedAccountKey } from './pilot-policy.mjs';
import { lookupVerifiedIdentity } from './firebase-verified-identity.mjs';
import { firebaseCall, requestEmailVerification } from './firebase-provider.mjs';

const json = (value, status=200, headers={}) => new Response(JSON.stringify(value),{
  status, headers:{'cache-control':'no-store','content-type':'application/json; charset=utf-8',...headers}
});
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Explicit opt-in with a short automatic expiry, on the isolated GenoPedia alias only.
export function isOpenGenoPediaTest(env, now=Date.now()) {
  const expiry=env?.ATLAS_PAGES_OPEN_TEST_UNTIL;
  if (env?.ATLAS_VERIFIED_LOGIN_STAGE!=='isolated-preview'||
      env?.ATLAS_VERIFIED_LOGIN_TENANT!=='genopedia'||
      env?.ATLAS_PREVIEW_ORIGIN!=='https://atlas-verified-staging.atlasworkbench.pages.dev'||
      typeof expiry!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(expiry))return false;
  const deadline=Date.parse(expiry);
  return Number.isFinite(deadline)&&now<deadline&&deadline-now<=40*60*1000;
}
export async function handlePreview({request, env, readBody, reserveAttempt, beginScopedSession, providerFetch=fetch}) {
  const tenant = env.ATLAS_VERIFIED_LOGIN_TENANT;
  if (!eligibility(env,tenant) || !env.ATLAS_PREVIEW_ORIGIN || new URL(request.url).origin !== env.ATLAS_PREVIEW_ORIGIN)
    return json({code:'not_found'},404);
  const openTest=isOpenGenoPediaTest(env);
  if (request.method === 'GET') return json({tenant,enabled:true,...(openTest?{open_test:true}:{})});
  if (request.method !== 'POST') return json({code:'method_not_allowed'},405);
  if (request.headers.get('Origin') !== env.ATLAS_PREVIEW_ORIGIN ||
      !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({code:'invalid_request'},403);
  let data;
  try { data = await readBody(request,6000); } catch { return json({code:'invalid_request'},400); }
  const action = data?.action;
  const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
  const password = data?.password;
  if (data?.tenant !== tenant || !['create','resend','signin','reset'].includes(action) ||
    email.length > 254 || !emailPattern.test(email) || (action !== 'reset' && (typeof password !== 'string' ||
    password.length < 12 || password.length > 128))) return json({code:'invalid_request'},400);
  const allow = String(env.ATLAS_PREVIEW_ALLOWED_EMAILS || '').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
  if (!openTest && !allow.includes(email)) return json({code:'preview_invitation_required'},403);
  try {
    if (!await reserveAttempt({request,tenant,email,action})) return json({code:'retry_later'},429);
  } catch { return json({code:'unavailable'},503); }
  const webApiKey=env.ATLAS_FIREBASE_WEB_API_KEY;
  try {
    if (action === 'reset') {
      const result=await firebaseCall({path:'accounts:sendOobCode',
        input:{requestType:'PASSWORD_RESET',email},webApiKey,request:providerFetch});
      if (result.status === 'rate_limited') return json({code:'retry_later'},429);
      if (result.status === 'unavailable') return json({code:'unavailable'},503);
      // An absent account and a successful request deliberately look identical.
      return json({code:'reset_requested_if_eligible'},202);
    }
    if (action === 'create' || action === 'resend') {
      const result=await requestEmailVerification({action,email,password,webApiKey,request:providerFetch});
      if (result.status === 'rate_limited') return json({code:'retry_later'},429);
      if (result.status === 'unavailable') return json({code:'unavailable'},503);
      // Do not disclose whether an account already exists or return any provider token.
      // Distinguish a rejected operation from an accepted verification message.
      return result.status==='ok' ? json({code:'verification_requested'},202) : json({code:'verification_unavailable'},400);
    }
    const proof=await firebaseCall({path:'accounts:signInWithPassword',input:{email,password,returnSecureToken:true},webApiKey,request:providerFetch});
    if (proof.status === 'rate_limited') return json({code:'retry_later'},429);
    if (proof.status === 'unavailable') return json({code:'unavailable'},503);
    if (proof.status !== 'ok') return json({code:'invalid_signin'},401);
    const checked=await lookupVerifiedIdentity({projectId:env.ATLAS_FIREBASE_PROJECT_ID,webApiKey,idToken:proof.idToken,request:providerFetch});
    if (checked.status === 'unavailable') return json({code:'unavailable'},503);
    if (checked.status === 'unverified') return json({code:'verify_email_first'},403);
    if (checked.status !== 'verified' || checked.identity.email !== email) return json({code:'invalid_signin'},401);
    const key=await verifiedAccountKey(checked.identity,tenant);
    if (!key) return json({code:'not_found'},404);
    const cookie=await beginScopedSession({tenant,key,identity:checked.identity,refreshToken:proof.refreshToken});
    if (typeof cookie !== 'string' || !cookie.startsWith('atlas_verified_'+tenant+'=') || !/;\s*HttpOnly(?:;|$)/i.test(cookie) ||
      !/;\s*Secure(?:;|$)/i.test(cookie)) return json({code:'unavailable'},503);
    return json({code:'signed_in',tenant},200,{'set-cookie':cookie});
  } catch { return json({code:'unavailable'},503); }
}
