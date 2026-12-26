const boundary='Public records for research navigation, not findings of novelty or patentability.';
import { searchUspto } from './innovator-uspto.mjs';
import { EPO_HEADER_MAX_BYTES, readEpoRootPrefix } from './innovator-epo-header.mjs';
const sources=['Crossref','Europe PMC','EPO Publication Server','EPO Linked Open Data'];
/* The second patent register. It answers only when the deployment holds a free USPTO key, and a
   source waiting on a key is its own state: not configured is not the same as found nothing. */
const USPTO='USPTO Open Data Portal';
/* The other register that needs no key, and the only one that answers a topic today without a
   subscription. It is the Eurasian Patent Office's own search API: a JSON POST with no auth,
   about a second per call, titles in English where the record has one. What it covers is the
   79,000 published EA records from 1996 on, so it is a second answer beside the EPO scan and
   never a replacement for it. Its OpenAPI declares x-subscription-type "Without subscription"
   and publishes no rate limit, which is why it is asked once per reader topic and the answer
   goes into the same thirty-day index as the EPO rows. */
const EAPO='Eurasian Patent Office';
const EAPO_ENDPOINT='https://www.eapo.org/pubservices/prod/v2/inventions/patents/search';
const EAPO_INDEX='patent:ea:v1:';
/* The date each register's rows were read, so a kept row never passes itself off as live. */
const eapoFetched=new Map();
const day=s=>{if(!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(s??''))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:null};
const crossDay=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isInteger)?day(p.map((v,i)=>String(v).padStart(i?2:4,'0')).join('-')):null;
const doi=v=>typeof v==='string'&&v.length<=450&&/^10\.\d{4,9}\/[\w.()\/:;+%_-]+$/i.test(v)?v.toLowerCase():null;
const str=(s,n=450)=>typeof s==='string'?s.trim().slice(0,n):'';
function paper(source,id,title,publicationDate,year,reportedDoi){
 if(!id||!str(title))return null;
 const url=source===sources[0]?'https://doi.org/'+id.split('/').map(encodeURIComponent).join('/'):'https://europepmc.org/article/MED/'+id;
 const link={source,id,url};
 return {...link,title:str(title),authors:[],venue:'',publicationDate,year:/^\d{4}$/.test(year??'')?Number(year):null,doi:reportedDoi??null,evidence:{source,url},sources:[link]};
}
export function epoHeader(xml,wanted,url){
 const root=readEpoRootPrefix(xml);
 if(root.status!=='ready')throw Error('upstream_format');
 const attr=name=>root.attrs[name];
 const raw=attr('date-publ')??'';
 const publication=/^\d{8}$/.test(raw)?day(raw.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')):null;
 const id=[attr('country'),attr('doc-number'),attr('kind')].join('');
 if(id!==wanted||!publication)throw Error('invalid upstream document');
 const source=sources[2];
 return {id,publicationNumber:id,title:id,inventors:[],dates:{publication},url,source,evidence:{source,url}};
}
async function epoPrefix(response){
 if(!response.body||!/^(?:application|text)\/xml(?:;|$)/i.test(response.headers.get('content-type')??''))throw Error('upstream_format');
 const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});let head='',size=0;
 try{
  while(size<EPO_HEADER_MAX_BYTES){
   const {done,value}=await reader.read();
   if(done){head+=decoder.decode();break;}
   const chunk=value.subarray(0,EPO_HEADER_MAX_BYTES-size);size+=chunk.length;head+=decoder.decode(chunk,{stream:true});
   const root=readEpoRootPrefix(head);
   if(root.status==='ready')return head;
   if(root.status==='invalid')throw Error('upstream_format');
   // A tag-shaped string in an incomplete comment is not a complete root.
  }
  if(readEpoRootPrefix(head).status==='ready')return head;
  throw Error('upstream_format');
 }finally{reader.cancel().catch(()=>{});}
}
async function jsonBounded(response){
 if(!response.body)throw Error('missing body');
 const reader=response.body.getReader(), decoder=new TextDecoder();let data='',sz=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;sz+=value.length;
   if(sz>65536)throw Error('oversized response');data+=decoder.decode(value,{stream:true});
  }
 }finally{reader.cancel().catch(()=>{});}
 return JSON.parse(data+decoder.decode());
}
async function upstream(source,job,ms){
 const controller=new AbortController();
 let clock;
 try{
  const rows=await Promise.race([job(controller.signal),new Promise((_,reject)=>{clock=setTimeout(()=>{reject(Error('timeout'));controller.abort()},ms)})]);
  return {rows,status:{source,ok:true,state:rows.length?'ok':'ok_empty',count:rows.length}};
 }catch(err){const state=err.message==='timeout'?'timeout':'unavailable';const detail=/^(?:upstream_http_\d{3}|upstream_schema|upstream_network|upstream_format)$/.test(err?.message??'')?err.message:state;return {rows:[],status:{source,ok:false,state,count:0,error:detail}}}
 finally{clearTimeout(clock);}
}

