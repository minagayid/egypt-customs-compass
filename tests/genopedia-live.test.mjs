import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler, cleanQuery, filterQuery, plausibleTerm, readGenbank, createNcbiGate, inventory, depositedIdentity, curatedComments, variantsOf} from '../lib/service.mjs';
import gateWorker,{NcbiGate} from '../ops/ncbi-gate/worker.mjs';
import {copy,languages} from '../atlas-genopedia/locales.mjs';
const r=q=>new Request(`https://local.invalid/api/genopedia?${q}`);
const json=(data,headers)=>Response.json(data,{headers});
const h=[{primaryAccession:'P02144',entryType:'UniProtKB reviewed (Swiss-Prot)',organism:{taxonId:9606,scientificName:'Homo sapiens'},genes:[{geneName:{value:'MB'}}]}];
const record=`LOCUS       NM_005368                6 bp    mRNA\nVERSION     NM_005368.3\nFEATURES             Location/Qualifiers\n     CDS             1..6\n                     /protein_id="NP_005359.1"\n                     /translation="M"\nORIGIN\n        1 atgtaa\n//`;
const xref=(database,id,properties={})=>({database,id,properties:Object.entries(properties).map(([key,value])=>({key,value}))});
const ref=xref('RefSeq','NP_005359.1',{NucleotideSequenceId:'NM_005368.3'});
const maneref=xref('MANE-Select','ENST00000397326.7',{RefSeqNucleotideId:'NM_005368.3',RefSeqProteinId:'NP_005359.1'});
test('copy has all keys in the eight supported locales',()=>{
  assert.deepEqual(Object.keys(copy),Object.keys(languages));
  assert.equal(Object.keys(copy).length,8);
  for(const locale of Object.values(copy))assert.deepEqual(Object.keys(locale),Object.keys(copy.en));
});
test('query normalization and injection rejection',()=>{
  assert.equal(cleanQuery(' ＭＢ   name  '),'MB name');
  for(const q of ['', 'reviewed:true', 'mb" OR organism_id', '*', '<strong>text</strong>','a'.repeat(101)])assert.equal(cleanQuery(q),null);
});
test('invalid or duplicate query is rejected before upstream fetch',async()=>{
  const fn=createHandler({fetcher:()=>assert.fail('upstream touched')});
  for(const q of ['q=','q=MB&x=1','q=MB&q=MB','id=unreviewed','q=org%3A1'])assert.equal((await fn(r(q))).status,400);
});
test('human scope is gated before full record or downstream fetch',async()=>{
  const seen=[];
  const fn=createHandler({fetcher:(url)=>{seen.push(new URL(url));return json({results:[{...h[0],primaryAccession:'P12345',organism:{taxonId:10090}}]});}});
  const result=await fn(r('id=P12345'));assert.equal(result.status,404);
  assert.equal((await result.json()).status,'outOfScope');assert.equal(seen.length,1);assert.match(seen[0].searchParams.get('query'),/reviewed:true AND organism_id:9606/);
});
test('lookup includes secondary accessions and discards incorrectly scoped rows',async()=>{
  const fn=createHandler({fetcher:(url)=>{assert.match(new URL(url).searchParams.get('query'),/sec_acc:Q52H51/);return json({results:[...h,{...h[0],entryType:'UniProtKB unreviewed (TrEMBL)',primaryAccession:'P12345'}]});}});
  assert.deepEqual((await (await fn(r('q=q52h51'))).json()).candidates.map(x=>x.id),['P02144']);
});
test('a leading or trailing "human" is read as the scope the page states, not as part of the name',async()=>{
  const queries=[];
  const fn=createHandler({fetcher:url=>{queries.push(new URL(url).searchParams.get('query'));return json({results:h});}});
  for(const q of ['q=human%20hemoglobin','q=hemoglobin%20human']){
    const body=await (await fn(r(q))).json();
    assert.equal(body.status,'ok',q);
    assert.equal(body.candidates.length,1,q);
  }
  assert.match(queries[0],/protein_name:"human hemoglobin"/);
  assert.match(queries[0],/protein_name:"hemoglobin"/);
  assert.match(queries[1],/protein_name:"hemoglobin human"/);
  assert.match(queries[1],/protein_name:"hemoglobin"/);
});
test('curated text has three states, so an unreadable record never looks empty',()=>{
  assert.equal(curatedComments({comments:[{commentType:'FUNCTION',texts:[{value:'Does a thing.'}]}]}).status,'ok');
  assert.equal(curatedComments({comments:[{commentType:'SIMILARITY',texts:[{value:'Belongs to a family.'}]}]}).status,'none');
  assert.equal(curatedComments({}).status,'unavailable');
  assert.equal(curatedComments({comments:null}).status,'unavailable');
});

