import assert from 'node:assert/strict';
import {test} from 'node:test';
import assets from '../lib/atlas-verified/preview-assets.mjs';
test('sign in, enrollment, and recovery have separate controls and correct autocomplete',()=>{
 for(const path of ['/', '/preview.html']){
  const forms=Object.fromEntries([...assets[path].matchAll(/<form id="([^"]+)"[^>]*>([\s\S]*?)<\/form>/g)].map(([,id,body])=>[id,body]));
  assert.equal(Object.keys(forms).length,3);
  assert.match(forms['signin-form'],/id="signin-email" name="username"[^>]+autocomplete="username"/);
  assert.match(forms['signin-form'],/id="signin-password" name="password"[^>]+autocomplete="current-password"/);
  assert.doesNotMatch(forms['signin-form'],/new-password|value="create"/);
  assert.match(forms['create-form'],/autocomplete="new-password"/);
  assert.match(forms['create-form'],/value="resend"/);
  assert.doesNotMatch(forms['reset-form'],/type="password"/);
  assert.match(forms['reset-form'],/value="reset"/);
  const ids=[...assets[path].matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
 }
 assert.match(assets['/preview-ui.mjs'],/action==='reset'\?\{\}/);
});
