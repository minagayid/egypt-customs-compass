import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const el=()=>({value:'',disabled:false,textContent:'',children:[],events:{},addEventListener(key,fn){this.events[key]=fn;},replaceChildren(){this.children=[];},append(node){this.children.push(node);}});
async function runFixture({path,ids,data,payloadPath,check}) {
 const beforeDoc=globalThis.document,beforeFetch=globalThis.fetch;
 const elements=Object.fromEntries(ids.map(id=>[id,el()]));
 let requests=[],pending=null;
 globalThis.document={documentElement:{lang:'en'},getElementById:id=>elements[id],createElement:el};
 globalThis.fetch=async url=>{requests.push(url);if(pending)return await pending;return {ok:true,json:async()=>data};};
 try{
  await import(new URL(path,import.meta.url).href+'?fixture=1');assert.equal(requests.length,0,'no reference fetch on initial render');
  await check(elements,requests,()=>{let release;pending=new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>data});});return release;});
  assert.ok(requests.every(x=>x===payloadPath));
 }finally{globalThis.document=beforeDoc;globalThis.fetch=beforeFetch;}
}
test('UK real payload, lazy load and exact duplicate display',async()=>{
 const data=json('../data/customs/uk-classification-reference.json');
 await runFixture({path:'../atlas-pages/customs-uk-reference.mjs',ids:['cc-uk-q','cc-uk-search','cc-uk-status','cc-uk-results'],data,payloadPath:'/data/customs/uk-classification-reference.json',check:async(e,requests,delay)=>{
  e['cc-uk-q'].value='2207100011';let release=delay();let old=e['cc-uk-search'].events.click();e['cc-uk-q'].value='01';e['cc-uk-q'].events.input();release();await old;assert.equal(e['cc-uk-results'].children.length,0);
  await e['cc-uk-search'].events.click();assert.equal(e['cc-uk-results'].children.length,50);assert.match(e['cc-uk-status'].textContent,/158 records/);
  e['cc-uk-q'].value='2207100011';await e['cc-uk-search'].events.click();assert.equal(e['cc-uk-results'].children.length,4);assert.equal(new Set(e['cc-uk-results'].children.map(x=>x.textContent)).size,4);
  e['cc-uk-q'].value='abc';await e['cc-uk-search'].events.click();assert.equal(e['cc-uk-results'].children.length,0);assert.match(e['cc-uk-status'].textContent,/Enter/);assert.equal(requests.length,1);
 }});
});
test('Geno vocabulary uses no network and exact IDs',async()=>{
 await runFixture({path:'../atlas-genopedia/vocabulary.mjs',ids:['gp-vocab-q','gp-vocab-find','gp-vocab-results','gp-vocab-status'],data:null,payloadPath:null,check:async(e,requests)=>{
 e['gp-vocab-q'].value='PO:0025034';e['gp-vocab-find'].events.click();assert.equal(e['gp-vocab-results'].children[0].textContent,'PO:0025034 — leaf');
 e['gp-vocab-q'].value='ECO:9999999';e['gp-vocab-find'].events.click();assert.equal(e['gp-vocab-results'].children.length,0);assert.equal(requests.length,0);
 }});
});
test('FDA exact product ID source output; invalid symptom input never triggers fetch',async()=>{
 const data=json('../data/homzdoctor/us-orangebook-identity-reference.json');
 await runFixture({path:'../atlas-homz/homzdoctor/medicine-reference/lookup.mjs',ids:['mr-id','mr-search','mr-result'],data,payloadPath:'/data/homzdoctor/us-orangebook-identity-reference.json',check:async(e,requests,delay)=>{
 e['mr-id'].value='headache';await e['mr-search'].events.click();assert.equal(requests.length,0);assert.match(e['mr-result'].textContent,/exact product ID/);
 const [key,name]=data.records[1234];e['mr-id'].value=key;const release=delay(),old=e['mr-search'].events.click();e['mr-id'].value='headache';e['mr-id'].events.input();release();await old;assert.equal(e['mr-result'].textContent,'');
 e['mr-id'].value=key;await e['mr-search'].events.click();assert.equal(e['mr-result'].textContent,key+' — '+name);assert.equal(requests.length,1);
 }});
});
