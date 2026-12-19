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
      ATLAS_PAGES_OPEN_TEST_UNTIL:tenant==='genopedia'&&origin.hostname==='atlas-verified-staging.atlasworkbench.pages.dev'?env.ATLAS_PAGES_OPEN_TEST_UNTIL:undefined,
      ATLAS_FIREBASE_PROJECT_ID:env.ATLAS_FIREBASE_PROJECT_ID,
      ATLAS_FIREBASE_WEB_API_KEY:env.ATLAS_FIREBASE_WEB_API_KEY,
      PREVIEW_AUTH_DB:authDb,
      PREVIEW_LIMIT_SECRET:env.ATLAS_PAGES_VERIFIED_LIMIT_SECRET,
      PREVIEW_PROVIDER_MODE:tenant==='genopedia'&&origin.hostname==='atlas-verified-staging.atlasworkbench.pages.dev'?env.ATLAS_PAGES_PREVIEW_PROVIDER_MODE:undefined,
      PREVIEW_PROVIDER_SEAL:env.ATLAS_PAGES_PREVIEW_PROVIDER_SEAL,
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
    // Preserve Cloudflare's original URL and metadata. The core maps explicit static paths.
    if ((url.pathname==='/preview-auth'||url.pathname.startsWith('/preview-auth/'))&&request.method!=='GET')
      return new Response(null,{status:405,headers:{'Cache-Control':'no-store'}});
    return workerHandler.fetch(request,e);
  };
}
