import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, safeUrl, createQueueEntry, transition, mockPay, aggregate, scenario, DEMO_ROWS } from './core.mjs';

test('illustrative estimate uses explicit synthetic fixture and piastre rounding',()=>{
  const r=estimate({item:'Widget',fixture:'demo_widget',goods:'9500',freight:'450',insurance:'50'});
  assert.equal(r.status,'illustrative_only'); assert.deepEqual(r.amountsEGP,{goods:9500,freight:450,insurance:50,customsValue:10000,duty:1000,vatBase:11000,vat:1540,charges:2540,landed:12540});
  assert.match(r.source,/Illustrative-only/);
});
test('unknown classification routes to review without calculation',()=>assert.equal(estimate({item:'Widget',fixture:'unsupported',goods:100,freight:0,insurance:0}).status,'manual_review'));
test('rejects malformed amounts and enormous values',()=>{
  for(const v of ['','  ',null,'-2','Infinity','1000000001','NaN','0xA','1e9','0.001']) assert.equal(estimate({item:'x',fixture:'demo_widget',goods:v,freight:0,insurance:0}).status,'manual_review');
});
test('URL handling permits only credential-free HTTPS and never retrieves it',()=>{
  assert.equal(safeUrl('https://example.org/x').valid,true);
  for(const u of ['http://example.org','javascript:alert(1)','https://a:b@example.org','not a URL']) assert.equal(safeUrl(u).valid,false);
  assert.equal(estimate({item:'x',fixture:'demo_widget',goods:10,freight:0,insurance:0,reference:'http://localhost'}).status,'manual_review');
});
test('review transition requires pending state and reason for flag',()=>{
  const e=createQueueEntry({item:'Unknown',fixture:'unsupported'});
  assert.equal(transition(e,'flag','').reason,'reason_required');
  const f=transition(e,'flag','missing docs'); assert.equal(f.entry.state,'flagged_demo');
  assert.equal(transition(f.entry,'approve').reason,'invalid_transition');
  assert.equal(transition(e,'approve').entry.state,'reviewed_demo');
});
test('aggregate and scenario are arithmetic only',()=>{
  assert.deepEqual(aggregate(DEMO_ROWS),{label:'SYNTHETIC DEMO ONLY',importCount:2,exportCount:1,importValueEGP:150000,exportValueEGP:80000});
  assert.equal(scenario(DEMO_ROWS,10).importValueAfterEGP,165000);
  assert.throws(()=>scenario(DEMO_ROWS,101),RangeError);
});

test('mock payment is review-gated, blocked for missing rates and idempotent',()=>{
 const pending=createQueueEntry({id:'74',item:'Known',fixture:'demo_widget',goods:'٩٥٠٠',freight:'450',insurance:'50'});
 assert.equal(mockPay(pending).ok,false);
 const reviewed=transition(pending,'approve').entry;
 const receipt=mockPay(reviewed);
 assert.deepEqual(receipt.entry.mockReceipt,{id:'SIM-74',amountEGP:2540,noFundsMoved:true});
 assert.equal(mockPay(receipt.entry).alreadyRecorded,true);
 const missing=transition(createQueueEntry({item:'unknown'}),'approve').entry;
 assert.equal(mockPay(missing).ok,false);
});
test('tariff source is distinct from a user product URL',()=>{
 const r=estimate({item:'x',fixture:'demo_widget',goods:'1.15',freight:'0',insurance:'0',reference:'https://example.test/item'});
 assert.equal(r.reference,'https://example.test/item');
 assert.equal(r.tariffSourceUrl,'https://www.customs.gov.eg/Services/Tarif');
 assert.equal(r.amountsEGP.duty,0.12);
});
