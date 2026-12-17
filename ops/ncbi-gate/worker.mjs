// One global object for project EFetch admission, not one per browser or edge location.
export class NcbiGate {
  constructor(ctx){this.ctx=ctx;}
  async fetch(request){
    const action=new URL(request.url).pathname;
    if(request.method!=='POST'||(action!=='/admit'&&action!=='/cooldown'))return new Response(null,{status:404});
    const now=Date.now();
    let retry=parseInt(request.headers.get('Retry-After')||'60',10);
    retry=Number.isFinite(retry)?Math.max(3,Math.min(retry,86400)):60;
    const store=this.ctx.storage;
    const wait=await store.transaction(async tx=>{
      const next=(await tx.get('next'))||0;
      if(action==='/cooldown'){await tx.put('next',Math.max(next,now+retry*1000));return 0;}
      if(next>now)return Math.max(1,Math.ceil((next-now)/1000));
      await tx.put('next',now+400);return 0;
    });
    return new Response(null,{status:wait?429:204,headers:wait?{'Retry-After':String(wait)}:{}});
  }
}
// Private service-binding front; keep workers_dev, preview URLs and routes disabled.
// Forward only the two gate operations, never the original request or a caller URL.
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(request.method!=='POST'||url.origin!=='https://gate.internal'||url.search||(url.pathname!=='/admit'&&url.pathname!=='/cooldown'))return new Response(null,{status:404});
    const retry=request.headers.get('Retry-After');
    if(url.pathname==='/cooldown'&&(!retry||!/^\d{1,5}$/.test(retry)))return new Response(null,{status:400});
    const binding=env.GENOPEDIA_NCBI_GATE;
    const stub=binding.get(binding.idFromName('efetch-v1'));
    return stub.fetch(`https://gate.internal${url.pathname}`,{method:'POST',headers:url.pathname==='/cooldown'?{'Retry-After':retry}:{}});
  }
};
