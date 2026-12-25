// The kinds of person each site has, and the desk each one gets.
//
// The desk is the server's answer on every request: a signed-out visitor gets nothing, an account
// that has not chosen a side gets nothing, and a site with one kind of user gets nothing. A role is
// never handed out by reading a page, and a reviewer is never on a list a person can pick from.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as role } from '../functions/api/auth/role.js';
import { onRequestGet as desk } from '../functions/api/auth/desk.js';
import { DESKS, SITE_ROLES, deskFor, rolesForSite, selfServiceForSite } from '../lib/atlas-roles.mjs';
import { rolesFor, SELF_SERVICE_ROLES } from '../functions/api/auth/_lib.mjs';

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

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'dentaloop,homzdoctor,customs,innovator,genopedia,procad' });
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const get = (path, cookie) => new Request(BASE + path, { headers: cookie ? { cookie } : {} });
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const person = (email) => ({ email, name: 'Mina', password: 'a-long-password' });

test('each site has the kinds of person it actually has, and no invented ones', () => {
  assert.deepEqual(rolesForSite('homzdoctor'), ['patient', 'clinic', 'doctor', 'reviewer']);
  assert.deepEqual(rolesForSite('dentaloop'), ['clinic', 'lab']);
  assert.deepEqual(rolesForSite('customs'), ['importer', 'exporter', 'broker', 'inspector']);
  assert.deepEqual(rolesForSite('innovator'), ['inventor', 'researcher']);
  // One kind of user today: a visitor reading a lookup, or measuring a mesh. A second side would be
  // a label with nothing behind it, so there is none.
  assert.deepEqual(rolesForSite('genopedia'), ['member']);
  assert.deepEqual(rolesForSite('procad'), ['member']);
  assert.deepEqual(rolesFor('customs'), ['importer', 'exporter', 'broker', 'inspector']);
});

test('a reviewer is never on a list a person can pick from', () => {
  for (const [tenant, list] of Object.entries(SELF_SERVICE_ROLES)) {
    assert.ok(!list.includes('reviewer'), `${tenant} offers a reviewer`);
    assert.deepEqual(list, selfServiceForSite(tenant), `${tenant} drifts from the one table`);
  }
  assert.deepEqual(SELF_SERVICE_ROLES.customs, ['importer', 'exporter', 'broker', 'inspector']);
  assert.equal(SELF_SERVICE_ROLES.procad, undefined, 'a site with one kind of user offers no choice');
});

test('every desk a site offers is written in both languages and links somewhere on that site', () => {
  for (const [tenant, byRole] of Object.entries(DESKS)) {
    for (const [roleId, entry] of Object.entries(byRole)) {
      assert.ok(SITE_ROLES[tenant].roles.includes(roleId), `${tenant}/${roleId} is not a role of that site`);
      for (const lang of ['en', 'ar']) {
        const deskOne = deskFor(tenant, roleId, lang);
        assert.ok(deskOne, `${tenant}/${roleId} has no ${lang} desk`);
        assert.ok(deskOne.title.length > 2 && deskOne.line.length > 10, `${tenant}/${roleId}/${lang} is thin`);
        assert.ok(deskOne.jobs.length >= 1, `${tenant}/${roleId}/${lang} links to nothing`);
        for (const job of deskOne.jobs) {
          assert.match(job.href, new RegExp('^' + (lang === 'ar' ? '/ar/' : '/') + tenant + '/'), `${tenant}/${roleId} links off its own site: ${job.href}`);
        }
        assert.ok(deskOne.not_yours.length > 5, `${tenant}/${roleId}/${lang} does not say what it cannot do`);
      }
    }
  }
});

