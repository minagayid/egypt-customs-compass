import worker from './pages-core.mjs';
import {isAtlasTenant} from './tenants.mjs';

export function stagedEnv(env, tenant='genopedia') {
  // Existing Atlas credentials/KV are deliberately not passed into the new integration.
  if (!env || !isAtlasTenant(tenant)) return null;
  const subset=env.ATLAS_PAGES_VERIFIED_STAGE==='atlas-invite-only';
  if(!subset && !(env.ATLAS_PAGES_VERIFIED_STAGE==='genopedia-invite-only'&&tenant==='genopedia'))return null;
  if(subset&&!String(env.ATLAS_PAGES_VERIFIED_TENANTS||'').split(',').map(x=>x.trim()).includes(tenant))return null;
  const authDb=subset?env['ATLAS_PREVIEW_DB_'+tenant.toUpperCase()]:env.ATLAS_PAGES_ISOLATED_AUTH_DB;
  if(subset && !authDb?.prepare)return null;
  const inviteList=subset?env['ATLAS_PREVIEW_TESTERS_'+tenant.toUpperCase()]:env.ATLAS_PAGES_VERIFIED_TESTERS;
  if(subset && !String(inviteList||'').trim())return null;
  try {
    const origin = new URL(env.ATLAS_PAGES_VERIFIED_ORIGIN);
    if (origin.protocol !== 'https:' || origin.origin!==env.ATLAS_PAGES_VERIFIED_ORIGIN ||
        origin.hostname === 'atlasworkbench.pages.dev' || !origin.hostname.endsWith('.atlasworkbench.pages.dev')) return null;
    return {
      ATLAS_VERIFIED_LOGIN_STAGE:'isolated-preview',
      ATLAS_VERIFIED_LOGIN_TENANT:tenant,
      ATLAS_VERIFIED_PAGES_TENANT:tenant,
      ATLAS_PREVIEW_ORIGIN:origin.origin,
      ATLAS_PREVIEW_ALLOWED_EMAILS:inviteList,
      ATLAS_FIREBASE_PROJECT_ID:env.ATLAS_FIREBASE_PROJECT_ID,
      ATLAS_FIREBASE_WEB_API_KEY:env.ATLAS_FIREBASE_WEB_API_KEY,
      PREVIEW_AUTH_DB:authDb,
      PREVIEW_LIMIT_SECRET:env.ATLAS_PAGES_VERIFIED_LIMIT_SECRET,
    };
  } catch { return null; }
}

export function stageGuard(workerHandler=worker) {
  return async ({request,env})=>{
    const url=new URL(request.url);
    const match=/^\/([^/]+)\/verified-account\/$/.exec(url.pathname);
    const choices=url.searchParams.getAll('tenant');
    const selected=match?.[1] ?? choices[0] ?? 'genopedia';
    const malformed=choices.length>1||(match&&choices.length&&choices[0]!==selected);
    const e=malformed?null:stagedEnv(env,selected);
    if (!e) return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
    if (url.origin!==e.ATLAS_PREVIEW_ORIGIN) return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
    // Route only the exact static preview paths; legacy Atlas endpoints never consume the isolated cookie.
    const paths={'/preview-auth/':'/','/preview-auth/preview-ui.mjs':'/preview-ui.mjs','/preview-auth/atlas-preview.css':'/atlas-preview.css'};
    if (Object.hasOwn(paths,url.pathname)) {
      if (request.method!=='GET') return new Response(null,{status:405});
      url.pathname=paths[url.pathname];
      return workerHandler.fetch(new Request(url,request),e);
    }
    return workerHandler.fetch(request,e);
  };
}
