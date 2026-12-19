import assets from './preview-assets.mjs';
import {isAtlasTenant,projectNames} from './tenants.mjs';
// Standalone invite-only verification preview. Never bind a production account database.
import { handlePreview } from './preview-handler.mjs';
import { eligibility } from './pilot-policy.mjs';
import { makePreviewRateLimiter } from './rate-limit.mjs';
import { previewSessions } from './preview-sessions.mjs';
import { previewProviderSealer,recheckFirebaseSession } from './provider-session-check.mjs';
const api='/api/auth/firebase-preview';
const headers={
  'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow',
  'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
};
const json=(x,status=200,more={})=>new Response(JSON.stringify(x),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...more}});
async function boundedJSON(req,max){
  const reader=req.body?.getReader();if(!reader)throw Error('missing body');
  let size=0; const decoder=new TextDecoder('utf-8',{fatal:true});let text='';
  try{
   while(true){
     const {done,value}=await reader.read();if(done)break;
     size+=value.byteLength;if(size>max)throw Error('too long');
     text+=decoder.decode(value,{stream:true});
   }
   return JSON.parse(text+decoder.decode());
  } finally {await reader.cancel().catch(()=>{});}
}
function previewAssetPath(path){
  switch(path){
    case '/': case '/preview.html': case '/preview-auth': case '/preview-auth/': return '/';
    case '/preview-ui.mjs': case '/preview-auth/preview-ui.mjs': return '/preview-ui.mjs';
    case '/atlas-preview.css': case '/preview-auth/atlas-preview.css': return '/atlas-preview.css';
    default: return null;
  }
}
export default {
 async fetch(request,env) {
   const url=new URL(request.url), tenant=env.ATLAS_VERIFIED_LOGIN_TENANT;
   const origin=env.ATLAS_PREVIEW_ORIGIN;
   if(!origin || url.origin!==origin || !eligibility(env,tenant) || env.ATLAS_ACCOUNTS_KV) return json({code:'not_found'},404);
   const path=previewAssetPath(url.pathname);
   if(request.method==='GET' && path && Object.hasOwn(assets,path)){
     const type=path.endsWith('.mjs')?'application/javascript':path.endsWith('.css')?'text/css':'text/html';
     const body=type==='text/html'?assets[path].replaceAll('?tenant=genopedia','?tenant='+tenant):assets[path];
     return new Response(body,{headers:{...headers,'content-type':type+'; charset=utf-8'}});
   }
   if(!env.PREVIEW_AUTH_DB?.prepare)return json({code:'preview_storage_unavailable'},503);
   if(typeof env.PREVIEW_LIMIT_SECRET!=='string'||env.PREVIEW_LIMIT_SECRET.length<32)return json({code:'preview_limiter_unavailable'},503);
   try {
     const provider=env.PREVIEW_PROVIDER_MODE==='check-every-account-read'?{
       sealer:await previewProviderSealer(env.PREVIEW_PROVIDER_SEAL),
       check:({tenant,accountKey,refresh})=>recheckFirebaseSession({tenant,accountKey,refresh,projectId:env.ATLAS_FIREBASE_PROJECT_ID,webApiKey:env.ATLAS_FIREBASE_WEB_API_KEY})
     }:undefined;
     const sessions=previewSessions(env.PREVIEW_AUTH_DB,{provider});
     if(url.pathname===api) return handlePreview({request,env,readBody:boundedJSON,
       reserveAttempt:makePreviewRateLimiter({db:env.PREVIEW_AUTH_DB,secret:env.PREVIEW_LIMIT_SECRET}),
       beginScopedSession: sessions.issue});
     if(isAtlasTenant(tenant)&&url.pathname==='/'+tenant+'/verified-account/'&&request.method==='GET'){
       const project=projectNames[tenant];
       const session=await sessions.lookup(request,tenant);
       const content=session
         ? '<p id="account-status">Signed in to '+project+' on this invited preview. This session does not open other projects.</p>'+(['genopedia','innovator','customs'].includes(tenant)?'<p><a href="/'+tenant+'/">Open '+project+'</a></p>':'<p>This account preview does not accept any patient files.</p>')
         : '<p id="account-status">Sign in to access your '+project+' preview account.</p>';
       const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+project+' preview account</title><link rel="stylesheet" href="/preview-auth/atlas-preview.css?tenant='+tenant+'"></head><body><main><h1>'+project+' preview account</h1>'+content+'<p><a href="/preview-auth/?tenant='+tenant+'">Account access and sign-out</a></p></main></body></html>';
       return new Response(page,{status:session?200:401,headers:{...headers,'content-type':'text/html; charset=utf-8'}});
     }
     if(url.pathname===api+'/me'&&request.method==='GET'){
       const session=await sessions.lookup(request,tenant);
       return json({tenant,signed_in:Boolean(session)});
     }
     if(url.pathname===api+'/logout'&&request.method==='POST'){
       if(request.headers.get('Origin')!==origin)return json({code:'invalid_request'},403);
       const clear=await sessions.logout(request,tenant);
       return json({signed_in:false},200,{'set-cookie':clear});
     }
     return json({code:'not_found'},404);
   } catch { return json({code:'unavailable'},503); }
 }
};
