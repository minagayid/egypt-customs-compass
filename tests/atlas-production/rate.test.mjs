import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeProductionGenoPediaGuard} from '../../lib/atlas-production/production-rate.mjs';
function fixture(){
 const q=new DatabaseSync(':memory:');
 q.exec('CREATE TABLE atlas_verified_limits(subject TEXT NOT NULL,bucket INTEGER NOT NULL,hits INTEGER NOT NULL CHECK(hits>0),expires INTEGER NOT NULL,PRIMARY KEY(subject,bucket))');
 const db={prepare:sql=>({bind:(...args)=>({all:async()=>({results:q.prepare(sql).all(...args)})})})};
 let instant=Date.UTC(2026,11,19,18);
 const g=makeProductionGenoPediaGuard({db,secret:'fe'.repeat(32),now:()=>instant});
 return {q,g,tick:()=>instant+=3600000};
}
function input(i=1,action='create',mail='synthetic@example.invalid',extra={}){
 return {request:new Request('https://atlasworkbench.pages.dev/',{headers:{'CF-Connecting-IP':'192.0.2.'+i}}),tenant:'genopedia',email:mail,action,...extra};
}
test('mail bucket is shared between create and reset; exhausted requests consume no slots',async()=>{
 const {q,g,tick}=fixture();
 assert.equal(await g(input()),true);
 assert.equal(await g(input(2,'reset')),true);
 assert.equal(await g(input(3,'resend')),false);
 assert.equal(q.prepare('SELECT sum(hits) AS n FROM atlas_verified_limits').get().n,6);
 tick();assert.equal(await g(input(3,'resend')),true);
 assert.ok(q.prepare('SELECT subject FROM atlas_verified_limits').all().every(x=>/^[a-f0-9]{64}$/.test(x.subject)));
});
test('shared daily mail cap applies across users and IPs; other tenants cannot reserve',async()=>{
 const {q,g}=fixture();
 const requests=Array.from({length:21},(_,n)=>input(n+1,'create','synthetic-'+n+'@example.invalid'));
 const outcomes=await Promise.all(requests.map(r=>g(r)));
 assert.equal(outcomes.filter(Boolean).length,20);
 assert.equal(await g(input(1,'create','synthetic@example.invalid',{tenant:'homzdoctor'})),false);
 assert.equal(q.prepare('SELECT sum(hits) AS n FROM atlas_verified_limits').get().n,60);
});
