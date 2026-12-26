import test from 'node:test';
import assert from 'node:assert/strict';
import {gateRows,wordsOf,readReportImage} from '../lib/homz/lab-ocr.mjs';
import {parseLabRows,parseLabLine,readLabReport} from '../lib/homz/lab-report.mjs';
const box={x0:1,y0:2,x1:20,y1:10};
const word=(text,lineId,confidence=98,bbox=box)=>({text,lineId,confidence,bbox});
const row=(name,value,unit='mg/dL')=>({name,value,unit});
const line=(id,text)=>text.split(' ').map(x=>word(x,id));
test('a value on an unrelated report line never authenticates the selected test',()=>{
 const result=gateRows([row('Glucose',96)],[...line(0,'Urea 96 mg/dL'),...line(1,'Glucose 76 mg/dL')]);
 assert.equal(result.rows[0].value,null);
});
test('same number and wrong unit are not evidence for a row',()=>{
 assert.equal(gateRows([row('Glucose',96) ],line(0,'Glucose 96 mmol/L')).rows[0].value,null);
});
test('only unique row-bound token with an actual box is used',()=>{
 assert.equal(gateRows([row('Glucose',96)],line(0,'Glucose 96 mg/dL 96 - 100')).rows[0].value,null);
 const noBox=line(0,'Glucose 96 mg/dL');noBox[1].bbox=null;
 assert.equal(gateRows([row('Glucose',96)],noBox).rows[0].value,null);
 assert.equal(gateRows([row('Glucose',96)],line(0,'Glucose 96 mg/dL')).rows[0].value,96);
});
test('low-confidence name/unit makes row uncertain even if numeric word is high-confidence',()=>{
 const w=line(0,'Glucose 96 mg/dL');w[0].confidence=35;
 assert.equal(gateRows([row('Glucose',96)],w).rows[0].value,null);
});
test('raw word without line association cannot produce trusted measurement',()=>{
 assert.equal(gateRows([row('Glucose',96)],[{text:'96',confidence:99,bbox:box}]).rows[0].value,null);
});
test('unread OCR or conflicting reference interval cannot be silently confirmed',()=>{
 const w=line(0,'Glucose 96 mg/dL 70 - 100');
 assert.equal(gateRows([{...row('Glucose',96),ref_low:70,ref_high:199}],w).rows[0].value,null);
});
test('overflow values are reported and a range for a discarded row never alters preceding row',()=>{
 const text='Glucose 96 mg/dL\nUrea 28 mg/dL\nRange: 15 - 40';
 const got=parseLabRows(text,{limit:1});
 assert.equal(got.rows[0].ref_low,undefined);
 assert.ok(got.overflow.some(x=>x.text.includes('Urea')));
 assert.ok(got.unread.some(x=>x.text.includes('Range')));
});
test('scientific and ambiguous grouped tokens are refused instead of partial numeric parse',()=>{
 assert.equal(parseLabLine('Glucose 1e3 mg/dL'),null);
 assert.equal(parseLabLine('Platelets 1,234,567 count'),null);
 assert.equal(parseLabLine('Glucose 96 mg/dL').value,96);
});
test('text read without parsed rows returns no_rows and retains unread diagnostics',async()=>{
 const got=await readLabReport({text:'Glucose <5 mg/dL'});
 assert.equal(got.ok,false);assert.equal(got.reason,'no_rows');
 assert.ok(got.unread.some(x=>x.text.includes('Glucose')));
});
test('unparsed Arabic numeric line and overflow two-line test keep their labels',()=>{
 const got=parseLabRows('Glucose 96 mg/dL\nUrea\nResult: 28 mg/dL\nالكرياتينين <٥ mg/dL',{limit:1});
 assert.ok(got.overflow.some(x=>/Urea 28/.test(x.text)));
 assert.ok(got.unread.some(x=>/الكرياتينين/.test(x.text)));
});

test('explicit printed range unit survives same-line and detached-pair text import',async()=>{
 for(const text of ['Hb 140 g/L 120–160 g/dL','Hb 140 g/L\nReference range: 120-160 g/dL','Hb 140 g/L\nالمدى المرجعي: 120-160 g/dL']){
  const [r]=(await readLabReport({text})).rows;
  assert.deepEqual([r.value,r.unit,r.ref_low,r.ref_high,r.ref_unit],[140,'g/L',120,160,'g/dL']);
 }
});
test('unsupported or partial interval cannot disappear into default-range comparison',()=>{
 for(const text of ['Hb 140 g/L 120-','Hb 140 g/L Range: ?','Hb 140 g/L 120-160 g / dL','Hb 140 g/L 1,234–1,500']){
  const r=parseLabLine(text);assert.equal(r.ref_uncertain,true);assert.match(r.ref_low,/^\[unread\]/);assert.ok(r.ref_text);
 }
 const r=parseLabRows('Hb 140 g/L\nRange: ???').rows[0];assert.equal(r.ref_uncertain,true);assert.match(r.ref_low,/^\[unread\]/);
 const detached=parseLabRows('Hb 140 g/L\nheader\nRange: 120-160');
 assert.ok(detached.unread.some(x=>x.reason==='detached_reference'));
 const conflicting=parseLabRows('Hb 140 g/L 120-160\nRange: 10-20');
 assert.equal(conflicting.rows[0].ref_uncertain,true);assert.ok(conflicting.unread.some(x=>x.reason==='conflicting_reference'));
});
test('OCR ref-unit match is exact and mismatched evidence never becomes a default range',()=>{
 const r={name:'Hb',value:140,unit:'g/L',ref_low:120,ref_high:160,ref_unit:'g/dL'};
 const w=line(0,'Hb 140 g/L 120-160 g/L');
 const out=gateRows([r],w).rows[0];assert.equal(out.value,null);assert.ok(out.ref_uncertain);assert.match(out.ref_low,/^\[unverified\]/);
 const same=gateRows([r],line(0,'Hb 140 g/L 120-160 g/dL')).rows[0];assert.equal(same.value,140);assert.equal(same.ref_unit,'g/dL');
});

test('a minus sign on a printed range is not swallowed as label punctuation',()=>{
 assert.equal(parseLabLine('Hb 140 g/L Range -5 to 10').ref_low,-5);
 assert.equal(parseLabLine('Hb 140 g/L Range - 5 to 10').ref_uncertain,true);
});
