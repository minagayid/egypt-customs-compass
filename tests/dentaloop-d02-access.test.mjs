// D-02: what a real lab order needs before it can exist.
//
// Each test here stands for one line of the audit finding, against synthetic data only:
//
//   - a case is filed by a verified member, not anonymously,
//   - a reference is not a capability: claiming needs the secret minted at filing, and it is spent,
//   - the case, its scan and the pointer expire together,
//   - the server reads the STL before storing it,
//   - the upload token is one use,
//   - a revision is immutable, and the scan is bound to the revision it arrived with,
//   - a lab with named members opens its queue with a member's own token, and a revoked member
//     cannot open it.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWriter, submitCase, claimCase, queueFor, setState, markCase, loadCase,
  labFor, addLabMember, revokeLabMember, makeToken, tenantKey, revKey, CASE_TTL_SECONDS,
} from '../functions/api/dentaloop/case.js';
import { attachScan, readScan, onRequestGet } from '../functions/api/dentaloop/scan.js';
import { checkStl } from '../functions/_lib/stl-check.mjs';

const SECRET = 'test-secret-0123456789abcdef';
const LAB = 'synthetic-lab';
const sha256 = async (text) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

/* A store that remembers the options each write was given, because "does this expire" is a fact
   about the call, not about the record. */
function store(entries = []) {
  const map = new Map(entries);
  const puts = [];
  return {
    map, puts,
    async get(key, type) {
      if (!map.has(key)) return null;
      const value = map.get(key);
      if (type === 'arrayBuffer') {
        return value instanceof Uint8Array ? value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) : value;
      }
      return value;
    },
    async put(key, value, opts = {}) { puts.push({ key, opts }); map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '' } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
    ttlOf(key) { const hit = puts.filter((p) => p.key === key).pop(); return hit && hit.opts ? hit.opts.expirationTtl : undefined; },
  };
}

/* The store refuses an order the form would refuse, so the fixture is a valid one: the dates are
   relative, so it does not go stale. */
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ORDER = {
  dentist: 'Dr Synthetic', practice: 'Synthetic Practice', contact: 'synthetic@example.test', attested: true,
  sent: day(0), due: day(14), appointment: '', urgency: 'routine', indication: 'crown',
  units: [{ fdi: 11, role: 'unit' }, { fdi: 12, role: 'unit' }], material: 'zirconia',
  substitution: 'ask_first', shade_system: 'vita_classical', shade: 'A2', stage: 'final',
  enclosures: ['scan'], delivery: 'pickup', delivery_address: '',
  conditional: { margin: '1.0', thickness: '1.5', contacts: 'light', occlusion: 'even' },
  case_teeth: [11, 12], versions: [], lab: { slug: LAB, name: 'Synthetic Lab' },
};

const member = { id: 'user-synthetic-1', email: 'clinic-a@example.test', name: 'Clinic A' };

async function seeded() {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const filed = await submitCase({ order: ORDER, lab: { slug: LAB, name: 'Synthetic Lab' } }, env, new Date('2026-12-20T09:00:00.000Z'), 'dentaloop', member);
  assert.equal(filed.ok, true, JSON.stringify(filed));
  // The lab was created by the filing, with its own claim secret; the invite carries its link.
  assert.ok(filed.invite && filed.invite.token, 'the lab link is minted with the lab');
  return { kv, env, filed, token: filed.invite.token };
}

/* ---------------------------------------------------------------- filing */

test('an anonymous real submission is refused, and a demonstration is not', async () => {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const url = new URL('https://atlas.example.test/api/dentaloop/case');
  const anonymous = await resolveWriter(new Request(url, { method: 'POST' }), env, url, { order: ORDER });
  assert.equal(anonymous.ok, false);
  assert.equal(anonymous.code, 'sign_in_required');

  const demonstration = await resolveWriter(new Request(url, { method: 'POST' }), env, url, { order: ORDER, demo: true });
  assert.equal(demonstration.ok, true);
  assert.equal(demonstration.demonstration, true);
  assert.equal(demonstration.user, null);
});

