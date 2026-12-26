import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/innovator/patent.js';
import {onRequestGet} from '../functions/api/patent.js';
import {parseDocument,lookupPublication} from '../functions/_lib/innovator-patent.mjs';
const wanted='4369598',other='4369599';
const decl='<?xml version="1.0" encoding="UTF-8"?>';
const tag=(n=wanted,date='20240515')=>`<ep-patent-document country="EP" doc-number="${n}" kind="A1" date-publ="${date}">`;
const title='<SDOBI><B540><B541>en</B541><B542>Synthetic public example</B542></B540><B710><B711><snm>Synthetic applicant</snm></B711></B710></SDOBI>';
const tail='</ep-patent-document>';
const doc=(n=wanted,date='20240515')=>tag(n,date)+title+tail;
const bad=decl+'<!--'+tag(wanted)+'-->'+doc(other,'20240516');
const mime={'content-type':'application/xml; charset=utf-8'};
const response=xml=>new Response(xml,{headers:mime});
const postReq=()=>new Request('https://atlas.example.test/api/innovator/patent',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({number:'EP'+wanted+'A1'})});
const getReq=()=>new Request('https://atlas.example.test/api/patent?q=EP'+wanted+'A1');
async function both(fetcher){
 const save=globalThis.fetch;
 globalThis.fetch=async (url,options)=>{assert.match(String(url),/EP4369598NWA1\/document\.xml$/);return fetcher(url,options);};
 try {
  const post=await onRequestPost({request:postReq()});const get=await onRequestGet({request:getReq(),env:{}});
  return {post:{status:post.status,body:await post.json()},get:{status:get.status,body:await get.json()}};
 }finally{globalThis.fetch=save;}
}
function refuseBoth(result){
 assert.equal(result.post.status,502);assert.equal(result.post.body.ok,false);assert.equal(result.post.body.reason,'unreadable');assert.equal(result.post.body.record,undefined);
 assert.equal(result.get.status,503);assert.deepEqual(result.get.body.patents,[]);assert.equal(result.get.body.coverage.patents,'unavailable');
}
test('fake requested root in leading XML comment never verifies different actual document on either route',async()=>{
 refuseBoth(await both(()=>response(bad)));
});
test('split leading comment must not be mistaken for complete root by streaming GET',async()=>{
 const enc=new TextEncoder();let pulls=0;
 const result=await both(()=>new Response(new ReadableStream({pull(controller){
  pulls++;const parts=[decl+'<!--'+tag(wanted),'-->'+doc(other,'20240516')];const part=parts[(pulls-1)%2];controller.enqueue(enc.encode(part));if(pulls%2===0)controller.close();
 }}),{headers:mime}));
 refuseBoth(result);assert.ok(pulls>=4,'both endpoint readers must see past leading comment');
});
test('supported declaration, complete comments and external EPO DTD before genuine matching root stay valid',async()=>{
 const valid=decl+'\r\n<!-- public metadata -->\r\n<!DOCTYPE ep-patent-document SYSTEM "ep-patent-document.dtd">\n<!-- another comment -->\n'+doc();
 const result=await both(()=>response(valid));
 assert.equal(result.post.status,200);assert.equal(result.post.body.record.publication,'EP4369598A1');assert.equal(result.post.body.record.date,'2024-05-15');
 assert.equal(result.get.status,200);assert.equal(result.get.body.patents[0].publicationNumber,'EP4369598A1');assert.equal(result.get.body.patents[0].dates.publication,'2024-05-15');
});
test('unsupported preambles, unterminated comments, duplicate identity attrs and internal subsets fail closed',async()=>{
 for(const xml of [
  decl+'<!--'+tag(wanted)+doc(other),
  decl+'<?unexpected instruction?>'+doc(),
  decl+'<!DOCTYPE ep-patent-document [<!ENTITY x "not expanded">]>'+doc(),
  decl+'<!DOCTYPE wrong-root SYSTEM "ep-patent-document.dtd">'+doc(),
  decl+'<wrapper>'+doc()+'</wrapper>',
  decl+tag(wanted).replace('kind="A1"','kind="A1" kind="B1"')+title+tail,
  decl+'<!-- invalid -- comment -->'+doc(),
 ]) refuseBoth(await both(()=>response(xml)));
});
test('real bibliographic metadata is not replaced by leading or internal XML comments',()=>{
 const bogus='<SDOBI><B540><B541>en</B541><B542>Comment impostor</B542></B540><B710><snm>Comment applicant</snm></B710></SDOBI>';
 const r=parseDocument(decl+'<!--'+bogus+'-->'+tag()+'<!--'+bogus+'-->'+title+tail);
 assert.ok(r);assert.equal(r.title,'Synthetic public example');assert.equal(r.applicant,'Synthetic applicant');
});
test('header cap rejects otherwise matching roots beyond bounded prefix in both handlers',async()=>{
 const text=decl+'<!--'+'x'.repeat(8200)+'-->'+doc();
 refuseBoth(await both(()=>response(text)));
});
test('POST refuses non-XML payload before parsing even if body text looks like EPO XML',async()=>{
 const result=await lookupPublication('EP'+wanted+'A1',async()=>new Response(decl+doc(),{headers:{'content-type':'text/html'}}));
 assert.equal(result.ok,false);assert.equal(result.reason,'unreadable');
});
test('explicit invalid year zero is not a verified publication date',()=>{
 assert.equal(parseDocument(decl+doc(wanted,'00000101')).date,'');
});

