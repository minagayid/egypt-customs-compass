/* The deploy is up when three surfaces agree, not when one of them announces a new commit.
 *
 * On 25 December 2026 /version.json named the new commit and the deployment record named it too,
 * while the function routes were still answering from the previous deployment. The first read in
 * that window said a good deploy was broken. This check exists so the next reader is told which of
 * the three disagreed instead of being told the deploy failed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const SRC = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const GATE = SRC('scripts/check-served-identity.py');
const BUILD = SRC('scripts/build-atlas.py');
const WORKFLOW = SRC('.github/workflows/demo-checks.yml');

test('the gate reads all three identities and names the one that disagrees', () => {
  assert.match(GATE, /version\.json/, 'the manifest is not read');
  assert.match(GATE, /\/api\/build/, 'the function identity is not read');
  assert.match(GATE, /page token/, 'the page token is not read');
  assert.match(GATE, /DISAGREE %-9s/, 'a disagreement is not attributed to a surface');
  assert.match(GATE, /--wait/, 'the gate cannot wait out the window it exists for');
});

test('the build writes the identity the function reports, outside the hash it reports', () => {
  assert.match(BUILD, /functions\/api\/build\.js/, 'the build does not write an identity route');
  assert.match(BUILD, /functions\.hexdigest\(\)\[:8\], version, commit/,
    'the identity route does not carry the hash the manifest will carry');
});

test('the publish job runs the check before it says the run succeeded', () => {
  const at = WORKFLOW.indexOf('check-served-identity.py');
  assert.notEqual(at, -1, 'the workflow does not run the identity check');
  assert.ok(WORKFLOW.indexOf('check-google-signin.py') > at,
    'the identity check runs after the sign-in check, so a lagging function reads as a bad variable');
});
