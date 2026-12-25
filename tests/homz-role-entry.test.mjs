// Each kind of person has their own page, and one door that knows which is theirs.
//
// What these tests hold: the door sends a reviewer to the queue, a member and a stranger to the
// case page, and never takes its destination from the query string. The door is a recommendation
// and not a permission, so the second half holds the queue's own answer: signed in and still
// refused says so, instead of telling somebody who is signed in to sign in.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

import { entryFor } from '../lib/homz/entry.mjs';
import { onRequestGet as enter } from '../functions/homzdoctor/enter.js';
import { readAssignedCases as list } from '../functions/api/homz/clinic/cases.js';
import { issueSession } from '../functions/api/auth/_lib.mjs';

const ORIGIN = 'https://pilot.example.test';
const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';

function memKV() {
  const map = new Map();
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

async function fixture() {
  const store = memKV();
  const accounts = memKV();
  store.put('case:' + CASE_A, JSON.stringify({
    id: CASE_A, clinic_tenant: 'tenant-a', revision: 1, status: 'waiting',
    intake: { main: 'fictional' }, fixture_class: 'operator_seeded_synthetic',
    triage: { level: 'routine' }, story_read: {}, labs: [], completeness: { ok: true },
  }));
  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_PILOT_MODE: 'synthetic-only',
    HOMZ_PILOT_ORIGIN: ORIGIN,
    HOMZ_PILOT_KV: store,
    ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb(),
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: 'reviewer@example.test', clinicianId: 'doctor-reviewer', tenant: 'tenant-a', cases: [CASE_A] },
    ] }),
  };
  const account = async (email, id, role) => {
    const user = { id, email, name: email.split('@')[0], org: '', salt: 'x', iterations: 1, hash: 'x', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
    await accounts.put('user:' + id, JSON.stringify(user));
    await accounts.put('member:homzdoctor:' + id, JSON.stringify({ tenant: 'homzdoctor', user_id: id, role, joined_at: '2026-12-20T00:00:00.000Z' }));
    return (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  };
  return {
    env,
    reviewer: await account('reviewer@example.test', 'user-reviewer-1', 'reviewer'),
    ungrantedReviewer: await account('lonely@example.test', 'user-reviewer-2', 'reviewer'),
    member: await account('member@example.test', 'user-member-1', 'member'),
  };
}

const door = (cookie, query = '') => enter({ request: new Request(ORIGIN + '/homzdoctor/enter' + query, { headers: cookie ? { cookie } : {} }), env: undefined });

test('the door sends a reviewer to the queue and everybody else to the case page', () => {
  assert.equal(entryFor({ signedIn: true, role: 'reviewer' }).href, '/homzdoctor/clinic/');
  assert.equal(entryFor({ signedIn: true, role: 'member' }).href, '/homzdoctor/app/');
  assert.equal(entryFor({ signedIn: false }).href, '/homzdoctor/app/');
  assert.equal(entryFor({ signedIn: false, role: 'reviewer' }).href, '/homzdoctor/app/', 'a role without a session is not a reviewer');
  assert.equal(entryFor({ signedIn: true, role: 'admin' }).href, '/homzdoctor/app/', 'an unknown role is never sent to a clinical surface');
});

test('the language prefix comes from a closed list, never from the link', () => {
  assert.equal(entryFor({ signedIn: true, role: 'reviewer', lang: 'ar' }).href, '/ar/homzdoctor/clinic/');
  for (const lang of ['xx', '../..//evil.test', 'https://evil.test', 'ar/', '', null, undefined]) {
    const href = entryFor({ signedIn: true, role: 'member', lang }).href;
    assert.equal(href, '/homzdoctor/app/', 'lang ' + String(lang) + ' changed the destination');
  }
});

test('the served door reads the session and answers with a redirect', async () => {
  const f = await fixture();
  const read = async (cookie, query = '') => {
    const res = await enter({ request: new Request(ORIGIN + '/homzdoctor/enter' + query, { headers: cookie ? { cookie } : {} }), env: f.env });
    return { status: res.status, to: res.headers.get('location'), cache: res.headers.get('cache-control') };
  };
  assert.deepEqual(await read(f.reviewer), { status: 302, to: '/homzdoctor/clinic/', cache: 'no-store' });
  assert.equal((await read(f.member)).to, '/homzdoctor/app/');
  assert.equal((await read(null)).to, '/homzdoctor/app/');
  assert.equal((await read(f.reviewer, '?lang=ar')).to, '/ar/homzdoctor/clinic/');
  assert.equal((await read(f.reviewer, '?lang=https://evil.test')).to, '/homzdoctor/clinic/');
});

test('a store that cannot be read sends a reviewer to the public page, not to a queue', async () => {
  const res = await enter({ request: new Request(ORIGIN + '/homzdoctor/enter', { headers: { cookie: 'atlas_homzdoctor=broken.value' } }), env: {} });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/homzdoctor/app/');
});

test('signed in and still refused says so, instead of asking them to sign in again', async () => {
  const f = await fixture();
  const queue = (cookie) => list(f.env, new Request(ORIGIN + '/api/homz/clinic/cases', { headers: cookie ? { cookie } : {} }));
  const member = await queue(f.member);
  assert.equal(member.status, 403);
  assert.equal((await member.json()).error, 'not_reviewer');
  // A reviewer whose address has no grant is the same case for this page: the role alone sees
  // nothing, so the queue refuses them and the page sends them to their own.
  const lonely = await queue(f.ungrantedReviewer);
  assert.equal(lonely.status, 403);
  assert.equal((await lonely.json()).error, 'not_reviewer');
  const stranger = await queue(null);
  assert.equal(stranger.status, 401);
  assert.equal((await stranger.json()).error, 'signed_out');
  const reviewer = await queue(f.reviewer);
  assert.equal(reviewer.status, 200);
});

test('the clinic page says the refusal in words and offers the way on, in both languages', async () => {
  globalThis.document = { documentElement: { lang: 'en' } };
  const { queueRefusal, missingTranslations } = await import('../atlas-homz/homzdoctor/render.js');
  assert.equal(queueRefusal({ ok: false, status: 403, data: { error: 'not_reviewer' } }), 'not-reviewer');
  // The other 403 keeps its own meaning: the release layer, not the person.
  assert.equal(queueRefusal({ ok: false, status: 403, data: { error: 'clinical_release_disabled' } }), 'closed');
  assert.deepEqual(missingTranslations(), []);
  const clinic = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
  assert.match(clinic, /refusal === 'not-reviewer'/, 'the page does not act on the refusal');
  assert.match(clinic, /homzdoctor\/app\//, 'the page does not send the member to their own page');
});

test('the landing sends the case-service button through the door, in every language', () => {
  /* Behaviour, not a line of the generator's source: the door is a Pages Function, which answers
     /homzdoctor/enter and nothing under a locale prefix, so a link carrying the prefix is a 404
     behind the primary button on the page that language's reader lands on first. The generator is
     Python, so this renders its own page function and reads the href it produced. */
  const script = `
import importlib.util, sys, re, json
spec = importlib.util.spec_from_file_location('bap', 'scripts/build-atlas-pages.py')
m = importlib.util.module_from_spec(spec)
sys.path.insert(0, 'scripts')
spec.loader.exec_module(m)
m.V = 'NORM'
proj = [p for p in m.PROJECTS if p['key'] == 'homzdoctor'][0]
out = {}
for lang in ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'):
    page = m.project_page(lang, proj)
    out[lang] = {
        'door': re.findall(r'<a class="btn ghost" href="([^"]*homzdoctor/enter[^"]*)"', page),
        'clinic': re.findall(r'<a class="btn ghost" href="([^"]*homzdoctor/clinic[^"]*)"', page),
    }
print(json.dumps(out))
`;
  const out = JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
  for (const lang of ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans']) {
    assert.deepEqual(out[lang].door, ['/homzdoctor/enter?lang=' + lang],
      lang + ': the door link is not the route, with that language, and no locale prefix');
    // The clinic page is served in English and Arabic only, and the landing says so, so the link
    // is prefixed for Arabic and English for the rest. It is a page, not a route: the prefix stays.
    const clinic = out[lang].clinic[0] || '';
    const expectedClinic = lang === 'ar' ? '/ar/homzdoctor/clinic/' : '/homzdoctor/clinic/';
    assert.equal(clinic, expectedClinic, lang + ': the clinic link is not where that language serves the clinic page');
  }
});
