// The decisions waiting for the reviewing doctor, on the page he answers them from.
//
// Two register items are clinical questions about the tool itself. They arrive as a question with
// buttons, not as a message in a chat thread, and an answer is recorded with who gave it and when.
// The page also has to be honest about who that doctor is: the product's owner.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { listDecisions, recordDecision, readDecisions, DECISIONS_KEY, onRequestGet, onRequestPost } from '../functions/api/homz/clinic/decisions.js';
import { issueSession } from '../functions/api/auth/_lib.mjs';
import { CLINICAL_RELEASE_DECLARATION } from '../functions/api/homz/_lib.mjs';
import { DECISIONS } from '../lib/homz/decisions.mjs';

const O = 'https://pilot.example.test';
const REVIEWER = 'reviewer@example.test';

function memKV(seed = new Map()) {
  const map = seed;
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture({ release = true } = {}) {
  /* A row names its tenant and the doctor it was raised for, and the route answers it only to that
     pair. The fixture stamps them the way the seed script does. */
  const store = memKV(new Map([[DECISIONS_KEY, JSON.stringify(DECISIONS.map((row) => ({ ...row, tenant: 'tenant-a', clinician: 'doctor-reviewer' })))]]));
  const accounts = memKV();
  const env = {
    HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_ORIGIN: O,
    HOMZ_PILOT_KV: store, HOMZ_KV: memKV(), ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb(),
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: REVIEWER, clinicianId: 'doctor-reviewer', tenant: 'tenant-a', cases: [] },
      { email: 'member@example.test', clinicianId: 'member-1', tenant: 'tenant-a', cases: [] },
    ] }),
    ...(release ? { HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION } : {}),
  };
  const account = async (email, id, role) => {
    const user = { id, email, name: 'Mina Gayid', org: '', salt: 'x', iterations: 1, hash: 'x', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
    await accounts.put('user:' + id, JSON.stringify(user));
    await accounts.put('member:homzdoctor:' + id, JSON.stringify({ tenant: 'homzdoctor', user_id: id, role, joined_at: '2026-12-20T00:00:00.000Z' }));
    return (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  };
  return { env, store, reviewer: await account(REVIEWER, 'user-reviewer-1', 'reviewer'), member: await account('member@example.test', 'user-member-1', 'member') };
}

const req = (cookie, path, body) => new Request(O + path, {
  method: body === undefined ? 'GET' : 'POST',
  headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { origin: O, 'content-type': 'application/json' }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('the two decisions are waiting, with a question in both languages and answers to choose', async () => {
  const f = await fixture();
  const res = await listDecisions(f.env, req(f.reviewer, '/api/homz/clinic/decisions'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.decisions.length, 2);
  const refs = body.decisions.map((d) => d.ref).sort();
  assert.deepEqual(refs, ['#18', '#65']);
  for (const decision of body.decisions) {
    assert.ok(decision.question_en.length > 20 && decision.question_ar.length > 20, decision.ref + ' has no question in one language');
    assert.ok(decision.options.length >= 2);
    for (const option of decision.options) assert.ok(option.label_en && option.label_ar, decision.ref + ' has an option in one language only');
    assert.equal(decision.decided, null);
  }
});

test('answering records who and when, and the answer is there next time', async () => {
  const f = await fixture();
  const res = await recordDecision(f.env, req(f.reviewer, '/api/homz/clinic/decisions', { id: 'post-extraction-bleeding', value: 'emergency', note: 'fictional' }));
  assert.equal(res.status, 200);
  const saved = await res.json();
  assert.equal(saved.decision.decided.value, 'emergency');
  assert.equal(saved.decision.decided.by.name, 'Mina Gayid');
  assert.ok(saved.decision.decided.at);
  const again = await (await listDecisions(f.env, req(f.reviewer, '/api/homz/clinic/decisions'))).json();
  const item = again.decisions.find((d) => d.ref === '#65');
  assert.equal(item.decided.value, 'emergency');
});

test('a choice that is not offered is refused, and a stranger cannot answer', async () => {
  const f = await fixture();
  const bad = await recordDecision(f.env, req(f.reviewer, '/api/homz/clinic/decisions', { id: 'post-extraction-bleeding', value: 'maybe' }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'bad_choice');
  const member = await recordDecision(f.env, req(f.member, '/api/homz/clinic/decisions', { id: 'post-extraction-bleeding', value: 'emergency' }));
  assert.equal(member.status, 401);
  const anon = await listDecisions(f.env, req(null, '/api/homz/clinic/decisions'));
  assert.equal(anon.status, 401);
});

test('with the release flag off nothing is read and nothing is answered', async () => {
  const f = await fixture({ release: false });
  // The routes, not the inner functions: the flag is the route's own check, and a test that called
  // what sits behind it would be measuring the wrong layer.
  const read = await onRequestGet({ env: f.env, request: req(f.reviewer, '/api/homz/clinic/decisions') });
  assert.equal(read.status, 403);
  assert.equal((await read.json()).error, 'clinical_release_disabled');
  const write = await onRequestPost({ env: f.env, request: req(f.reviewer, '/api/homz/clinic/decisions', { id: 'real-review-path', value: 'say_it_plainly' }) });
  assert.equal(write.status, 403);
  const kept = readDecisions(f.store.map.get(DECISIONS_KEY));
  assert.equal(kept.every((row) => !row.decision), true, 'a refused answer was written');
});

test('the page names the reviewer and says he owns the product, in both languages', () => {
  const render = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
  for (const phrase of ['Mina Gayid, the clinician who owns this tool', 'not an independent clinical validation']) {
    assert.match(render, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(render, /مينا جايد/, 'the Arabic page does not name him');
  assert.match(render, /مش تحقق إكلينيكي مستقل/, 'the Arabic page does not say the review is not independent');
  // "a clinician" as an unnamed reviewer is exactly what must be gone.
  assert.equal(/Reviewed and approved by a clinician'/.test(render), false, 'the unnamed reviewer line survived');
  const en = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  const ar = readFileSync(new URL('../atlas-homz/ar/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  assert.match(en, /Mina Gayid/);
  // The page used to say there is no independent clinical reviewer, which was true of this
  // deployment and false of the design. It now says who reviews here and what a reviewer account
  // would be: checked against a licence, able to veto, unable to release in place of the doctor.
  assert.match(en, /no reviewer account has been appointed yet/);
  assert.match(en, /cannot release a case in place of the doctor/);
  assert.match(ar, /مينا جايد/);
  assert.match(ar, /مفيش حساب مراجع متعيّن لسه/);
  assert.match(ar, /مش بيقدر يعتمد حالة مكان الدكتور/);
});
