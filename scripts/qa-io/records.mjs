import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=process.argv[2], out=process.argv[3]
fs.mkdirSync(out,{recursive:true})
const get=p=>fs.readFileSync(root+'/'+p,'utf8')
const src=get('atlas-pages/innovator.js'),gp=get('atlas-genopedia/profile.mjs')
function section(a,b,s=src){let i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return s.slice(i,j)}
const {buildRecord}=await import('./'+root+'/atlas-genopedia/record-export.mjs')
const {resolveLookup,exportSequence}=await import('./'+root+'/atlas-genopedia/search-export.mjs')
const {mergePage}=await import('./'+root+'/atlas-genopedia/paging.mjs')
let results=[],blobs=[]
async function check(name,f){try{await f();results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message.slice(0,190)})}}
const noop=()=>{},same=x=>x
function el(tag,attrs={},...args){return Object.assign({tag,children:args.flat(),set innerHTML(v){this.children=[]},appendChild(k){this.children.push(k)},append(...k){this.children.push(...k)},setAttribute:noop,addEventListener(k,f){this['on'+k]=f},remove:noop,click(){if(this.tag==='a')blobs.push([this.download,this.href]);else this.onclick()}},attrs)}
const buttons={},document={documentElement:{lang:'en'},createElement:el,createTextNode:s=>s,getElementById:id=>buttons[id]??=el('button'),body:{appendChild:noop,append:noop,removeChild:noop}}
const context={document,Blob,URL:{createObjectURL:same,revokeObjectURL:noop},setTimeout:noop,el,val:same,lang:'en',buildRecord,exportSequence,fileCopy:noop,note:same,
L:(_,v)=>v,picked:{},listEl:el('ul'),dlist:el('ul'),box:{},paintCount:noop,readEl:null,esc:same,typeLabel:same,provLine:noop,usable:()=>false,readable:()=>false,arxivIdOf:noop,citeUrl:noop,citeLabel:noop,fmt:same,DSTORE:'papers',dossier:[],dossierPatents:[],stamp:()=> '2026-12-30',dlBtn:el('button'),dstatus:{},say:noop,t:{},log:[],sources:[{name:'Sample',status:'ok',count:2},{source:'B',ok:false}],papers:[]}
let saved=[]
context.readArr=()=>structuredClone(saved)
context.writeArr=(_,rows)=>saved=structuredClone(rows)
vm.createContext(context)
const sections=[section('  function keep(p)','  /* The chat panel'),section('  function cutoffExplanation','\n  }\n')+'\n  }',section('  function doiUrl(','\n'),section(src.includes('function sameDossierEntry')?'  function sameDossierEntry':'  function renderResults()', '  function patentKey'),section('  function patentPublicationMeta(', '  function patentDossierRows()'),section('  function patentDossierRows()', '  /* The count is its own line'),section('  function dossierCsv()', '  var consentEl'),section('  var csvBtn','\n  });\n',src)+'\n  });',section('  if (dlBtn) dlBtn.addEventListener','\n  });\n')+'\n  });',section('function exportPanel(p)','\n}',gp)+'\n}']
vm.runInContext(sections.join('\n'),context)
const first={id:'sample:A',title:'One',doi:'',source:'Sample'},second={...first,id:'sample:B',title:'Two'}
const add=i=>context.listEl.children[i].children.at(-1).children.at(-1)
const remove=i=>context.dlist.children[i].children.at(-1)
context.papers=[first,second]
context.renderResults()
add(0).click();add(1).click()
await check('distinct non-DOI references remain in dossier',()=>assert.deepEqual(Array.from(context.dossier,p=>p.id),[first.id,second.id]))
context.renderResults()
await check('in-dossier indicator for non-DOI',()=>assert.ok(add(0).disabled))
remove(0).click()
await check('non-DOI removal persisted',()=>assert.ok(!saved.some(p=>p.id===first.id)))
await check('removed reference can be re-added',()=>assert.ok(!add(0).disabled))
saved=[];context.dossier=[];context.papers=[{...first,doi:'10.0000/ABC'},{...second,doi:'10.0000/abc'}];context.renderResults();add(0).click();add(1).click()
await check('DOI case variations deduplicate',()=>assert.equal(saved.length,1))
remove(0).click()
await check('DOI removal releases button',()=>assert.ok(!add(0).disabled))
const names=['العربية','English','Español','Deutsch','Français','हिन्दी','Русский','简体中文']
const sample=names.map((name,i)=>({id:'paper:'+i,title:name+', "X"'+(i===1?'\nline two':''),authorList:i?['Α','باء']:[],authorCount:i?2:0,source:'Sample',type:'journal-article',date:'2024-01',year:2024,doi:'10.0000/test'+i,rangeStatus:i===0?'outside':'',retracted:i===2}))
fs.writeFileSync(out+'/expected.json',JSON.stringify(sample))
context.dossier=[];saved=[];context.papers=sample;context.renderResults()
for(let i in sample)add(i).click()
await check('8 paper additions persisted',()=>assert.equal(saved.length,8))
context.dossierPatents=[{publicationNumber:'TEST001',dates:{publication:'2025-01-01',filing:'2024-01-01'},source:'Mock',retrieved:'2026-12-30'}]
for(let btn of [buttons['iv-csv'],buttons['iv-ris'],context.dlBtn])btn.click()
async function flush(){for(let [file,blob] of blobs)fs.writeFileSync(out+'/'+file,new Uint8Array(await blob.arrayBuffer()));blobs=[]}
await flush()
context.dossier=[];context.dossierPatents=[]
buttons['iv-csv'].click();buttons['iv-ris'].click()
await check('empty CSV/RIS blocked',()=>assert.equal(blobs.length,0))
for(let [term,expected] of [['   ',''],[' Ｐ６９９０５ ','P69905'],['بروتين هيموغلوبين ألفا','P69905'],['بيتا جلوبين','P68871'],['غير معروف',null],['هيموغلوبين','hemoglobin']])await check('lookup '+JSON.stringify(term),()=>assert.equal(resolveLookup(term).source,expected))
for(let k of [0,1,59,60,61,120,121,20000,20001])await check('synthetic text wrap '+k,()=>{let entry=exportSequence({id:'P00000',length:k,sequence:'X'.repeat(k)});if(!k||k>20000)return assert.equal(entry,null);let rows=entry.fasta.trim().split('\n').slice(1);assert.equal(rows.length,Math.ceil(k/60));assert.equal(rows.join(''),'X'.repeat(k))})
const profile={id:'P00000',name:'تجربة',sequence:'X'.repeat(61),length:61,fetchedAt:'2026-12-01T12:00:00Z'}
let actions=p=>context.exportPanel(p)?.children[2]?.children||[]
for(let b of actions(profile))if(b.id!=='export-copy')b.click()
await check('three export actions produce files',()=>assert.equal(blobs.length,3))
await flush()
for(let [desc,d] of [['missing',{sequence:''}],['invalid',{sequence:'1',length:1}],['length mismatch',{length:60}]])await check('profile prevents invalid FASTA and copy '+desc,()=>assert.ok(!actions({...profile,...d}).some(b=>['export-fasta','export-copy'].includes(b.id)&&!b.disabled)))
await check('invalid profile ID excluded',()=>assert.ok(!buildRecord({...profile,id:'BAD ID'})))
await check('unknown properties not serialized as zero',()=>assert.equal(buildRecord(profile).record.properties,null))
await check('pagination drops duplicates and stops',()=>assert.deepEqual(mergePage([first],[first,second,second,null,{}],'a','a'),{rows:[first,second],added:[second],nextCursor:null}))
Object.assign(context,{staticPath:'mock',URLSearchParams,AbortSignal,resolveLookup,mergePage,generation:0,propertyGeneration:0,seq:{},seqGeneration:0,filter:{},sequenceGuess:()=>false,render:noop,updateURL:noop,searchFocusGuard:()=>noop,scope:'all',PUBLIC_ACCESSION:/^P\d{5}$/})
vm.runInContext(section(gp.includes('let failedLookupId')?'let failedLookupId':'async function request(args)','async function select(',gp),context)
for(let [desc,fn,status] of [['timeout',()=>{throw {name:'TimeoutError'}},'timeout'],['network',()=>{throw Error()},'network'],['invalid',()=>({status:400}),'invalid'],['limited',()=>({status:429,headers:{get:()=>5}}),'limited'],['broken JSON',()=>({status:200,json(){throw Error()}}),'network'],['unavailable',()=>({status:503,json:()=>({status:'unavailable'})}),'failed']])await check('lookup '+desc,async()=>{context.fetch=fn;await context.search('P00000');assert.equal(context.phase,status)})
await check('lookup ignores previous response after blank query',async()=>{let release;context.fetch=()=>new Promise(r=>release=r);let a=context.search('P00000');await context.search('   ');release({status:200,json:()=>({status:'ok',candidates:[]})});await a;assert.equal(context.phase,'invalid');assert.equal(context.result,null)})
await check('lookup malformed candidate rejected',async()=>{context.fetch=()=>({status:200,json:()=>({status:'ok',candidates:[{reviewed:true}]})});await context.search('P00000');assert.equal(context.phase,'failed')})
fs.writeFileSync(out+'/checks.json',JSON.stringify(results,null,2))
console.log(results.length,results.filter(r=>!r.pass).map(r=>r.name))
if(process.env.EXTRA==='1'){
  const {more}=await import('./extra.mjs')
  await more({context,section,actions,profile,buildRecord,gp,add,remove,out,blobs:()=>blobs.splice(0),reset:rows=>{saved=[];context.papers=rows;context.dossier=[];context.renderResults()},stored:()=>saved})
}
