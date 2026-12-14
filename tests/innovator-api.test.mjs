import test from 'node:test';
import assert from 'node:assert/strict';
import {search} from '../functions/_lib/innovator-lib.mjs';
const req=(q='',until='',scope='')=>new Request('https://unit.test/api/research?'+new URLSearchParams({q,...(until?{until}:{}),...(scope?{scope}:{})}));
const cross=(items=[])=>Response.json({message:{items}});
const europe=(result=[])=>Response.json({resultList:{result}});
const doc=(id='1000000',date='20000517')=>new Response('<?xml version="1.0"?><ep-patent-document country="EP" doc-number="'+id+'" kind="A1" date-publ="'+date+'">',{headers:{'Content-Type':'application/xml'}});
test('validates inputs and never forwards invalid query or date',async()=>{
 let count=0;
 for(const r of [req(''),req('abcd','2025-02-31'),req('<html>')])assert.equal((await search(r,'research',()=>count++)).status,400);
 assert.equal(count,0);
});
test('healthy empty papers is partial coverage if the other index times out; patent topic is not healthy zero',async()=>{
 const r=await search(req('solar panel'),'research',u=>new URL(u).hostname==='api.crossref.org'?cross():new Promise(()=>{}),15);
 assert.equal(r.status,200);
 const d=await r.json();assert.deepEqual(d.sourceStatus.map(s=>s.state),['ok_empty','timeout','not_requested_for_topic']);
 assert.deepEqual(d.coverage,{papers:'partial_sample',patents:'topic_search_unavailable'});
});
test('all unavailable is 503, malformed payload never presented as zero',async()=>{
 const r=await search(req('solar panel','','papers'),'research',()=>Response.json({}));
 assert.equal(r.status,503);assert.deepEqual((await r.json()).sourceStatus.map(x=>x.state),['unavailable','unavailable']);
});
test('cutoff reaches official providers and excludes missing and newer dates while retaining equality',async()=>{
 const urls=[];
 const r=await search(req('solar panel','2020-01-01','papers'),'research',u=>{
 urls.push(new URL(u));return new URL(u).hostname==='api.crossref.org'?cross([
  {DOI:'10.1234/a',title:['A'],published:{'date-parts':[[2020,1,1]]}},
  {DOI:'10.1234/b',title:['B'],published:{'date-parts':[[2020,1,2]]}},
  {DOI:'10.1234/c',title:['C'],published:{'date-parts':[[2019]]}},
 ]):europe([{pmid:'1000',title:'Other',firstPublicationDate:'2020-01-01'}]);
 });assert.equal(r.status,200);const d=await r.json();
 assert.deepEqual(d.papers.map(x=>x.id),['10.1234/a','1000']);
 assert.match(urls[0].searchParams.get('filter'),/until-pub-date:2020-01-01/);
 assert.match(urls[1].searchParams.get('query'),/FIRST_PDATE/);
 assert.equal(d.coverage.patents,'not_requested');
});
test('EPO public identifier verifies kind/date and exact lookup is distinct from patent topic search',async()=>{
 const r=await search(req('ep 1000000 a1'),'patent',u=>{assert.match(u,/EP1000000NWA1\/document.xml$/);return doc();});
 assert.equal(r.status,200);assert.equal((await r.json()).patents[0].dates.publication,'2000-05-17');
 const [wrong,late,topic,empty]=await Promise.all([
  search(req('EP1000000A1'),'patent',()=>doc('1000001')),
  search(req('EP1000000A1','2000-05-16'),'patent',()=>doc()),
  search(req('لوح شمسي'),'patent',()=>assert.fail('unsupported topic was forwarded')),
  search(req('EP1000000A1'),'patent',()=>new Response(null,{status:404}))
 ]);
 assert.equal(wrong.status,503);assert.deepEqual((await late.json()).patents,[]);
 assert.equal(topic.status,503);assert.equal((await topic.json()).coverage.patents,'topic_search_unavailable');
 assert.equal((await empty.json()).sourceStatus[0].state,'ok_empty');
});
test('EPO topic uses indexed AND terms, a bounded sample, an exact date and fixed source host',async()=>{
 const fixture=(num,date,title='Public title')=>({pub:{type:'uri',value:'http://data.epo.org/linked-data/data/publication/EP/'+num+'/A1/-'},title:{value:title},when:{value:date}});
 const r=await search(req('solar and cleaning','2025-12-31'),'patent',url=>{
  const u=new URL(url),q=u.searchParams.get('query');
  assert.equal(u.hostname,'data.epo.org');assert.equal(u.pathname,'/linked-data/query');
  assert.match(q,/\(solar AND cleaning\)/);assert.match(q,/"2025-12-31"\^\^xsd:date/);assert.match(q,/LIMIT 8$/);
  return Response.json({results:{bindings:[fixture('4092352','2025-12-31'),fixture('4092352','2025-12-31'),fixture('4320000','2026-01-01'),fixture('4320001','2025'),{...fixture('4092353','2025-01-01'),pub:{type:'uri',value:'http://outside.test/doc'}}]}});
 });
 assert.equal(r.status,200);const d=await r.json();assert.equal(d.coverage.patents,'bounded_ep_english_abstract_sample');
 assert.deepEqual(d.patents.map(x=>x.id),['EP4092352A1']);assert.match(d.patents[0].url,/^https:\/\/data.epo.org\//);
});
test('narrow topic rejects query syntax and other publication identifiers without an outbound call',async()=>{
 for(const q of ['WO2024213421A1','solar OR rain','solar "example"','on a','AND']){
  const r=await search(req(q),'patent',()=>assert.fail('unsupported input forwarded'));
  assert.ok([400,503].includes(r.status),q);
 }
});
