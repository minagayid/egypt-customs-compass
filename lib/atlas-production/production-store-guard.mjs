// Defensive production binding check. It cannot authorize rollout or create a session.
export async function confirmedGenoPediaProductionStore(env, request) {
  try {
    if (new URL(request.url).origin !== 'https://atlasworkbench.pages.dev') return null;
    const production=env?.ATLAS_PROD_AUTH_DB_GENOPEDIA;
    if(!production?.prepare||production===env.ATLAS_PAGES_ISOLATED_AUTH_DB)return null;
    const {results}=await production.prepare('SELECT scope FROM atlas_auth_meta LIMIT 2').all();
    return results?.length===1&&results[0].scope==='prod:genopedia'?production:null;
  } catch {return null;}
}
