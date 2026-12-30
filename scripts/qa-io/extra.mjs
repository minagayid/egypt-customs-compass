import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
export async function more({context:c,section,actions,profile,buildRecord,gp,add,remove,out,blobs,reset,stored}){
 const checks=[],artifacts=[]
 async function test(name,fn){try{await fn();checks.push({name,pass:true})}catch(error){checks.push({name,pass:false,reason:error.message.slice(0,150)})}}
 for(const n of [19999,20000,20001]){
   await test('full export panel '+n,async()=>{
     const p={...profile,length:n,sequence:'X'.repeat(n)}
     const buttons=actions(p)
     blobs()
     for(const b of buttons)if(!b.disabled&&b.id!=='export-copy')b.click()
     const files={}
     for(const [name,blob] of blobs()){
       const text=await blob.text()
       files[name.split('.').pop()]=text
       artifacts.push({n,name,bytes:blob.size,sha256:createHash('sha256').update(text).digest('hex')})
     }
     const record=JSON.parse(files.json)
     assert.equal(record.protein.length,n)
     assert.equal(record.protein.accession,p.id)
     assert.ok(files.txt.includes('Length: '+n+' aa'))
     assert.equal(!!buttons.find(b=>b.id==='export-copy').disabled,n>20000)
     if(n<=20000){
       assert.equal(record.sequence.residues,p.sequence)
       const [head,note,...chunks]=files.fasta.trim().split('\n')
       assert.match(head,/^>P00000 /)
       assert.ok(head.includes('length='+n+' '))
       assert.match(note,/^; /)
       assert.equal(chunks.length,Math.ceil(n/60))
       assert.ok(chunks.every((s,i)=>s.length===(i===chunks.length-1?n%60:60)))
       assert.equal(chunks.join(''),p.sequence)
     }else{
       assert.equal(files.fasta,undefined)
       assert.equal(record.sequence,null)
       assert.equal(record.sequenceMatch,null)
       assert.ok(!files.txt.includes('available as a separate FASTA'))
       assert.match(files.txt,/omitted/i)
     }
   })
 }
 const missing={id:'P00000'}
 await test('missing retrieval timestamp stays unknown',()=>{
   const r=buildRecord(missing)
   assert.equal(r.record.retrieved,null)
   assert.ok(r.record.sources.every(s=>s.retrieved===null))
   assert.ok(r.record.exportedAt)
   assert.doesNotMatch(r.text,/Retrieved \d{4}|\bnull\b/)
 })
 await test('missing record metadata stays unknown',()=>{
   const r=buildRecord(missing).record
   for(const k of ['length','name','massDa','organism'])assert.equal(r.protein[k],null)
   assert.equal(r.sequence,null);assert.equal(r.properties,null)
   assert.ok(!Object.hasOwn(r.protein,'reviewed'))
 })
 await test('missing prediction does not imply outage',()=>assert.doesNotMatch(buildRecord(missing).text,/did not answer/))
 await test('unknown variant totals and unavailable fields shown as unknown',()=>{
   const r=buildRecord({...missing,variants:{status:'ok',shown:[]},predicted:{status:'ok'}})
   assert.equal(r.record.variants.total,null);assert.equal(r.record.variants.totalState,'unknown')
   assert.doesNotMatch(r.text,/\b(null|undefined)\b/)
 })
 for(const d of [{length:null},{sequence:null},{length:undefined}]){
   await test('missing '+Object.keys(d)[0]+' '+String(Object.values(d)[0]),()=>{
     const r=buildRecord({...profile,...d})
     assert.equal(r.record.sequence,null);assert.equal(r.fasta,'')
     assert.ok(r.record.protein.accession)
   })
 }
 Object.assign(c,{append:(p,items)=>p.children.push(...items.filter(Boolean)),view3d:null,view3dRna:null,noteSourceAnswered:()=>{}})
 vm.runInContext(section('async function select(','/* The predicted model is drawn',gp)+'\nfunction statusBlock(){'+section("  const status=el('div',{class:'lookup-status'",'  const choose=phase===',gp)+'return status}',c)
 const response=data=>({ok:true,status:200,json:async()=>data})
 const ok={status:'ok',total:2,candidates:['P00001','P00002'].map(id=>({id,reviewed:true,genes:[],name:'Reference '+id}))}
 const retry=()=>c.statusBlock().children.find(k=>k?.tag==='button')
 for(const [name,first,state] of [['network',()=>{throw Error('offline')},'network'],['timeout',()=>{throw {name:'TimeoutError'}},'timeout'],['malformed JSON',()=>({json(){throw Error()}}),'network'],['rate limit',()=>({status:429,headers:{get:()=>1}}),'limited'],['missing service',()=>response({status:'unavailable'}),'failed']]){
   await test('retry name after '+name,async()=>{
     const calls=[]
     c.fetch=url=>{calls.push(url);return calls.length===1?first():response(ok)}
     await c.search('P00000')
     assert.equal(c.phase,state)
     assert.equal(c.result,null);assert.equal(calls.length,1)
     assert.ok(retry(),'Retry control absent')
     retry().click();await new Promise(setImmediate)
     assert.equal(calls.length,2);assert.equal(calls[0],calls[1])
     assert.equal(c.phase,'choose');assert.equal(c.result.candidates.length,2)
   })
 }
 await test('retry a failed explicit selection rather than a different previous query',async()=>{
   c.fetch=()=>response(ok);await c.search('P00000')
   const calls=[]
   c.fetch=url=>{calls.push(url);if(calls.length===1)throw Error();return response({status:'ok',id:'P00002'})}
   await c.select('P00002');assert.equal(c.phase,'network')
   assert.ok(retry(),'No retry for record')
   retry().click();await new Promise(setImmediate)
   assert.equal(calls.length,2);assert.equal(calls[0],calls[1])
   assert.equal(c.profile.id,'P00002');assert.equal(c.phase,'profile')
 })
 await test('no retry for empty input',async()=>{await c.search('');assert.equal(c.phase,'invalid');assert.equal(retry(),undefined)})
 await test('no retry for 400',async()=>{c.fetch=()=>({status:400});await c.search('P00000');assert.equal(c.phase,'invalid');assert.equal(retry(),undefined)})
 await test('stale error cannot override fresh choices',async()=>{
   let fail;c.fetch=()=>new Promise((_,reject)=>fail=reject)
   const older=c.select('P00002')
   c.fetch=()=>response(ok);await c.search('P00000')
   fail(Error());await older
   assert.equal(c.phase,'choose');assert.equal(c.result.candidates.length,2);assert.equal(retry(),undefined)
 })
 const a={id:'123',source:'Register A',title:'A',doi:'',url:'https://example.invalid/a'}
 for(const [name,left,right,count] of [
   ['same local id, distinct sources',a,{...a,source:'Register B',url:'https://example.invalid/b'},2],
   ['same local id, distinct sources without URLs',{...a,url:''},{...a,source:'Register B',url:''},2],
   ['same local id, same source',a,{...a,title:'Revised'},1],
   ['same DOI across two registers',{...a,doi:'10.0000/a'},{...a,source:'Register B',doi:'10.0000/A'},1],
   ['distinct IDs within same register',a,{...a,id:'124'},2],
   ['same title only in distinct registers',{...a,id:'',url:''},{...a,id:'',url:'',source:'Register B'},2],
   ['same URL with no id',{...a,id:''},{...a,id:'',title:'Revised'},1]
 ]){
   await test('dossier '+name,()=>{
     reset([left,right]);add(0).click();add(1).click()
     assert.equal(stored().length,count)
     c.renderResults();assert.ok(add(0).disabled&&add(1).disabled)
     remove(0).click();assert.equal(stored().length,count-1)
     assert.ok(!add(0).disabled)
     if(count===2){assert.ok(add(1).disabled);assert.equal(stored()[0].register,right.source)}
   })
 }
 const result={total:checks.length,passed:checks.filter(r=>r.pass).length,failed:checks.filter(r=>!r.pass).map(r=>r.name),checks,artifacts}
 fs.writeFileSync(out+'/extra.json',JSON.stringify(result,null,2))
 console.log(out,result.passed,result.total,result.failed)
 if(process.env.REQUIRE_EXTRA==='1'&&result.failed.length)process.exitCode=1
}
