// DentaLoop cases carry an author and a state, and a lab queue filters on the state.
//
// The tests that matter here are the two the owner asked for: a case filed before signing in
// belongs to nobody and appears in no queue, and a second clinic's list is empty. Everything
// else is there to prove a state change is a label and never a delete.
import { markVerified, memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as casePost, onRequestGet as caseGet, onRequestPatch as casePatch, onRequestDelete as caseDelete, stateOf, submitCase } from '../functions/api/dentaloop/case.js';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'dentaloop' });
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];

async function signUpClinic(e, address, role = 'clinic') {
  const res = await signup({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST',
      headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'dentaloop', email: address, name: 'Clinic ' + address, password: 'a-long-password', role }),
    }),
    env: e,
  });
  /* Filing a case is gated on a confirmed address (tests/atlas-unverified-case-gate.test.mjs), and
     this file is about the case's author and state, so its clinics are confirmed accounts. */
  markVerified(e.ATLAS_ACCOUNTS_DB, address);
  return { res, cookie: cookieOf(res) };
}

/* The order has to pass the server's own check now that the store refuses a bad one, and
   this file is about the case's author and state, not about validation. The dates are
   relative so the fixture does not go stale. */
function validOrder(lab) {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  return {
    dentist: 'Dr A', practice: 'Clinic A', contact: 'clinic@example.invalid', attested: true,
    lab, sent: day(0), due: day(14), appointment: '', urgency: 'routine', indication: 'crown',
    units: [{ fdi: 11, role: 'unit' }, { fdi: 12, role: 'unit' }], material: 'zirconia',
    substitution: 'ask_first', shade_system: 'vita_classical', shade: 'A2', stage: 'final',
    enclosures: ['scan'], delivery: 'pickup', delivery_address: '',
    conditional: { margin: '1.0', thickness: '1.5', contacts: 'light', occlusion: 'even' },
    case_teeth: [11, 12], versions: []
  };
}

function submit(cookie, { demo = false, lab = 'Nile Dental Lab' } = {}) {
  return casePost({
    request: new Request(BASE + '/api/dentaloop/case', {
      method: 'POST',
      headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({
        lab: { name: lab },
        order: validOrder(lab),
        demo,
      }),
    }),
    env: submitEnv,
  });
}
let submitEnv;

async function queue(e, slug, token, state) {
  const url = BASE + '/api/dentaloop/case?lab=' + encodeURIComponent(slug) + (state ? '&state=' + state : '');
  const res = await caseGet({ request: new Request(url, { headers: token ? { 'x-lab-token': token } : {} }), env: e });
  return { status: res.status, body: await res.json() };
}

test('a clinic files a case: it is open, it has an author, and the lab queue shows it', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const posted = await submit(cookie);
  const body = await posted.json();
  assert.equal(posted.status, 200);
  assert.equal(body.ok, true);
  const token = body.invite && body.invite.token;
  assert.ok(token, 'the first case to a new lab mints that lab\'s claim link');

  const got = await queue(e, body.lab.slug, token);
  assert.equal(got.status, 200);
  assert.equal(got.body.cases.length, 1);
  assert.equal(got.body.cases[0].state, 'open');
  assert.ok(got.body.cases[0].author, 'the queue names the account that filed it');
});

test('a case cannot be filed before signing in, and an ownerless row is in no queue and no list', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  /* The public lab page used to file anonymously. A case is a real order addressed to a lab, so
     the boundary refuses one from nobody: D-02 in the production audit. What follows still holds
     for a row that has no author, so the row is built by the engine rather than by the route. */
  const refused = await submit(null, { lab: 'Anonymous Lab' });
  assert.equal(refused.status, 401, 'an anonymous submission is refused at the boundary');
  assert.equal((await refused.json()).code, 'sign_in_required');

  const anon = await submitCase({ order: validOrder('Anonymous Lab'), lab: { name: 'Anonymous Lab' } }, e, new Date(), 'dentaloop', null);
  assert.equal(anon.ok, true, 'the engine can still write an ownerless row, which is what the rest of this test is about');
  assert.equal(anon.invite && anon.invite.token ? 'has token' : 'no token', 'has token');
  assert.ok(anon.claim && anon.claim.token, 'and it carries the one secret that could claim it');

  const token = anon.invite.token;
  const openQueue = await queue(e, anon.lab.slug, token);
  assert.equal(openQueue.body.cases.length, 0, 'an unclaimed case is never work a lab can take');
  const allQueue = await queue(e, anon.lab.slug, token, 'all');
  assert.equal(allQueue.body.cases.length, 0, 'not even under state=all');

  const mine = await caseGet({ request: new Request(BASE + '/api/dentaloop/case?mine=1', { headers: { cookie } }), env: e });
  const mineBody = await mine.json();
  assert.equal(mineBody.cases.length, 0, 'and it is not in a signed-in clinic\'s list either');
});

