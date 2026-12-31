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
