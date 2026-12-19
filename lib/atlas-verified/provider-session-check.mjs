import {verifiedAccountKey} from './pilot-policy.mjs';
import {lookupVerifiedIdentity} from './firebase-verified-identity.mjs';
// Only on an isolated Pages deployment with a distinct, server-only key.
// Never pass this data to a browser or log either request body or response body.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const hex=x=>Array.from(x,n=>n.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g)||[],t=>parseInt(t,16));
export const validRefresh=t=>typeof t==='string'&&/^[!-~]{20,8192}$/.test(t);
export async function previewProviderSealer(raw){
 if(typeof raw!=='string'||!/^[0-9a-f]{64}$/.test(raw))throw Error('Invalid preview sealing binding');
 const key=await crypto.subtle.importKey('raw',bytes(raw),'AES-GCM',false,['encrypt','decrypt']);
 const aad=(tenant,hash,accountKey)=>enc.encode(JSON.stringify(['atlas-pages-provider-session-v1',tenant,hash,accountKey]));
 return {
  async seal(refresh,scope){
   if(!validRefresh(refresh))throw Error('No current provider credential');
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(...scope)},key,enc.encode(refresh)));
   return hex(iv)+'.'+hex(encrypted);
  },
  async open(sealed,scope){
   if(typeof sealed!=='string'||!/^[0-9a-f]{24}\.(?:[0-9a-f]{2}){36,8208}$/.test(sealed))throw Error('No usable credential');
   const [iv,ct]=sealed.split('.');
   const r=dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:aad(...scope)},key,bytes(ct)));
   if(!validRefresh(r))throw Error('Invalid credential');
   return r;
  }
 };
}
const invalid=new Set(['TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','INVALID_REFRESH_TOKEN','INVALID_GRANT']);
export async function recheckFirebaseSession({refresh,projectId,webApiKey,tenant,accountKey,providerFetch=fetch}){
 if(!validRefresh(refresh)||!/^[-_A-Za-z0-9]{20,100}$/.test(webApiKey??'')||!projectId)return {status:'unavailable'};
 try{
  const r=await providerFetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(webApiKey),{
   method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(6500),
   body:new URLSearchParams({grant_type:'refresh_token',refresh_token:refresh}).toString()
  });
  if(r.status===400||r.status===401){
   const label=(await r.json()).error?.message;
   return {status:invalid.has(label)?'revoked':'unavailable'};
  }
  if(!r.ok)return {status:'unavailable'};
  const x=await r.json();
  if(typeof x.user_id!=='string'||!x.user_id||x.user_id.length>128||!validRefresh(x.refresh_token))return {status:'unavailable'};
  if(x.project_id!==projectId){
   // Secure Token can return a numeric project number, not the project slug.
   // A numeric value is not proof by itself: verify the minted ID token against
   // the configured project and current account via the provider's lookup API.
   if(typeof x.project_id!=='string'||!/^\d{5,22}$/.test(x.project_id))return {status:'unavailable'};
   const check=await lookupVerifiedIdentity({projectId,webApiKey,idToken:x.id_token,request:providerFetch});
   if(check.status==='unavailable')return {status:'unavailable'};
   if(check.status!=='verified'||check.identity.subject!==x.user_id)return {status:'revoked'};
  }
  const scoped=await verifiedAccountKey({provider:'firebase',projectId,subject:x.user_id},tenant);
  if(scoped!==accountKey)return {status:'revoked'};
  return {status:'valid',refresh:x.refresh_token};
 }catch{return {status:'unavailable'};}
}
