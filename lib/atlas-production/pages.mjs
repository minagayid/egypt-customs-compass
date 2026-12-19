import preview from './preview-assets.mjs';
import {routeVerifiedGenoPediaProduction} from './production-release.mjs';
import {productionAccountHandler} from './production-auth-handler.mjs';
import {previewSessions} from './preview-sessions.mjs';
import {previewProviderSealer,recheckFirebaseSession} from './provider-session-check.mjs';
import {lookupVerifiedIdentity} from './firebase-verified-identity.mjs';
import {firebaseCall,requestEmailVerification} from './firebase-provider.mjs';
import {verifiedAccountKey} from './pilot-policy.mjs';
import {makeProductionGenoPediaGuard} from './production-rate.mjs';
const page='/genopedia/verified-register/';
const api='/api/auth/verified/genopedia';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const assets={
 [page]:preview['/'].replaceAll('Atlas account preview','GenoPedia account').replaceAll('Verified account preview','Verified account').replace('This preview is for testing only. Do not enter patient information.','Use a verified email for GenoPedia only. Do not enter patient information.').replace('./preview-ui.mjs?tenant=genopedia','./ui.mjs').replace('./atlas-preview.css?tenant=genopedia','./ui.css').replace('Open my project preview account','Open GenoPedia').replace('Sign out of this preview','Sign out of GenoPedia'),
 [page+'ui.css']:preview['/atlas-preview.css'],
 [page+'ui.mjs']:preview['/preview-ui.mjs'].replace("new URLSearchParams(location.search).get('tenant')||'genopedia'","'genopedia'").replace("'/api/auth/firebase-preview'+suffix+'?tenant='+encodeURIComponent(selected)","'/api/auth/verified/genopedia'+suffix").replace("'/'+t+'/verified-account/'","'/genopedia/'").replace("Use one of the two exact Gmail addresses invited for this test.","Use your authorized testing address.").replace("Signed in. Earlier sessions for this preview account have ended.","Signed in to GenoPedia. Earlier sessions for this account have ended.").replace("return to this Atlas Pages preview tab and sign in. Do not sign in on the old Worker preview.","return to this page and sign in.").replace("Signed out of this preview.","Signed out of GenoPedia.").replace("This preview is not open.","New GenoPedia accounts are not available right now.").replace("verification_requested:","verification_requested_if_eligible:").replace("Confirmation requested. Look for the Firebase verification email in Inbox or Spam, then return here and sign in.","If eligible, look for the Firebase verification email in Inbox or Spam, then return here and sign in.").replace("Sign in with your invited email, or use Forgot password? if you need a new password.","Sign in with your verified email, or use Forgot password? to recover your account.")
};
const registrationHeaders={'X-Robots-Tag':'noindex, nofollow'};
export const onVerifiedProductionRequest=routeVerifiedGenoPediaProduction({
 async checkReadiness({database,seal,rateSecret}){
  if(!/^[a-f0-9]{64}$/.test(rateSecret??'')||rateSecret===seal)return false;
  await database.prepare('SELECT count(*) FROM atlas_verified_session_provider WHERE 0').first();
  return true;
 },
 async serve(request,scope){
  const pathname=new URL(request.url).pathname;
  const asset=assets[pathname];
  if(request.method==='GET'&&Object.hasOwn(assets,pathname))return new Response(asset,{headers:{...headers,...registrationHeaders,'Content-Type':pathname.endsWith('.mjs')?'text/javascript; charset=utf-8':pathname.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8'}});
  if(request.method==='GET'&&pathname===api)return Response.json({tenant:'genopedia',enabled:true},{headers});
  const key=scope.apiKey;
  const sealer=await previewProviderSealer(scope.seal);
  const base=previewSessions(scope.database,{provider:{sealer,check:o=>recheckFirebaseSession({...o,projectId:scope.project,webApiKey:key})}});
  const sessions={issue:({key,providerValidSince,refresh})=>base.issue({tenant:'genopedia',key,identity:{validSince:providerValidSince},refreshToken:refresh}),
   lookup:r=>base.lookup(r,'genopedia'),logout:r=>base.logout(r,'genopedia')};
  const rate=makeProductionGenoPediaGuard({db:scope.database,secret:scope.rateSecret});
  return productionAccountHandler({
   sessions, accountKey:verifiedAccountKey,
   guard:r=>(scope.allow===null||scope.allow.includes(r.email))?rate(r):false,
   provider:{signIn:input=>firebaseCall({path:'accounts:signInWithPassword',input:{...input,returnSecureToken:true},webApiKey:key}),
    lookup:idToken=>lookupVerifiedIdentity({projectId:scope.project,webApiKey:key,idToken})},
   verifyEmail:input=>requestEmailVerification({...input,webApiKey:key}),
   recovery:({email})=>firebaseCall({path:'accounts:sendOobCode',input:{requestType:'PASSWORD_RESET',email},webApiKey:key})
  })(request,scope);
 }
});
