const boundary='Public records for research navigation, not findings of novelty or patentability.';
const sources=['Crossref','Europe PMC','EPO Publication Server','EPO Linked Open Data'];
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
 const root=xml.match(/<ep-patent-document\b([^<>]{1,2048})>/)?.[1];
 const attr=name=>root?.match(new RegExp('(?:^|\\s)'+name+'="([^"]+)"'))?.[1];
 const raw=attr('date-publ')??'';
 const publication=/^\d{8}$/.test(raw)?day(raw.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')):null;
 const id=[attr('country'),attr('doc-number'),attr('kind')].join('');
 if(id!==wanted||!publication)throw Error('invalid upstream document');
 const source=sources[2];
 return {id,publicationNumber:id,title:id,inventors:[],dates:{publication},url,source,evidence:{source,url}};
}
async function epoPrefix(response){
 if(!response.body||!/^(?:application|text)\/xml(?:;|$)/i.test(response.headers.get('content-type')??''))throw Error('upstream_format');
 const reader=response.body.getReader(), decoder=new TextDecoder();let head='',size=0;
 try{
  while(size<8192){const {done,value}=await reader.read();if(done)break;
   const chunk=value.subarray(0,8192-size);size+=chunk.length;head+=decoder.decode(chunk,{stream:true});
   if(/<ep-patent-document\b[^<>]+>/.test(head))break;
  }
 }finally{reader.cancel().catch(()=>{});}
 return head;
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
const disabled=(source,state)=>({rows:[],status:{source,ok:false,state,count:0,error:state}});
const platformFetch=(url,options)=>globalThis.fetch(url,options);
async function get(fetcher,url,signal,accept='application/json, application/xml'){
 try{return await fetcher(String(url),{signal,redirect:'manual',headers:{Accept:accept}})}
 catch{throw Error('upstream_network')}
}
export function topicTerms(q){
 const words=q.toLowerCase().trim().split(/ +/);
 if(words.length>5||words.includes('or')||words.includes('not')||!words.every(w=>/^[a-z][a-z0-9]{2,23}$/.test(w)))return [];
 return [...new Set(words)].filter(w=>!['and','the','for','with','not','any','from','this','that','are','has','was'].includes(w));
}
function linkedTopicQuery(terms,cutoff){
 // Terms only come from the allowlist above, never from user-supplied SPARQL.
 return `PREFIX patent: <http://data.epo.org/linked-data/def/patent/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX text: <http://jena.apache.org/text#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?pub ?title ?when WHERE {
 ?pub text:query ( dcterms:abstract "(${terms.join(' AND ')})" 60 ) ;
      a patent:Publication ;
      patent:titleOfInvention ?title ;
      patent:publicationDate ?when .
 FILTER(langMatches(lang(?title), "en"))
 FILTER(STRSTARTS(STR(?pub), "http://data.epo.org/linked-data/data/publication/EP/"))
 ${cutoff?`FILTER(?when <= "${cutoff}"^^xsd:date)`:''}
} LIMIT 8`;
}
function linkedTopicRows(bindings,cutoff){
 if(!Array.isArray(bindings))throw Error('upstream_schema');
 const rows=new Map();
 for(const b of bindings.slice(0,8)){
  const path=b?.pub?.type==='uri'&&b.pub.value?.match(/^https?:\/\/data\.epo\.org\/linked-data\/data\/publication\/EP\/(\d{7})\/([AB][1-9])\/(-|\d{4}-\d{2}-\d{2})$/);
  const publication=day(b?.when?.value),title=str(b?.title?.value);
  if(!path||!publication||!title)continue;
  if((path[3]!=='-'&&path[3]!==publication)||(cutoff&&publication>cutoff))continue;
  const id='EP'+path[1]+path[2],url='https://data.epo.org/publication-server/rest/v1.2/patents/EP'+path[1]+'NW'+path[2]+'/document.html';
  const metadataUrl='https://data.epo.org/linked-data/data/publication/EP/'+path[1]+'/'+path[2]+'/'+path[3],source=sources[3];
  rows.set(id+'|'+publication,{id,publicationNumber:id,title,inventors:[],dates:{publication},url,source,evidence:{source,url,metadataUrl}});
 }
 if(bindings.length&&rows.size===0&&(!cutoff||!bindings.some(b=>day(b?.when?.value)>cutoff)))throw Error('upstream_schema');
 return [...rows.values()].sort((a,b)=>b.dates.publication.localeCompare(a.dates.publication));
}
export async function search(request,mode,fetcher=platformFetch,ms=7500){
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
 const terms=mode==='patent'&&!exact?topicTerms(q):[];
 const patentJob=paperOnly?null:exact?upstream(sources[2],async signal=>{
  const stem='https://data.epo.org/publication-server/rest/v1.2/patents/EP'+exact[1]+'NW'+exact[2]+'/document.';
  const r=await get(fetcher,stem+'xml',signal);
  if(r.status===404)return [];
  if(!r.ok)throw Error('upstream_http_'+r.status);
  const row=epoHeader(await epoPrefix(r),exact[0],stem+'html');
  return !cutoff||row.dates.publication<=cutoff?[row]:[];
 },ms):terms.length?upstream(sources[3],async signal=>{
  const u=new URL('https://data.epo.org/linked-data/query');
  u.searchParams.set('query',linkedTopicQuery(terms,cutoff));
  const r=await get(fetcher,u,signal,'application/sparql-results+json');
  if(!r.ok)throw Error('upstream_http_'+r.status);
  const d=await jsonBounded(r);
  return linkedTopicRows(d.results?.bindings,cutoff);
 },ms):disabled(sources[3],mode==='patent'?'unsupported_topic':'not_requested_for_topic');
 const paired=await Promise.all([...jobs,...(patentJob?[patentJob]:[])]);
 const paperRuns=paired.slice(0,jobs.length), patentRuns=paired.slice(jobs.length);
 const papers=paperRuns.flatMap(x=>x.rows), patents=patentRuns.flatMap(x=>x.rows);
 const sourceStatus=paired.map(x=>x.status);
 const ok=sourceStatus.some(x=>x.ok);
 return json({query:q,results:[...papers,...patents.map(x=>({...x,authors:x.inventors,year:Number(x.dates.publication.slice(0,4)),venue:'Patent record'}))],papers,patents,
  sources:[...new Set([...papers,...patents].map(x=>x.source))],sourceStatus,
  coverage:{papers:!paperMode?'not_requested':paperRuns.every(x=>x.status.ok)?'sample':paperRuns.some(x=>x.status.ok)?'partial_sample':'unavailable',
   patents:paperOnly?'not_requested':terms.length?patentRuns.some(x=>x.status.ok)?'bounded_ep_english_abstract_sample':'unavailable':!exact?'topic_search_unavailable':patentRuns.some(x=>x.status.ok)?'exact_ep_document_only':'unavailable'},
  evidenceBoundary:boundary,...(ok?{}:{error:!paperOnly&&!exact&&!terms.length?'Use one to five English keywords on /api/patent for an EPO sample, or provide an exact EP publication number.':'No selected index could complete this request.'})},ok?200:503);
}
