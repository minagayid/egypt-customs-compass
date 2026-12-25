// The setup answer is a served surface that reports the site's own state, and a bare read of it
// must not say Google is off on a deployment where Google works. It did: the client id is per
// site now, so a call that named no site resolved the old global names, found nothing, and
// answered google:false - which a QA read then recorded as a limit on the evidence.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as setup } from '../functions/api/auth/setup.js';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list() { return { keys: [...map.keys()].map((name) => ({ name })), list_complete: true }; },
  };
}

/* Every site configured the way production is: its own client id, project and key. */
function configured() {
  const env = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'homzdoctor,innovator,customs,procad,dentaloop,genopedia' };
  for (const id of ['HOMZDOCTOR', 'INNOVATOR', 'CUSTOMS', 'PROCAD', 'DENTALOOP', 'GENOPEDIA']) {
    env['ATLAS_PROD_GOOGLE_CLIENT_ID_' + id] = 'client-' + id.toLowerCase() + '.apps.googleusercontent.com';
    env['ATLAS_PROD_FIREBASE_PROJECT_ID_' + id] = 'atlas-' + id.toLowerCase() + '-auth';
    env['ATLAS_PROD_FIREBASE_WEB_API_KEY_' + id] = 'key-' + id.toLowerCase();
  }
  return env;
}

const get = (env, query = '') => setup({ request: new Request(BASE + '/api/auth/setup' + query), env });

test('a bare read reports the deployment, not a default that does not exist', async () => {
  const body = await (await get(configured())).json();
  assert.equal(body.tenant_required, true, 'the answer says it is not about one site');
  assert.equal(body.google, true, 'and it does not claim Google is off where it is on');
  assert.equal(body.signup, true);
  assert.equal(body.google_client_id, null, 'there is no single client id to name');
  assert.equal(Object.keys(body.tenants).length, 6, 'every site is answered for');
  for (const [id, t] of Object.entries(body.tenants)) {
    assert.equal(t.google, true, id + ' can finish a Google sign-in');
    assert.equal(t.signup, true, id + ' has signup open');
  }
});

test('a bare read is true only when every site can finish one', async () => {
  const env = configured();
  delete env.ATLAS_PROD_GOOGLE_CLIENT_ID_DENTALOOP;
  const body = await (await get(env)).json();
  assert.equal(body.google, false, 'one site short means the deployment is not fully ready');
  assert.equal(body.tenants.dentaloop.google, false, 'and the answer names which one');
  assert.equal(body.tenants.homzdoctor.google, true);
});

test('a named read still answers for that one site, unchanged in shape', async () => {
  const body = await (await get(configured(), '?tenant=homzdoctor')).json();
  assert.equal(body.google, true);
  assert.equal(body.google_client_id, 'client-homzdoctor.apps.googleusercontent.com');
  assert.equal(body.tenants, undefined, 'a named read says nothing about the other sites');
});