test('claiming attaches the author and keeps the case, and takes the secret minted with it', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const anon = await submitCase({ order: validOrder('Claim Lab'), lab: { name: 'Claim Lab' } }, e, new Date(), 'dentaloop', null);
  assert.equal(anon.ok, true, JSON.stringify(anon));

  // A reference alone is not enough: the claim needs the secret the case was filed with.
  const withoutSecret = await casePost({
    request: new Request(BASE + '/api/dentaloop/case?claim=' + encodeURIComponent(anon.reference), {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie }, body: '{}',
    }),
    env: e,
  });
  assert.equal(withoutSecret.status, 403, 'no claim secret, no claim');

  const claimed = await casePost({
    request: new Request(BASE + '/api/dentaloop/case?claim=' + encodeURIComponent(anon.reference), {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie, 'x-claim-secret': anon.claim.token }, body: '{}',
    }),
    env: e,
  });
  assert.equal(claimed.status, 200);
  const claimedBody = await claimed.json();
  assert.equal(claimedBody.state, 'open');

  const q = await queue(e, anon.lab.slug, anon.invite.token);
  assert.equal(q.body.cases.length, 1, 'the claimed case is now in the queue');
  assert.ok(q.body.cases[0].author);
  assert.equal(q.body.cases[0].reference, anon.reference, 'same case, not a new one');
});

test('a second clinic\'s list is empty, and the first clinic cannot see the second\'s case', async () => {
  const e = env(); submitEnv = e;
  const first = await signUpClinic(e, 'one@clinic.test');
  const second = await signUpClinic(e, 'two@clinic.test');

  const a = await (await submit(first.cookie, { lab: 'Shared Lab' })).json();
  const b = await (await submit(second.cookie, { lab: 'Shared Lab' })).json();
  assert.notEqual(a.reference, b.reference);

  const mineA = await (await caseGet({ request: new Request(BASE + '/api/dentaloop/case?mine=1', { headers: { cookie: first.cookie } }), env: e })).json();
  const mineB = await (await caseGet({ request: new Request(BASE + '/api/dentaloop/case?mine=1', { headers: { cookie: second.cookie } }), env: e })).json();
  assert.deepEqual(mineA.cases.map((c) => c.reference), [a.reference], 'clinic one sees only its own');
  assert.deepEqual(mineB.cases.map((c) => c.reference), [b.reference], 'clinic two sees only its own');

  // And a third clinic, which filed nothing, sees an empty list rather than everyone's cases.
  const third = await signUpClinic(e, 'three@clinic.test');
  const mineC = await (await caseGet({ request: new Request(BASE + '/api/dentaloop/case?mine=1', { headers: { cookie: third.cookie } }), env: e })).json();
  assert.deepEqual(mineC.cases, [], 'a clinic with no cases sees an empty list');
});

test('demo, junk and archived take a case out of the open queue without deleting it', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const filed = await (await submit(cookie, { lab: 'State Lab' })).json();
  const token = filed.invite.token;

  const move = async (state, by) => {
    const res = await casePatch({
      request: new Request(BASE + '/api/dentaloop/case?ref=' + encodeURIComponent(filed.reference), {
        method: 'PATCH',
        headers: { origin: BASE, 'content-type': 'application/json', ...(by === 'lab' ? { 'x-lab-token': token } : { cookie }) },
        body: JSON.stringify({ state }),
      }),
      env: e,
    });
    return { status: res.status, body: await res.json() };
  };

  assert.equal((await move('demo', 'clinic')).body.state, 'demo');
  assert.equal((await queue(e, filed.lab.slug, token)).body.cases.length, 0, 'demo leaves the open queue');
  assert.equal((await queue(e, filed.lab.slug, token, 'demo')).body.cases.length, 1, 'and is still there under state=demo');

  assert.equal((await move('junk', 'lab')).body.state, 'junk', 'the lab holding the claim link can mark it too');
  assert.equal((await queue(e, filed.lab.slug, token, 'junk')).body.cases.length, 1);

  assert.equal((await move('archived', 'clinic')).body.state, 'archived');
  assert.equal((await queue(e, filed.lab.slug, token, 'archived')).body.cases.length, 1);

  // Nothing was deleted: the row still exists with its chart and its author.
  const raw = [...e.ATLAS_ACCOUNTS_KV.map.entries()].filter(([k]) => k.startsWith('dl:dentaloop:case:')).map(([, v]) => JSON.parse(v.value));
  assert.equal(raw.length, 1, 'one case, still stored');
  assert.equal(raw[0].state, 'archived');
  assert.ok(raw[0].order && raw[0].order.case_teeth.length === 2, 'the chart survived every state change');
  assert.ok(raw[0].by_user, 'and so did the author');
});

