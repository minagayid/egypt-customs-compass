import test from 'node:test';
import assert from 'node:assert/strict';
import {validateLabs,interpretLabs} from '../functions/api/homz/_lib.mjs';
globalThis.document={documentElement:{lang:'en'}};
const render=await import('../atlas-homz/homzdoctor/render.js');
const intake={age:'18-64',sex:'m'};
const row=(name,value,unit,extra={})=>interpretLabs(validateLabs([{name,value,unit,...extra}]),intake).rows[0];
test('explicit HbA1c names are recognized as a distinct analyte',()=>{
 for(const name of ['Hemoglobin A1c','Haemoglobin A1c','Hb A1c','Hgb A1c','Hb-A1c','HbA1c','A1c','Glycated hemoglobin','Glycated haemoglobin','Hemoglobin A1c (HbA1c)','Hemoglobin A1c/Hemoglobin.total in Blood','سكر تراكمي','السكر التراكمي','سُكّر تراكمي']){
  const r=row(name,5,'%');assert.equal(r.key,'hba1c',name);assert.equal(r.value_usual,5,name);
 }
});
test('unsupported variants and compound names never fall back to total Hb',()=>{
 for(const name of ['Hemoglobin A2','Hemoglobin F','Hb S','free hemoglobin','Hemoglobin electrophoresis','Hb / A1c','Hemoglobin A1c and Hemoglobin','Hemoglobin A1c / estimated average glucose','HbA1c (IFCC)','HbA1c panel','Hemoglobin A1c ratio (unknown assay)']){
  const r=row(name,5,'%');assert.equal(r.key,null,name);assert.equal(r.flag,'unknown');assert.equal(r.value_usual,null);
 }
});
test('similar names from other specimen types or subassays stay visible but unclassified',()=>{
 for(const [name,unit] of [['urine glucose','mg/dL'],['urine creatinine','mg/dL'],['urine sodium','mmol/L'],['WBC urine','/uL'],['WBC neutrophils','10^9/L'],['platelet distribution width','%'],['CRP (high sensitivity)','mg/L'],['hs-CRP','mg/L'],['CSF glucose','mg/dL'],['creatinine clearance','mL/min'],['ALT / AST','U/L'],['هرمون الغدة','mIU/L'],['انزيمات الكبد','U/L']]){
  const r=row(name,5,unit,{ref_low:1,ref_high:8,marker:'H'});assert.equal(r.key,null,name);assert.equal(r.flag,'unknown');assert.equal(r.name,name);assert.equal(r.report_marker,'high');
 }
});
test('exact documented common labels continue to resolve',()=>{
 for(const [name,key,unit] of [['Hemoglobin (Hb)','hemoglobin','g/dL'],['Total haemoglobin','hemoglobin','g/dL'],['Hemoglobin [Mass/volume] in Blood','hemoglobin','g/dL'],['  WBC  ','wbc','10^9/L'],['White blood cell count','wbc','10^9/L'],['White blood cells count','wbc','10^9/L'],['Serum creatinine','creatinine','mg/dL'],['Creatinine, serum','creatinine','mg/dL'],['C-reactive protein','crp','mg/L'],['C‑reactive protein','crp','mg/L'],['Platelet count','platelets','10^9/L'],['هيموغلوبين','hemoglobin','g/dL'],['ألانين أمينوترانسفيراز','alt','U/L']]){
  assert.equal(row(name,5,unit).key,key,name);
 }
});
test('unqualified or random glucose never inherits the fasting reference',()=>{
 for(const name of ['Glucose','Blood glucose','Plasma glucose','Random glucose','Random plasma glucose','Postprandial glucose','جلوكوز','سكر عشوائي']){
  const r=row(name,120,'mg/dL');assert.equal(r.key,'glucose',name);assert.equal(r.flag,'unknown',name);assert.equal(r.low,null);assert.equal(r.high,null);assert.equal(r.interval_label,'');assert.equal(r.note,'fasting-status-required',name);
 }
});
test('explicit fasting labels and source-supplied interval remain separate',()=>{
 for(const name of ['Fasting glucose','Fasting plasma glucose','FBG','FPG','سكر صائم']){
  const r=row(name,90,'mg/dL');assert.equal(r.key,'glucose');assert.equal(r.flag,'normal');assert.equal(r.interval_label,'fasting');
 }
 const supplied=row('Glucose',120,'mg/dL',{ref_low:80,ref_high:150});
 assert.equal(supplied.flag,'normal');assert.equal(supplied.interval_label,'');assert.match(supplied.note,/report-range/);
});
test('unsupported HbA1c unit is not reinterpreted as Hb',()=>{
 const r=row('HbA1c',35,'mmol/mol');assert.equal(r.key,'hba1c');assert.equal(r.flag,'unknown');assert.equal(r.value_usual,null);
});
test('unknown glucose context has an English explanation, not an auto classification',()=>{
 const r=row('Glucose',120,'mg/dL');
 const html=render.renderCase({id:'synthetic',status:'waiting',created_at:'2026-12-26T00:00:00Z',intake:{age:'18-64',sex:'m',story:'synthetic'},labs:{rows:[r],counts:{high:0,low:0,normal:0,unknown:1}},images:[]},{});
 assert.match(html,/Fasting status was not specified/);
 assert.match(html,/data-flag="unknown"/);
});

test('Arabic render explains non-fasting uncertainty',async()=>{
 globalThis.document.documentElement.lang='ar';
 const ar=await import('../atlas-homz/homzdoctor/render.js?alias-ar');
 const r=row('سكر عشوائي',120,'mg/dL');
 const html=ar.renderCase({id:'synthetic',status:'waiting',created_at:'2026-12-26T00:00:00Z',intake:{age:'18-64',sex:'m',story:'synthetic'},labs:{rows:[r],counts:{high:0,low:0,normal:0,unknown:1}},images:[]},{});
 assert.match(html,/لم يُستخدم مدى الصيام الافتراضي/);
 assert.match(html,/data-flag="unknown"/);
 globalThis.document.documentElement.lang='en';
});
