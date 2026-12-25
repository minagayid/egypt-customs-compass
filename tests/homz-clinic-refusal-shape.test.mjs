// The refusal a case route gives must not say which refusal it is.
//
// Three different facts reach the same place: the id is not in this doctor's grant at all, the id
// is in the grant but no such case exists, and the case exists but belongs to another clinic. The
// first tells an attacker nothing they did not already know, and the other two tell them whether a
// case id they hold is real and whose it is. So all three are one response, and this file asserts
// they are the same bytes, not merely both a 404.
//
// And the fourth fact is not a refusal at all: when the store cannot be read, the route could not
// check anything. "I could not check" is never a 404, and it is never "you are not signed in"
// either, because a signed-in doctor sent there signs in again and lands back where they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession, putCase } from '../functions/api/homz/_lib.mjs';
import { readAssignedCase } from '../functions/api/homz/clinic/case.js';
import { onRequestPost as prescription } from '../functions/api/homz/clinic/prescription.js';
import { onRequestPost as review } from '../functions/api/homz/clinic/review.js';

const ORIGIN = 'https://synthetic-pilot.example.test';
const A = { id: 'doctor-a', email: 'doctor-a@example.test', name: 'Doctor A', tenant: 'tenant-a' };
const B = { id: 'doctor-b', email: 'doctor-b@example.test', name: 'Doctor B', tenant: 'tenant-b' };

const GRANTED_MISSING = 'aaaaaaaa-0000-4000-8000-00000000000c'; // in A's grant, no record
const GRANTED_OTHER_TENANT = 'aaaaaaaa-0000-4000-8000-00000000000d'; // in A's grant, record says tenant-b
const NOT_GRANTED = 'bbbbbbbb-0000-4000-8000-00000000000b'; // B's case, not in A's grant

function store() {
  const map = new Map();
  return {
    map,
    broken: false,
    async get(k, t) {
      if (this.broken) throw new Error('kv unavailable');
      if (!map.has(k)) return null;
      const v = map.get(k);
      if (t === 'arrayBuffer') return new TextEncoder().encode(v).buffer;
      return v;
    },
    async put(k, v) { if (this.broken) throw new Error('kv unavailable'); map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      if (this.broken) throw new Error('kv unavailable');
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const caseRecord = (id, tenant) => ({
  id, revision: 1, status: 'waiting', clinic_tenant: tenant,
  fixture_class: 'operator_seeded_synthetic',
  intake: { story: 'FICTIONAL', age: '18-64' },
  triage: { level: 'routine', matches: [] },
  story_read: { summary: 'fictional' }, labs: [], completeness: { ok: true },
  prescription: {
    status: 'draft',
    items: [{ drug: 'synthetic medicine', dose: '1', route: 'oral', frequency: 'daily', duration: '1 day', notes: '' }],
    prepared_at: '2026-12-25T09:00:00.000Z', prepared_by: 'synthetic-model',
  },
});

async function fixture() {
  const pilot = store();
  const production = store();
  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_KV: production,
    HOMZ_PILOT_MODE: 'synthetic-only',
    HOMZ_PILOT_KV: pilot,
    HOMZ_PILOT_ORIGIN: ORIGIN,
    HOMZ_CLINICAL_RELEASE: 'synthetic-pilot-only',
    HOMZ_PRESCRIPTION_RELEASE: 'synthetic-pilot-only',
    ATLAS_ACCOUNTS_KV: pilot,
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: A.email, clinicianId: A.id, tenant: A.tenant, cases: [GRANTED_MISSING, GRANTED_OTHER_TENANT] },
      { email: B.email, clinicianId: B.id, tenant: B.tenant, cases: [NOT_GRANTED] },
    ] }),
  };
  for (const doctor of [A, B]) {
    pilot.map.set('clinic:' + doctor.email, JSON.stringify({ email: doctor.email, name: doctor.name, epoch: 0, salt: 's', iterations: 1, hash: 'h' }));
  }
  // The one case that exists: B's, and it says so in the record.
  await putCase(env, caseRecord(NOT_GRANTED, B.tenant));
  // A case A was granted that exists but is stamped with the other clinic.
  await putCase(env, caseRecord(GRANTED_OTHER_TENANT, B.tenant));
  const cookieA = (await issueSession(env, { email: A.email, name: A.name, epoch: 0 })).split(';')[0];
  return { pilot, env, cookieA };
}

