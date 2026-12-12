import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet} from '../functions/api/tariff.js';
test('only exact public lines are displayed and missing rates never become zero', async t => {
 const lookup = code => onRequestGet({request:new Request('https://example.org/api/tariff?code='+code)});
 const row={Number:'09/01/21/00/00',Desc:'Example',Taxes:['duty'],Instructions:['condition'],private:'omit'};
 const stub=t.mock.method(globalThis,'fetch',async()=>Response.json(row));
 for(const value of ['','0012345678','1234','0901210000%26x']) assert.equal((await lookup(value)).status,400);
 assert.equal(stub.mock.callCount(),0);
 const result=await (await lookup('0901210000')).json();
 assert.equal(result.private,undefined);
 assert.deepEqual(result.instructions,['condition']);
 assert.equal(stub.mock.calls[0].arguments[0],'https://www.customs.gov.eg/Services/TrfDetails?trfNumber=09/01/21/00/00&trfType=1');
 assert.equal((await lookup('0901110000')).status,422);
 row.Taxes=[];
 assert.equal((await lookup('0901210000')).status,422);
 stub.mock.mockImplementation(async()=>{throw Error('offline')});
 assert.equal((await lookup('0901210000')).status,502);
});

test('retry only a transport failure through the second official hostname',async t=>{
 const fetcher=t.mock.method(globalThis,'fetch',async()=>Response.json({
  Number:'09/01/21/00/00',Desc:'test',Taxes:['duty'],Instructions:[]
 }));
 fetcher.mock.mockImplementationOnce(async()=>{throw Error('connection failed')});
 const lookup=()=>onRequestGet({request:new Request('https://example.org/api/tariff?code=0901210000')});
 assert.equal((await lookup()).status,200);
 assert.deepEqual(fetcher.mock.calls.map(c=>new URL(c.arguments[0]).hostname),['www.customs.gov.eg','customs.gov.eg']);
 fetcher.mock.mockImplementation(async()=>new Response(null,{status:403}));
 assert.equal((await lookup()).status,502);
 assert.equal(fetcher.mock.callCount(),3);
});
