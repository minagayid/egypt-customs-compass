// The queue a clinic or a lab opens must not show a demonstration case as a lab job.
//
// A demonstration case keeps its record, its versions, its scan and its reference; the only
// thing that changes is whether the queue lists it. It is reachable with ?demo=1, which is
// what the queueFor option models here.

import { memDb } from './helpers/d1.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {queueFor, markCase, makeToken, tenantKey} from '../functions/api/dentaloop/case.js';

const sha256Hex = (text) => createHash('sha256').update(text).digest('hex');
const LAB = 'reference-lab';
const SECRET = 'test-secret-0123456789abcdef';

function store(entries = []) {
  const map = new Map(entries);
  return {
    map,
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({prefix = ''} = {}) {
      return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({name})), list_complete: true};
    },
  };
}

function caseRecord(reference, demo) {
  return {
    reference, tenant: 'dentaloop', lab_slug: LAB, lab_name: 'Reference lab', lab_kind: 'reference',
    created_at: '2026-12-21T08:00:00.000Z', status: 'submitted', by_user: 'user-1',
    // A case with no author is unclaimed and appears in no queue; this fixture is a real
    // clinic's case, so it carries its author and its state.
    state: demo ? 'demo' : 'open',
    order: {dentist: 'Test', practice: 'Test practice', case_teeth: [36], material: 'zirconia', shade: 'A2', due: '2026-12-28', urgency: 'routine', units: [{fdi: 36}]},
    versions: [{n: 1, at: '2026-12-21T08:00:00.000Z', by: 'Test', moved: [], teeth: [36], units: 1}],
    demo, scan: {name: 'scan.stl', bytes: 10, sha256: 'x', stored: true},
  };
}

async function seeded() {
  const kv = store([
    [tenantKey('dentaloop', 'lab', LAB), JSON.stringify({slug: LAB, name: 'Reference lab', tenant: 'dentaloop', kind: 'reference', created_at: '2026-12-21T07:00:00.000Z', token_hash: sha256Hex(SECRET), claimed_at: null})],
    [tenantKey('dentaloop', 'case', LAB + ':DL-REALCASE'), JSON.stringify(caseRecord('DL-REALCASE', false))],
    [tenantKey('dentaloop', 'case', LAB + ':DL-DEMOCASE'), JSON.stringify(caseRecord('DL-DEMOCASE', true))],
    [tenantKey('dentaloop', 'ref', 'DL-REALCASE'), JSON.stringify({lab_slug: LAB})],
    [tenantKey('dentaloop', 'ref', 'DL-DEMOCASE'), JSON.stringify({lab_slug: LAB})],
  ]);
  return {kv, env: {ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb()}, token: makeToken('dentaloop', SECRET)};
}

test('the queue hides a demonstration case and keeps the real one', async () => {
  const {env, token} = await seeded();
  const plain = await queueFor(LAB, token, env);
  assert.equal(plain.ok, true);
  assert.deepEqual(plain.cases.map((c) => c.reference), ['DL-REALCASE']);
});

test('?demo=1 still shows it, flagged, so the mark is not a deletion', async () => {
  const {env, token} = await seeded();
  const all = await queueFor(LAB, token, env, {includeDemo: true});
  assert.deepEqual(all.cases.map((c) => c.reference).sort(), ['DL-DEMOCASE', 'DL-REALCASE']);
  assert.equal(all.cases.find((c) => c.reference === 'DL-DEMOCASE').demo, true);
});

test('marking a case keeps its record, versions and scan', async () => {
  const {kv, env, token} = await seeded();
  const out = await markCase('DL-REALCASE', token, env, true);
  assert.equal(out.ok, true);
  assert.equal(out.demo, true);
  const raw = JSON.parse(kv.map.get(tenantKey('dentaloop', 'case', LAB + ':DL-REALCASE')));
  assert.equal(raw.demo, true);
  assert.equal(raw.versions.length, 1);
  assert.equal(raw.scan.bytes, 10);
  assert.equal(raw.reference, 'DL-REALCASE');
  const after = await queueFor(LAB, token, env);
  assert.equal(after.cases.length, 0);
});

test('the claim link cannot mark a case in another lab, and a bad link marks nothing', async () => {
  const {env, token} = await seeded();
  assert.equal((await markCase('DL-NOSUCHCASE', token, env, true)).code, 'no_case');
  assert.equal((await markCase('DL-REALCASE', 'dentaloop.short', env, true)).code, 'need_token');
  assert.equal((await markCase('DL-REALCASE', makeToken('dentaloop', 'wrong-secret-0123456789'), env, true)).code, 'bad_token');
});
