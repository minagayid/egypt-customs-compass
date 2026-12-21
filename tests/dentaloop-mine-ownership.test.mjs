import test from 'node:test';
import assert from 'node:assert/strict';
import { mineFor } from '../functions/api/dentaloop/case.js';

function fixtures() {
  const data = new Map();
  for (const [tenant, reference, owner] of [
    ['dentaloop','owner-a','clinic-a'], ['dentaloop','owner-b','clinic-b'],
    ['dentaloop','legacy-null',null], ['dentaloop','legacy-missing',undefined],
    ['procad','other-tenant','clinic-a'],
  ]) {
    data.set('dl:'+tenant+':case:synthetic-lab:'+reference, JSON.stringify({
      reference, tenant, by_user:owner, lab_name:'Synthetic lab',
    }));
  }
  return { ATLAS_ACCOUNTS_KV: {
    async list({prefix}) { return {keys:[...data.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name}))}; },
    async get(name) { return data.get(name) ?? null; },
  }};
}

test('clinic list returns only explicit owners within the session tenant', async () => {
  const env = fixtures();
  for (const [id, refs] of [['clinic-a',['owner-a']], ['clinic-b',['owner-b']], ['new-clinic',[]]]) {
    const result = await mineFor('dentaloop',{id},env);
    assert.equal(result.ok,true);
    assert.deepEqual(result.cases.map(x=>x.reference), refs);
  }
});

test('clinic list fails closed for missing or invalid identity without opening storage', async () => {
  for (const user of [null, {}, {id:''}, {id:' '}, {id:42}]) {
    assert.deepEqual((await mineFor('dentaloop',user,{})).cases,[]);
  }
});