/* EPO Linked Open Data: the one patent register that answers a topic query without a key.
   Its SPARQL endpoint is public. A title filter is the cheap query; joining the date inside the
   same pattern makes it scan and time out, so dates come in a second, subject-keyed query. */
const LOD_ENDPOINT='https://data.epo.org/linked-data/query';
/* The words worth searching on: four letters or more, no stop words, in the order the
   reader wrote them, at most four. */
const LOD_STOP=new Set(['for','the','and','with','from','that','this','into','over','under','using','based','device','system','method','apparatus']);
export function lodTerms(terms){
 const clean=(terms||[]).map(t=>String(t).toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,'')).filter(t=>t.length>=4&&!LOD_STOP.has(t));
 return [...new Set(clean)].slice(0,4);
}
/* A query that means the topic, at the cost of one scan.

   Measured against the register on 25 December, all on "solar panel cleaning":
   one term alone, 36 s cold and 0.8 s warm, and it returns "CLEANING", "Cleaning
   devices" - cleaning of anything, which for a prior-art question is worse than
   useless because it looks like an answer. Two terms ANDed together ran past sixty
   seconds and never returned. A plain OR of the three came back in 0.9 s and filled
   the page with the shortest generic titles, because OR is satisfied by one word.

   What works is an OR of the PAIRS: the row has to carry at least two of the
   reader's words. That took 5.2 s and returned "Solar cell panel assembly",
   "Folding and stabilization of solar array panels" - the topic, not the word.
   With two words there is no pair to require, so they are ORed and the ranking in
   lodTopic puts the rows carrying both first. */
export function lodQuery(terms){
 const words=lodTerms(terms);
 if(!words.length)return '';
 const c=w=>'CONTAINS(LCASE(STR(?title)), "'+w+'")';
 let filter;
 if(words.length===1)filter=c(words[0]);
 else if(words.length===2)filter='('+c(words[0])+' || '+c(words[1])+')';
 else{
  const pairs=[];
  for(let i=0;i<words.length;i+=1)for(let j=i+1;j<words.length;j+=1)pairs.push('('+c(words[i])+' && '+c(words[j])+')');
  filter=pairs.join(' || ');
 }
 return 'PREFIX p: <http://data.epo.org/linked-data/def/patent/> SELECT ?s ?title WHERE { ?s p:titleOfInvention ?title . FILTER('+filter+') } LIMIT 40';
}
function lodNumber(uri){
 /* The publication URIs end in a trailing dash: .../publication/EP/0341152/B1/- .
    A pattern that stopped at the kind matched nothing and every topic came back empty
    while the register was answering, which is the worst shape a bug can take. */
 const m=String(uri||'').match(/\/publication\/([A-Z]{2})\/(\d+)\/([A-Z]\d?)\/-?$/);
 return m?m[1]+m[2]+m[3]:'';
}
/* The endpoint answers in three seconds on a warm cache and in twenty-four on a cold one,
   measured back to back on the same query. One attempt inside a short clock, then a second:
   the first warms it, the second usually lands. A caller's abort still ends both. */
function lodAttempt(fetcher,url,signal,ms){
 return Promise.race([
  get(fetcher,url,signal,'application/sparql-results+json'),
  new Promise((_,reject)=>{const clock=setTimeout(()=>reject(Error('lod_slow')),ms);if(clock&&clock.unref)clock.unref();})
 ]);
}
/* A topic answer kept for ten minutes, in the isolate that answered it. The endpoint is
   the slow part - sixteen seconds cold, one second warm - and the same topic is asked
   again by the same visitor reloading and by the next visitor in line. */
const LOD_CACHE=new Map();
/* How old the kept answer for a topic is, read from the index and nothing else.
   A warm job on an hourly schedule must not wake the register for a topic whose answer is
   already in the index: asking the search endpoint would start a scan on a cold topic, which
   is the opposite of the point. This reads the KV entry and stops there - no fetch, no scan,
   no cost to the register - so a scheduled run that finds everything fresh can exit without
   a single call to the register. */
