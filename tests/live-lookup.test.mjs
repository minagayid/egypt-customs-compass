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
 assert.equal(stub.mock.calls[0].arguments[0],'https://customs.gov.eg/Services/TrfDetails?trfNumber=09/01/21/00/00&trfType=1');
 assert.equal((await lookup('0901110000')).status,422);
 row.Taxes=[];
 assert.equal((await lookup('0901210000')).status,422);
 stub.mock.mockImplementation(async()=>{throw Error('offline')});
 assert.equal((await lookup('0901210000')).status,502);
});
