import worker from './pages-core.mjs';

export function stagedEnv(env) {
  // Existing Atlas credentials/KV are deliberately not passed into the new integration.
  if (!env || env.ATLAS_PAGES_VERIFIED_STAGE !== 'genopedia-invite-only') return null;
  try {
    const origin = new URL(env.ATLAS_PAGES_VERIFIED_ORIGIN);
    if (origin.protocol !== 'https:' || origin.origin!==env.ATLAS_PAGES_VERIFIED_ORIGIN ||
        origin.hostname === 'atlasworkbench.pages.dev' || !origin.hostname.endsWith('.atlasworkbench.pages.dev')) return null;
    return {
      ATLAS_VERIFIED_LOGIN_STAGE:'isolated-preview',
      ATLAS_VERIFIED_LOGIN_TENANT:'genopedia',
      ATLAS_PREVIEW_ORIGIN:origin.origin,
      ATLAS_PREVIEW_ALLOWED_EMAILS:env.ATLAS_PAGES_VERIFIED_TESTERS,
      ATLAS_FIREBASE_PROJECT_ID:env.ATLAS_FIREBASE_PROJECT_ID,
      ATLAS_FIREBASE_WEB_API_KEY:env.ATLAS_FIREBASE_WEB_API_KEY,
      PREVIEW_AUTH_DB:env.ATLAS_PAGES_ISOLATED_AUTH_DB,
      PREVIEW_LIMIT_SECRET:env.ATLAS_PAGES_VERIFIED_LIMIT_SECRET,
    };
  } catch { return null; }
}

export function stageGuard(workerHandler=worker) {
  return async ({request,env})=>{
    const e=stagedEnv(env);
    if (!e) return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
    const url=new URL(request.url);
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
