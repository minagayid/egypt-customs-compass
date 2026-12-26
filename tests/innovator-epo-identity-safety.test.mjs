import assert from 'node:assert/strict';
import test from 'node:test';
import {parseDocument,lookupPublication} from '../functions/_lib/innovator-patent.mjs';
import {onRequestPost} from '../functions/api/innovator/patent.js';
const xml=(n='4369598',kind='A1',date='20240515',country='EP',extra='')=>`<?xml version="1.0"?><ep-patent-document country="${country}" doc-number="${n}" kind="${kind}" date-publ="${date}"><SDOBI><B540><B541>en</B541><B542>Example &amp; test</B542></B540><B710><address>Hidden street 123</address></B710><B720><snm>Inventor not applicant</snm></B720></SDOBI>${extra}</ep-patent-document>`;
const ok=s=>new Response(s,{status:200,headers:{'content-type':'application/xml'}});
test('mismatched number, kind or office never becomes a verified result',async()=>{
 for (const body of [xml('1234567'),xml('4369598','B1'),xml('4369598','A1','20240515','US')]) {
   const r=await lookupPublication('EP4369598A1',async()=>ok(body));assert.equal(r.ok,false);assert.equal(r.reason,'unreadable');assert.equal(r.record,undefined);
 }
});
test('date must exist on the calendar; applicant address and inventor name are never substituted',()=>{
 const r=parseDocument(xml('4369598','A1','20240230'));
 assert.equal(r.date,'');assert.equal(r.applicant,'');assert.equal(r.title,'Example & test');
});
test('an upstream 500, 403 or 503 is unavailable, not a nonexistent patent and not retried',async()=>{
 for(const status of [500,403,503]){
  let calls=0;const r=await lookupPublication('4369598', async()=>{calls++;return new Response(null,{status})});
  assert.equal(r.reason,'unreachable');assert.equal(calls,1);
 }
});
test('404 tries the next kind; other errors stop the sequence',async()=>{
 let calls=0;const r=await lookupPublication('4369598',async()=>new Response(null,{status:++calls===1?404:503}));
 assert.equal(r.reason,'unreachable');assert.equal(calls,2);
});
test('bounded body and no automatic external redirect',async()=>{
 let options;const r=await lookupPublication('4369598A1',async(url,opt)=>{options=opt;return new Response(xml(),{headers:{'content-type':'application/xml','content-length':'999999999'}})});
 assert.equal(r.reason,'unreadable');assert.equal(options.redirect,'manual');
});
test('oversized streamed body is rejected before parsing',async()=>{
 let cancelled=false;
 const data=new ReadableStream({start(c){c.enqueue(new Uint8Array(9*1024*1024));setTimeout(()=>{try{c.close()}catch{}},30)},cancel(){cancelled=true}});
 const r=await lookupPublication('4369598A1',async()=>new Response(data,{headers:{'content-type':'application/xml'}}));
 assert.equal(r.reason,'unreadable');assert.equal(cancelled,true);
});
test('route differentiates genuine 404 from upstream failure and throttle',async()=>{
 const original=globalThis.fetch;
 try {
   for(const [upstream,expected,reason] of [[404,404,'no_document'],[429,429,'rate_limited'],[503,503,'unreachable']]){
     globalThis.fetch=async()=>new Response(null,{status:upstream});
     const response=await onRequestPost({request:new Request('https://x.test/api/innovator/patent',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({number:'4369598A1'})})});
     assert.equal(response.status,expected);assert.equal((await response.json()).reason,reason);
   }
 } finally {globalThis.fetch=original}
});
test('truncated XML and mislabeled root attributes do not authenticate metadata',()=>{
 assert.equal(parseDocument(xml().replace('</ep-patent-document>','')),null);
 assert.equal(parseDocument(xml().replace('doc-number=','other-doc-number=')),null);
});
test('real applicant surname is scoped to applicant block, not an inventor',()=>{
 const r=parseDocument(xml().replace('<address>Hidden street 123</address>','<B711><snm>Applicant &amp; Co.</snm><address>Hidden street 123</address></B711>'));
 assert.equal(r.applicant,'Applicant & Co.');
 assert.equal(r.date,'2024-05-15');
});

test('patent number form API yields verified identity, date and exact official link',async()=>{
 const saved=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,options)=>{calls.push([String(url),options.redirect]);return ok(xml());};
 try{
  const r=await onRequestPost({request:new Request('https://atlas.example.test/api/innovator/patent',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({number:' EP4369598 A1 '})})});
  assert.equal(r.status,200);const out=await r.json();assert.equal(out.ok,true);
  assert.equal(out.record.publication,'EP4369598A1');assert.equal(out.record.date,'2024-05-15');
  assert.equal(out.record.applicant,'');assert.equal(out.record.title,'Example & test');
  assert.equal(out.url,'https://data.epo.org/publication-server/rest/v1.2/patents/EP4369598NWA1/document.html');
  assert.deepEqual(calls,[['https://data.epo.org/publication-server/rest/v1.2/patents/EP4369598NWA1/document.xml','manual']]);
 }finally{globalThis.fetch=saved;}
});
