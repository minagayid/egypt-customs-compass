import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/homz/cases.js';
import { validateLabs, interpretLabs } from '../functions/api/homz/_lib.mjs';
import { readLabReport } from '../lib/homz/lab-report.mjs';

test('public lab entry is refused; isolated fictional interpretation preserves units and ambiguity EN and AR', async () => {
  let writes = 0, network = 0;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { network++; throw new Error('network forbidden in synthetic test'); };
  const env = {
    HOMZ_MODE: 'demo',
    HOMZ_KV: { get: async () => null, put: async () => { writes++; throw Error('unexpected write'); },
      delete: async () => { writes++; throw Error('unexpected deletion'); } }
  };
  try {
    const labs = [
      {name:'Hemoglobin',value:140,unit:'g/L',ref_low:120,ref_high:160},
      {name:'Glucose',value:5,unit:'mmol/L',ref_low:3.9,ref_high:5.5},
      {name:'Glucose',value:120,unit:'mg/dL'},
      {name:'Fasting glucose',value:90,unit:'mg/dL'},
      {name:'HbA1c',value:5,unit:'percent'},
      {name:'Platelets',value:250000,unit:'/µL',ref_low:150000,ref_high:400000},
      {name:'CRP',value:0.3,unit:'mg/dL'},
      {name:'Ferritin',value:50,unit:'µg/L'},
      {name:'Potassium',value:4,unit:'mEq/L'},
      {name:'Hemoglobin',value:140,unit:''},
      {name:'Hemoglobin',value:140,unit:'g/L',ref_low:120,ref_high:160,ref_unit:'g/dL'}
    ];
    const expected = ['normal','normal','unknown','normal','normal','normal','normal','normal','normal','unknown','unknown'];
    for (const lang of ['en','ar']) {
      const request = new Request('https://audit.example/api/homz/cases', {method:'POST',
        headers:{origin:'https://audit.example','content-type':'application/json'},
        body:JSON.stringify({intake:{story:lang==='ar'?'مثال اصطناعي فقط':'Synthetic fixture only.',age:'18-64',sex:'m',duration:'d2',severity:2},
          labs,lang,medicines:'defer',consent:{acknowledged:true}})});
      const response = await onRequestPost({request,env});
      assert.equal(response.status,403);
      const body = await response.json();
      assert.equal(body.error,'demo_read_only'); assert.equal(body.case,undefined);
      // Keep the original evidence assertions against the isolated fictional lab interpreter.
      const rows = interpretLabs(validateLabs(labs), {age:'18-64',sex:'m'}).rows;
      assert.deepEqual(rows.map(x=>x.flag),expected);
      assert.equal(rows[0].low,12);
      assert.equal(rows[1].report_interval.low,3.9);
    }
    assert.equal(writes,0);
    assert.equal(network,0);
  } finally { globalThis.fetch = previousFetch; }
});

test('public imported evidence is refused; isolated fictional comparison still abstains when unresolved', async () => {
 const report = await readLabReport({text:'Hb 140 g/L 120–160 g/dL\nHb 140 g/L Range: ?\nHb 140 g/L 120-\nHb 140 g/L 120-160 g/L'});
 const env={HOMZ_MODE:'demo',HOMZ_KV:{get:async()=>null,put:async()=>{throw Error('unexpected write')},delete:async()=>{throw Error('unexpected delete')}}};
 const previous=globalThis.fetch;
 globalThis.fetch=async()=>{throw Error('network forbidden')};
 try {
  for(const lang of ['en','ar']){
   const request = new Request('https://audit.example/api/homz/cases',{method:'POST',headers:{origin:'https://audit.example','content-type':'application/json'},
    body:JSON.stringify({intake:{story:lang==='ar'?'مثال اصطناعي فقط':'Synthetic fixture only.',age:'18-64',sex:'m',duration:'d2',severity:2},labs:report.rows,lang,medicines:'defer',consent:{acknowledged:true}})});
   const response=await onRequestPost({request,env});assert.equal(response.status,403);
   const body=await response.json();assert.equal(body.error,'demo_read_only');assert.equal(body.case,undefined);
   const rows=interpretLabs(validateLabs(report.rows),{age:'18-64',sex:'m'}).rows;
   assert.deepEqual(rows.map(r=>r.flag),['unknown','unknown','unknown','normal']);
   assert.equal(rows[0].report_interval_input.unit,'g/dL');assert.match(rows[1].report_interval_input.low,/^\[unread\]/);assert.equal(rows[3].report_interval.unit,'g/L');
  }
 } finally{globalThis.fetch=previous;}
});
