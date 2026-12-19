// Production registration: production origin/DB/provisioning checked by production-release.
// No legacy or preview membership migration and no health workflows.
const h={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const json=(code,status,extras={})=>Response.json({code},{status,headers:{...h,...extras}});
import {isAtlasTenant} from './tenants.mjs';
const emailRule=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function read(req,max=4096) {
 const stream=req.body?.getReader();
 if(!stream)throw Error('Missing body');
 const decode=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,s='';
 try{
  while(true){const {done,value}=await stream.read();if(done)break;bytes+=value.byteLength;if(bytes>max)throw Error('Request too large');s+=decode.decode(value,{stream:true});}
  return JSON.parse(s+decode.decode());
 }finally {await stream.cancel().catch(()=>{});}
}
export function productionAccountHandler({sessions,provider,guard,accountKey,verifyEmail,recovery,report=()=>{},tenant='genopedia'}){
 if(!isAtlasTenant(tenant))throw Error('Unknown Atlas project');
 const base='/api/auth/verified/'+tenant;
 return async function handle(req,scope){
  const url=new URL(req.url),t=tenant;
  if(url.origin!==scope.origin||scope.tenant!==t||url.searchParams.has('tenant'))return json('not_found',404);
  if(url.pathname===base+'/me'&&req.method==='GET'){
   try{return Response.json({tenant:t,signed_in:Boolean(await sessions.lookup(req))},{headers:h});}
   catch{return json('temporarily_unavailable',503);}
  }
  if(req.method!=='POST'||req.headers.get('Origin')!==scope.origin)return json('not_found',404);
  if(url.pathname===base+'/logout'){
   try{return json('signed_out',200,{'set-cookie':await sessions.logout(req)});}
   catch{return json('temporarily_unavailable',503);}
  }
  if(url.pathname!==base||req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json('not_found',404);
  let b;try{b=await read(req);}catch{return json('invalid_request',400);}
  const action=b?.action,email=typeof b?.email==='string'?b.email.trim().toLowerCase():'';
  const password=b?.password;
  if(b?.tenant!==t||!['create','resend','signin','reset'].includes(action)||email.length>254||!emailRule.test(email)||
     (action!=='reset'&&(typeof password!=='string'||password.length<12||password.length>128)))return json('invalid_request',400);
  try{
   if(!await guard({request:req,tenant:t,email,action}))return json('retry_later',429);
   if(action==='reset'){
    const send=await recovery({email});
    if(send.status==='rate_limited'){try{await report('provider_rate_denied');}catch{} return json('retry_later',429);}
    return send.status==='unavailable'?json('temporarily_unavailable',503):json('reset_requested_if_eligible',202);
   }
   if(action==='create'||action==='resend'){
    const send=await verifyEmail({action,email,password});
    if(send.status==='rate_limited'){try{await report('provider_rate_denied');}catch{} return json('retry_later',429);}
    if(send.status==='unavailable')return json('temporarily_unavailable',503);
    return json('verification_requested_if_eligible',202);
   }
   const sign=await provider.signIn({email,password});
   if(sign.status==='rate_limited'){try{await report('provider_rate_denied');}catch{} return json('retry_later',429);}
   if(sign.status==='unavailable')return json('temporarily_unavailable',503);
   if(sign.status!=='ok')return json('invalid_signin',401);
   const verified=await provider.lookup(sign.idToken);
   if(verified.status==='unavailable')return json('temporarily_unavailable',503);
   if(verified.status==='unverified')return json('verify_email_first',403);
   if(verified.status!=='verified'||verified.identity.email!==email||verified.identity.projectId!==scope.project)return json('invalid_signin',401);
   const key=await accountKey(verified.identity,t);
   const cookie=await sessions.issue({key,providerValidSince:verified.identity.validSince,refresh:sign.refreshToken});
   if(typeof cookie!=='string'||!cookie.startsWith('__Host-atlas-'+t+'-v1=')||!/; HttpOnly; Secure; SameSite=Lax;/.test(cookie))
    return json('temporarily_unavailable',503);
   return Response.json({code:'signed_in',tenant:t},{status:200,headers:{...h,'set-cookie':cookie}});
  }catch{return json('temporarily_unavailable',503);}
 };
}
