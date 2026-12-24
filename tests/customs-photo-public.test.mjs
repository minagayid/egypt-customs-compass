import vm from 'node:vm';import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as estimate } from '../functions/api/customs/estimate.js';
const API=readFileSync(new URL('../functions/api/customs/photo.js',import.meta.url),'utf8');
const UI=readFileSync(new URL('../atlas-pages/customs-photo.js',import.meta.url),'utf8');
const jpeg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAfACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigAooooAKKKKACiiigAooooAKKKKAP//Z",'base64');
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAfCAIAAAAa4xgvAAAAKklEQVR4nO3NQQEAAAQEMPTvfGLw2Aqsk9SFOVnFYrFYLBaLxWKxWPw7XpqUAzsluLgRAAAAAElFTkSuQmCC",'base64');
let calls=[];
const api=new Function('describeImage',API.replace(/^import[^;]*;\n/,'').replace(/export async function/,'async function')+'\nreturn onRequest;')(async (...args)=>{calls.push(args);const env=args[1];return env.result||{ok:true,description:'A   blue \n  charger'};});
const base='https://atlasworkbench.pages.dev';
const request=(body,header={},method='POST')=>new Request(base+'/api/customs/photo',{method,headers:{origin:base,'content-type':'image/jpeg',...header},...(method==='POST'?{body}: {})});
async function req(body,header={},env={},method='POST'){
 const r=await api({request:request(body,header,method),env});
 return [r.status,await r.json(),r.headers];
}
assert.deepEqual((await req(jpeg)).slice(0,2),[200,{ok:true,description:'A blue charger'}]);
assert.equal(calls[0][0],'data:image/jpeg;base64,'+jpeg.toString('base64'));assert.deepEqual(calls[0][2],{publicPhoto:true});
const tests=[
 [request(null,{},'GET'),405,'method'],
 [request(jpeg,{origin:'https://other.test'}),403,'invalid_origin'],
 [request(jpeg,{origin:''}),403,'invalid_origin'],
 [request(JSON.stringify({image:'x',invoice:10}),{'content-type':'application/json'}),415,'invalid_image'],
 [request(jpeg,{'content-length':String(1048577)}),413,'too_large'],
 [new Request(base+'/api/customs/photo',{method:'POST',headers:{origin:base,'content-type':'image/jpeg'},duplex:'half',body:new ReadableStream({start(c){c.enqueue(new Uint8Array(1048577));c.close();}})}),413,'too_large'],
 [request(png),422,'invalid_image'],
 [request(jpeg.subarray(0,-1)),422,'invalid_image'],
];
for(const [r,status,error]of tests){const q=await api({request:r,env:{}});assert.equal(q.status,status);assert.deepEqual(await q.json(),{ok:false,error});assert.equal(q.headers.get('cache-control'),'no-store');}
assert.equal(calls.length,1);
assert.deepEqual((await req(jpeg,{}, {result:{ok:false,cause:'quota_exhausted',reason:'upstream private error'}})).slice(0,2),[429,{ok:false,error:'quota_exhausted'}]);
assert.deepEqual((await req(jpeg,{}, {result:{ok:false,cause:'not_a_product',reason:'private'}})).slice(0,2),[422,{ok:false,error:'not_a_product'}]);
// terms_required is one of the causes the route stopped collapsing: the page and a probe
// both need to tell 'the Space wants terms accepted' apart from a passing outage. The
// status is still 503, because nothing about it is the caller's fault, but the cause is named.
assert.deepEqual((await req(jpeg,{}, {result:{ok:false,cause:'terms_required',reason:'private'}})).slice(0,2),[503,{ok:false,error:'terms_required'}]);
assert.deepEqual((await req(jpeg,{}, {result:{ok:true,description:'x'.repeat(601)}})).slice(0,2),[503,{ok:false,error:'unavailable'}]);
console.log('API: 13 fingerprinted isolation, guard and failure assertions passed');
function fake(locale){
 const E=(tag)=>({tag,hidden:false,attrs:{},children:[],files:[],value:'',events:{},
  setAttribute(k,v){this.attrs[k]=v},append(...nodes){this.children.push(...nodes)},after(e){this.inserted=e},
  addEventListener(k,v){this.events[k]=v},dispatchEvent(e){this.events[e.type]?.(e)},focus(){this.focused=true},
  getContext(){return {fillRect(){},drawImage(){}}},toBlob(cb){cb(new Blob([jpeg],{type:'image/jpeg'}));}});
 const intro=E('p'),field=E('textarea'),fetches=[];let formInputs=0;let respond;
 field.addEventListener('input',()=>++formInputs);
 const isolate={document:{querySelector(s){return s.includes('-privacy')?intro:field},createElement:E,documentElement:{lang:locale}},
  Blob,AbortController,Event,Uint8Array,DataView,Math,Error, setTimeout,clearTimeout,createImageBitmap:async()=>({width:40,height:31,close(){}}),
  fetch:(...args)=>{fetches.push(args);return respond?respond(...args):Promise.resolve(Response.json({ok:true,description:'Blue charger'}));}};
 vm.runInNewContext(UI,isolate);
 return {field,intro,fetches,controls:intro.inserted.children,getInputs:()=>formInputs,setRespond:x=>{respond=x;}};
}
const names=[];
for(const locale of ['en','ar','es','de','fr','hi','ru','zh-hans']){
 const context=fake(locale),[summary,hint,picker,read,status,suggestion,use]=context.controls;
 names.push(summary.textContent);
 assert.match(hint.textContent,/Cloudflare Workers AI/);
 assert.equal(read.disabled,true);
 assert.equal(context.fetches.length,0);
 picker.files=[new Blob([png],{type:'image/png'})];picker.events.change();
 assert.equal(context.fetches.length,0);
 await use.events.click();assert.equal(context.getInputs(),0);
 await read.events.click();assert.equal(context.fetches.length,1);
 const [url,init]=context.fetches[0];
 assert.equal(url,'/api/customs/photo');assert.equal(init.body.type,'image/jpeg');assert.equal(init.credentials,'omit');
 assert.deepEqual(Buffer.from(await init.body.arrayBuffer()),jpeg);
 assert.equal(context.field.value,'');assert.equal(context.getInputs(),0);
 assert.equal(suggestion.value,'Blue charger');assert.equal(suggestion.hidden,false);
 suggestion.value='Blue and white charger';await use.events.click();
 assert.equal(context.field.value,'Blue and white charger');assert.equal(context.getInputs(),1);assert.equal(context.fetches.length,1);
}
assert.equal(new Set(names).size,8);
const state=fake('en');const [,,,read,,out]=state.controls,pick=state.controls[2];
let resolve,start;const waiting=new Promise(r=>{start=r});
state.setRespond(()=>{start();return new Promise(r=>{resolve=r;});});
pick.files=[new Blob([png],{type:'image/png'})];pick.events.change();
const pending=read.events.click();await waiting;
pick.files=[new Blob(['x'.repeat(45)],{type:'image/png'})];pick.events.change();
assert.equal(state.fetches[0][1].signal.aborted,true);
resolve(Response.json({ok:true,description:'stale'}));await pending;
assert.equal(out.hidden,true);assert.equal(out.value,'');
await read.events.click();assert.equal(state.fetches.length,1);
console.log('UI: 8 locale explicit-read, no-estimate, editable review and copy assertions passed; aborted stale, corrupt input refused');

