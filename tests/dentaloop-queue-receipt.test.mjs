import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../atlas-dentaloop/lab/queue/queue.js',import.meta.url),'utf8');
const translations=source.slice(source.indexOf('var T = {'),source.indexOf('  var LANG_NAME'));
const table=runInNewContext(translations+';T');
const renderCode=source.slice(source.indexOf('  function render(b)'),source.indexOf('  function load()'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=Uint8Array.from([1,2,3,4]),sha=digest(bytes);
const scan={stored:true,sha256:sha,sha256_scheme:'raw-bytes-v1',bytes:bytes.length};
function setup(lang,receipt,fetchImpl){
 let saved=0,requests=0,url='',button=null;
 const status={textContent:'',className:''};
 const host={innerHTML:'',querySelectorAll(selector){
  if(selector!=='[data-dl]')return [];
  const match=this.innerHTML.match(/data-dl="([^"]+)" data-sha="([^"]+)" data-bytes="([^"]+)"/);
  if(!match)return [];
  button={disabled:false,getAttribute:k=>({'data-dl':match[1],'data-sha':match[2],'data-bytes':match[3]})[k]};
  return [button];
 }};
 const ctx={
  t:table[lang],token:'synthetic-only',crypto:webcrypto,
  $:id=>id==='q-status'?status:id==='q-cases'?host:{textContent:''},
  fill:(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),when:s=>s,size:b=>b+' B',
  esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),
  document:{createElement(){return{click(){saved++}}}},
  URL:{createObjectURL:()=> 'blob:synthetic',revokeObjectURL(){}},setTimeout(){},
  fetch:(path,options)=>{requests++;url=path;assert.equal(options.cache,'no-store');return fetchImpl(path,options)}
 };
 runInNewContext(renderCode+';render(b)',{...ctx,b:{cases:[{reference:'DL-SYNTHETIC',scan:receipt,practice:'Synthetic',teeth:[],units:0}]}});
 return {host,status,button,saved:()=>saved,requests:()=>requests,url:()=>url};
}
test('legacy and missing receipts cannot advertise raw digest or offer download in eight languages',()=>{
 for(const lang of Object.keys(table)){
  for(const legacy of [{stored:true,sha256:sha,bytes:4},{...scan,sha256:'invalid'},{...scan,bytes:0}]){
   const h=setup(lang,legacy,()=>{throw Error('no request expected')});
   assert.ok(h.host.innerHTML.includes(table[lang].legacyScan));
   assert.doesNotMatch(h.host.innerHTML,/data-dl=|data-sha=/);assert.equal(h.requests(),0);
  }
  const h=setup(lang,null,()=>{throw Error('no request expected')});
  assert.ok(h.host.innerHTML.includes(table[lang].noscan));
 }
});
test('raw receipt shows stored digest and verified bytes download once',async()=>{
 const h=setup('en',scan,()=>Promise.resolve(new Response(bytes,{headers:{'x-scan-sha256':sha}})));
 assert.match(h.host.innerHTML,/Stored SHA-256 receipt/);
 assert.ok(h.button);await h.button.onclick();assert.equal(h.saved(),1);assert.equal(h.requests(),1);
 assert.equal(h.url(),'/api/dentaloop/scan?ref=DL-SYNTHETIC');assert.equal(h.button.disabled,false);
});
for(const [name,response] of [
 ['409',()=>new Response(null,{status:409})],
 ['no matching digest header',()=>new Response(bytes,{headers:{'x-scan-sha256':'0'.repeat(64)}})],
 ['tampered same-size bytes',()=>new Response(Uint8Array.from([1,2,3,5]),{headers:{'x-scan-sha256':sha}})],
 ['wrong length',()=>new Response(Uint8Array.from([1,2,3]),{headers:{'x-scan-sha256':sha}})]
]){
 test(name+' refuses download and explains integrity',async()=>{
  const h=setup('ar',scan,()=>Promise.resolve(response()));
  assert.ok(h.button);await h.button.onclick();assert.equal(h.saved(),0);
  assert.equal(h.status.textContent,table.ar.integrityFail);assert.equal(h.button.disabled,false);
 });
}