export async function patentIndexAge(query, env, now = Date.now()) {
  const terms = lodTerms(String(query || '').match(/[\p{L}\p{N}\p{M}]+/gu) || []);
  const sparql = lodQuery(terms);
  if (!sparql) return { query, indexed: false, at: '', ageMs: null, rows: 0 };
  const store = indexStore(env);
  if (!store) return { query, indexed: false, at: '', ageMs: null, rows: 0, reason: 'no_store' };
  try {
    const kept = await store.get(indexKey(sparql), 'json');
    if (!kept || !Array.isArray(kept.rows) || !kept.at) return { query, indexed: false, at: '', ageMs: null, rows: 0 };
    const at = String(kept.at);
    const then = Date.parse(at.length === 10 ? at + 'T00:00:00Z' : at);
    return { query, indexed: true, at, ageMs: Number.isFinite(then) ? Math.max(0, now - then) : null, rows: kept.rows.length };
  } catch (error) {
    return { query, indexed: false, at: '', ageMs: null, rows: 0, reason: 'store_error' };
  }
}

/* The index. The register's first scan of a query string takes thirty to sixty seconds
   and every later call for it takes one, so a topic that has been asked once is worth
   keeping. Rows live in the deployment's KV for thirty days under a key built from the
   words, and the answer carries the date they were read so the page can say how fresh
   they are instead of implying they are live. A patent row months old is still a patent
   row for prior art; what it must not do is pass itself off as today's register.

   The thirty days are a licence measure as much as a speed one. The register is EPO
   Linked Open EP Data, free of charge and CC BY 4.0, and its fair use policy says the
   SPARQL endpoint "is not designed to provide a backend database service for production
   applications". The index is what keeps us at occasional use: a reader who presses a
   topic the index already holds costs the register nothing. So do not shorten this TTL,
   and do not move the register call onto the request path for every visitor - that turns
   a permitted use into a breach. If the index ever needs to be fresher, raise the warm
   job's cadence, not the per-visitor calls. */
const INDEX_PREFIX='patent:v1:';
const INDEX_DAYS=30;
/* How long a reader waits for a cold patent scan before being told it is still running.
   The scan keeps going and is kept for the next reader; nobody waits out thirty to sixty
   seconds. Measured on 25 December: a cold topic took 12 to 45 seconds, a warm one 0.15. */
const PATENT_DEADLINE_MS=5000;
function indexKey(sparql){
 let h=2166136261;
 for(let i=0;i<sparql.length;i+=1){h^=sparql.charCodeAt(i);h=Math.imul(h,16777619);}
 return INDEX_PREFIX+(h>>>0).toString(36)+':'+sparql.length;
}
function indexStore(env){
 const kv=env&&env.ATLAS_ACCOUNTS_KV;
 return kv&&typeof kv.get==='function'&&typeof kv.put==='function'?kv:null;
}
const LOD_CACHE_MS=10*60*1000;
const lodFetched=new Map();
/* A scan that outlived the reader's patience and is still running in the background.
   The response says so, and the answer is kept when it lands. */
const lodPending=new Set();
function lodCached(key){
 const hit=LOD_CACHE.get(key);
 if(!hit)return null;
 if(Date.now()-hit.at>LOD_CACHE_MS){LOD_CACHE.delete(key);return null}
 return hit.rows;
}
function lodKeep(key,rows){
 if(LOD_CACHE.size>50)LOD_CACHE.clear();
 LOD_CACHE.set(key,{at:Date.now(),rows});
}
/* The register can only afford one CONTAINS: two of them took the endpoint past sixty
   seconds, measured on 25 December. So the search word is the longest one, and the rest
   of the query is used to rank what comes back - a title carrying two of the words is
   closer to what the reader asked for than one carrying the search word alone. */
