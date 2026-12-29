import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTextBudget } from '../functions/_lib/innovator-concepts.mjs';
const bytes = x => Buffer.byteLength(x,'utf8');
const item = (id,text) => ({id,title:id,text});
test('UTF-8 truncation reserves the complete ellipsis and reports exact sent bytes', () => {
  const result=applyTextBudget([item('a','abcdefgh')],{perDocument:5,aggregate:5});
  assert.equal(result.items[0].text,'ab…');
  assert.equal(result.trimmed[0].sent,5);
  assert.equal(bytes(result.items[0].text),5);
});
test('a byte budget smaller than an ellipsis never exceeds that budget', () => {
  for (const room of [0,1,2]) {
    const result=applyTextBudget([item('a','abcdefgh')],{perDocument:room,aggregate:room});
    assert.ok(bytes(result.items[0].text)<=room);
    assert.equal(result.trimmed[0].sent,bytes(result.items[0].text));
  }
});
test('multiple Arabic and emoji inputs stay within aggregate and per-document limits', () => {
  const items=[item('a','مرحبا بكم'),item('b','😀😀😀xyz'),item('c','مرحبا')];
  for (const aggregate of [1,2,3,4,5,9,13,21,24]) {
    const result=applyTextBudget(items,{perDocument:7,aggregate});
    assert.ok(result.items.every(x=>bytes(x.text)<=7));
    assert.ok(result.items.reduce((n,x)=>n+bytes(x.text),0)<=aggregate);
    assert.ok(result.items.every(x=>!x.text.includes('�')));
    assert.ok(result.trimmed.every(x=>x.sent===bytes(result.items.find(i=>i.id===x.id).text)));
  }
});
test('untrimmed text and original records remain unchanged',()=>{
 const input=[item('a','abc'),item('b','مرحبا')];
 const snapshot=structuredClone(input);
 const result=applyTextBudget(input,{perDocument:20,aggregate:20});
 assert.deepEqual(result.items,snapshot);
 assert.deepEqual(input,snapshot);
 assert.deepEqual(result.trimmed,[]);
});
