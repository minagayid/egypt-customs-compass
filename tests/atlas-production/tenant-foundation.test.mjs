import assert from 'node:assert/strict';
import test from 'node:test';
import {confirmedProductionStore} from '../../lib/atlas-production/production-store-guard.mjs';
import {makeProductionGuard} from '../../lib/atlas-production/production-rate.mjs';
import {projectNames} from '../../lib/atlas-production/tenants.mjs';
const tenants=Object.keys(projectNames);
const req=new Request('https://atlasworkbench.pages.dev/');
const store=scope=>({prepare:()=>({all:async()=>({results:[{scope}]})})});
test('each tenant requires a dedicated production store with matching scope',async()=>{
  const env=Object.fromEntries(tenants.map(t=>['ATLAS_PROD_AUTH_DB_'+t.toUpperCase(),store('prod:'+t)]));
  for (const t of tenants) {
    const key='ATLAS_PROD_AUTH_DB_'+t.toUpperCase();
    assert.equal(await confirmedProductionStore(env,req,t),env[key]);
    assert.equal(await confirmedProductionStore({...env,[key]:undefined},req,t),null);
    for(const wrong of tenants.filter(x=>x!==t)) {
      assert.equal(await confirmedProductionStore({...env,[key]:env['ATLAS_PROD_AUTH_DB_'+wrong.toUpperCase()]},req,t),null);
    }
    assert.equal(await confirmedProductionStore({...env,ATLAS_PAGES_ISOLATED_AUTH_DB:env[key]},req,t),null);
  }
  assert.equal(await confirmedProductionStore(env,req,'unknown'),null);
});
test('rate buckets are separated by project and mismatched tenant access does not write',async()=>{
  const seen=[];
  const db={prepare:()=>({bind:(...values)=>({all:async()=>{seen.push(values[0]);return {results:[{},{},{}]};}})})};
  for(const t of tenants){
    const guard=makeProductionGuard({db,expectedTenant:t,secret:'12'.repeat(32),now:()=>0});
    const args={request:new Request(req,{headers:{'CF-Connecting-IP':'192.0.2.1'}}),email:'fixture@example.test',action:'create'};
    assert.equal(await guard({...args,tenant:'unknown'}),false);
    assert.equal(await guard({...args,tenant:t}),true);
  }
  assert.equal(seen.length,tenants.length);
  assert.equal(new Set(seen).size,tenants.length);
});