const post = (path, body, cookie) => new Request(ORIGIN + path, {
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body || {}),
});

const get = (path, cookie) => new Request(ORIGIN + path, { headers: cookie ? { cookie } : {} });

// The whole response as one string: status line and body. Headers carry a content-type that is the
// same on every refusal, and nothing else that varies, so this is the comparison that matters.
async function shapeOf(response) {
  return `${response.status}\n${await response.text()}`;
}

test('the three refusals on a case read are the same bytes', async () => {
  const f = await fixture();
  const shapes = [];
  for (const id of [NOT_GRANTED, GRANTED_MISSING, GRANTED_OTHER_TENANT]) {
    shapes.push(await shapeOf(await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + id, f.cookieA))));
  }
  assert.equal(shapes[0].split('\n')[0], '404', 'a case outside the grant is not refused as missing');
  assert.equal(shapes[1], shapes[0], 'a case that does not exist answers differently from one outside the grant');
  assert.equal(shapes[2], shapes[0], 'a case in another clinic answers differently from one outside the grant');
});

test('the three refusals on a prescription decision are the same bytes', async () => {
  const f = await fixture();
  const shapes = [];
  for (const id of [NOT_GRANTED, GRANTED_MISSING, GRANTED_OTHER_TENANT]) {
    shapes.push(await shapeOf(await prescription({ request: post('/api/homz/clinic/prescription', { id, decision: 'approved' }, f.cookieA), env: f.env })));
  }
  assert.equal(shapes[0].split('\n')[0], '404');
  assert.equal(shapes[1], shapes[0]);
  assert.equal(shapes[2], shapes[0]);
});

test('the three refusals on a case review are the same bytes', async () => {
  const f = await fixture();
  const shapes = [];
  for (const id of [NOT_GRANTED, GRANTED_MISSING, GRANTED_OTHER_TENANT]) {
    shapes.push(await shapeOf(await review({ request: post('/api/homz/clinic/review', { id, decision: 'approved', note: 'x' }, f.cookieA), env: f.env })));
  }
  assert.equal(shapes[0].split('\n')[0], '404');
  assert.equal(shapes[1], shapes[0]);
  assert.equal(shapes[2], shapes[0]);
});

test('a store that cannot be read is never a 404 and never a sign-in prompt', async () => {
  const f = await fixture();
  const logged = [];
  const realError = console.error;
  console.error = (...parts) => { logged.push(parts.map(String).join(' ')); };
  f.pilot.broken = true;
  try {
    const read = await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + NOT_GRANTED, f.cookieA));
    const readBody = await read.text();
    assert.notEqual(read.status, 404, 'an unreadable store was reported as a missing case');
    assert.ok(read.status >= 500, `an unreadable store answered ${read.status}, which is not a server-side refusal`);
    assert.ok(!readBody.includes(NOT_GRANTED), 'the refusal echoed the case id it could not check');
    assert.ok(!/sign in/i.test(readBody), 'a signed-in doctor was told to sign in because the store was down');

    const decide = await prescription({ request: post('/api/homz/clinic/prescription', { id: NOT_GRANTED, decision: 'approved' }, f.cookieA), env: f.env });
    const decideBody = await decide.text();
    assert.notEqual(decide.status, 404, 'an unreadable store let a write be refused as a missing case');
    assert.ok(decide.status >= 500, `an unreadable store answered ${decide.status} on a write`);
    assert.ok(!/sign in/i.test(decideBody), 'a signed-in doctor was told to sign in on a write because the store was down');
  } finally { console.error = realError; }
  // The person is told nothing; the log is told what broke. A failure nobody can find is a failure
  // nobody fixes, and a log line that carries the request is how a case id ends up in a log.
  assert.ok(logged.length >= 1, 'an unexpected failure was answered without a line in the log');
  assert.ok(logged.every((line) => !line.includes(NOT_GRANTED)), 'the log line carried the case id');
});
