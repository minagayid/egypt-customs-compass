import test from 'node:test';
import assert from 'node:assert/strict';
import {validateLabs,interpretLabs} from '../functions/api/homz/_lib.mjs';
globalThis.document={documentElement:{lang:'en'}};
const render=await import('../atlas-homz/homzdoctor/render.js');
const intake={age:'18-64',sex:'m'};
const interpret=(r)=>interpretLabs(validateLabs([r]),intake).rows[0];
const lab=(name,value,unit,ref_low,ref_high,more={})=>({name,value,unit,ref_low,ref_high,...more});
test('synthetic Hb g/L compares with its own interval and returns same canonical scale',()=>{
 const r=interpret(lab('Hemoglobin',140,'g/L',120,160));
 assert.equal(r.flag,'normal');assert.equal(r.value_usual,14);assert.equal(r.low,12);assert.equal(r.high,16);
 assert.deepEqual(r.report_interval,{low:120,high:160,unit:'g/L'});
});
test('synthetic glucose mmol/L report compares in printed units (not mg/dL)',()=>{
 const r=interpret(lab('Glucose',5,'mmol/L',3.9,5.5));
 assert.equal(r.flag,'normal');assert.ok(Math.abs(r.value_usual-90.09)<1e-8);
 assert.ok(Math.abs(r.low-70.2702)<1e-8);assert.ok(Math.abs(r.high-99.099)<1e-8);
});
test('normalized count scale includes absolute microlitre counts without misclassifying x10^3/uL',()=>{
 for(const name of ['WBC','Platelets']){
  const val=name==='WBC'?7000:250000,lo=name==='WBC'?4000:150000,hi=name==='WBC'?11000:400000;
  const r=interpret(lab(name,val,'/µL',lo,hi));assert.equal(r.flag,'normal');assert.equal(r.value_usual,val/1000);
  assert.equal(interpret(lab(name,val/1000,'10^3/µL',lo/1000,hi/1000)).value_usual,val/1000);
 }
});
test('report reference comparisons do not round a real value across its printed bounds',()=>{
 for(const [value,flag] of [[5.51,'high'],[3.89,'low'],[5.5,'normal']])
  assert.equal(interpret(lab('Glucose',value,'mmol/L',3.9,5.5)).flag,flag);
});
test('missing or incompatible units abstain without attached made-up usual values',()=>{
 for(const unit of ['', 'furlongs']){
  const r=interpret(lab('Hemoglobin',140,unit,120,160));assert.equal(r.flag,'unknown');
  assert.equal(r.value_usual,null);assert.equal(r.low,null);assert.equal(r.high,null);assert.equal(r.given_unit,unit);
 }
});
test('invalid, partial or differently labelled reference is not silently replaced by typical range',()=>{
 for(const [lo,hi,extra] of [[160,120,{}],[120,'?',{}],[120,'',{}],[120,160,{ref_unit:'g/dL'}]]){
  const r=interpret(lab('Hemoglobin',140,'g/L',lo,hi,extra));
  assert.equal(r.flag,'unknown');assert.match(r.note,/report-range-invalid/);assert.equal(r.low,null);assert.equal(r.high,null);
 }
});
test('no permissive JS coercion of hexadecimal, booleans, arrays or exponent notation',()=>{
 for(const value of ['0x88','1e2',[140],true,{a:140}])
  assert.throws(()=>validateLabs([lab('Hemoglobin',value,'g/L',120,160)]),/not a number/);
});
test('reported original interval and markers survive edit, without double conversion',()=>{
 const r=interpret(lab('Hemoglobin',140,'g/L',120,160,{marker:'H'}));
 assert.deepEqual(render.labFieldsForEdit(r),{unit:'g/L',low:'120',high:'160',marker:'H'});
 const legacy={...r,report_interval:undefined,low:120,high:160,note:'converted+report-range+report-marks-high'};
 assert.deepEqual(render.labFieldsForEdit(legacy),{unit:'g/L',low:'120',high:'160',marker:'H'});
});
test('rendered ratio uses original source interval and explicit uncertainty',()=>{
 const r=interpret(lab('Hemoglobin',140,'g/L',120,160));
 const x=interpret(lab('Hemoglobin',140,'g/L',160,120));
 const html=render.renderCase({id:'synthetic',status:'waiting',created_at:'2026-12-26T00:00:00Z',intake:{age:'18-64',sex:'m',story:'synthetic case'},labs:{rows:[r,x],counts:{high:0,low:0,normal:1,unknown:1}},images:[]},{});
 assert.match(html,/120–160[\s\S]{0,70}g\/L/);assert.match(html,/Reference interval is incomplete or inconsistent/);
});
test('mismatching printed unit survives edit and still cannot compare',()=>{
 const r=interpret(lab('Hemoglobin',140,'g/L',120,160,{ref_unit:'g/dL'}));
 const fields=render.labFieldsForEdit(r);
 assert.deepEqual(fields,{unit:'g/L',low:'120',high:'160',marker:'',refUnit:'g/dL'});
 assert.equal(interpret(lab('Hemoglobin',140,fields.unit,fields.low,fields.high,{ref_unit:fields.refUnit})).flag,'unknown');
});
test('sex-dependent one-sided interval does not guess when sex is blank',()=>{
 const result=interpretLabs(validateLabs([{name:'ALT',value:'48',unit:'U/L'}]),{age:'18-64',sex:''}).rows[0];
 assert.equal(result.flag,'unknown');assert.equal(result.note,'sex-range');
 assert.deepEqual(result.range_m,{low:null,high:56});
});
test('all report numeric values remain unchanged when valid interval uses Arabic digits',()=>{
 const r=interpret(lab('Hemoglobin','١٤٠','g/L','١٢٠','١٦٠'));
 assert.equal(r.flag,'normal');assert.equal(r.value,140);assert.equal(r.report_interval.low,120);
});

