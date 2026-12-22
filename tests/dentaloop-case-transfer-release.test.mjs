import {readFileSync,existsSync} from 'node:fs';
import {createHash, webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const source=(f)=>readFileSync(new URL('../atlas-dentaloop/lab/'+f,import.meta.url),'utf8');
const context={crypto:webcrypto,TextEncoder};
runInNewContext(source('lab-order.js'),context);
runInNewContext(source('practice-transfer.js'),context);
const p=context.DentaPracticeTransfer,o=context.DentaLabOrder,limit=50*1024*1024;
const chart={system:'fdi',permanent:true,indication:'bridge',teeth:[13,12,11]};
const design={indication:'bridge',material:'zirconia',units:[{fdi:11,role:'abutment'},{fdi:12,role:'pontic'},{fdi:13,role:'abutment'}]};
const mesh=new Blob(['synthetic-a']),other=new Blob(['synthetic-b']);
const sha=createHash('sha256').update('synthetic-a').digest('hex');
const good=()=>p.pack(chart,design,{bytes:mesh.size,sha256:sha},o,limit);
for (const root of ['../atlas-dentaloop/lab/', '../atlas-dentaloop/ar/lab/']) {
 const url=(file)=>new URL(root+file,import.meta.url);
 test(root+' uses the practice adapter, never the legacy helper',()=>{
  const html=readFileSync(url('index.html'),'utf8');
  assert.doesNotMatch(html,/denta-case-file|dl-case-(?:export|input)/);
  assert.equal(existsSync(url('denta-case-file.js')),false);
  assert.match(html,/dentaloop\/lab\/practice-transfer\.js/);
  // The page is per locale; the script it loads is one file for every language.
  assert.match(readFileSync(new URL('../atlas-dentaloop/lab/denta.js', import.meta.url),'utf8'),
    /dentaloop-stl-file-receipt\.json/);
 });
}
test('v2 roundtrip preserves FDI/unit association, no raw scans and no identifying fields',async()=>{
 const serialized=JSON.stringify(await good());
 const reloaded=await p.unpack(serialized,o,limit);
 assert.deepEqual(Array.from(reloaded.chart.teeth),[11,12,13]);
 assert.equal(reloaded.design.units[1].role,'pontic');
 assert.equal(reloaded.scan.sha256,sha);
 assert.doesNotMatch(serialized,/name|address|notes|contact|synthetic/);
});
test('requires exact scan bytes; renamed same bytes remain valid',async()=>{
 const scan={bytes:mesh.size,sha256:sha};
 assert.equal(await p.match(mesh,scan,limit),true);
 assert.equal(await p.match(other,scan,limit),false);
 assert.equal(await p.match(mesh,scan,1),false);
});
test('rejects legacy, oversized, corrupt, extraneous and inconsistent practice files',async()=>{
 for(const v of ['x',' '.repeat(p.maxCaseBytes+1),'{"format":"dentaloop.case","version":1}'])await assert.rejects(()=>p.unpack(v,o,limit));
 for(const edit of [d=>d.data.design.material='pmma',d=>d.data.design.pickup_address='Private',d=>d.data.chart.teeth=[11,11,13],d=>d.data.design.units[0].fdi=21,d=>d.data.design.units[0].role='private',d=>d.data.scan.bytes=limit+1,d=>d.data.chart.indication='crown']){
  const d=JSON.parse(JSON.stringify(await good()));edit(d);
  await assert.rejects(()=>p.unpack(JSON.stringify(d),o,limit));
 }
});
