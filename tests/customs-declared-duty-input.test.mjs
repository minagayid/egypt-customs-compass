import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDeclaredDuty,onRequestPost} from '../functions/api/customs/check.js';

test('plain declared decimal values preserve explicit zero, grouping, locale digits and half-up cents',()=>{
 for(const [raw,expected] of [
  ['0',0],[0,0],['000.00',0],['10.075',10.08],[10.075,10.08],['0.005',0.01],
  ['12.3449',12.34],['12.345',12.35],['١٠٫٢٥',10.25],['۱۲٫۳۵',12.35],
  ['1,234.56',1234.56],['١٬٢٣٤٫٥٦',1234.56],['1 234.56',1234.56],
  ['1\u202f234.56',1234.56],[' 42.50 ',42.5],['1000000000',1e9],['999999999.999',1e9]
 ]) assert.equal(parseDeclaredDuty(raw),expected,String(raw));
});
const invalid=[undefined,null,'',' ','\u00a0','0x10','1e2','1e-3','-0.001','-2','+3','1,2','1,23.45','12 34','1.2.3','1_000','12 EGP','1,000 000','Infinity',Infinity,NaN,{},[],true,false,'1000000000.001',1000000001];
test('missing, ambiguous or outside-bound declared amounts refuse instead of silently coercing',()=>{
 for(const raw of invalid) assert.equal(parseDeclaredDuty(raw),null,String(raw));
});
const request=body=>new Request('https://example.invalid/api/customs/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
test('ordinary invalid inputs are refused before the estimate engine is needed',async()=>{
 for(const raw of invalid.filter(v=>v!==undefined)){
  const response=await onRequestPost({request:request({declared:{duty:raw}}),env:{}});
  const result=await response.json();
  assert.equal(response.status,400,String(raw));
  assert.equal(result.error.code,'declared_duty_required',String(raw));
 }
});
test('accepted declared value proceeds to the independent missing-line check, without a tariff read',async()=>{
 for(const raw of ['0','10.075','١٠٫٢٥','1,234.56',100]){
  const response=await onRequestPost({request:request({declared:{duty:raw}}),env:{}});
  const result=await response.json();assert.equal(response.status,400);assert.equal(result.error.code,'input_required',String(raw));
 }
});