function rankByQuery(rows,terms){
 const words=(terms||[]).map(t=>String(t).toLowerCase()).filter(t=>t.length>=4);
 /* The head word is the last one the reader wrote, and in an English title it is the
    thing itself: "solid state battery" is about batteries, and a title carrying
    "solid" and "state" but no battery is a laser. Matching more words ranks first,
    and carrying the head word outranks carrying the others. */
 const head=words.length?words[words.length-1]:'';
 return rows.map(row=>{
  const title=String(row?.title||'').toLowerCase();
  const matched=words.reduce((n,w)=>n+(title.includes(w)?1:0),0);
  return {row,score:matched*2+(head&&title.includes(head)?1:0)};
 }).sort((a,b)=>b.score-a.score).map(x=>x.row);
}
async function lodTopic(q,fetcher,signal,env,opts={}){
 const sparql=lodQuery(q.match(/[\p{L}\p{N}\p{M}]+/gu)||[]);
 if(!sparql)throw Error('invalid terms');
 const url=LOD_ENDPOINT+'?query='+encodeURIComponent(sparql);
 const cached=lodCached(sparql);
 if(cached)return cached;
 const store=indexStore(env);
 const key=indexKey(sparql);
 if(store){
  try{
   const kept=await store.get(key,'json');
   if(kept&&Array.isArray(kept.rows)){
    /* An answer that was empty is an answer too: it says the register was asked at that
       time and held nothing under those words. Kept for an hour, so a topic nobody has
       found anything for is not re-scanned for every reader. */
    if(kept.rows.length){lodKeep(sparql,kept.rows);lodFetched.set(sparql,String(kept.at||''));return kept.rows;}
    if(kept.at){lodFetched.set(sparql,String(kept.at));return [];}
   }
  }catch{/* an index that cannot be read is not an error: the register still answers */}
 }
 /* Measured on 25 December: a query string the register has never seen takes thirty to
    sixty seconds for its first scan, and every later call for that same string comes
    back in about a second. Nine and fifteen seconds were too short for the first one,
    so a novel topic always read as a timeout. Twenty and twenty-five cover the scan;
    the answer is kept for ten minutes, so the second visitor never waits. */
 const scan=async()=>{
 let r=null,lastErr=null;
 const clocks=[20000,25000];
 for(let attempt=0;attempt<clocks.length;attempt++){
  try{r=await lodAttempt(fetcher,url,signal,clocks[attempt]);lastErr=null;break}
  catch(err){lastErr=err;if(signal?.aborted)break}
 }
 if(!r){throw lastErr||Error('upstream_network')}
 if(!r.ok)throw Error('upstream_http_'+r.status);
 const d=await r.json();
 const rows=(d?.results?.bindings||[]).map(b=>({subject:b?.s?.value,title:String(b?.title?.value||'').trim(),number:lodNumber(b?.s?.value)})).filter(x=>x.number&&x.title);
 if(!rows.length){
  const at=new Date().toISOString();
  if(store){try{await store.put(key,JSON.stringify({at,rows:[]}),{expirationTtl:60*60});}catch{/* an answer stands without it */}}
  lodFetched.set(sparql,at);
  return [];
 }
 const subjects=[...new Set(rows.map(x=>'<'+x.subject+'>'))].join(' ');
 const dateSparql='PREFIX p: <http://data.epo.org/linked-data/def/patent/> SELECT ?s ?date WHERE { VALUES ?s { '+subjects+' } ?s p:publicationDate ?date }';
 const dates={};
 try{
  const r2=await get(fetcher,LOD_ENDPOINT+'?query='+encodeURIComponent(dateSparql),signal,'application/sparql-results+json');
  if(r2.ok){const d2=await r2.json();for(const b of d2?.results?.bindings||[]){const iso=String(b?.date?.value||'');if(/^\d{4}-\d{2}-\d{2}$/.test(iso))dates[b?.s?.value]=iso;}}
 }catch{/* a date that did not arrive is left out; the record still stands on its number and title */}
 const out=rankByQuery(rows.filter(x=>dates[x.subject]),q.match(/[\p{L}\p{N}\p{M}]+/gu)||[]).map(x=>{const serial=x.number.replace(/^[A-Z]{2}/,'').replace(/[A-Z]\d?$/,'');const kind=x.number.slice(-2);
  return {id:x.number,publicationNumber:x.number,title:x.title,inventors:[],dates:{publication:dates[x.subject]},
   url:'https://data.epo.org/publication-server/rest/v1.2/patents/EP'+serial+'NW'+kind+'/document.html',
   source:'EPO Linked Open Data',
   evidence:{source:'EPO Linked Open Data',url:'https://data.epo.org/linked-data/',metadataUrl:x.subject,licenseUrl:'https://www.epo.org/en/legal/terms-of-use'}};});
 if(out.length){
  lodKeep(sparql,out);
  const at=new Date().toISOString();
  lodFetched.set(sparql,at);
  if(store){try{await store.put(key,JSON.stringify({at,rows:out}),{expirationTtl:INDEX_DAYS*24*60*60});}catch{/* the answer stands without it */}}
 }
 return out;
 };
 /* A cold scan of a topic is thirty to sixty seconds, and no reader should wait for it.
    The answer is given the time it deserves up to the deadline, and past that the reader
    is told the scan is still running while it finishes in the background and is kept, so
    the next reader is fast. Without waitUntil the scan still runs, but the isolate may be
    torn down before it is stored; with it, the store is guaranteed. */
 const deadline=Number(opts&&opts.deadlineMs)>0?Number(opts.deadlineMs):0;
 if(!deadline)return scan();
 /* One scan, not two: the same promise either answers inside the deadline or is handed
    to the platform to finish, so the register is asked once per reader either way. */
 const work=scan();
 let clock;
 const raced=await Promise.race([
  work,
  new Promise(done=>{clock=setTimeout(()=>done({stillScanning:true}),deadline);})
 ]);
 clearTimeout(clock);
 if(raced&&raced.stillScanning){
  lodPending.add(sparql);
  const finished=work.catch(()=>{}).then(()=>{lodPending.delete(sparql);});
  if(typeof opts.waitUntil==='function'){try{opts.waitUntil(finished);}catch{/* a scan that cannot be registered still runs */}}
  return [];
 }
 return raced;
}

