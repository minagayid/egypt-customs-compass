// Fixed storefronts only. Never forward user cookies, files, invoice or draft data.
export const shops=['thepihut.com','shop.pimoroni.com'];
export async function searchStore(host,query,request=fetch){
  if(!shops.includes(host))throw Error('store');
  const u=new URL('https://'+host+'/search/suggest.json');
  u.search=new URLSearchParams({q:query,'resources[type]':'product','resources[limit]':'6','resources[options][unavailable_products]':'hide'});
  const response=await request(u,{signal:AbortSignal.timeout(5500),redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('response');
  const list=(await response.json()).resources.results.products;
  if(!Array.isArray(list))throw Error('format');
  return list.slice(0,6).flatMap(p=>{
    if(typeof p.title!=='string'||!p.title.trim()||p.available===false||typeof p.url!=='string')return [];
    let url;
    try{url=new URL(p.url,u)}catch{return []}
    return url.origin===u.origin&&/^\/products\/[a-z0-9_-]+$/i.test(url.pathname)?
      [{source:u.origin+url.pathname,text:p.title.slice(0,180)}]:[];
  });
}
export async function onRequestPost({request}){
  if(!request.headers.get('content-type')?.startsWith('application/json')||
     Number(request.headers.get('content-length'))>1024)return Response.json({error:'input'},{status:400});
  const query=(await request.json().catch(()=>null))?.query;
  if(typeof query!=='string'||!/^[-\p{L}\p{N} .+_]{2,72}$/u.test(query)||query.trim().length<2)
    return Response.json({error:'query'},{status:400});
  const results=await Promise.allSettled(shops.map(host=>searchStore(host,query.trim())));
  return Response.json({items:results.flatMap(r=>r.value||[]),failed:shops.filter((_,i)=>results[i].status==='rejected')});
}
