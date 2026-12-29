import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRecord} from '../atlas-genopedia/record-export.mjs';
const experimental={status:'ok',id:'1ABC',methods:['X-ray']};
const predicted={status:'ok',entry:'AF-P12345-F1',mean:80};
const profile={id:'P12345',name:'Fictional record',fetchedAt:'2026-12-01T00:00:00Z'};
const options={now:new Date('2026-12-02T00:00:00Z')};
const exportRecord=fields=>buildRecord({...profile,...fields},options);
const rcsb='https://www.rcsb.org/structure/1ABC';
const af='https://alphafold.ebi.ac.uk/entry/P12345';
function sources(entry){return JSON.parse(entry.json).sources.filter(x=>x.type==='structure');}
test('both displayed structure records retain distinct provider addresses and attribution in JSON and text',()=>{
 const entry=exportRecord({experimental,predicted});const rows=sources(entry);
 assert.deepEqual(rows.map(x=>[x.name,x.url]),[['RCSB PDB',rcsb],['AlphaFold DB',af]]);
 for(const row of rows){assert.equal(row.retrieved,'2026-12-01T00:00:00Z');assert.equal(row.version.state,'not-reported-by-source');}
 assert.ok(entry.text.includes('structure: RCSB PDB, '+rcsb));
 assert.ok(entry.text.includes('structure: AlphaFold DB, '+af));
});
test('one displayed structure never claims the absent provider supplied it',()=>{
 for(const [fields,name,url,absent] of [[{experimental},'RCSB PDB',rcsb,'AlphaFold DB'],[{predicted},'AlphaFold DB',af,'RCSB PDB']]){
 const entry=exportRecord(fields);const rows=sources(entry);
 assert.deepEqual(rows.map(x=>[x.name,x.url]),[[name,url]]);
 assert.ok(entry.text.includes('structure: '+name+', '+url));
 assert.ok(!entry.text.includes('structure: '+absent+','));
 }
});
test('no displayed structure yields no structure source record',()=>{
 const entry=exportRecord({experimental:{status:'unavailable'},predicted:{status:'unavailable'}});
 assert.deepEqual(sources(entry),[]);
 assert.ok(!entry.text.includes('- structure:'));
});
