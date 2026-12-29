import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDeclaration } from '../lib/customs/check.mjs';
import { originAnswer } from '../lib/customs/origin.mjs';

const duty=(amount,status='applied')=>({component:'duty',status,amount,rate_text:'synthetic'});
const result=(components,missing=[],extra={})=>({ok:true,estimate:{currency:'XTS',components,missing,...extra}});
test('known duty including explicit zero remains comparable; unresolved VAT alone is not part of duty',()=>{
 for(const [a,declared,verdict] of [
  [result([duty(10)]),10,'match'],
  [result([duty(10)]),12,'differs'],
  [result([duty(0)]),0,'match'],
  [result([duty(10),duty(null,'not_applied')]),10,'match'],
  [result([duty(10),{component:'preferential',status:'not_applied',amount:null}]),10,'match'],
  [result([duty(10),{component:'vat',status:'needs_input',amount:null}],[{component:'vat',needs:'synthetic'}],{complete:false}),10,'match'],
 ]) assert.equal(checkDeclaration(a,declared).verdict,verdict);
});
test('missing or unpriced relevant duty cannot be compared to a known subtotal',()=>{
 const cases=[
  result([duty(10),duty(null,'needs_quantity')],[{component:'duty',needs:'synthetic quantity'}]),
  result([duty(10),duty(null,'base_not_stated')]),
  result([duty(10),duty(null)]),
  result([duty(10),duty('10')]),
  result([duty(10)],[{component:'duty',reason:'synthetic unknown'}]),
  result([duty(10)],[],{minimum_rule_unresolved:true}),
  result([duty(10),{component:'tariff-preference',status:'needs_input',amount:null}]),
  result([duty(10),{component:'preferential-tariff-quota',status:'applied',amount:2}]),
  result([duty(10)],[{component:'preferential',reason:'synthetic unknown'}]),
 ];
 for(const a of cases){const got=checkDeclaration(a,10);assert.equal(got.verdict,'cannot_check');assert.equal(got.why,'incomplete_duty');assert.equal(got.expected,undefined);}
 for(const a of [result([duty(null)]),result([]),{ok:true}]) assert.equal(checkDeclaration(a,0).verdict,'cannot_check');
});
const source=(states,scope='named-example')=>({ok:true,line:{components:[{component:'duty',origin_scope:scope,rate_text:'synthetic'}]},agreements:states.map(state=>({state,why:'synthetic '+state}))});
test('uncertain coverage stays cannot_say, and reasons travel with returned records',()=>{
 for(const state of ['unmapped','unverified_agreement','gatt','no_origin','future-unknown-state']){
 const got=originAnswer(source([state]),{origin:'XX'});assert.equal(got.verdict,'cannot_say');assert.equal(got.message,'synthetic '+state);assert.equal(got.agreements[0].state,state);
 }
 const mixed=originAnswer(source(['not_party','unmapped']),{origin:'XX'});assert.equal(mixed.verdict,'cannot_say');
});
test('documented positive, negative and no-preference branches unchanged; staged/partial preserve existing not-full policy',()=>{
 for(const [states,scope,want] of [
 [['full'],'named-example','qualifies'],
 [['applied','unverified_agreement'],'named-example','qualifies'],
 [['not_party'],'named-example','does_not_qualify'],
 [['none'],'named-example','does_not_qualify'],
 [['partial'],'named-example','does_not_qualify'],
 [['staged'],'named-example','does_not_qualify'],
 [[], 'as-published','no_preference_printed'],
 [[], 'named-example','cannot_say'],
 ]) assert.equal(originAnswer(source(states,scope),{origin:'XX'}).verdict,want);
});