test('a filed case carries its author, its first revision and its hash', async () => {
  const { kv, filed } = await seeded();
  const found = await loadCase(kv, 'dentaloop', filed.reference);
  assert.equal(found.record.by_user, member.id);
  assert.equal(found.record.state, 'open');
  assert.equal(found.record.revision, 1);
  assert.match(found.record.head_hash, /^[0-9a-f]{64}$/);
  const revision = JSON.parse(kv.map.get(revKey('dentaloop', LAB, filed.reference, 1)));
  assert.equal(revision.n, 1);
  assert.equal(revision.case_hash, found.record.head_hash);
  assert.equal(revision.scan_sha256, null);
});

test('the case, the scan and the pointer all carry the same expiry', async () => {
  const { kv, filed } = await seeded();
  const caseKey = tenantKey('dentaloop', 'case', LAB + ':' + filed.reference);
  const refKey = tenantKey('dentaloop', 'ref', filed.reference);
  assert.equal(kv.ttlOf(caseKey), CASE_TTL_SECONDS, 'the case record expires');
  assert.equal(kv.ttlOf(refKey), CASE_TTL_SECONDS, 'the pointer expires');
  assert.equal(kv.ttlOf(revKey('dentaloop', LAB, filed.reference, 1)), CASE_TTL_SECONDS, 'the revision expires');
  const upload = await attachScan(filed.reference, filed.upload.token, twoTriangles(), { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() });
  assert.equal(upload.ok, true, JSON.stringify(upload));
  assert.equal(kv.ttlOf(tenantKey('dentaloop', 'scan', filed.reference)), CASE_TTL_SECONDS, 'the scan blob expires');
});

/* ---------------------------------------------------------------- claiming */

test('a reference alone cannot take a case: the claim needs the secret, and spends it', async () => {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  // A case filed with no account, the only shape that can be claimed.
  const filed = await submitCase({ order: ORDER, lab: { slug: LAB, name: 'Synthetic Lab' } }, env, new Date('2026-12-20T09:00:00.000Z'), 'dentaloop', null);
  assert.equal(filed.ok, true, JSON.stringify(filed));
  assert.ok(filed.claim && filed.claim.token, 'the filer is given a claim secret, once');

  const someone = { id: 'user-synthetic-2', email: 'clinic-b@example.test' };
  const without = await claimCase(filed.reference, 'dentaloop', someone, env);
  assert.equal(without.ok, false);
  assert.equal(without.code, 'bad_claim_secret');

  const wrong = await claimCase(filed.reference, 'dentaloop', someone, env, new Date(), makeToken('dentaloop', 'not-the-secret-0123456789'));
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'bad_claim_secret');

  const claimed = await claimCase(filed.reference, 'dentaloop', someone, env, new Date(), filed.claim.token);
  assert.equal(claimed.ok, true, JSON.stringify(claimed));
  assert.equal(claimed.state, 'open');

  // The secret is spent: a second claim with the same token is refused, and the case is theirs.
  const again = await claimCase(filed.reference, 'dentaloop', { id: 'user-synthetic-3', email: 'clinic-c@example.test' }, env, new Date(), filed.claim.token);
  assert.equal(again.ok, false);
  assert.equal(again.code, 'already_claimed');
});

test('a case filed before this rule has no secret, so no account can take it', async () => {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const filed = await submitCase({ order: ORDER, lab: { slug: LAB, name: 'Synthetic Lab' } }, env, new Date('2026-12-20T09:00:00.000Z'), 'dentaloop', member);
  const found = await loadCase(kv, 'dentaloop', filed.reference);
  delete found.record.by_user;
  found.record.state = 'unclaimed';
  await kv.put(tenantKey('dentaloop', 'case', LAB + ':' + filed.reference), JSON.stringify(found.record));
  const out = await claimCase(filed.reference, 'dentaloop', { id: 'user-synthetic-9' }, env, new Date(), makeToken('dentaloop', SECRET));
  assert.equal(out.ok, false);
  assert.equal(out.code, 'no_claim_secret');
});

