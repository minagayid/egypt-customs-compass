import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,median,checkedPrice,publicLink} from '../lib/customs/offer-comparison.mjs';
const read={kind:'link',title:'Part',price:{amount:12,currency:'USD',as_printed:'12.00',currency_from:'the page'}};
const links=['https://supplier.example/a','https://another.example/b'];
test('Supplier comparison deduplicates, reads only public URLs, reuses rates and converts prices',async()=>{
  const calls=[];
  const rows=await compare([...links,links[0]],'EGP',new AbortController().signal,async (url,init)=>{
    calls.push(url);
    if(init.body)assert.deepEqual(Object.keys(JSON.parse(init.body)),['input','kind','jurisdiction']);
    return {ok:true,json:async()=>init.body?{read}:{ok:true,base:'USD',quote:'EGP',source:'fixture',rate:50,as_of:'2026-01-01'}};
  });
  assert.equal(calls.length,3);assert.equal(rows.length,2);assert.equal(rows[0].value,600);
  assert.equal(median([5,3,10,8]),6.5);assert.equal(median([3,9,1]),3);
});
test('Reject ambiguous prices and links containing credentials or query strings',()=>{
  for(const link of ['http://vendor.example','https://user@vendor.example','https://127.0.0.1','https://vendor.example/?token=a','https://a.local/'])assert.throws(()=>publicLink(link));
  for(const price of [null,{...read.price,amount:-1},{...read.price,as_printed:'12,00'},{...read.price,currency_from:'site domain'}])
    assert.throws(()=>checkedPrice({...read,price}));
});
test('An unavailable or stale future quote never becomes zero',async()=>{
  const rows=await compare(links,'EGP',new AbortController().signal,async (url,init)=>({ok:true,json:async()=>init.body?{read}:{ok:true,rate:1,base:'USD',quote:'EGP',source:'test',as_of:'2099-01-01'}}));
  assert.ok(rows.every(r=>r.unavailable&&!('value' in r)));
});

import {browserRate} from '../lib/customs/browser-engine.mjs';
test('Local descriptions get FX from the same Atlas path as the invoice widget',async()=>{
  const receipt={ok:true,base:'USD',quote:'EGP',as_of:'2026-12-29',rate:53.8068,source:{name:'test',url:'https://example.org'}};
  const request=async(url,opts)=>{
    assert.equal(url,'/api/customs/fx?base=USD&quote=EGP');
    assert.equal(opts.credentials,'omit');
    return {ok:true,json:async()=>receipt};
  };
  assert.equal((await browserRate('USD','EGP',request)).rate,53.8068);
  for(const bad of [{base:'EUR'},{rate:0},{rate:Infinity},{source:null},{as_of:'2099-01-01'}]){
    assert.equal(await browserRate('USD','EGP',async()=>({ok:true,json:async()=>({...receipt,...bad})})),null);
  }
  assert.equal(await browserRate('USD','EGP',async()=>{throw Error('offline');}),null);
});
import {discover} from '../lib/customs/offer-comparison.mjs';
import {searchStore,onRequestPost} from '../functions/api/customs/discover.js';
test('HS and Arabic product discovery work offline and exclude malformed listings',()=>{
  const item={source:links[0],text:'Small Electric Motors',code:'850151'};
  const items=[item,item,{...item,source:'http://unsafe.example'}];
  for(const q of ['محرك كهربائي','8501','8501510000','electric motor'])assert.equal(discover(items,q).length,1);
  for(const q of ['','electric 50','8502'])assert.equal(discover(items,q).length,0);
});
test('Store discovery excludes external, sold out and tracking URLs and rejects arbitrary sources',async()=>{
  await assert.rejects(searchStore('example.org','motor'));
  const results=await searchStore('thepihut.com','pico',async u=>{
    assert.equal(u.searchParams.get('q'),'pico');
    return Response.json({resources:{results:{products:['/products/pico?tracking=1','https://example.org/products/x','/cart'].map(url=>({url,title:'pico'})).concat({title:'Pico',url:'/products/pico',available:false})}}});
  });
  assert.deepEqual(results,[{source:'https://thepihut.com/products/pico',text:'pico'}]);
  assert.equal((await onRequestPost({request:new Request('https://example.org',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'https://example.org'})})})).status,400);
});
import {mergeStores} from '../functions/api/customs/discover.js';
test('Store downtime returns labelled catalog links without fabricating prices or suppressing live results',()=>{
 const failed={status:'rejected'};
 const r=mergeStores([failed,failed],'Raspberry Pi Pico');
 assert.equal(r.failed.length,2);
 assert.equal(r.items.filter(x=>x.source.endsWith('/raspberry-pi-pico')).length,2);
 assert.ok(r.items.every(x=>x.text.includes('Indexed link')&&!('price' in x)));
 assert.equal(mergeStores([failed,failed],'unknown').items.length,0);
 const live={status:'fulfilled',value:[{text:'pico',source:links[0]}]};
 assert.deepEqual(mergeStores([live,failed],'Pico').items[0],live.value[0]);
});