test('a refusal is not stored, so a fix is not answered by the stored no',async()=>{
  /* The row: a refusal stored for fifteen minutes lived through the deploy that
     fixed it. Two things are checked: a refusal is never put in the cache, and an
     answer that has something in it still is. */
  const refused=[];const answered=[];
  const cold={async match(){return undefined;},async put(key){refused.push(key);}};
  const warm={async match(){return undefined;},async put(key){answered.push(key);}};
  const none=createHandler({cache:cold,fetcher:()=>json({results:[]},{'X-Total-Results':'0'})});
  const no=await none(r('q=nosuchproteinzz'));
  assert.equal((await no.clone().json()).status,'outOfScope');
  assert.equal(no.headers.get('Cache-Control'),'no-store','a refusal must not be stored');
  assert.equal(refused.length,0,'a refusal reached cache.put');
  const yes=createHandler({cache:warm,fetcher:()=>json({results:h},{'X-Total-Results':'1'})});
  const ok=await yes(r('q=myoglobin'));
  assert.equal((await ok.clone().json()).status,'ok');
  assert.match(ok.headers.get('Cache-Control'),/max-age=900/,'an answer is still stored');
  assert.equal(answered.length,1);
});
test('a profile cached before the curated field existed is not served as current',async()=>{
  const stale=Response.json({status:'ok',id:'P02144',name:'Myoglobin',genes:['MB'],organism:'Homo sapiens',length:154,mass:1,sequence:'M',experimental:{status:'none'},predicted:{status:'none'},rna:{status:'none'},structures:{}});
  const cache={async match(){return stale.clone();},async put(){}};
  let entries=0;
  const fn=createHandler({cache,fetcher:url=>{
    const u=new URL(url);
    if(u.hostname==='rest.uniprot.org'){
      if(u.pathname.endsWith('/search'))return json({results:h});
      entries++;
      return json({...h[0],sequence:{value:'M',length:1,molWeight:149},comments:[{commentType:'FUNCTION',texts:[{value:'Binds oxygen.'}]}],uniProtKBCrossReferences:[ref]});
    }
    if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
    if(u.hostname==='eutils.ncbi.nlm.nih.gov')return new Response(record);
    assert.fail('unexpected upstream '+u.hostname);
  }});
  const body=await (await fn(r('id=P02144'))).json();
  assert.ok(body.curated,'a cache entry without the field must not be served');
  assert.equal(body.curated.status,'ok');
  assert.equal(body.curated.function,'Binds oxygen.');
  assert.equal(entries,1);
});

function curatedFixture(entryBodies){
  let entry=0;
  return createHandler({fetcher:url=>{
    const u=new URL(url);
    if(u.hostname==='rest.uniprot.org'){
      if(u.pathname.endsWith('/search'))return json({results:h});
      const body=entryBodies[Math.min(entry,entryBodies.length-1)];entry++;
      return json({...h[0],sequence:{value:'M',length:1,molWeight:149},uniProtKBCrossReferences:[ref],...body});
    }
    if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
    if(u.hostname==='eutils.ncbi.nlm.nih.gov')return new Response(record);
    assert.fail('unexpected upstream '+u.hostname);
  }});
}
test('a fetch that comes back without curated text is retried once, not quietly dropped',async()=>{
  const fn=curatedFixture([{}, {comments:[{commentType:'FUNCTION',texts:[{value:'Binds oxygen.'}]}]}]);
  const body=await (await fn(r('id=P02144'))).json();
  assert.equal(body.curated.status,'ok');
  assert.equal(body.curated.function,'Binds oxygen.');
});
test('when the retry also comes back without curated text, the record says so',async()=>{
  const fn=curatedFixture([{}, {}]);
  const res=await fn(r('id=P02144'));
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.curated.status,'unavailable');
  assert.equal(body.curated.function,null);
});

