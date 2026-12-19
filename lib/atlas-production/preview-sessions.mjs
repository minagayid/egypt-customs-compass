const encode = new TextEncoder();
const asHex = bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest = async value=>asHex(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(value))));
import {isAtlasTenant as tenantOk} from './tenants.mjs';
const name = t=>'__Host-atlas-'+t+'-v1';
const cookieAttrs='; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=';
const SESSION_SECONDS=900;

export function previewSessions(db, {now=Date.now,provider,random=()=>asHex(crypto.getRandomValues(new Uint8Array(32)))}={}) {
 return {
  async issue({tenant,key,identity,refreshToken}) {
    if (!tenantOk(tenant)||!/^verified:[a-f0-9]{64}$/.test(key)) throw Error('invalid scoped identity');
    const token=random(), hash=await digest(token);
    const notBefore=identity?.validSince??0;
    if(!Number.isSafeInteger(notBefore)||notBefore<0||notBefore>Math.floor(now()/1000)+30)throw Error('invalid identity revocation bound');
    // A successful verified sign-in replaces all previous sessions for this account
    // in this tenant, even when the provider omits a usable reset timestamp.
    const proof=provider?await provider.sealer.seal(refreshToken,[tenant,hash,key]):null;
    await db.batch([
      db.prepare('DELETE FROM atlas_verified_sessions WHERE tenant=? AND account_key=?')
        .bind(tenant,key),
      db.prepare('INSERT INTO atlas_verified_accounts(tenant,account_key) VALUES (?,?) ON CONFLICT DO NOTHING').bind(tenant,key),
      db.prepare('INSERT INTO atlas_verified_sessions(tenant,session_hash,account_key,expires) VALUES (?,?,?,?)')
        .bind(tenant,hash,key,Math.floor(now()/1000)+SESSION_SECONDS),
      ...(proof?[db.prepare('INSERT INTO atlas_verified_session_provider (tenant,session_hash,sealed) VALUES (?,?,?)').bind(tenant,hash,proof)]:[])
    ]);
    return name(tenant)+'='+token+cookieAttrs+SESSION_SECONDS;
  },
  async lookup(req,tenant) {
    if(!tenantOk(tenant)) return null;
    const token=cookie(req,tenant);if(!token)return null;
    const hash=await digest(token);
    const live=()=>db.prepare('SELECT account_key FROM atlas_verified_sessions WHERE tenant=? AND session_hash=? AND expires>?')
      .bind(tenant,hash,Math.floor(now()/1000)).first();
    const row=await live();
    if(!row)return null;
    const accountKey=row.account_key;
    if(!provider)return {tenant,accountKey};
    const stored=await db.prepare('SELECT sealed FROM atlas_verified_session_provider WHERE tenant=? AND session_hash=?').bind(tenant,hash).first();
    if(!stored)return null; // A pre-rollout preview cookie must sign in again.
    const scope=[tenant,hash,accountKey];
    const refresh=await provider.sealer.open(stored.sealed,scope);
    const result=await provider.check({tenant,accountKey,refresh});
    if(result.status==='revoked'){
      // Conditional write protects a concurrent legitimate refresh rotation.
      await db.prepare('DELETE FROM atlas_verified_sessions WHERE tenant=? AND session_hash=? AND EXISTS (SELECT 1 FROM atlas_verified_session_provider WHERE tenant=? AND session_hash=? AND sealed=?)').bind(tenant,hash,tenant,hash,stored.sealed).run();
      return null;
    }
    if(result.status!=='valid')throw Error('Provider verification unavailable');
    if(result.refresh!==refresh){
      const updated=await provider.sealer.seal(result.refresh,scope);
      await db.prepare('UPDATE atlas_verified_session_provider SET sealed=? WHERE tenant=? AND session_hash=? AND sealed=?').bind(updated,tenant,hash,stored.sealed).run();
    }
    return (await live())?.account_key===accountKey?{tenant,accountKey}:null;
  },
  async logout(req,tenant) {
    if(!tenantOk(tenant)) return null;
    const token=cookie(req,tenant);
    if(token) await db.prepare('DELETE FROM atlas_verified_sessions WHERE tenant=? AND session_hash=?').bind(tenant,await digest(token)).run();
    return name(tenant)+'='+cookieAttrs+'0';
  },
 };
}
function cookie(req,tenant) {
 const values=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim())
   .filter(s=>s.startsWith(name(tenant)+'=')).map(s=>s.slice(name(tenant).length+1));
 return values.length===1 && /^[a-f0-9]{64}$/.test(values[0])?values[0]:null;
}
