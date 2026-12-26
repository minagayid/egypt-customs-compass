import test from 'node:test';
import assert from 'node:assert/strict';
import {handleEstimate} from '../lib/customs/handler.mjs';
function deps({score=.95, heading='7308', readLink, describeImage}={}){
 const seen={primary:[],fallback:[],chapters:[]};
 const d={classifier:{byText:async x=>{seen.primary.push(x);return {status:'no_match'}},byCode:async()=>({status:'code_not_found'})},trained:{rank:x=>{seen.fallback.push(x);return [{heading,confidence:score}]},rows:10137,headings:1000,metrics:{top1:.855,top5:.969}},
 getChapterFor:()=>async ch=>{seen.chapters.push(ch);return {lines:[{code:'7308000000',ar:'test',en:'synthetic line'}]}},readLink,describeImage};
 return {seen,d}
}
test('fallback reads the actual page title, never URL or specifications',async()=>{
 const {seen,d}=deps({readLink:async()=>({ok:true,page:{title:'Steel structure',text:'Unrelated specifications',via:'plain',url:'https://example.invalid/false-product'},tried:[]})});
 const a=await handleEstimate({input:'https://example.invalid/false-product',kind:'link'},d);
 assert.deepEqual(seen.primary,['Steel structure']);assert.deepEqual(seen.fallback,seen.primary);
 assert.equal(a.read.words_used,'Steel structure');assert.equal(a.needs_choice,true);
});
test('unread link uses reader-supplied title and records its provenance',async()=>{
 const {seen,d}=deps({readLink:async()=>({ok:false,error:{code:'unavailable'},tried:[]})});
 const a=await handleEstimate({input:'https://example.invalid/false-product',kind:'link',title:'Steel structure'},d);
 assert.deepEqual(seen.fallback,seen.primary);assert.equal(a.read.words_used,'Steel structure');
});
test('supplied code is not passed as a product description',async()=>{
 const {seen,d}=deps();
 const a=await handleEstimate({input:'7308.00.00 Steel structure',kind:'text'},d);
 assert.deepEqual(seen.fallback,seen.primary);assert.equal(a.needs_choice,true);
});
test('English-only fallback abstains from Arabic and mixed Arabic text',async()=>{
 for(const input of ['قطعة فولاذية','قطعة Steel structure']){
  const {seen,d}=deps();const a=await handleEstimate({input},d);
  assert.equal(a.ok,false);assert.deepEqual(seen.fallback,[]);assert.deepEqual(seen.chapters,[]);
 }
});
test('uncalibrated score is never described as validated accuracy',async()=>{
 const {d}=deps();const a=await handleEstimate({input:'Steel structure'},d);
 assert.equal(a.needs_choice,true);assert.equal(a.suggested,true);
 assert.doesNotMatch(a.message,/88 times|confidence 0\.95/);
 assert.equal(a.classification.confidence_kind,'uncalibrated_model_score');
 assert.equal(a.classification.model.evaluation_scope,'internal_catalog_split_not_independent');
});
test('malformed scores and heading IDs cannot trigger chapter reads',async()=>{
 for(const opts of [{score:Infinity},{score:1.2},{score:'0.99'},{heading:'https://example.invalid'},{heading:7308}]){
  const {seen,d}=deps(opts);const a=await handleEstimate({input:'Steel structure'},d);
  assert.equal(a.ok,false);assert.deepEqual(seen.chapters,[]);
 }
});
test('unread URL without supplied title makes no fallback call',async()=>{
 const {seen,d}=deps({readLink:async()=>({ok:false,error:{code:'unavailable'},tried:[]})});
 const a=await handleEstimate({input:'https://example.invalid/false-product',kind:'link'},d);
 assert.equal(a.ok,false);assert.deepEqual(seen.fallback,[]);assert.deepEqual(seen.chapters,[]);
});

test('explicit text mode still cannot use a raw URL as product words',async()=>{
 const {seen,d}=deps();const a=await handleEstimate({input:'https://example.invalid/steel',kind:'text'},d);
 assert.equal(a.ok,false);assert.deepEqual(seen.fallback,[]);
});

test('the page explicitly labels uncalibrated suggestions in its localized prompt',async()=>{
 const {readFile}=await import('node:fs/promises');
 const page=await readFile(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
 assert.match(page,/answer\.suggested && answer\.classification && answer\.classification\.confidence_kind === 'uncalibrated_model_score'/);
 assert.match(page,/Unverified model guess, not a tariff classification/);
 assert.match(page,/تخمين غير متحقق منه من النموذج/);
});
