import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeLine} from '../lib/customs/estimate.mjs';

test('a publisher retrieval snapshot is not an effective date, independent of its rates',()=>{
  const input={code:'0901110000',effective_from:'2026-12-17',components:[
    {component:'duty',rate_bps:0,eligibility_note:'No per-line effective date is printed by the source.'},
    {component:'vat',rate_bps:1400,eligibility_note:'No per-line effective date is printed by the source.'},
  ]};
  const described=describeLine(input);
  assert.equal(described.effective_from,null);
  assert.equal(described.retrieved_on,'2026-12-17');
  assert.deepEqual(described.components.map(c=>c.rate_percent),['0%','14%']);
  const dated=describeLine({...input,components:[{component:'duty',rate_bps:300,eligibility_note:'Legally effective date stated.'}]});
  assert.equal(dated.effective_from,'2026-12-17');
  assert.ok(!('retrieved_on' in dated));
});
test('client isolates the snapshot date, distinguishes status and omits unstated CSV effective date',()=>{
 const s=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
 const f=(name)=>s.slice(s.indexOf('  function '+name+'(')).split('\n  }')[0]+'\n  }';
 const fn=new Function('LANG','L','fmt','esc','today',[...['snapshotCopy','lookupSnapshotRow','whenText','keepDates','whenHtml'].map(f),'return {whenHtml,snapshotCopy}'].join('\n'));
 for(const lang of ['en','ar','de','fr','es','ru','hi','zh-Hans']){
   const {whenHtml,snapshotCopy}=fn(lang,(k,fb)=>fb,(t,data)=>t.replace(/\{(\w+)\}/g,(_,k)=>data[k]),x=>x,'2100-01-01');
   const row={jurisdiction:'EG',eligibility_note:'no per-line effective date',effective_from:'2026-12-17'};
   assert.match(whenHtml(row), /<bdi dir="ltr"[^>]+>2026-12-17<\/bdi>/);
   assert.ok(snapshotCopy(3).length>6);
   assert.match(whenHtml({...row,jurisdiction:'US'}),/^In force/);
 }
 assert.match(s,/eff:\s*lookupSnapshot\s*\?\s*''\s*:/);
});
