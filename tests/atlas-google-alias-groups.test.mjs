// The OAuth configuration as three complete groups, and a mixture refused rather than resolved.
//
// The fixture values are deliberately distinct between groups, with a different shape in each, so a
// test can tell which group answered: if the canonical and legacy fixtures shared a value, a mixed
// triple would pass unnoticed, which is how an earlier version of this passed eight tests while
// still assembling values from two projects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { googleConfig } from '../functions/api/auth/_lib.mjs';

const SITES = ['customs', 'dentaloop', 'genopedia', 'homzdoctor', 'innovator', 'procad'];

const siteGroup = (site) => ({
  ['ATLAS_PROD_GOOGLE_CLIENT_ID_' + site.toUpperCase()]: 'site-client-' + site,
  ['ATLAS_PROD_FIREBASE_PROJECT_ID_' + site.toUpperCase()]: 'site-project-' + site,
  ['ATLAS_PROD_FIREBASE_WEB_API_KEY_' + site.toUpperCase()]: 'site-key-' + site,
});
const CANONICAL = {
  ATLAS_GOOGLE_CLIENT_ID: 'canonical-client',
  ATLAS_GOOGLE_FIREBASE_PROJECT: 'canonical-project',
  ATLAS_GOOGLE_FIREBASE_KEY: 'canonical-key',
};
const LEGACY = {
  ATLAS_PROD_GOOGLE_CLIENT_ID: 'legacy-client',
  ATLAS_PROD_FIREBASE_PROJECT_ID: 'legacy-project',
  ATLAS_PROD_FIREBASE_WEB_API_KEY: 'legacy-key',
};
const EMPTY = { clientId: '', projectId: '', webApiKey: '' };
const expect = (clientId, projectId, webApiKey) => ({ clientId, projectId, webApiKey });

test('a complete site-specific group wins over complete canonical and legacy groups', () => {
  for (const site of SITES) {
    const config = googleConfig({ ...LEGACY, ...CANONICAL, ...siteGroup(site) }, site);
    assert.deepEqual(config, expect('site-client-' + site, 'site-project-' + site, 'site-key-' + site));
  }
});

test('a complete canonical group is used when the site has none of its own', () => {
  assert.deepEqual(googleConfig({ ...CANONICAL }, 'customs'), expect('canonical-client', 'canonical-project', 'canonical-key'));
});

test('a complete legacy group is used only when site-specific and canonical are both absent', () => {
  assert.deepEqual(googleConfig({ ...LEGACY }, 'customs'), expect('legacy-client', 'legacy-project', 'legacy-key'));
});

test('canonical project with legacy key is a mixture and resolves to nothing', () => {
  const config = googleConfig({ ATLAS_GOOGLE_FIREBASE_PROJECT: 'canonical-project', ATLAS_PROD_FIREBASE_WEB_API_KEY: 'legacy-key' }, 'genopedia');
  assert.deepEqual(config, EMPTY, 'a canonical project with a legacy key is not a configuration');
});

test('canonical client with legacy project and key is a mixture and resolves to nothing', () => {
  const config = googleConfig({
    ATLAS_GOOGLE_CLIENT_ID: 'canonical-client',
    ATLAS_PROD_FIREBASE_PROJECT_ID: 'legacy-project',
    ATLAS_PROD_FIREBASE_WEB_API_KEY: 'legacy-key',
  }, 'procad');
  assert.deepEqual(config, EMPTY);
});

test('a site-specific client with a complete canonical group does not borrow the rest', () => {
  const config = googleConfig({ ...CANONICAL, ATLAS_PROD_GOOGLE_CLIENT_ID_DENTALOOP: 'site-client-dentaloop' }, 'dentaloop');
  assert.deepEqual(config, EMPTY, 'one site-specific value makes the site-specific group the decider, and it is incomplete');
});

test('a partial canonical group resolves to nothing even when a complete legacy group exists', () => {
  const config = googleConfig({ ATLAS_GOOGLE_CLIENT_ID: 'canonical-client', ...LEGACY }, 'innovator');
  assert.deepEqual(config, EMPTY, 'the first group with any value decides, and it is incomplete');
});

test('a partial legacy group resolves to nothing', () => {
  const config = googleConfig({ ATLAS_PROD_FIREBASE_PROJECT_ID: 'legacy-project', ATLAS_PROD_FIREBASE_WEB_API_KEY: 'legacy-key' }, 'customs');
  assert.deepEqual(config, EMPTY);
});

test('one site configuration is never answered to another site', () => {
  assert.deepEqual(googleConfig({ ...siteGroup('customs') }, 'innovator'), EMPTY);
  assert.deepEqual(googleConfig({ ...siteGroup('customs') }, 'customs'), expect('site-client-customs', 'site-project-customs', 'site-key-customs'));
});

test('six sites with all three groups set each get their own, and no two answers match', () => {
  const env = { ...CANONICAL, ...LEGACY };
  for (const site of SITES) Object.assign(env, siteGroup(site));
  const answers = SITES.map((site) => JSON.stringify(googleConfig(env, site)));
  assert.equal(new Set(answers).size, 6, 'six distinct answers');
  for (const site of SITES) {
    assert.deepEqual(googleConfig(env, site), expect('site-client-' + site, 'site-project-' + site, 'site-key-' + site));
  }
});

test('a tenant that is not one of the six gets nothing, whatever is configured', () => {
  assert.deepEqual(googleConfig({ ...CANONICAL, ...LEGACY }, 'not-a-site'), EMPTY);
  assert.deepEqual(googleConfig({ ...CANONICAL, ...LEGACY }, ''), EMPTY);
});

test('nothing configured at all resolves to nothing', () => {
  assert.deepEqual(googleConfig({}, 'customs'), EMPTY);
});

test('every answer is one whole group, never a value from two', () => {
  const env = { ...CANONICAL, ...LEGACY, ...siteGroup('homzdoctor') };
  const config = googleConfig(env, 'homzdoctor');
  const group = Object.keys(config).map((key) => config[key]);
  assert.ok(group.every((entry) => entry.startsWith('site-')), 'all three values come from the site group');
  const canonicalOnly = googleConfig(CANONICAL, 'customs');
  assert.ok(Object.values(canonicalOnly).every((entry) => entry.startsWith('canonical-')));
  const legacyOnly = googleConfig(LEGACY, 'customs');
  assert.ok(Object.values(legacyOnly).every((entry) => entry.startsWith('legacy-')));
});