test('the customs sides point at their own work, not all at the pricing box', () => {
  /* The finding the matrix carried: three of four customs desks pointed at the same two
   * landmarks. The inspector's check and the exporter's origin answer each have a page now, and a
   * desk that goes back to the box is the regression this holds against. */
  const importer = deskFor('customs', 'importer', 'en');
  const exporter = deskFor('customs', 'exporter', 'en');
  const inspector = deskFor('customs', 'inspector', 'en');
  assert.deepEqual(exporter.jobs.map((j) => j.href), ['/customs/origin/', '/customs/#cc-ask']);
  assert.deepEqual(inspector.jobs.map((j) => j.href), ['/customs/check/', '/customs/#cc-ask']);
  assert.equal(importer.jobs[0].href, '/customs/#cc-ask', 'the importer prices, and that is the box');
  assert.notEqual(exporter.jobs[0].href, importer.jobs[0].href);
  assert.notEqual(inspector.jobs[0].href, importer.jobs[0].href);
  assert.deepEqual(deskFor('customs', 'exporter', 'ar').jobs.map((j) => j.href),
    ['/ar/customs/origin/', '/ar/customs/#cc-ask']);
});

test('the roles of one site do not read as each other', () => {
  for (const [tenant, byRole] of Object.entries(DESKS)) {
    const seen = new Map();
    for (const roleId of Object.keys(byRole)) {
      const one = deskFor(tenant, roleId, 'en');
      const key = one.title + '|' + one.line;
      assert.ok(!seen.has(key), `${tenant}: ${roleId} reads the same as ${seen.get(key)}`);
      seen.set(key, roleId);
    }
  }
});

test('signed out, an unknown site and a hand-typed URL all get nothing', async () => {
  const e = env();
  const unknown = await desk({ request: get('/api/auth/desk?tenant=nope'), env: e });
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).desk, null);
  for (const tenant of ['customs', 'homzdoctor', 'dentaloop', 'innovator', 'procad']) {
    const answer = await desk({ request: get('/api/auth/desk?tenant=' + tenant), env: e });
    assert.equal(answer.status, 200);
    const body = await answer.json();
    assert.equal(body.signed_in, false);
    assert.equal(body.desk, null);
  }
});

test('an account that has not chosen a side gets nothing, and reading the desk hands out no role', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person('nobody@example.com') }), env: e });
  assert.equal(created.status, 201);
  const cookie = cookieOf(created);
  const answer = await desk({ request: get('/api/auth/desk?tenant=customs', cookie), env: e });
  const body = await answer.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.role, null);
  assert.equal(body.desk, null);
  // A read must not create the row it is reporting on: the account still has no side afterwards.
  const rows = await e.ATLAS_ACCOUNTS_DB.prepare('SELECT count(*) AS n FROM site_roles WHERE tenant = ?').bind('customs').first();
  assert.equal(rows.n, 0, 'reading the desk wrote a role row');
});

test('choosing a side is what produces a desk, and the desk is that side\u2019s work', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person('inspector@example.com') }), env: e });
  const cookie = cookieOf(created);
  const chosen = await role({ request: post('/api/auth/role', { tenant: 'customs', role: 'inspector' }, cookie), env: e });
  assert.equal(chosen.status, 200);
  const answer = await desk({ request: get('/api/auth/desk?tenant=customs', cookie), env: e });
  const body = await answer.json();
  assert.equal(body.role, 'inspector');
  assert.equal(body.status, 'active');
  assert.equal(body.desk.title, 'Inspector');
  assert.deepEqual(body.desk.jobs.map((job) => job.href), ['/customs/check/', '/customs/#cc-ask'],
    'the inspector checks a declaration; the importer prices one');
  assert.match(body.desk.not_yours, /assessment/i);

  // The same account on another site has no side there, so it has no desk there either.
  const elsewhere = await desk({ request: get('/api/auth/desk?tenant=dentaloop', cookie), env: e });
  assert.equal((await elsewhere.json()).desk, null);
});