const disabled=(source,state)=>({rows:[],status:{source,ok:false,state,count:0,error:state}});
const platformFetch=(url,options)=>globalThis.fetch(url,options);
async function get(fetcher,url,signal,accept='application/json, application/xml'){
 try{return await fetcher(String(url),{signal,redirect:'manual',headers:{Accept:accept}})}
 catch{throw Error('upstream_network')}
}
// Attributed, bounded capture from the permitted one-off EPO trial on 2026-12-14.
const snapshot = {
 query:'solar cleaning', retrievedOn:'2026-12-14', searchCutoff:'2025-12-31',
 publisher:'European Patent Office', sourceUrl:'https://www.epo.org/en/searching-for-patents/data/linked-open-data',
 licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
};
const sample=[
 ['4369598','A1','2024-05-15','APPARATUS FOR AUTOMATICALLY CLEANING SOLAR CELL PANEL AND SOLAR CELL PANEL CLEANING SYSTEM USING SAME'],
 ['4092352','A1','2022-11-23','CLEANING DEVICE FOR A SOLAR CONCENTRATION SYSTEM'],
 ['3598638','A1','2020-01-22','SOLAR PANEL CLEANING DEVICE AND SOLAR PANEL CLEANING METHOD'],
 ['2634506','A1','2013-09-04','Electricity generating apparatus using solar power'],
 ['2631558','A1','2013-08-28','Water heating apparatus using solar power'],
 ['2557375','A1','2013-02-13','Cleaning apparatus for the surface cleaning of solar modules'],
 ['2557376','A1','2013-02-13','Cleaning brush for the surface cleaning of solar modules'],
 ['2228833','A2','2010-09-15','Maintenance-friendly concentrated solar power module'],
];
function sampleRows(cutoff){
 return sample.filter(([, ,publication])=>!cutoff||publication<=cutoff).map(([number,kind,publication,title])=>{
  const id='EP'+number+kind, source=sources[3];
  const url='https://data.epo.org/publication-server/rest/v1.2/patents/EP'+number+'NW'+kind+'/document.html';
  return {id,publicationNumber:id,title,inventors:[],dates:{publication},url,source,evidence:{source,url,metadataUrl:'https://data.epo.org/linked-data/data/publication/EP/'+number+'/'+kind+'/-',licenseUrl:snapshot.licenseUrl}};
 });
}
/* The USPTO register answers in its own shape, so its rows are brought into the one shape the page
   reads before anything is merged. Its own state travels back untouched. */
function usptoRow(row){
 const number=String(row?.number||'').replace(/[^A-Za-z0-9]/g,'');
 const date=/^\d{4}-\d{2}-\d{2}$/.test(String(row?.date||''))?String(row.date):'';
 if(!number||!date||!str(row?.title))return null;
 return {id:number,publicationNumber:number,title:str(row.title),inventors:[],dates:{publication:date},
  url:String(row.url||''),source:USPTO,applicant:str(row.applicant||''),kind:str(row.kind||''),
  evidence:{source:USPTO,url:String(row.url||'')}};
}
async function usptoRun(q,env,ms){
 const clock=new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),ms);if(t&&t.unref)t.unref();});
 let out;
 try{out=await Promise.race([searchUspto(q,{env}),clock]);}
 catch{return {rows:[],status:{source:USPTO,ok:false,state:'timeout',count:0,error:'timeout'}};}
 if(out?.status==='needs_key')return {rows:[],status:{source:USPTO,ok:false,state:'needs_key',count:0,error:out.reason||'no_key'}};
 if(out?.status!=='ok')return {rows:[],status:{source:USPTO,ok:false,state:'unavailable',count:0,error:String(out?.reason||'failed').slice(0,40)}};
 const rows=(out.rows||[]).map(usptoRow).filter(Boolean);
 return {rows,status:{source:USPTO,ok:true,state:rows.length?'ok':'ok_empty',count:rows.length}};
}
/* Their dates are written 2026.03.30, and the English title is the Latin-script field; older
   records carry only a Russian one. A row without a patent number, a date or a title is dropped
   rather than shown half-built. */
