import {test} from 'node:test'
import assert from 'node:assert/strict'
import {futureDated,validatePaperSearch,searchPapers} from '../functions/_lib/innovator-papers.mjs'
const clock=new Date('2026-06-20T23:59:59Z')
for(const [date,flag] of [['2026-06-20',false],['2026-06-21',true],['2026-07',true],['2026-06',false],['2027',true],['2026',false],['2081',true],['2114',true],['2024-02-29',false],['',false]]){
 test('paper date '+date,()=>assert.equal(futureDated({date},clock),flag))
}
test('year without date',()=>assert.equal(futureDated({year:2027},clock),true))
test('rollover',()=>assert.equal(futureDated({date:'2027-01-01'},new Date('2027-01-01T00:00:00Z')),false))
for(const to of ['', '2026-12-30']){
 test('solar desalination mock, end '+to,async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-30T00:00:00Z')})
 const params=validatePaperSearch({query:'solar desalination',to})
 assert.equal(params.sort,'rel')
 const items=['Basketball','Solar energy','Solar desalination','Solar desalination delayed','Solar desalination future','Solar desalination far','Solar desalination invalid'].map((title,i)=>({DOI:'10.1000/synth'+i,title:[title],published:{'date-parts':[[[2026,2026,2024,2027,2028,2081,2114][i],1,1]]},type:'journal-article'}))
 const stub=async url=>new URL(url).hostname==='api.crossref.org'?Response.json({status:'ok',message:{items,'total-results':items.length}}):new Response('',{status:503})
 const r=await searchPapers(params,stub)
 assert.deepEqual(r.rows.map(x=>x.title),['Solar desalination'])
 assert.equal(r.futureDropped,4)
 assert.equal(r.relevanceDropped,2)
 })
}