test('a demonstration case cannot be claimed at all', async () => {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const filed = await submitCase({ order: ORDER, demo: true, lab: { slug: LAB, name: 'Synthetic Lab' } }, env, new Date('2026-12-20T09:00:00.000Z'), 'dentaloop', null);
  const out = await claimCase(filed.reference, 'dentaloop', { id: 'user-synthetic-4' }, env, new Date(), makeToken('dentaloop', SECRET));
  assert.equal(out.ok, false);
  assert.equal(out.code, 'not_claimable');
});

/* ---------------------------------------------------------------- the file */

function twoTriangles() {
  const bytes = new Uint8Array(84 + 50 * 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, 2, true);
  let at = 84;
  for (let t = 0; t < 2; t += 1) {
    for (const value of [0,0,1,t,0,0,t+1,0,0,t,1,0]) { view.setFloat32(at, value, true); at += 4; }
    view.setUint16(at, 0, true); at += 2;
  }
  return bytes;
}

test('the server reads the STL before it stores it', async () => {
  const { kv, filed } = await seeded();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };

  const garbage = await attachScan(filed.reference, filed.upload.token, new TextEncoder().encode('this is a jpeg, not a scan'), env);
  assert.equal(garbage.ok, false);
  assert.equal(garbage.code, 'not_stl');

  const truncated = await attachScan(filed.reference, filed.upload.token, twoTriangles().slice(0, 150), env);
  assert.equal(truncated.ok, false);
  assert.equal(truncated.code, 'truncated');

  // Invalid facet syntax must not consume the upload token or store bytes.
  const malformed = await attachScan(filed.reference, filed.upload.token, new TextEncoder().encode(
    'solid synthetic\nfacet normal 0 0 1\nnot a loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid synthetic\n',
  ), env);
  assert.equal(malformed.ok, false);
  assert.equal(malformed.code, 'not_stl');

  const ascii = await attachScan(filed.reference, filed.upload.token, new TextEncoder().encode(
    'solid synthetic\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid synthetic\n',
  ), env);
  assert.equal(ascii.ok, true, JSON.stringify(ascii));
  assert.equal(ascii.scan.format, 'ascii');
  assert.equal(ascii.scan.triangles, 1);
});

test('the upload token is spent by the upload that used it', async () => {
  const { kv, filed } = await seeded();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const first = await attachScan(filed.reference, filed.upload.token, twoTriangles(), env);
  assert.equal(first.ok, true);
  const second = await attachScan(filed.reference, filed.upload.token, twoTriangles(), env);
  assert.equal(second.ok, false);
  assert.equal(second.code, 'bad_upload_token');
});

test('the scan is bound to its revision, and a swapped blob is refused on read', async () => {
  const { kv, filed, token } = await seeded();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const bytes = twoTriangles();
  const stored = await attachScan(filed.reference, filed.upload.token, bytes, env);
  assert.equal(stored.ok, true);
  const bind = JSON.parse(kv.map.get(tenantKey('dentaloop', 'scanbind', LAB + ':' + filed.reference + ':1')));
  assert.equal(bind.sha256, stored.scan.sha256);
  assert.equal(bind.revision, 1);

  const read = await readScan(filed.reference, token, env);
  assert.equal(read.ok, true);
  assert.equal(read.sha256, stored.scan.sha256);

  // Whatever is at the scan key now is not what was accepted.
  kv.map.set(tenantKey('dentaloop', 'scan', filed.reference), new Uint8Array([1, 2, 3]));
  const tampered = await readScan(filed.reference, token, env);
  assert.equal(tampered.ok, false);
  assert.equal(tampered.code, 'scan_hash_mismatch');
});

test('the STL reader refuses a triangle count that cannot be a scan', () => {
  const header = new Uint8Array(84);
  new DataView(header.buffer).setUint32(80, 3000000, true);
  assert.equal(checkStl(header).code, 'too_many_triangles');
  assert.equal(checkStl(new Uint8Array(0)).code, 'empty');
});

/* ---------------------------------------------------------------- the lab */

