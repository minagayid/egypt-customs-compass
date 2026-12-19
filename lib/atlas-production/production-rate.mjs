import {isAtlasTenant} from './tenants.mjs';
// Atomic, pseudonymous production guard. No email/IP is stored. Fixed app-wide budgets
// apply before contacting the provider; quota failures leave every counter unchanged.
const sql=`WITH candidate(subject,bucket,expires,ceiling) AS (VALUES(?,?,?,?),(?,?,?,?),(?,?,?,?))
INSERT INTO atlas_verified_limits(subject,bucket,hits,expires)
SELECT subject,bucket,1,expires FROM candidate
WHERE NOT EXISTS(
 SELECT 1 FROM candidate AS c JOIN atlas_verified_limits AS s ON c.subject=s.subject AND c.bucket=s.bucket
 WHERE s.hits>=c.ceiling
)
ON CONFLICT(subject,bucket) DO UPDATE SET hits=hits+1 RETURNING hits`;
const enc=new TextEncoder(),hex=v=>Array.from(v,b=>b.toString(16).padStart(2,'0')).join('');
export function makeProductionGuard({db,secret,expectedTenant,now=Date.now}){
 return async ({request,tenant,email,action})=>{
  if(!db?.prepare||!/^[0-9a-f]{64}$/.test(secret??'')||!isAtlasTenant(expectedTenant)||tenant!==expectedTenant||!['create','resend','reset','signin'].includes(action))return false;
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip||!/^[-.a-f0-9:]{3,45}$/i.test(ip)||typeof email!=='string'||email.length>254)return false;
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const group=action==='signin'?'signin':'mail';
  const scope=parts=>crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify([expectedTenant,'prod-v1',group,...parts]))).then(v=>hex(new Uint8Array(v)));
  const h=Math.floor(now()/3600000),d=Math.floor(now()/86400000);
  const [e,i,g]=await Promise.all([scope(['email',email]),scope(['ip',ip]),scope(['daily'])]);
  const gates=[e,h,(h+1)*3600,group==='signin'?8:2,i,h,(h+1)*3600,group==='signin'?12:4,g,d,(d+1)*86400,group==='signin'?120:20];
  const result=await db.prepare(sql).bind(...gates).all();
  return result?.results?.length===3;
 };
}

export const makeProductionGenoPediaGuard=options=>makeProductionGuard({...options,expectedTenant:'genopedia'});
