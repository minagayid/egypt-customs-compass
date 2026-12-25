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
import { attachScan, readScan } from '../functions/api/dentaloop/scan.js';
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
    for (let i = 0; i < 12; i += 1) { view.setFloat32(at, i % 3 === 0 ? t : 0.5, true); at += 4; }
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