test('a state a lab may not set is refused', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const filed = await (await submit(cookie, { lab: 'Strict Lab' })).json();
  const res = await casePatch({
    request: new Request(BASE + '/api/dentaloop/case?ref=' + encodeURIComponent(filed.reference), {
      method: 'PATCH', headers: { origin: BASE, 'content-type': 'application/json', cookie }, body: JSON.stringify({ state: 'deleted' }),
    }),
    env: e,
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'bad_state');
});

test('a lab account cannot file a case, and DentaLoop signup needs a role', async () => {
  const e = env(); submitEnv = e;
  const noRole = await signup({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'dentaloop', email: 'x@clinic.test', name: 'X', password: 'a-long-password' }),
    }),
    env: e,
  });
  assert.equal(noRole.status, 400);
  assert.equal((await noRole.json()).error, 'role_required');

  const badRole = await signup({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'dentaloop', email: 'y@clinic.test', name: 'Y', password: 'a-long-password', role: 'admin' }),
    }),
    env: e,
  });
  assert.equal(badRole.status, 400, 'a role outside the list is refused rather than stored');

  const lab = await signUpClinic(e, 'lab@lab.test', 'lab');
  const who = await (await me({ request: new Request(BASE + '/api/auth/me?tenant=dentaloop', { headers: { cookie: lab.cookie } }), env: e })).json();
  assert.equal(who.role, 'lab');

  const filed = await submit(lab.cookie, { lab: 'Lab Lab' });
  assert.equal(filed.status, 403);
  assert.equal((await filed.json()).code, 'lab_account_cannot_file');

  // A site without two sides still signs up without a role.
  const other = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs' };
  const customs = await signup({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'customs', email: 'c@clinic.test', name: 'Customs Clinic', password: 'a-long-password' }),
    }),
    env: other,
  });
  assert.equal(customs.status, 201);
  /* Customs has one role, so the answer carries none: a role is a fact about a site that has
     sides, and inventing 'member' here would be a row nobody reads. */
  assert.equal((await customs.json()).role, null);
});

test('a queue opens only with the claim link, and a wrong one is refused', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const filed = await (await submit(cookie, { lab: 'Token Lab' })).json();

  const noToken = await queue(e, filed.lab.slug, null);
  assert.equal(noToken.status, 401);
  const wrong = await queue(e, filed.lab.slug, 'dentaloop.' + 'a'.repeat(40));
  assert.equal(wrong.status, 401);
});

test('an old record with no state reads as open when it has an author, unclaimed when it has none', () => {
  assert.equal(stateOf({ by_user: 'u1' }), 'open');
  assert.equal(stateOf({ by_user: null }), 'unclaimed');
  assert.equal(stateOf({ by_user: 'u1', demo: true }), 'demo');
  assert.equal(stateOf({ by_user: 'u1', state: 'archived', demo: true }), 'archived', 'an explicit state wins');
});

test('a lab cannot destroy a case: only the owner token deletes, and the queue archives instead', async () => {
  const e = env(); submitEnv = e;
  const { cookie } = await signUpClinic(e, 'one@clinic.test');
  const filed = await (await submit(cookie, { lab: 'Owned Lab' })).json();
  const token = filed.invite.token;
  const del = (owner) => caseDelete({
    request: new Request(BASE + '/api/dentaloop/case?ref=' + encodeURIComponent(filed.reference), {
      method: 'DELETE', headers: { 'x-lab-token': token, ...(owner ? { 'x-owner-token': owner } : {}) },
    }),
    env: e,
  });

  const noOwnerToken = await del(null);
  assert.equal(noOwnerToken.status, 403, 'a lab holding the claim link still cannot delete');
  assert.equal((await noOwnerToken.json()).code, 'owner_only');
  const wrongOwner = await del('not-the-token');
  assert.equal(wrongOwner.status, 403);

  // The case is still there after both attempts.
  assert.equal((await queue(e, filed.lab.slug, token)).body.cases.length, 1);

  const ownerEnv = { ...e, ATLAS_OWNER_TOKEN: 'owner-secret-value' };
  const asOwner = await caseDelete({
    request: new Request(BASE + '/api/dentaloop/case?ref=' + encodeURIComponent(filed.reference), {
      method: 'DELETE', headers: { 'x-lab-token': token, 'x-owner-token': 'owner-secret-value' },
    }),
    env: ownerEnv,
  });
  assert.equal(asOwner.status, 200);
  assert.equal((await asOwner.json()).ok, true);
});