test('a lab with named members opens its queue with a member token, and the lab link stops', async () => {
  const { kv, filed, token } = await seeded();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const labKey = tenantKey('dentaloop', 'lab', LAB);
  const lab = JSON.parse(kv.map.get(labKey));
  const memberSecret = 'member-secret-0123456789abcdef';
  const named = addLabMember(lab, { id: 'm-1', name: 'Technician One', tokenHash: await sha256(memberSecret), at: '2026-12-20T10:00:00.000Z' });
  assert.equal(named.ok, true);
  await kv.put(labKey, JSON.stringify(named.lab));

  const broad = await queueFor(LAB, token, env);
  assert.equal(broad.ok, false);
  assert.equal(broad.code, 'member_token_required');

  const memberToken = makeToken('dentaloop', memberSecret);
  const own = await queueFor(LAB, memberToken, env);
  assert.equal(own.ok, true, JSON.stringify(own));
  assert.deepEqual(own.opened_by, { member: 'Technician One' });
  assert.equal(own.cases.length, 1);
  assert.equal(own.cases[0].reference, filed.reference);

  // A state change by the member records the member, not "the lab".
  const moved = await setState(filed.reference, 'archived', { labToken: memberToken }, env);
  assert.equal(moved.ok, true);
  const after = await loadCase(kv, 'dentaloop', filed.reference);
  assert.deepEqual(after.record.state_by, { lab: 'm-1' });

  // Withdrawing the member's token stops it, and the broad link still does not open the queue.
  const revoked = revokeLabMember(named.lab, 'm-1', '2026-12-21T10:00:00.000Z');
  await kv.put(labKey, JSON.stringify(revoked.lab));
  const afterRevoke = await queueFor(LAB, memberToken, env);
  assert.equal(afterRevoke.ok, false);
  assert.equal(afterRevoke.code, 'member_token_required');
});

test('the queue still opens with the lab link when no member is named', async () => {
  const { env, token, filed } = await seeded();
  const queue = await queueFor(LAB, token, env);
  assert.equal(queue.ok, true);
  assert.deepEqual(queue.opened_by, { lab_link: true });
  assert.equal(queue.cases.length, 1);
  assert.equal(queue.cases[0].reference, filed.reference);
});

test('marking a case as a demonstration needs a token that opens that lab', async () => {
  const { env, token, filed } = await seeded();
  const bad = await markCase(filed.reference, makeToken('dentaloop', 'wrong-secret-0123456789'), env, true);
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'bad_token');
  const good = await markCase(filed.reference, token, env, true);
  assert.equal(good.ok, true);
  assert.equal(good.state, 'demo');
});

test('labFor answers for a member token, a lab link, and neither', async () => {
  const lab = { token_hash: await sha256(SECRET), members: [{ id: 'm-1', name: 'One', token_hash: await sha256('member-secret-0123456789abcdef'), revoked_at: null }] };
  const asMember = await labFor({ tenant: 'dentaloop', secret: 'member-secret-0123456789abcdef' }, lab);
  assert.equal(asMember.ok, true);
  assert.equal(asMember.member.id, 'm-1');
  const asLink = await labFor({ tenant: 'dentaloop', secret: SECRET }, lab);
  assert.equal(asLink.ok, false);
  assert.equal(asLink.code, 'member_token_required');
  const asNobody = await labFor({ tenant: 'dentaloop', secret: 'nope-0123456789abcdef' }, lab);
  assert.equal(asNobody.ok, false);
});

