const encode = new TextEncoder();
const asHex = bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest = async value=>asHex(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(value))));
import {isAtlasTenant as tenantOk} from './tenants.mjs';
const name = t=>'atlas_verified_'+t;
const cookieAttrs='; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=';
const SESSION_SECONDS=3600;

export function previewSessions(db, {now=Date.now,random=()=>asHex(crypto.getRandomValues(new Uint8Array(32)))}={}) {
 return {
  async issue({tenant,key,identity}) {
    if (!tenantOk(tenant)||!/^verified:[a-f0-9]{64}$/.test(key)) throw Error('invalid scoped identity');
    const token=random(), hash=await digest(token);
    const notBefore=identity?.validSince??0;
    if(!Number.isSafeInteger(notBefore)||notBefore<0||notBefore>Math.floor(now()/1000)+30)throw Error('invalid identity revocation bound');
    // A successful verified sign-in replaces all previous sessions for this account
    // in this tenant, even when the provider omits a usable reset timestamp.
    await db.batch([
      db.prepare('DELETE FROM preview_sessions WHERE tenant=? AND account_key=?')
        .bind(tenant,key),
      db.prepare('INSERT INTO preview_accounts(tenant,account_key) VALUES (?,?) ON CONFLICT DO NOTHING').bind(tenant,key),
      db.prepare('INSERT INTO preview_sessions(tenant,session_hash,account_key,expires) VALUES (?,?,?,?)')
        .bind(tenant,hash,key,Math.floor(now()/1000)+SESSION_SECONDS)
    ]);
    return name(tenant)+'='+token+cookieAttrs+SESSION_SECONDS;
  },
  async lookup(req,tenant) {
    if(!tenantOk(tenant)) return null;
    const token=cookie(req,tenant);if(!token)return null;
    const row=await db.prepare('SELECT account_key FROM preview_sessions WHERE tenant=? AND session_hash=? AND expires>?')
      .bind(tenant,await digest(token),Math.floor(now()/1000)).first();
    return row?{tenant,accountKey:row.account_key}:null;
  },
  async logout(req,tenant) {
    if(!tenantOk(tenant)) return null;
    const token=cookie(req,tenant);
    if(token) await db.prepare('DELETE FROM preview_sessions WHERE tenant=? AND session_hash=?').bind(tenant,await digest(token)).run();
    return name(tenant)+'='+cookieAttrs+'0';
  },
 };
}
function cookie(req,tenant) {
 const values=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim())
   .filter(s=>s.startsWith(name(tenant)+'=')).map(s=>s.slice(name(tenant).length+1));
 return values.length===1 && /^[a-f0-9]{64}$/.test(values[0])?values[0]:null;
}