test('supported tokens and quoted attrs split across chunks still lead to the real matching root',async()=>{
 const text='\uFEFF<?xml version=\'1.0\' encoding=\'UTF-8\'?>\n<!DOCTYPE ep-patent-document PUBLIC "-//EPO//DTD EP Patent Document//EN" "ep-patent-document.dtd">\n<!-- harmless -->'+doc();
 const bytes=new TextEncoder().encode(text);
 const r=await both(()=>new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.subarray(i,i+7));c.close();}}),{headers:mime}));
 assert.equal(r.post.status,200);assert.equal(r.get.status,200);assert.equal(r.get.body.patents[0].publicationNumber,'EP4369598A1');
});
test('POST rejects a second root instead of reading its metadata as the requested publication',()=>{
 const fake=decl+tag()+tail+doc(other);
 assert.equal(parseDocument(fake),null);
});
test('POST refuses PI-spoofed title or applicant and body declarations; GET remains header-only',async()=>{
 const bodies=[
  '<SDOBI><?fake <B540><B541>en</B541><B542>Spoof PI</B542></B540>?><B540><B541>en</B541><B542>Real title</B542></B540></SDOBI>',
  '<SDOBI><B540><B541>en</B541><B542>Real title</B542></B540><?fake <B710><snm>Spoof applicant</snm></B710>?><B710><snm>Real applicant</snm></B710></SDOBI>',
  title+'<!ENTITY x "not expanded">',
  title+'<!DOCTYPE ep-patent-document>',
 ];
 for(const body of bodies) {
  const r=await both(()=>response(decl+tag()+body+tail));
  assert.equal(r.post.status,502,body);
  assert.equal(r.post.body.reason,'unreadable');
  assert.equal(r.post.body.record,undefined);
  assert.equal(r.get.status,200,'GET only verifies root header');
  assert.equal(r.get.body.patents[0].publicationNumber,'EP4369598A1');
  assert.equal(r.get.body.patents[0].dates.publication,'2024-05-15');
 }
});

test('both exact EPO routes refuse redirects without a second fetch or parsing the body',async()=>{
 for(const status of [301,302,303,307,308]){
  const calls=[];
  const r=await both((url,options)=>{
   calls.push([String(url),options.redirect]);
   return new Response(decl+doc(),{status,headers:{...mime,location:'https://untrusted.example.test/redirect'}});
  });
  assert.equal(r.post.status,503);
  assert.equal(r.post.body.reason,'unreachable');
  assert.equal(r.post.body.record,undefined);
  assert.equal(r.get.status,503);
  assert.deepEqual(r.get.body.patents,[]);
  assert.equal(calls.length,2);
  assert.ok(calls.every(([url,mode])=>url.startsWith('https://data.epo.org/')&&mode==='manual'));
 }
});