function transcriptStore(){
  const store=new Map();
  const cache={async match(k){
    // the profile entry is not kept here, so every load recomputes it
    if(String(k.url).includes('/api/genopedia'))return undefined;
    return store.get(k.url)?.clone();
  },async put(k,v){store.set(k.url,v.clone());}};
  const state={ncbi:0,limited:false,store};
  const fetcher=url=>{
    const u=new URL(url);
    if(u.hostname==='rest.uniprot.org'){
      if(u.pathname.endsWith('/search'))return json({results:h});
      return json({...h[0],sequence:{value:'M',length:1,molWeight:149},comments:[{commentType:'FUNCTION',texts:[{value:'Binds oxygen.'}]}],uniProtKBCrossReferences:[maneref,ref]});
    }
    if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
    if(u.hostname==='eutils.ncbi.nlm.nih.gov'){
      if(state.limited)return new Response(null,{status:429,headers:{'Retry-After':'5'}});
      state.ncbi++;
      return new Response(record);
    }
    if(u.hostname==='rest.ensembl.org')return json({assembly_name:'GRCh38',seq_region_name:'22',strand:-1,Exon:[{start:1,end:3},{start:4,end:6}],version:7});
    assert.fail('unexpected upstream '+u.hostname);
  };
  return {cache,fetcher,state};
}
test('the annotated transcript is fetched once and then served from the kept copy',async()=>{
  const {cache,fetcher,state}=transcriptStore();
  const fn=createHandler({cache,fetcher});
  const first=await (await fn(r('id=P02144'))).json();
  assert.equal(first.rna.status,'ok');
  assert.equal(state.ncbi,1);
  assert.match(first.rna.retrievedAt,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(first.rna.stored,undefined);
  const second=await (await fn(r('id=P02144'))).json();
  assert.equal(second.rna.status,'ok');
  assert.equal(state.ncbi,1,'the second load must not call NCBI again');
  assert.equal(second.rna.stored,true);
  assert.equal(second.rna.retrievedAt,first.rna.retrievedAt);
  assert.equal(second.rna.start,first.rna.start);
});
test('a kept transcript is served when NCBI is rate-limiting, so no map is lost',async()=>{
  const {cache,fetcher,state}=transcriptStore();
  const fn=createHandler({cache,fetcher});
  const first=await (await fn(r('id=P02144'))).json();
  assert.equal(first.rna.status,'ok');
  state.limited=true;
  const during=await (await fn(r('id=P02144'))).json();
  assert.equal(during.rna.status,'ok','the kept copy must survive a throttle');
  assert.equal(during.rna.stored,true);
  assert.equal(during.rna.retrievedAt,first.rna.retrievedAt);
});

test('natural variants keep UniProt’s own significance wording and its identifiers',()=>{
  const entry={primaryAccession:'P04637',features:[
    {type:'Natural variant',location:{start:{value:175}},alternativeSequence:{originalSequence:'R',alternativeSequences:['H']},
      description:'in Li-Fraumeni syndrome; found in a patient with breast cancer',featureId:'VAR_1',
      featureCrossReferences:[{database:'dbSNP',id:'rs28934578'},{database:'ClinVar',id:'12345'}]},
    {type:'Mutagenesis',location:{start:{value:181}},alternativeSequence:{originalSequence:'R',alternativeSequences:['A']},description:'loss of DNA binding'},
    {type:'Natural variant',location:{start:{value:273}},alternativeSequence:{originalSequence:'R',alternativeSequences:['H']},description:'in a sporadic cancer; somatic mutation'}
  ]};
  const v=variantsOf(entry);
  assert.equal(v.status,'ok');
  assert.equal(v.total,2,'only natural variants count');
  assert.equal(v.shown.length,2);
  assert.equal(v.shown[0].pos,175);
  assert.equal(v.shown[0].from,'R');
  assert.equal(v.shown[0].to,'H');
  assert.match(v.shown[0].significance,/Li-Fraumeni/);
  assert.deepEqual(v.shown[0].ids.map(x=>x.db),['dbSNP','ClinVar']);
  assert.equal(v.source.licence,'CC BY 4.0');
});
test('a record with no natural variants is a state, not an empty list',()=>{
  assert.equal(variantsOf({features:[{type:'Mutagenesis',location:{start:{value:1}}}]}).status,'none');
  assert.equal(variantsOf({}).status,'unavailable');
});
test('the variant list is a stated first page, never a silent cut',()=>{
  const features=Array.from({length:120},(_,i)=>({type:'Natural variant',location:{start:{value:i+1}},
    alternativeSequence:{originalSequence:'A',alternativeSequences:['V']},description:'in a cancer'}));
  const v=variantsOf({features});
  assert.equal(v.total,120);
  assert.equal(v.shown.length,v.limit);
  assert.equal(v.limit,40);
});

test('a cached profile missing any field the page draws is not served as current',async()=>{
  const full={status:'ok',id:'P02144',name:'Myoglobin',genes:['MB'],organism:'Homo sapiens',length:154,mass:1,sequence:'M',
    curated:{status:'ok',function:'x',locations:[],keywords:[]},variants:{status:'none',total:0,shown:[]},
    rna:{status:'ok',id:'NM_005368.3',retrievedAt:'2026-12-22'},experimental:{status:'none'},predicted:{status:'none'},structures:{}};
  const cases=[
    ['no variants key',(()=>{const b={...full};delete b.variants;return b;})()],
    ['no rna key',(()=>{const b={...full};delete b.rna;return b;})()],
    ['transcript without its date',{...full,rna:{status:'ok',id:'NM_005368.3'}}],
    ['no curated key',(()=>{const b={...full};delete b.curated;return b;})()]
  ];
  for(const [label,stale] of cases){
    const cache={async match(){return Response.json(stale);},async put(){}};
    let fetched=0;
    const fn=createHandler({cache,fetcher:url=>{
      const u=new URL(url);
      if(u.hostname==='rest.uniprot.org'){
        if(u.pathname.endsWith('/search'))return json({results:h});
        fetched++;
        return json({...h[0],sequence:{value:'M',length:1,molWeight:149},comments:[{commentType:'FUNCTION',texts:[{value:'Binds oxygen.'}]}],features:[],uniProtKBCrossReferences:[ref]});
      }
      if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
      if(u.hostname==='eutils.ncbi.nlm.nih.gov')return new Response(record);
      assert.fail('unexpected upstream '+u.hostname);
    }});
    const body=await (await fn(r('id=P02144'))).json();
    assert.equal(fetched,1,label+': the stale entry must be recomputed');
    assert.ok(body.variants,label);
    assert.ok(body.curated,label);
  }
});

test('coverage reads the live total and marks daily cache',async()=>{
  const fn=createHandler({fetcher:()=>json({}, {'X-Total-Results':'20429'})});
  const res=await fn(r('coverage=1'));assert.deepEqual(await res.json(),{status:'ok',human:20429,examples:1});assert.match(res.headers.get('Cache-Control'),/86400/);
});
test('concurrent case variants share one pending fetch; cache stores a normalized key',async()=>{
  const cache=new Map();let calls=0;
  const fn=createHandler({fetcher:async()=>{calls++;await new Promise(r=>setTimeout(r,15));return json({results:h});},cache:{async match(k){return cache.get(k.url)?.clone();},async put(k,v){cache.set(k.url,v);}}});
  const [one,two]=await Promise.all([fn(r('q=MB')),fn(r('q=mb'))]);assert.equal(one.status,200);assert.equal(two.status,200);
  const three=await fn(r('q=%20Mb%20'));assert.equal(three.status,200);assert.equal(calls,1);
});
test('GenBank parsing keeps the annotated CDS and its exon boundaries, and refuses a mismatch',()=>{
  assert.deepEqual(readGenbank(record),{id:'NM_005368.3',length:6,start:1,end:6,protein:'NP_005359.1',translation:'M',cds:'ATGTAA',exons:[]});
  const withExons=record.replace('     CDS             1..6','     exon            1..3\n     exon            4..6\n     CDS             1..6');
  assert.deepEqual(readGenbank(withExons).exons,[[1,3],[4,6]]);
  assert.equal(readGenbank(record.replace('atgtaa','atgttt')),null);
  const overlapping=record.replace('     CDS             1..6','     exon            1..4\n     exon            3..6\n     CDS             1..6');
  assert.deepEqual(readGenbank(overlapping).exons,[],'overlapping exons are dropped, not drawn twice');
  for(const bad of [record.replace('1..6','join(1..3,4..6)'),record.replace('1..6','1..9'),record.replace('NP_','XP_')])assert.equal(readGenbank(bad),null);
});
function profileFixture(refs,overrides={}){
  return createHandler({fetcher:(url)=>{
    const u=new URL(url);
    if(u.hostname==='rest.uniprot.org')return u.pathname.endsWith('/search')?json({results:h}):json({...h[0],sequence:{value:'M',length:1,molWeight:149},uniProtKBCrossReferences:refs});
    if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
    if(u.hostname==='eutils.ncbi.nlm.nih.gov')return overrides.efetch?.()??new Response(record);
    assert.fail('unexpected upstream '+u.hostname);
  }});
}
test('RefSeq disagreement stays unverified without exposing coordinates',async()=>{
  const fn=profileFixture([ref,xref('MANE-Select','ENST00000397326.7',{RefSeqNucleotideId:'NM_005368.3',RefSeqProteinId:'NP_005351.1'})],{efetch:()=>assert.fail('disagreeing identifiers should stop NCBI fetch')});
  const result=await (await fn(r('id=P02144'))).json();
  assert.equal(result.rna.status,'unverified');assert.equal('start' in result.rna,false);assert.equal(result.experimental.status,'noCrossRef');assert.equal(result.predicted.status,'missing');
});
test('dated RefSeq agreement shows the transcript/CDS bounds and link, not RNA text',async()=>{
  const fn=profileFixture([ref,maneref]);const result=await (await fn(r('id=P02144'))).json();
  assert.equal(result.rna.status,'ok');assert.equal(result.rna.ensembl,'ENST00000397326.7');assert.equal(result.rna.start,1);assert.equal('translation' in result.rna,false);
});
test('durable gate blocks rapid EFetch starts and carries a cooldown',async()=>{
  const map=new Map();const obj=new NcbiGate({storage:{transaction:f=>f({get:k=>map.get(k),put:(k,v)=>map.set(k,v)})}});
  const gate=createNcbiGate({getByName:()=>({fetch:(url,init)=>obj.fetch(new Request(url,init))})});
  await gate('admit');await assert.rejects(gate('admit'),{message:'limited'});
  await gate('cooldown',120);assert.ok(map.get('next')-Date.now()>110000);
  await assert.rejects(createNcbiGate(null)('admit'),{message:'unavailable'});
});
test('search exposes only a bounded UniProt cursor and continues the same scoped query',async()=>{
  const requests=[];
  const fn=createHandler({fetcher:(url)=>{
    const u=new URL(url);requests.push(u);
    if(u.searchParams.has('cursor'))return json({results:[{...h[0],primaryAccession:'P12345'}]},{'X-Total-Results':'2'});
    const next=new URL(url);next.searchParams.set('cursor','cursor-example_123');
    return json({results:h},{'X-Total-Results':'2',Link:`<${next}>; rel="next"`});
  }});
  const first=await (await fn(r('q=insulin'))).json();
  assert.equal(first.nextCursor,'cursor-example_123');assert.equal(first.total,2);
  const second=await (await fn(r('q=insulin&cursor=cursor-example_123'))).json();
  assert.equal(second.nextCursor,null);assert.equal(second.candidates[0].id,'P12345');
  assert.equal(requests[0].searchParams.get('query'),requests[1].searchParams.get('query'));
  assert.match(requests[1].searchParams.get('query'),/reviewed:true AND organism_id:9606/);
});
test('cursor does not become an upstream URL or accept a Link for a different query',async()=>{
  let n=0;
  const fn=createHandler({fetcher:(url)=>{n++;const link=new URL(url);link.searchParams.set('query','wrong');link.searchParams.set('cursor','shadow');return json({results:h},{Link:`<${link}>; rel="next"`});}});
  for(const q of ['q=X&cursor=https%3A%2F%2Fexample.invalid%2F','id=P02144&cursor=ABC','q=X&cursor=ABC&cursor=DEF','q=X&cursor='])assert.equal((await fn(r(q))).status,400);
  assert.equal(n,0);
  assert.equal((await (await fn(r('q=MB'))).json()).nextCursor,null);
});

test('transcript reports an unbound gate, fails closed, and distinguishes a gate exception',async()=>{
  const fn=profileFixture([ref],{efetch:()=>assert.fail('Should not call EFetch without gate')});
  const a=await (await fn(r('id=P02144'),{ncbiGate:createNcbiGate(null)})).json();
  assert.equal(a.rna.stage,'gateUnbound');assert.equal(a.rna.status,'unavailable');assert.ok(!('start' in a.rna));
  const b=await (await fn(r('id=P02144'),{ncbiGate:createNcbiGate({getByName(){throw new Error('unreachable');}})})).json();
  assert.equal(b.rna.stage,'gate');assert.equal(b.rna.status,'unavailable');
});

test('Pages uses the private service binding, fails closed on errors, and does not retry via the old namespace',async()=>{
  const old={getByName(){assert.fail('not a second route');}};
  const service={fetch:async(url,init)=>{assert.equal(url,'https://gate.internal/admit');assert.equal(init.method,'POST');assert.equal(init.body,undefined);return new Response(null,{status:204});}};
  const d=await (await profileFixture([ref,maneref])(r('id=P02144'),{ncbiGate:createNcbiGate(old,service)})).json();
  assert.equal(d.rna.status,'ok');assert.equal(d.rna.ensembl,'ENST00000397326.7');
  const broken=createNcbiGate(old,{fetch:()=>new Response(null,{status:200})});
  await assert.rejects(broken('admit'),{message:'unavailable',stage:'gate'});
});
test('private Worker forwards only gate operations to the fixed rate object and relays cooldown',async()=>{
  let forwards=0;
  const env={GENOPEDIA_NCBI_GATE:{idFromName(name){assert.equal(name,'efetch-v1');return 'test';},get(id){assert.equal(id,'test');return {fetch:(url,init)=>{
    forwards++;assert.match(url,/^https:\/\/gate\.internal\/(admit|cooldown)$/);assert.equal(init.body,undefined);
    if(url.endsWith('cooldown'))assert.deepEqual(init.headers,{'Retry-After':'123'});
    return new Response(null,{status:204});
  }};}}};
  for(const url of ['https://example.invalid/admit','https://gate.internal/other','https://gate.internal/admit?x=1']){
    assert.equal((await gateWorker.fetch(new Request(url,{method:'POST'}),env)).status,404);
  }
  assert.equal((await gateWorker.fetch(new Request('https://gate.internal/admit'),env)).status,404);
  assert.equal((await gateWorker.fetch(new Request('https://gate.internal/cooldown',{method:'POST'}),env)).status,400);
  const service={fetch:(url,init)=>gateWorker.fetch(new Request(url,init),env)};
  await createNcbiGate(null,service)('admit');await createNcbiGate(null,service)('cooldown',123);assert.equal(forwards,2);
});

test('reviewed absence can offer an explicit unreviewed widening without assembling a profile',async()=>{
  const unreviewed={...h[0],entryType:'UniProtKB unreviewed (TrEMBL)',primaryAccession:'Q9NP10'};
  const seen=[];
  const fn=createHandler({fetcher:url=>{
    const u=new URL(url),q=u.searchParams.get('query');seen.push(u);
    if(!u.pathname.endsWith('/search'))assert.fail('unreviewed profile fetched');
    if(q.includes('reviewed:false'))return json({results:[]},{'X-Total-Results':'1'});
    if(q.includes('reviewed:true'))return json({results:[]},{'X-Total-Results':'0'});
    return json({results:[unreviewed,{...unreviewed,organism:{taxonId:10090}}]},{'X-Total-Results':'1'});
  }});
  const def=await (await fn(r('q=Q9NP10'))).json();assert.equal(def.status,'outOfScope');assert.equal(def.unreviewedStatus,'hasMatches');
  const all=await (await fn(r('q=Q9NP10&scope=all'))).json();assert.deepEqual(all.candidates.map(c=>[c.id,c.reviewed]),[['Q9NP10',false]]);
  const noProfile=await fn(r('id=Q9NP10'));assert.equal(noProfile.status,404);
  assert.equal(seen.length,4);assert.ok(seen.every(u=>u.searchParams.get('query').includes('organism_id:9606')));
});
test('unreviewed source errors are not treated as no matches',async()=>{
  const fn=createHandler({fetcher:url=>new URL(url).searchParams.get('query').includes('reviewed:false')?new Response(null,{status:502}):json({results:[]},{'X-Total-Results':'0'})});
  const response=await fn(r('q=wide'));
  assert.equal((await response.json()).unreviewedStatus,'unavailable');assert.equal(response.headers.get('Cache-Control'),'no-store');
});

test('raw Arabic has its own no-upstream outcome in both review scopes, even with a cursor',async()=>{
  const fn=createHandler({fetcher:()=>assert.fail('Unmapped Arabic must never reach UniProt')});
  for(const scope of ['reviewed','all'])for(const q of ['غير معروف','خريطة جين TP53','TP٥٣','العربية؟']){
    const p=new URLSearchParams({q,scope,cursor:'valid-cursor-example'});
    const response=await fn(r(p));
    assert.equal(response.status,422);
    assert.deepEqual(await response.json(),{status:'unmappedArabic',hint:'englishNameGeneOrAccession'});
  }
});

test('experimental identity distinguishes a mapped span, mutation metadata and reference drift',()=>{
  const seq='ABCDEF';
  const categories={
    entity_poly:{entity_id:['1'],pdbx_seq_one_letter_code_can:['BCDE'],pdbx_strand_id:['A,B']},
    entity:{id:['1'],pdbx_description:['Reference teaching construct'],pdbx_mutation:['?']},
    struct:{title:['Reference teaching entry']},
    struct_ref_seq:{pdbx_strand_id:['A','B'],pdbx_db_accession:['P02144','P02144'],seq_align_beg:['1','1'],seq_align_end:['4','4'],db_align_beg:['2','1'],db_align_end:['5','4']},
    pdbx_audit_revision_history:{major_revision:['1','1'],minor_revision:['0','6'],revision_date:['2020-01-01','2026-01-01']},
  };
  const block={categories:Object.fromEntries(Object.entries(categories).map(([k,fields])=>[k,{getField:c=>fields[c]&&{toStringArray:()=>fields[c]}}]))};
  const read=()=>depositedIdentity(block,'P02144',seq,new Set(['A','B']));
  let result=read();assert.equal(result.revision,'1.6');assert.equal(result.chainInfo[0].match,'mappedMatch');assert.equal(result.chainInfo[1].match,'matchUnverified');assert.equal(result.chainInfo[0].mutation,false);
  categories.entity_poly.pdbx_seq_one_letter_code_can=['BGDE'];categories.entity.pdbx_mutation=['reported'];categories.struct.title=['Deposited reference mutant'];
  result=read();assert.equal(result.entryMutant,true);assert.equal(result.chainInfo[0].mutation,true);assert.equal(result.chainInfo[0].match,'sequenceDiffers');
});

test('NCBI 429 is a panel limit, not an absent record, and is not cached',async()=>{
  const fn=profileFixture([ref],{efetch:()=>new Response(null,{status:429,headers:{'Retry-After':'45'}})});
  const res=await fn(r('id=P02144'));assert.equal(res.headers.get('Cache-Control'),'no-store');const result=await res.json();assert.equal(result.rna.status,'limited');assert.equal(result.rna.retryAfter,45);
});
test('UniProt 429 carries Retry-After and opens a circuit without retrying',async()=>{
  let n=0;const fn=createHandler({fetcher:()=>{n++;return new Response(null,{status:429,headers:{'Retry-After':'42'}});}});
  let res=await fn(r('q=MB'));assert.equal(res.status,429);assert.equal(res.headers.get('Retry-After'),'42');assert.equal(res.headers.get('Cache-Control'),'no-store');
  res=await fn(r('q=FTL'));assert.equal(res.status,429);assert.equal(n,1);
});

test('structure inventory counts every source the record links, without inventing one',()=>{
  const refs=[
    {database:'PDB',id:'1A00',properties:[{key:'Method',value:'X-ray'},{key:'Resolution',value:'2.00 A'},{key:'Chains',value:'B/D=2-147'}]},
    {database:'PDB',id:'2DN1',properties:[{key:'Method',value:'X-ray'},{key:'Resolution',value:'-'},{key:'Chains',value:'A/B=1-141'}]},
    {database:'PDB',id:'BADID',properties:[]},
    {database:'EMDB',id:'EMD-1234',properties:[]},
    {database:'AlphaFoldDB',id:'AF-P68871-F1',properties:[]},
    {database:'GeneID',id:'3043',properties:[]}
  ];
  const inv=inventory(refs);
  assert.equal(inv.pdb.total,2);
  assert.deepEqual(inv.pdb.entries.map(e=>e.id),['1A00','2DN1']);
  assert.deepEqual(inv.pdb.methods,{'X-ray':2});
  assert.equal(inv.pdb.entries[1].resolution,null);
  assert.deepEqual(inv.others,[{source:'EMDB',count:1},{source:'AlphaFold DB',count:1}]);
  assert.equal(inventory([]).pdb.total,0);
  assert.deepEqual(inventory([]).others,[]);
});

test('two different property phrases produce two different cache keys',()=>{
  const kept=phrase=>[['property',phrase]];
  const a=filterQuery('property',kept('kinase'),'kinase').toString();
  const b=filterQuery('property',kept('regeneration'),'regeneration').toString();
  assert.notEqual(a,b);
  assert.match(a,/property=kinase/);
  assert.match(b,/property=regeneration/);
  // Ranges and location survive into the key too.
  const ranged=filterQuery('property',[['property','kinase'],['lengthMin','100'],['location','Nucleus']],'kinase').toString();
  assert.match(ranged,/lengthMin=100/);
  assert.match(ranged,/location=Nucleus/);
  // A name search keeps its own shape.
  assert.equal(filterQuery('q',[],'Myoglobin').toString(),'q=myoglobin');
});

test('a phrase that is not in the term name is refused, not answered',()=>{
  assert.equal(plausibleTerm('regeneration','regeneration'),true);
  assert.equal(plausibleTerm('kinase activity','kinase'),true);
  assert.equal(plausibleTerm('execution phase of apoptosis','apoptosis'),true);
  assert.equal(plausibleTerm('receptor internalization','receptor'),true);
  assert.equal(plausibleTerm('photosynthesis, dark reactions','photosynthesis in the dark'),true);
  assert.equal(plausibleTerm('translational readthrough','zzzz nonsense'),false);
  assert.equal(plausibleTerm('nonsense-mediated decay complex','zzzz nonsense'),false);
  assert.equal(plausibleTerm('translational readthrough','cheese'),false);
  assert.equal(plausibleTerm('translational readthrough','asdfgh'),false);
  assert.equal(plausibleTerm('','kinase'),false);
});
