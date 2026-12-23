import {isAtlasTenant,projectNames} from './tenants.mjs';
import preview from './preview-assets.mjs';
import {routeVerifiedProduction} from './production-release.mjs';
import {productionAccountHandler} from './production-auth-handler.mjs';
import {previewSessions} from './preview-sessions.mjs';
import {previewProviderSealer,recheckFirebaseSession} from './provider-session-check.mjs';
import {lookupVerifiedIdentity} from './firebase-verified-identity.mjs';
import {firebaseCall,requestEmailVerification} from './firebase-provider.mjs';
import {verifiedAccountKey} from './pilot-policy.mjs';
import {makeProductionGuard} from './production-rate.mjs';
export function verifiedProjectPage(tenant){
if(!isAtlasTenant(tenant))throw Error('Unknown Atlas project');
const label=projectNames[tenant];
const page='/'+tenant+'/verified-register/';
const api='/api/auth/verified/'+tenant;
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const assets={
 [page]:preview['/'].replaceAll('Atlas account preview','GenoPedia account').replaceAll('Verified account preview','Verified account').replace('This preview is for testing only. Do not enter patient information.','Use a verified email for GenoPedia only. Do not enter patient information.').replace('./preview-ui.mjs?tenant=genopedia','./ui.mjs').replace('./atlas-preview.css?tenant=genopedia','./ui.css').replace('Open my project preview account','Open GenoPedia').replace('Sign out of this preview','Sign out of GenoPedia').replaceAll('GenoPedia',label),
 [page+'ui.css']:preview['/atlas-preview.css'],
 [page+'ui.mjs']:preview['/preview-ui.mjs'].replace("new URLSearchParams(location.search).get('tenant')||'genopedia'","'genopedia'").replace("'/api/auth/firebase-preview'+suffix+'?tenant='+encodeURIComponent(selected)","'/api/auth/verified/genopedia'+suffix").replace(/^const allowed=.*$/m, 'const allowed='+JSON.stringify({[tenant]:'/'+tenant+'/'})+';').replace("Use one of the two exact Gmail addresses invited for this test.","Use your authorized testing address.").replace("Signed in. Earlier sessions for this preview account have ended.","Signed in to GenoPedia. Earlier sessions for this account have ended.").replace("return to this Atlas Pages preview tab and sign in. Do not sign in on the old Worker preview.","return to this page and sign in.").replace("Signed out of this preview.","Signed out of GenoPedia.").replace("This preview is not open.","New GenoPedia accounts are not available right now.").replace("verification_requested:","verification_requested_if_eligible:").replace("Confirmation requested. Look for the Firebase verification email in Inbox or Spam, then return here and sign in.","If eligible, look for the Firebase verification email in Inbox or Spam, then return here and sign in.").replace("Sign in with your invited email, or use Forgot password? if you need a new password.","Sign in with your verified email, or use Forgot password? to recover your account.").replaceAll('GenoPedia',label).replace("const selected='genopedia';", 'const selected='+JSON.stringify(tenant)+';').replace("'/api/auth/verified/genopedia'+suffix",JSON.stringify(api)+'+suffix')
};
const registrationHeaders={'X-Robots-Tag':'noindex, nofollow'};
return routeVerifiedProduction({
 tenant,
 async checkReadiness({database,seal,rateSecret}){
  if(!/^[a-f0-9]{64}$/.test(rateSecret??'')||rateSecret===seal)return false;
  await database.prepare('SELECT count(*) FROM atlas_verified_session_provider WHERE 0').first();
  return true;
 },
 async serve(request,scope){
  const pathname=new URL(request.url).pathname;
  let asset=assets[pathname];
  if(scope.allow===null&&pathname===page)asset=asset
   .replace('>Invited email<','>Email address<')
   .replace('<body><main><h1>','<body><main><nav aria-label="Account navigation"><a href="/'+tenant+'/">Back to '+label+'</a> · <a href="/">Atlas Workbench</a></nav><h1>')
   .replace('<details><summary>Create account or resend confirmation','<details open><summary>Create an account');
  if(scope.allow===null&&pathname===page+'ui.mjs')asset=asset
   .replace('Sign in with your verified email, or use Forgot password? to recover your account.','Create an account with your email, then confirm it before signing in.');
  /* The account page carries no direction and no canonical. Direction matters: an <html>
     without dir leaves the browser to guess. The canonical is this URL itself - the page is
     served once, in English, and noindexed, so it points at nothing else. */
  if(pathname===page){
   if(!/<html[^>]*\sdir=/.test(asset))asset=asset.replace('<html lang="en">','<html lang="en" dir="ltr">');
   if(!/rel="canonical"/.test(asset))asset=asset.replace('</head>','<link rel="canonical" href="https://atlasworkbench.pages.dev/'+tenant+'/verified-register/">\n</head>');
  }
  if(request.method==='GET'&&Object.hasOwn(assets,pathname))return new Response(asset,{headers:{...headers,...registrationHeaders,'Content-Type':pathname.endsWith('.mjs')?'text/javascript; charset=utf-8':pathname.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8'}});
  if(request.method==='GET'&&pathname===api)return Response.json({tenant,enabled:true},{headers});
  const key=scope.apiKey;
  const sealer=await previewProviderSealer(scope.seal);
  const base=previewSessions(scope.database,{provider:{sealer,check:o=>recheckFirebaseSession({...o,projectId:scope.project,webApiKey:key})}});
  const sessions={issue:({key,providerValidSince,refresh})=>base.issue({tenant,key,identity:{validSince:providerValidSince},refreshToken:refresh}),
   lookup:r=>base.lookup(r,tenant),logout:r=>base.logout(r,tenant)};
  const telemetry=tenant==='genopedia'&&scope.allow!==null
    ?async reason=>{
       if(Date.now()>=Date.parse('2026-12-19T21:00:00Z'))return;
       try{
        await scope.database.prepare('INSERT INTO atlas_signup_diagnostics (reason,seen) VALUES (?,unixepoch()) ON CONFLICT(reason) DO UPDATE SET seen=excluded.seen WHERE atlas_signup_diagnostics.seen < excluded.seen-30').bind(reason).run();
       }catch{/* Optional server-side diagnostics never change the authentication result. */}
     }:async()=>{};
  const rate=makeProductionGuard({db:scope.database,secret:scope.rateSecret,expectedTenant:tenant});
  return productionAccountHandler({
   sessions, tenant, accountKey:verifiedAccountKey,
   report:telemetry,
   async guard(r){
    if(scope.allow!==null&&!scope.allow.includes(r.email)){
      await telemetry('invite_denied');
      return false;
    }
    if(!r.request.headers.get('CF-Connecting-IP')||!/^[-.a-f0-9:]{3,45}$/i.test(r.request.headers.get('CF-Connecting-IP'))){
      await telemetry('client_metadata_missing');
      return false;
    }
    const allowed=await rate(r);
    if(!allowed)await telemetry('local_rate_denied');
    return allowed;
   },
   provider:{signIn:input=>firebaseCall({path:'accounts:signInWithPassword',input:{...input,returnSecureToken:true},webApiKey:key}),
    lookup:idToken=>lookupVerifiedIdentity({projectId:scope.project,webApiKey:key,idToken})},
   verifyEmail:input=>requestEmailVerification({...input,webApiKey:key}),
   recovery:({email})=>firebaseCall({path:'accounts:sendOobCode',input:{requestType:'PASSWORD_RESET',email},webApiKey:key})
  })(request,scope);
 }
});
}
export const onVerifiedProductionRequest=verifiedProjectPage('genopedia');
