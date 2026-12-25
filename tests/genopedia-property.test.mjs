import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {createHandler} from '../lib/service.mjs';
const r=q=>new Request(`https://local.invalid/api/genopedia?${q}`);
const json=(data,headers)=>Response.json(data,{headers});
const h=[{primaryAccession:'P02144',entryType:'UniProtKB reviewed (Swiss-Prot)',organism:{taxonId:9606,scientificName:'Homo sapiens'},genes:[{geneName:{value:'MB'}}]}];
const xref=(database,id,properties={})=>({database,id,properties:Object.entries(properties).map(([key,value])=>({key,value}))});
/* Property search: the phrase is mapped to a Gene Ontology term, and the entries
   come from UniProt's own annotations. Every count below is a count of annotated
   entries, never a claim about the biology or a ranking by usefulness. */
const goEntry=(id,terms,extra={})=>({...h[0],primaryAccession:id,
  proteinDescription:{recommendedName:{fullName:{value:`Protein ${id}`}}},
  uniProtKBCrossReferences:terms.map(([termId,termName,evidence])=>xref('GO',termId,{GoTerm:termName,GoEvidenceType:evidence})),...extra});
const quickgoFetch=(search,descendants,rest)=>url=>{
  const u=new URL(url);
  if(u.hostname==='www.ebi.ac.uk'&&u.pathname.endsWith('/ontology/go/search'))return search();
  if(u.hostname==='www.ebi.ac.uk'&&u.pathname.endsWith('/descendants'))return descendants();
  if(u.hostname==='rest.uniprot.org')return rest(u);
  assert.fail(`unexpected host ${u.host}`);
};
test('property search maps a phrase to a term and returns only annotations inside it',async()=>{
  const seen=[];
  const fn=createHandler({fetcher:quickgoFetch(
    ()=>json({results:[{id:'GO:0031099',name:'regeneration',aspect:'biological_process'},{id:'GO:0042246',name:'tissue regeneration',aspect:'biological_process'}]}),
    ()=>json({results:[{id:'GO:0031099',descendants:[{id:'GO:0042246'},{id:'GO:0097421'}]}]}),
    u=>{seen.push(u);return json({results:[
      goEntry('Q96NT3',[['GO:0097421','P:liver regeneration','IEA:Ensembl'],['GO:0000001','P:unrelated process','IDA:UniProtKB']]),
      goEntry('P12345',[['GO:0097421','P:liver regeneration','IEA:Ensembl']],{organism:{taxonId:10090,scientificName:'Mus musculus'}}),
    ]},{'X-Total-Results':'111'});})});
  const res=await fn(r('property=regeneration'));
  const data=await res.json();
  assert.equal(data.status,'ok');
  assert.equal(data.term.id,'GO:0031099');
  assert.equal(data.term.name,'regeneration');
  assert.equal(data.descendantCount,2);
  assert.equal(data.total,111);
  assert.deepEqual(data.candidates.map(c=>c.id),['Q96NT3']);
  assert.deepEqual(data.candidates[0].annotations,[{id:'GO:0097421',term:'liver regeneration',evidence:'IEA:Ensembl'}]);
  assert.match(seen[0].searchParams.get('query'),/\(go:0031099\)/);
  assert.doesNotMatch(seen[0].searchParams.get('query'),/GO:/);
  assert.match(seen[0].searchParams.get('query'),/reviewed:true AND organism_id:9606/);
  assert.equal(seen[0].searchParams.get('fields'),'accession,protein_name,gene_names,organism_name,go');
});
test('a term with no reviewed human annotation is not a no-match',async()=>{
  const fn=createHandler({fetcher:quickgoFetch(
    ()=>json({results:[{id:'GO:1990798',name:'pancreas regeneration',aspect:'biological_process'}]}),
    ()=>json({results:[{id:'GO:1990798',descendants:[]}]}),
    ()=>json({results:[]},{'X-Total-Results':'0'}))});
  const data=await (await fn(r('property=pancreas%20regeneration'))).json();
  assert.equal(data.status,'noAnnotation');
  assert.equal(data.term.id,'GO:1990798');
  assert.deepEqual(data.candidates,[]);
});
test('a phrase with no ontology term says so, and an ontology failure is not a no-match',async()=>{
  const none=createHandler({fetcher:quickgoFetch(()=>json({results:[]}),()=>assert.fail('tree fetched'),()=>assert.fail('uniprot fetched'))});
  assert.equal((await (await none(r('property=xyzzyqqq'))).json()).status,'noTerm');
  const broken=createHandler({fetcher:()=>new Response(null,{status:502})});
  const res=await broken(r('property=regeneration'));
  assert.equal(res.status,502);
  assert.equal((await res.json()).status,'unavailable');
  assert.equal(res.headers.get('Cache-Control'),'no-store');
});
test('property requests reject mixed or repeated parameters before any fetch',async()=>{
  const fn=createHandler({fetcher:()=>assert.fail('upstream touched')});
  for(const q of ['property=regeneration&q=MB','property=regeneration&property=repair','property=regeneration&scope=all','property=regeneration&cursor=']){
    assert.equal((await fn(r(q))).status,400,q);
  }
});

/* G-01, the property half: a refusal, a rate limit, a timeout and a network
   failure are four different answers, and a no-match is a fifth. The page must
   not print "the source did not answer" for a request it refused itself, and it
   must not print a no-match for any of the other four. */
test('the page separates a 400, a 429, a timeout, a network failure and no hits', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /r\.status===429\)return \{status:'limited'/, '429 is not read as a rate limit');
  assert.match(page, /r\.status===400\)return \{status:'invalid'\}/, '400 is not read as an invalid request');
  assert.match(page, /name==='TimeoutError'\|\|error\?\.name==='AbortError'\?'timeout':'network'/, 'a timeout and a network failure are not told apart');
  for (const key of ['propInvalid', 'propTimeout', 'propNetwork', 'propFailed']) {
    assert.match(page, new RegExp(`val\\('${key}'\\)`), `${key} is never rendered`);
  }
  const copy = readFileSync(new URL('../atlas-genopedia/locales.mjs', import.meta.url), 'utf8');
  for (const key of ['propInvalid', 'propTimeout', 'propNetwork']) {
    assert.ok(copy.includes(key), `${key} has no copy`);
  }
});

test('a reversed bound is refused locally, before any provider is called', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /filter\.phase='bounds'/, 'the page has no local bounds state');
  const before = page.indexOf("filter.phase='bounds'");
  const after = page.indexOf("filter.phase='loading'", before);
  assert.ok(before > 0 && after > before, 'the bounds check does not run before the request');
});