test('the queue page says what a member link is, in all eight languages', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../atlas-dentaloop/lab/queue/queue.js', import.meta.url), 'utf8');
  // One string per language for the refusal a member-token lab produces, and one for who opened it.
  const member = src.match(/member: '/g) || [];
  const openedby = src.match(/openedby: '/g) || [];
  assert.equal(member.length, 8, 'the member-link refusal is not in eight languages');
  assert.equal(openedby.length, 8, 'the "opened by" line is not in eight languages');
  assert.match(src, /member_token_required' \? t\.member/, 'the page does not use the member string for that refusal');
});

test('scan receipt SHA256 is the actual binary file digest, not a string of decimal bytes', async () => {
  const {kv,env,filed,token}=await seeded();
  const original=twoTriangles();
  const backing=new Uint8Array(original.length+4); backing.set(original,2);
  const view=backing.subarray(2,-2);
  const expected=Buffer.from(await crypto.subtle.digest('SHA-256',view)).toString('hex');
  const stored=await attachScan(filed.reference,filed.upload.token,view,env);
  assert.equal(stored.ok,true);
  assert.equal(stored.scan.sha256,expected);
  assert.equal(stored.scan.sha256_scheme,'raw-bytes-v1');
  const read=await readScan(filed.reference,token,env);
  assert.equal(read.ok,true);
  assert.deepEqual(new Uint8Array(read.data),original);
  assert.equal(read.sha256,expected);
  assert.equal(read.sha256_scheme,'raw-bytes-v1');
});
for (const fault of ['missing-metadata','legacy-digest','missing-binding','binding-revision','binding-digest','binding-bytes','case-digest','case-revision','case-tenant','case-reference']) {
  test('scan download refuses '+fault+' without returning bytes',async()=>{
    const {kv,env,filed,token}=await seeded();
    const stored=await attachScan(filed.reference,filed.upload.token,twoTriangles(),env);
    assert.equal(stored.ok,true);
    const key=tenantKey('dentaloop','case',LAB+':'+filed.reference);
    const binding=tenantKey('dentaloop','scanbind',LAB+':'+filed.reference+':1');
    const row=JSON.parse(kv.map.get(key)), bind=JSON.parse(kv.map.get(binding));
    if(fault==='missing-metadata'){row.scan=null;row.scan_sha256='';}
    if(fault==='legacy-digest'){delete row.scan.sha256_scheme;delete bind.sha256_scheme;}
    if(fault==='missing-binding')kv.map.delete(binding);
    if(fault==='binding-revision')bind.revision=2;
    if(fault==='binding-digest')bind.sha256='f'.repeat(64);
    if(fault==='binding-bytes')bind.bytes++;
    if(fault==='case-digest')row.scan_sha256='f'.repeat(64);
    if(fault==='case-revision')row.revision=2;
    if(fault==='case-tenant')row.tenant='customs';
    if(fault==='case-reference')row.reference='DL-OTHER';
    kv.map.set(key,JSON.stringify(row));
    if(fault!=='missing-binding')kv.map.set(binding,JSON.stringify(bind));
    const reads=[];
    const get=kv.get;kv.get=async(...args)=>{reads.push(args[0]);return get(...args);};
    const read=await readScan(filed.reference,token,env);
    assert.equal(read.ok,false);
    assert.equal(read.data,undefined);
    assert.equal(reads.some(k=>k===tenantKey('dentaloop','scan',filed.reference)),false);
  });
}
test('wrong lab token cannot open scan binding or bytes',async()=>{
  const {kv,env,filed}=await seeded();
  const stored=await attachScan(filed.reference,filed.upload.token,twoTriangles(),env);assert.equal(stored.ok,true);
  const reads=[];const get=kv.get;kv.get=async(...args)=>{reads.push(args[0]);return get(...args);};
  const got=await readScan(filed.reference,makeToken('dentaloop','incorrect-test-secret-0123456789'),env);
  assert.equal(got.ok,false);
  assert.ok(!reads.some(k=>k.includes(':scan:')||k.includes(':scanbind:')));
});
test('scan upload with stale token and already stored metadata refuses overwrite',async()=>{
  const {kv,env,filed}=await seeded();
  const key=tenantKey('dentaloop','case',LAB+':'+filed.reference);
  const before=JSON.parse(kv.map.get(key));
  assert.equal((await attachScan(filed.reference,filed.upload.token,twoTriangles(),env)).ok,true);
  const row=JSON.parse(kv.map.get(key));row.upload_hash=before.upload_hash;kv.map.set(key,JSON.stringify(row));
  const writes=kv.puts.length;
  assert.equal((await attachScan(filed.reference,filed.upload.token,twoTriangles(),env)).ok,false);
  assert.equal(kv.puts.length,writes);
});

test('HTTP receipt carries binary digest; same-size tampering returns 409 without data',async()=>{
  const {kv,env,filed,token}=await seeded();
  const original=twoTriangles();
  const stored=await attachScan(filed.reference,filed.upload.token,original,env);
  assert.equal(stored.ok,true);
  const request=new Request('https://atlas.example.test/api/dentaloop/scan?ref='+filed.reference,{headers:{'x-lab-token':token}});
  const ok=await onRequestGet({request,env});
  assert.equal(ok.status,200);assert.equal(ok.headers.get('x-scan-sha256'),stored.scan.sha256);
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()),original);
  const changed=original.slice();changed[0]^=1;
  kv.map.set(tenantKey('dentaloop','scan',filed.reference),changed);
  const bad=await onRequestGet({request,env});
  assert.equal(bad.status,409);assert.equal((await bad.json()).code,'scan_hash_mismatch');
  assert.equal(bad.headers.get('x-scan-sha256'),null);
});
test('scan retrieval does not migrate an unscoped lab on a guessed token',async()=>{
  const {kv,env,filed,token}=await seeded();
  const key=tenantKey('dentaloop','lab',LAB);
  kv.map.set('dl:lab:'+LAB,kv.map.get(key));kv.map.delete(key);
  const before=kv.puts.length;
  const read=await readScan(filed.reference,token,env);
  assert.equal(read.ok,false);assert.equal(kv.puts.length,before);
  assert.ok(kv.map.has('dl:lab:'+LAB));
  assert.ok(!kv.map.has(key));
});

