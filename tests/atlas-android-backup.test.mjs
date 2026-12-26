// The app is a Trusted Web Activity shell around a signed-in session. A backup that leaves the
// device takes the session with it, so backup is refused rather than accepted - decided on
// 26 December 2026, with the reason written where the setting is, not only in the audit row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');

test('the Android app refuses device backup, and says why where the setting is', () => {
  assert.match(manifest, /android:allowBackup="false"/, 'backup is off');
  assert.ok(!/android:allowBackup="true"/.test(manifest), 'and it is not left on anywhere');
  const around = manifest.slice(manifest.indexOf('android:allowBackup'));
  const comment = manifest.slice(Math.max(0, manifest.indexOf('android:allowBackup') - 900), manifest.indexOf('android:allowBackup'));
  assert.match(comment, /26 December 2026/, 'the decision is dated');
  assert.match(comment, /session/i, 'and the reason is the session, not a default');
  assert.ok(around.length > 0);
});