function eapoDate(value){
 const m=String(value??'').match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
 return m?day(m[1]+'-'+m[2]+'-'+m[3]):null;
}
function eapoRow(row){
 const number=str(row?.patentNumberI11,20).replace(/[^0-9]/g,'');
 const publication=eapoDate(row?.publicationDate);
 const title=str(row?.titleLatI54||row?.titleNatI54||row?.titleRuI54);
 if(!number||!publication||!title)return null;
 const id='EA'+number;
 const url='https://www.eapo.org/pubservices/prod/file-object/EA/B1/'+number+'/'+number+'-e-patent.pdf';
 const applicant=Array.isArray(row?.currentApplicantsI71)?row.currentApplicantsI71[0]:null;
 return {id,publicationNumber:id,title,inventors:[],dates:{publication},url,source:EAPO,
  applicant:str(applicant?.nameLat||applicant?.nameRu||applicant?.nameNat,200),
  evidence:{source:EAPO,url,metadataUrl:EAPO_ENDPOINT,licenseUrl:'https://www.eapo.org/pubservices/prod/swagger-ui/index.html'}};
}
async function eapoSearch(q,fetcher,signal,env){
 /* Their criteria are ANDed and there is no OR, so a three-word topic asked in full comes back
    empty even where the collection holds the thing: measured on 25 December, "solar panel
    cleaning" was 0 rows as three criteria and 11 as "solar panel". The first two words are the
    noun phrase a reader writes (solar panel, passive cooling), so those are what is asked. */
 const words=lodTerms(q.match(/[\p{L}\p{N}\p{M}]+/gu)||[]).slice(0,2);
 if(!words.length)throw Error('invalid terms');
 const body=JSON.stringify({page:0,pageSize:40,criteria:words.map(w=>({field:'title',value:w,operator:'LIKE'}))});
 const store=indexStore(env);
 const key=EAPO_INDEX+indexKey(body).slice(INDEX_PREFIX.length);
 if(store){
  try{
   const kept=await store.get(key,'json');
   if(kept&&Array.isArray(kept.rows)&&kept.rows.length){eapoFetched.set(key,String(kept.at||''));return kept.rows;}
  }catch{/* an index that cannot be read is not an error: the register still answers */}
 }
 const r=await fetcher(EAPO_ENDPOINT,{method:'POST',signal,headers:{Accept:'application/json','Content-Type':'application/json'},body});
 if(!r.ok)throw Error('upstream_http_'+r.status);
 const data=await r.json();
 if(!Array.isArray(data?.content))throw Error('upstream_schema');
 const rows=data.content.map(eapoRow).filter(Boolean);
 if(rows.length&&store){const at=new Date().toISOString().slice(0,10);eapoFetched.set(key,at);try{await store.put(key,JSON.stringify({at,rows}),{expirationTtl:INDEX_DAYS*24*60*60});}catch{/* the answer stands without it */}}
 return rows;
}
async function eapoRun(q,fetcher,env,ms){
 const controller=new AbortController();
 let clock;
 try{
  const rows=await Promise.race([
   eapoSearch(q,fetcher,controller.signal,env),
   new Promise((_,reject)=>{clock=setTimeout(()=>{reject(Error('timeout'));controller.abort()},ms);if(clock&&clock.unref)clock.unref();})
  ]);
  return {rows,status:{source:EAPO,ok:true,state:rows.length?'ok':'ok_empty',count:rows.length}};
 }catch(err){
  const state=err?.message==='timeout'?'timeout':'unavailable';
  const detail=/^(?:upstream_http_\d{3}|upstream_schema|upstream_network)$/.test(err?.message??'')?err.message:state;
  return {rows:[],status:{source:EAPO,ok:false,state,count:0,error:detail}};
 }finally{clearTimeout(clock)}
}
/* One patent, once. Two registers can return the same publication, and a merged list that shows it
   twice is a list that is wrong about how many patents there are. The row keeps every source that
   returned it, so the page can show it under each of them. */
