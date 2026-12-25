import {isAtlasTenant,projectNames} from './tenants.mjs';
import {confirmedProductionStore} from './production-store-guard.mjs';
const ORIGIN='https://atlasworkbench.pages.dev';

const off=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
/* A page that is deliberately dark still has to answer like a page. A bare 404 to someone who
   followed a link reads as broken, and a reader cannot tell a decision from a bug; one sentence
   and the way to the account page reads as a decision. The status stays 404 and the route stays
   dark - only the body changes, and only for the page paths. An API path keeps the bare 404,
   because the client reads the status and a body there would be parsed as an answer. */
const darkPage=(tenant)=>{
 const name=projectNames[tenant]||tenant;
 const body=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Not open</title></head>
<body><h1>This page is not open</h1>
<p>${name} accounts are created on the project's own account page: <a href="/${tenant}/account/">/${tenant}/account/</a></p>
<p>If someone sent you this link, tell them the page they linked is switched off for now.</p>
</body></html>`;
 return new Response(body,{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8',
  'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
};
const unavailable=()=>Response.json({code:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
export function routeVerifiedProduction({tenant,serve,checkReadiness}) {
 if(!isAtlasTenant(tenant))throw Error('Unknown Atlas project');
 const tag=tenant.toUpperCase(), page='/'+tenant+'/verified-register/', api='/api/auth/verified/'+tenant;
 const ALLOWED_ROUTES=new Set([page,page+'ui.mjs',page+'ui.css',api,api+'/me',api+'/logout']);
 return async ({request,env})=>{
  const url=new URL(request.url);
  // Not a port of the preview flag; no fallback to the legacy auth endpoint.
  if(url.origin!==ORIGIN||!ALLOWED_ROUTES.has(url.pathname)||url.searchParams.has('tenant')||
     !['enabled','canary'].includes(env?.['ATLAS_VERIFIED_PROD_'+tag])||env?.ATLAS_SIGNUP_TENANTS!=='off')
   return url.pathname.startsWith(page)?darkPage(tenant):off();
  if(request.method!=='GET'&&request.method!=='POST')return new Response(null,{status:405,headers:{'Cache-Control':'no-store'}});
  if(request.method==='POST'&&request.headers.get('Origin')!==ORIGIN)return off();
  const database=await confirmedProductionStore(env,request,tenant);
  if(!database)return unavailable();
  const project=tenant==='genopedia'?env.ATLAS_PROD_FIREBASE_PROJECT_ID:env['ATLAS_PROD_FIREBASE_PROJECT_ID_'+tag];
  if(tenant!=='genopedia'&&project===env.ATLAS_PROD_FIREBASE_PROJECT_ID)return unavailable();
  const apiKey=tenant==='genopedia'?env.ATLAS_PROD_FIREBASE_WEB_API_KEY:env['ATLAS_PROD_FIREBASE_WEB_API_KEY_'+tag];
  const seal=env['ATLAS_PROD_SESSION_SEAL_'+tag];
  if(typeof project!=='string'||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||
     project===env.ATLAS_FIREBASE_PROJECT_ID||typeof apiKey!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(apiKey)||
     typeof seal!=='string'||!/^[0-9a-f]{64}$/.test(seal)||seal===env.ATLAS_PAGES_PREVIEW_PROVIDER_SEAL||
     typeof checkReadiness!=='function'||typeof serve!=='function')return unavailable();
  try{
    const mode=env['ATLAS_VERIFIED_PROD_'+tag];
    const allow=mode==='canary'?String(env['ATLAS_PROD_'+tag+'_CANARY_EMAILS']||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean):null;
    if(mode==='canary'&&!allow.length)return unavailable();
    if(tenant==='genopedia'&&mode==='canary'&&Date.now()<Date.parse('2026-12-19T21:15:00Z')){
      const extra=String(env.ATLAS_PROD_GENOPEDIA_CANARY_EXTRA_EMAIL??'').trim().toLowerCase();
      if(extra.length<=254&&/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(extra)&&!allow.includes(extra))allow.push(extra);
    }
    const rateSecret=env['ATLAS_PROD_RATE_SECRET_'+tag];
    const deps={database,project,apiKey,seal,tenant,origin:ORIGIN,allow,rateSecret};
    if(await checkReadiness(deps)!==true)return unavailable();
    return await serve(request,deps);
  }catch{return unavailable();}
 };
}

export const routeVerifiedGenoPediaProduction=options=>routeVerifiedProduction({...options,tenant:'genopedia'});
