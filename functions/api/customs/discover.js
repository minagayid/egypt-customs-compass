// Fixed storefronts only. Never forward user cookies, files, invoice or draft data.
export const shops=['thepihut.com','shop.pimoroni.com'];
export async function searchStore(host,query,request=fetch){
  if(!shops.includes(host))throw Error('store');
  const u=new URL('https://'+host+'/search/suggest.json');
  u.search=new URLSearchParams({q:query,'resources[type]':'product','resources[limit]':'6','resources[options][unavailable_products]':'hide'});
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),5500);
  let response;
  try{
    response=await request(u,{signal:ctl.signal,redirect:'error',headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('response');
    response=await response.json();
  }finally{clearTimeout(timer)}
  const list=response.resources.results.products;
  if(!Array.isArray(list))throw Error('format');
  return list.slice(0,6).flatMap(p=>{
    if(typeof p.title!=='string'||!p.title.trim()||p.available===false||typeof p.url!=='string')return [];
    let url;
    try{url=new URL(p.url,u)}catch{return []}
    return url.origin===u.origin&&/^\/products\/[a-z0-9_-]+$/i.test(url.pathname)?
      [{source:u.origin+url.pathname,text:p.title.slice(0,180)}]:[];
  });
}
// Public product paths only. Stock and prices are never cached or inferred from a slug.
const index={
  "thepihut.com": [
    "raspberry-pi-pico-2",
    "raspberry-pi-pico",
    "arduino-uno-rev-3",
    "arduino-uno-rev3-smd",
    "raspberry-pi-zero-2",
    "raspberry-pi-camera-module-3",
    "raspberry-pi-camera-module-3-noir",
    "raspberry-pi-5"
  ],
  "shop.pimoroni.com": [
    "raspberry-pi-zero-2-w",
    "raspberry-pi-zero-2-w-essentials-kit",
    "raspberry-pi-5",
    "raspberry-pi-5-starter-kit",
    "raspberry-pi-camera-module-3",
    "raspberry-pi-camera-module-v2",
    "arduino-uno-rev3",
    "arduino-make-your-uno-kit",
    "arduino-uno-mini-limited-edition",
    "raspberry-pi-pico-2",
    "raspberry-pi-pico-2-w",
    "raspberry-pi-pico"
  ]
};
export function mergeStores(results,query){
  const terms=query.toLowerCase().match(/[a-z0-9]+/g)||[];
  const items=[],failed=[];
  results.forEach((result,i)=>{
    const host=shops[i];
    if(result.status==='fulfilled'&&result.value.length){items.push(...result.value);return}
    if(result.status==='rejected')failed.push(host);
    for(const slug of index[host]){
      if(!terms.length||!terms.every(t=>slug.split('-').includes(t)))continue;
      items.push({source:'https://'+host+'/products/'+slug,text:slug.replaceAll('-',' ')+' · Indexed link / رابط مفهرس'});
    }
  });
  return {items,failed};
}
export async function onRequestPost({request}){
  if(!request.headers.get('content-type')?.startsWith('application/json')||
     Number(request.headers.get('content-length'))>1024)return Response.json({error:'input'},{status:400});
  const query=(await request.json().catch(()=>null))?.query;
  if(typeof query!=='string'||!/^[-\p{L}\p{N} .+_]{2,72}$/u.test(query)||query.trim().length<2)
    return Response.json({error:'query'},{status:400});
  const results=await Promise.allSettled(shops.map(host=>searchStore(host,query.trim())));
  return Response.json(mergeStores(results,query));
}
