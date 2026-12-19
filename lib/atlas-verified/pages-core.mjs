import assets from './preview-assets.mjs';
// Standalone invite-only verification preview. Never bind a production account database.
import { handlePreview } from './preview-handler.mjs';
import { eligibility } from './pilot-policy.mjs';
import { makePreviewRateLimiter } from './rate-limit.mjs';
import { previewSessions } from './preview-sessions.mjs';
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
export default {
 async fetch(request,env) {
   const url=new URL(request.url), tenant=env.ATLAS_VERIFIED_LOGIN_TENANT;
   const origin=env.ATLAS_PREVIEW_ORIGIN;
   if(!origin || url.origin!==origin || !eligibility(env,tenant) || !env.PREVIEW_AUTH_DB?.prepare ||
      env.ATLAS_ACCOUNTS_KV || typeof env.PREVIEW_LIMIT_SECRET!=='string' || env.PREVIEW_LIMIT_SECRET.length<32) return json({code:'not_found'},404);
   try {
     const sessions=previewSessions(env.PREVIEW_AUTH_DB);
     if(url.pathname===api) return handlePreview({request,env,readBody:boundedJSON,
       reserveAttempt:makePreviewRateLimiter({db:env.PREVIEW_AUTH_DB,secret:env.PREVIEW_LIMIT_SECRET}),
       beginScopedSession: sessions.issue});
     if(url.pathname===api+'/me'&&request.method==='GET'){
       const session=await sessions.lookup(request,tenant);
       return json({tenant,signed_in:Boolean(session)});
     }
     if(url.pathname===api+'/logout'&&request.method==='POST'){
       if(request.headers.get('Origin')!==origin)return json({code:'invalid_request'},403);
       const clear=await sessions.logout(request,tenant);
       return json({signed_in:false},200,{'set-cookie':clear});
     }
     if(request.method==='GET' && Object.hasOwn(assets,url.pathname)){
       const type=url.pathname.endsWith('.mjs')?'application/javascript':url.pathname.endsWith('.css')?'text/css':'text/html';
       return new Response(assets[url.pathname],{headers:{...headers,'content-type':type+'; charset=utf-8'}});
     }
     return json({code:'not_found'},404);
   } catch { return json({code:'unavailable'},503); }
 }
};
