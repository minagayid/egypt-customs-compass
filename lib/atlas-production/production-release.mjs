import {confirmedGenoPediaProductionStore} from './production-store-guard.mjs';
const ORIGIN='https://atlasworkbench.pages.dev';
const ALLOWED_ROUTES=new Set(['/genopedia/verified-register/','/api/auth/verified/genopedia','/api/auth/verified/genopedia/me','/api/auth/verified/genopedia/logout','/genopedia/verified-register/ui.mjs','/genopedia/verified-register/ui.css']);
const off=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
const unavailable=()=>Response.json({code:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
export function routeVerifiedGenoPediaProduction({serve,checkReadiness}) {
 return async ({request,env})=>{
  const url=new URL(request.url);
  // Not a port of the preview flag; no fallback to the legacy auth endpoint.
  if(url.origin!==ORIGIN||!ALLOWED_ROUTES.has(url.pathname)||url.searchParams.has('tenant')||
     !['enabled','canary'].includes(env?.ATLAS_VERIFIED_PROD_GENOPEDIA)||env?.ATLAS_SIGNUP_TENANTS!=='off')return off();
  if(request.method!=='GET'&&request.method!=='POST')return new Response(null,{status:405,headers:{'Cache-Control':'no-store'}});
  if(request.method==='POST'&&request.headers.get('Origin')!==ORIGIN)return off();
  const database=await confirmedGenoPediaProductionStore(env,request);
  if(!database)return unavailable();
  const project=env.ATLAS_PROD_FIREBASE_PROJECT_ID;
  const apiKey=env.ATLAS_PROD_FIREBASE_WEB_API_KEY;
  const seal=env.ATLAS_PROD_SESSION_SEAL_GENOPEDIA;
  if(typeof project!=='string'||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||
     project===env.ATLAS_FIREBASE_PROJECT_ID||typeof apiKey!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(apiKey)||
     typeof seal!=='string'||!/^[0-9a-f]{64}$/.test(seal)||seal===env.ATLAS_PAGES_PREVIEW_PROVIDER_SEAL||
     typeof checkReadiness!=='function'||typeof serve!=='function')return unavailable();
  try{
    const mode=env.ATLAS_VERIFIED_PROD_GENOPEDIA;
    const allow=mode==='canary'?String(env.ATLAS_PROD_GENOPEDIA_CANARY_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean):null;
    if(mode==='canary'&&!allow.length)return unavailable();
    const rateSecret=env.ATLAS_PROD_RATE_SECRET_GENOPEDIA;
    const deps={database,project,apiKey,seal,tenant:'genopedia',origin:ORIGIN,allow,rateSecret};
    if(await checkReadiness(deps)!==true)return unavailable();
    return await serve(request,deps);
  }catch{return unavailable();}
 };
}
