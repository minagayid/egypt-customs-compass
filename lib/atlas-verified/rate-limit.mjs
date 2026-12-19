// Dedicated preview D1 binding only. Every increment is conditional and atomic in SQL.
const SQL="INSERT INTO preview_auth_limits(subject,bucket,hits) VALUES (?, ?, 1) ON CONFLICT(subject,bucket) DO UPDATE SET hits=hits+1 WHERE hits < ? RETURNING hits";
const encoder=new TextEncoder();
const digestHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export function makePreviewRateLimiter({db, secret, clock=Date.now}) {
  return async ({request,tenant,email,action})=>{
    if(!db?.prepare || typeof secret!=='string' || secret.length<32) return false;
    if(!['create','resend','signin','reset'].includes(action)) return false;
    const ip=request.headers.get('CF-Connecting-IP');
    if(!ip || !/^[0-9a-f.:]{3,45}$/i.test(ip)) return false;
    const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const hash=async(value)=>digestHex(await crypto.subtle.sign('HMAC',key,encoder.encode(value)));
    const t=clock(), h=Math.floor(t/3600000), day=Math.floor(t/86400000);
    const prefix=action==='signin'?'signin':'mail';
    async function count(label,bucket,max){
      return Boolean(await db.prepare(SQL).bind(await hash(JSON.stringify([tenant,prefix,...label])),bucket,max).first());
    }
    // A rejected later counter can consume a prior slot, never send extra mail, and never allow unbounded attempts.
    if(!await count(['email',email],h,action==='signin'?8:2)) return false;
    if(!await count(['ip',ip],h,action==='signin'?12:3)) return false;
    return count(['tenant-day'],day,action==='signin'?120:20);
  };
}
