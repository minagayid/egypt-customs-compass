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
// No public gate endpoint. Only a Durable Object namespace binding can call this class.
export default {fetch(){return new Response(null,{status:404});}};