test('source units stay blank in export rather than borrowing the canonical label',()=>{
 const r=interpret(lab('Hemoglobin',140,'',120,160));
 assert.equal(r.unit,'g/dL');assert.equal(r.given_unit,'');assert.equal(r.value_usual,null);
 const payload=render.casePayload({intake:{},labs:{rows:[r]}});
 assert.equal(payload.labs[0].unit,'');
 assert.equal(render.casePayload({intake:{},labs:{rows:[{name:r.name,value:r.value,unit:'g/L'}]}}).labs[0].unit,'g/L');
});

test('missing interval and source unit do not acquire a canonical unit in EN or AR',async()=>{
 const rows=[interpret({name:'Hemoglobin',value:140,unit:''}),interpret(lab('Hemoglobin',140,'g/L',160,120)),interpret({name:'Fasting glucose',value:95,unit:''})];
 try {
  for(const locale of ['en','ar']){
   globalThis.document.documentElement.lang=locale;
   const ui=await import('../atlas-homz/homzdoctor/render.js?missing-unit-'+locale);
   const html=ui.renderCase({id:'synthetic',status:'waiting',intake:{age:'18-64',sex:'m'},labs:{rows,counts:{high:0,low:0,normal:0,unknown:3}},images:[]},{});
   const entries=[...html.matchAll(/<tr><th scope="row">(?:Hemoglobin|Fasting glucose)<\/th>[\s\S]*?<\/tr>/g)].map(m=>m[0]);
   assert.equal(entries.length,3);
   for(const row of entries) assert.match(row,/<td class="mono">— <span class="sub"><\/span><\/td>/);
   assert.doesNotMatch(entries[0],/g\/dL/);
   assert.doesNotMatch(entries[1],/g\/dL/);
   assert.match(entries[1],locale==='en'?/Conversion to the usual unit was calculated/:/تم حساب التحويل إلى الوحدة المعتادة/);
   assert.doesNotMatch(entries[2],/mg\/dL|صائم<\/span>|fasting<\/span>/);
  }
 } finally {globalThis.document.documentElement.lang='en';}
});