function mergePatents(runs){
 const byNumber=new Map();
 for(const run of runs){
  for(const row of run.rows||[]){
   const key=String(row.publicationNumber||row.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
   if(!key)continue;
   const link={source:row.source,id:row.id,url:row.url};
   const had=byNumber.get(key);
   if(had){if(!had.sources.some(x=>x.source===link.source))had.sources.push(link);continue;}
   byNumber.set(key,{...row,sources:[link]});
  }
 }
 return [...byNumber.values()];
}
/* One invention, one row. A register returns the same invention several times: an
   application and its grant, or the same title published in more than one office. From
   where a reader sits those are one patent repeated, and the page must not show the same
   title four times. Rows are grouped by title - the only family signal both registers
   give us - and the group keeps the granted publication if there is one, otherwise the
   earliest. The numbers it stands for travel on the row, so nothing is lost. */
function familyKey(row){
 const title=String(row?.title||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 return title||String(row?.publicationNumber||row?.id||'');
}
function grantedFirst(row){
 const n=String(row?.publicationNumber||'').toUpperCase();
 if(/B\d?$/.test(n))return 0;
 if(/A\d?$/.test(n))return 1;
 return 2;
}
function collapseFamilies(rows){
 const groups=new Map();
 for(const row of rows){
  const key=familyKey(row);
  const had=groups.get(key);
  if(had)had.push(row);else groups.set(key,[row]);
 }
 const out=[];
 for(const group of groups.values()){
  group.sort((a,b)=>grantedFirst(a)-grantedFirst(b)||String(a?.dates?.publication||'').localeCompare(String(b?.dates?.publication||'')));
  const keep={...group[0]};
  const also=group.slice(1).map(r=>({number:String(r.publicationNumber||r.id||''),date:String(r?.dates?.publication||''),source:String(r.source||''),url:String(r.url||'')})).filter(x=>x.number);
  if(also.length){keep.alsoPublishedAs=also;keep.familySize=group.length;}
  out.push(keep);
 }
 return out;
}
export async function search(request,mode,fetcher=platformFetch,ms=7500,env,waitUntil){
 const p=new URL(request.url).searchParams;
 const q=(p.get('q')??'').trim().replace(/\s+/g,' ');
 const cutoff=p.get('until');
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 if(!q||q.length>120||!/[\p{L}\p{N}]/u.test(q)||!/^[\p{L}\p{N}\p{M} .,'()+&/-]+$/u.test(q)||(cutoff!==null&&!day(cutoff)))return json({error:'Supply a public query (1–120 characters) and an optional valid until=YYYY-MM-DD.'},400);
 const paperMode=mode==='research', paperOnly=paperMode&&p.get('scope')==='papers';
 const visible=r=>!cutoff||(r.publicationDate&&r.publicationDate<=cutoff);
 const jobs=paperMode?[
 upstream(sources[0],async signal=>{
  const u=new URL('https://api.crossref.org/works');
  u.search=new URLSearchParams({'query.bibliographic':q,rows:'5',select:'DOI,title,published,issued'});
  if(cutoff)u.searchParams.set('filter','until-pub-date:'+cutoff);
  const r=await get(fetcher,u,signal);if(!r.ok)throw Error('upstream_http_'+r.status);const d=await jsonBounded(r);
  if(!Array.isArray(d.message?.items))throw Error('upstream_schema');
  return d.message.items.slice(0,5).map(x=>paper(sources[0],doi(x?.DOI),x?.title?.[0],crossDay(x?.published?.['date-parts']?.[0]),x?.issued?.['date-parts']?.[0]?.[0],doi(x?.DOI))).filter(r=>r&&visible(r));
 },ms),
 upstream(sources[1],async signal=>{
  const terms=q.match(/[\p{L}\p{N}\p{M}]+/gu)?.join(' ')??'';
  if(!terms)throw Error('invalid terms');
  const u=new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  u.search=new URLSearchParams({query:'TITLE_ABS:"'+terms+'" AND SRC:MED'+(cutoff?' AND FIRST_PDATE:[0001-01-01 TO '+cutoff+']':''),format:'json',pageSize:'5',resultType:'core'});
  const r=await get(fetcher,u,signal);if(!r.ok)throw Error('upstream_http_'+r.status);const d=await jsonBounded(r);
  if(!Array.isArray(d.resultList?.result))throw Error('upstream_schema');
  return d.resultList.result.slice(0,5).map(x=>paper(sources[1],/^\d{1,18}$/.test(x?.pmid??'')?x.pmid:null,x?.title,day(x?.firstPublicationDate),x?.pubYear,doi(x?.doi))).filter(r=>r&&visible(r));
 },ms)]:[];
 const exact=q.toUpperCase().replace(/[ -]/g,'').match(/^EP(\d{7})([AB][1-9])$/);
 const pinned=mode==='patent'&&!exact&&q.toLowerCase()===snapshot.query;
 const patentJob=paperOnly?null:exact?upstream(sources[2],async signal=>{
  const stem='https://data.epo.org/publication-server/rest/v1.2/patents/EP'+exact[1]+'NW'+exact[2]+'/document.';
  const r=await get(fetcher,stem+'xml',signal);
  if(r.status===404)return [];
  if(!r.ok)throw Error('upstream_http_'+r.status);
  const row=epoHeader(await epoPrefix(r),exact[0],stem+'html');
  return !cutoff||row.dates.publication<=cutoff?[row]:[];
 },ms):pinned?{
  rows:sampleRows(cutoff),status:{source:sources[3],ok:true,state:'pinned_snapshot',count:sampleRows(cutoff).length}
 }:mode==='patent'?upstream(sources[3],async signal=>lodTopic(q,fetcher,signal,env,{deadlineMs:PATENT_DEADLINE_MS,waitUntil}),Math.max(ms,48000)):disabled(sources[3],'not_requested_for_topic');
 /* Both registers are asked at the same moment, each with its own query, and neither is trimmed to
    match the other. The USPTO one is asked only for a topic: an exact EP number is not its query. */
 const usptoJob=paperOnly||exact||pinned?null:mode==='patent'?usptoRun(q,env,Math.max(ms,12000)):null;
 /* The Eurasian register is asked beside them and answers in about a second, so it is what a
    reader sees when the EPO scan is still cold. An exact EP number is not its query either. */
 const eapoJob=paperOnly||exact||pinned?null:mode==='patent'?eapoRun(q,fetcher,env,Math.max(ms,9000)):null;
 /* The fast register is waited for first, and it decides how long the slow one may take. The
    EPO scan of a topic nobody has asked for is thirty to sixty seconds; the Eurasian register
    answers the same question in about a second. A reader who has rows from one live register
    should not be made to wait out the other's cold scan, so when the Eurasian rows are there
    the EPO scan gets twelve seconds of grace and is then reported as still scanning, which is
    what it is. With no rows from it, the EPO scan keeps its whole window. */
 const eapoResult=eapoJob?await eapoJob:null;
 const usptoResult=usptoJob?await usptoJob:null;
 const stillScanning=()=>({rows:[],status:{source:sources[3],ok:false,state:'still_scanning',count:0,error:'still_scanning'}});
 const epoResult=patentJob
  ?(eapoResult&&eapoResult.rows.length?await Promise.race([patentJob,new Promise(done=>{const t=setTimeout(()=>done(stillScanning()),12000);if(t&&t.unref)t.unref();})]):await patentJob)
  :null;
 const paperRuns=await Promise.all(jobs);
 const patentRuns=[...(patentJob?[epoResult]:[]),...(usptoJob?[usptoResult]:[]),...(eapoJob?[eapoResult]:[])];
 const paired=[...paperRuns,...patentRuns];
 const papers=paperRuns.flatMap(x=>x.rows), patents=collapseFamilies(mergePatents(patentRuns));
 const sourceStatus=paired.map(x=>x.status);
 const ok=sourceStatus.some(x=>x.ok);
 return json({query:q,results:[...papers,...patents.map(x=>({...x,authors:x.inventors,year:Number(x.dates.publication.slice(0,4)),venue:'Patent record'}))],papers,patents,
  sources:[...new Set([...papers,...patents].map(x=>x.source))],sourceStatus,
  ...(mode==='patent'&&!exact&&!pinned?(()=>{
   const words=lodTerms(q.match(/[\p{L}\p{N}\p{M}]+/gu)||[]);
   const shape=words.length<=1?'one':words.length===2?'either':'pairs';
   const key=lodQuery(q.match(/[\p{L}\p{N}\p{M}]+/gu)||[]);
   const fetched=key?(lodFetched.get(key)||''):'';
   const eaKey=EAPO_INDEX+indexKey(JSON.stringify({page:0,pageSize:40,criteria:words.slice(0,2).map(w=>({field:'title',value:w,operator:'LIKE'}))})).slice(INDEX_PREFIX.length);
   const eaFetched=eapoFetched.get(eaKey)||'';
   return {searchedOn:words.join(', '),searchedShape:shape,...(fetched?{indexFetchedAt:fetched}:{}),...(lodPending.has(key)?{indexPending:true}:{}),...(eaFetched?{eapoIndexFetchedAt:eaFetched}:{})};
  })():{}),
  coverage:{papers:!paperMode?'not_requested':paperRuns.every(x=>x.status.ok)?'sample':paperRuns.some(x=>x.status.ok)?'partial_sample':'unavailable',
   patents:paperOnly?'not_requested':paperMode?'topic_search_unavailable':pinned?'pinned_ep_sample':!exact?(patentRuns.some(x=>x.status.ok)?'topic_search':'unavailable'):patentRuns.some(x=>x.status.ok)?'exact_ep_document_only':'unavailable'},
  evidenceBoundary:boundary,...(pinned?{snapshot}:{}),/* An empty answer is never a statement about the world. Two cases, said differently:
   the register answered and found nothing on its titles, or it did not answer at all. */
...(mode==='patent'&&!exact&&!pinned&&patents.length===0?{message:patentRuns.some(x=>x.status.ok)
  ?'The registers answered and returned no patent for these words. They search publication titles, and this is not a statement that no patent exists.'
  :'The patent register did not answer in time, so no patents are shown. Nothing is concluded about what exists.'}:{}),
...(ok?{}:{error:'No selected index could complete this request. The patent register did not answer in time; try again, or use Espacenet for a custom query.'})},ok?200:mode==='patent'&&!exact?422:503);
}
