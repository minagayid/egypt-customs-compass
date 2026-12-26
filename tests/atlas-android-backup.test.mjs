// The app is a Trusted Web Activity shell around a signed-in session. A backup that leaves the
// device takes the session with it, so backup is refused rather than accepted - decided on
// 26 December 2026, with the reason written where the setting is, not only in the audit row.
//
// This file first shipped with a guard that read the manifest as text: it matched the attribute and
// looked at the 900 characters above it. The manifest it was guarding had the note written inside
// the <application> start tag, which is invalid XML, so the file did not parse - and the test passed
// while two workflows on the runner failed on it. Text about a file is not the file: the first test
// here parses it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url));
const manifest = readFileSync(path, 'utf8');

test('the manifest is well-formed XML, so the Android build can merge it', () => {
  execFileSync('python3', ['-c', 'import sys, xml.dom.minidom as m; m.parse(sys.argv[1])', path],
    { stdio: 'pipe' });
});

test('the Android app refuses device backup, and says why where the setting is', () => {
  assert.match(manifest, /android:allowBackup="false"/, 'backup is off');
  assert.ok(!/android:allowBackup="true"/.test(manifest), 'and it is not left on anywhere');
  const at = manifest.indexOf('android:allowBackup');
  const comment = manifest.slice(Math.max(0, at - 900), at);
  assert.match(comment, /26 December 2026/, 'the decision is dated');
  assert.match(comment, /session/i, 'and the reason is the session, not a default');
});

test('no comment sits inside a start tag, which is what broke the build', () => {
  // Cheap and exact for this file: between '<' and '>' of a tag there is no comment, ever.
  const tags = manifest.match(/<[^!?][^>]*>/g) || [];
  for (const tag of tags) {
    assert.ok(!tag.includes('<!--'), 'a comment inside a start tag: ' + tag.slice(0, 60));
  }
});