test('the Arabic page gets an Arabic desk that links to the Arabic page', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'dentaloop', role: 'lab', ...person('lab@example.com') }), env: e });
  const cookie = cookieOf(created);
  const answer = await desk({ request: get('/api/auth/desk?tenant=dentaloop&lang=ar', cookie), env: e });
  const body = await answer.json();
  assert.equal(body.desk.lang, 'ar');
  assert.equal(body.desk.title, 'معمل');
  assert.deepEqual(body.desk.jobs.map((job) => job.href), ['/ar/dentaloop/lab/queue/', '/ar/dentaloop/lab/']);
  // An unknown language falls back to English rather than inventing a third.
  const other = await desk({ request: get('/api/auth/desk?tenant=dentaloop&lang=de', cookie), env: e });
  assert.equal((await other.json()).desk.lang, 'en');
});

test('a doctor whose licence is not checked yet is told so on their desk', async () => {
  const e = env();
  const created = await signup({
    request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'doctor', licence_no: 'EG-DERM-12345', licence_country: 'Egypt', ...person('doc@example.com') }), env: e,
  });
  assert.equal(created.status, 201);
  const cookie = cookieOf(created);
  const answer = await desk({ request: get('/api/auth/desk?tenant=homzdoctor', cookie), env: e });
  const body = await answer.json();
  assert.equal(body.role, 'doctor');
  assert.equal(body.status, 'invited');
  assert.match(body.desk.pending, /Unverified/);
  assert.deepEqual(body.desk.jobs.map((job) => job.href), ['/homzdoctor/clinic/', '/homzdoctor/clinic/#hd-decisions']);
});

test('a reviewer cannot be chosen, on any site', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person('rev@example.com') }), env: e });
  const cookie = cookieOf(created);
  const refused = await role({ request: post('/api/auth/role', { tenant: 'homzdoctor', role: 'reviewer' }, cookie), env: e });
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'role_required');
});

test('a site with one kind of user says so instead of offering a choice', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'procad', ...person('one@example.com') }), env: e });
  assert.equal(created.status, 201);
  const cookie = cookieOf(created);
  const refused = await role({ request: post('/api/auth/role', { tenant: 'procad', role: 'technician' }, cookie), env: e });
  assert.equal(refused.status, 404);
  assert.equal((await refused.json()).error, 'one_role');
});

test('the account page does not look like it has a side until a save comes back', async () => {
  const { readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const script = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  // An unsaved account gets an empty option, selected, and a line that says nothing is chosen.
  assert.match(script, /blank\.value = ''/, 'the control needs an empty option');
  assert.match(script, /if \(!stored\) blank\.selected = true/, 'an unsaved account must show nothing selected');
  assert.match(script, /role_none/, 'the line that says no side is chosen');
  assert.match(script, /role_unsaved/, 'a selection that is not saved must not read as a side');
  // And the page's own config carries those sentences, in both languages the page is written in.
  const code = `
import importlib.util, json, sys, html, re
spec = importlib.util.spec_from_file_location('account_pages', 'scripts/account_pages.py')
m = importlib.util.module_from_spec(spec); sys.path.insert(0, 'scripts'); spec.loader.exec_module(m)
out = []
for lang in ('en', 'ar'):
    page = m.account_body(lang, 'customs', 'Customs Compass', '/customs/account/')
    conf = json.loads(html.unescape(re.search(r'data-config="([^"]*)"', page).group(1)))
    out.append({k: conf['strings'].get(k) for k in ('role_pick', 'role_none', 'role_unsaved')})
print(json.dumps(out, ensure_ascii=False))
`;
  const conf = JSON.parse(execFileSync('python3', ['-c', code], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' }));
  for (const one of conf) {
    for (const key of ['role_pick', 'role_none', 'role_unsaved']) {
      assert.ok(one[key] && one[key].length > 3, `${key} is missing from the account page config`);
    }
  }
  assert.notEqual(conf[0].role_none, conf[1].role_none, 'the Arabic line is not the English one');
});
