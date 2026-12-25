import { memDb } from '../helpers/d1.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {confirmedGenoPediaProductionStore as confirm} from '../../lib/atlas-production/production-store-guard.mjs';
const prod=new Request('https://atlasworkbench.pages.dev/genopedia/account/');
const preview=new Request('https://atlas-verified-staging.atlasworkbench.pages.dev/genopedia/account/');
const db=(...scopes)=>({prepare:()=>({all:async()=>({results:scopes.map(scope=>({scope}))})})});
test('exact canonical origin and provisioned tenant marker are required',async()=>{
 const genuine=db('prod:genopedia');
 const env={ATLAS_PROD_AUTH_DB_GENOPEDIA:genuine};
 assert.equal(await confirm(env,prod),genuine);
 assert.equal(await confirm(env,preview),null);
 for(const wrong of [db('qa:genopedia'),db('prod:innovator'),db(),db('prod:genopedia','prod:genopedia')]){
  assert.equal(await confirm({ATLAS_PROD_AUTH_DB_GENOPEDIA:wrong},prod),null);
 }
});
test('alternate KV, shared preview binding, and store failures fail closed',async()=>{
 const genuine=db('prod:genopedia');
 for(const env of [{ATLAS_ACCOUNTS_KV: genuine, ATLAS_ACCOUNTS_DB: memDb()},{ATLAS_PROD_AUTH_DB_GENOPEDIA:genuine,ATLAS_PAGES_ISOLATED_AUTH_DB:genuine},
  {ATLAS_PROD_AUTH_DB_GENOPEDIA:{prepare(){throw Error('fixture unavailable');}}}])assert.equal(await confirm(env,prod),null);
});