const estimateResult=await estimate({request:new Request(base+'/api/customs/estimate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'image',image:'fake'})}),env:{}});
assert.equal(estimateResult.status,422);
assert.equal((await estimateResult.json()).error.code,'review_photo_first');

const {describeImage}=await import('../lib/customs/vision.mjs');
const suggested=await describeImage('data:image/jpeg;base64,'+jpeg.toString('base64'),{AI:{run:async (model, input)=>{
  assert.equal(model,'@cf/meta/llama-3.2-11b-vision-instruct');
  assert.equal(input.max_tokens,56);
  assert.equal(input.temperature,0.1);
  assert.match(input.prompt,/Do not guess/);
  assert.match(input.prompt,/not a product/);
  return {response:'USB wall charger; USB device charging'};
}}},{publicPhoto:true});
assert.equal(suggested.description,'USB wall charger; USB device charging');

// Keep exactly one photo chooser: the old control sent both the image and
// the declared amounts directly to an endpoint that accepts text only.
const pageBuilder=readFileSync(new URL('../scripts/build-atlas-pages.py',import.meta.url),'utf8');
const estimateUI=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
assert.doesNotMatch(pageBuilder,/id="cc-ask-photo(?:-btn|-hint)?"/);
assert.doesNotMatch(estimateUI,/cc-ask-photo|\baskImage\s*\(|readAsDataURL\s*\(/);
assert.match(pageBuilder,/\/site\/customs-photo\.js/);
assert.match(UI,/fetch\('\/api\/customs\/photo'/);
assert.doesNotMatch(UI,/\/api\/customs\/estimate/);