test('chunked oversize upload without Content-Length is cancelled before any KV access', async () => {
  const {onRequestPost,MAX_SCAN_BYTES}=await import('../functions/api/dentaloop/scan.js');
  const {kv,env,filed}=await seeded();
  let reads=0, pulls=0, cancelled=false;
  const get=kv.get;kv.get=async(...args)=>{reads++;return get(...args);};
  const chunk=new Uint8Array(1024*1024);
  const body=new ReadableStream({pull(c){pulls++;if(pulls<=MAX_SCAN_BYTES/chunk.length+3)c.enqueue(chunk);else c.close();},cancel(){cancelled=true;}});
  const request=new Request('https://atlas.example.test/api/dentaloop/scan?ref='+filed.reference,{method:'POST',headers:{'x-upload-token':filed.upload.token},body,duplex:'half'});
  assert.equal(request.headers.get('content-length'),null);
  const before=kv.puts.length;
  const response=await onRequestPost({request,env});
  assert.equal(response.status,413);
  assert.equal((await response.json()).code,'too_big');
  assert.equal(cancelled,true);
  assert.equal(reads,0);assert.equal(kv.puts.length,before);
});

test('a valid chunked STL crosses HTTP and returns exactly the bytes and digest',async()=>{
  const {onRequestPost}=await import('../functions/api/dentaloop/scan.js');
  const {env,filed,token}=await seeded();
  const bytes=twoTriangles();
  const body=new ReadableStream({start(c){c.enqueue(bytes.slice(0,79));c.enqueue(bytes.slice(79,100));c.enqueue(bytes.slice(100));c.close();}});
  const response=await onRequestPost({request:new Request('https://atlas.example.test/api/dentaloop/scan?ref='+filed.reference,{method:'POST',headers:{'x-upload-token':filed.upload.token},body,duplex:'half'}),env});
  assert.equal(response.status,200);
  const result=await response.json();
  const got=await onRequestGet({request:new Request('https://atlas.example.test/api/dentaloop/scan?ref='+filed.reference,{headers:{'x-lab-token':token}}),env});
  assert.equal(got.status,200);
  assert.equal(got.headers.get('x-scan-sha256'),result.scan.sha256);
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()),bytes);
});
test('syntactically invalid upload token refuses before reading the upload stream',async()=>{
  const {onRequestPost}=await import('../functions/api/dentaloop/scan.js');
  let reads=0,pulls=0;
  const body=new ReadableStream({pull(c){pulls++;c.enqueue(new Uint8Array([1,2,3]));if(pulls===3)c.close();}},{highWaterMark:0});
  const response=await onRequestPost({request:new Request('https://atlas.example.test/api/dentaloop/scan?ref=DL-SYNTHETIC',{method:'POST',headers:{'x-upload-token':'invalid'},body,duplex:'half'}),env:{ATLAS_ACCOUNTS_KV:{get:async()=>{reads++;return null}}}});
  assert.equal(response.status,400);assert.equal((await response.json()).code,'bad_upload_token');
  assert.equal(pulls,0);assert.equal(reads,0);
});
