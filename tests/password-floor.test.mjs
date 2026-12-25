// The password floor a credential screen states, and where its script gets it from.
//
// It lived as a 10 typed into account.js and a "(10+)" label beside it, which is how a page comes
// to promise a floor its own field does not enforce. The page writes the number now, and the script
// reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the credential screens take the floor from the page, not from the script', () => {
  const pages = read('../scripts/account_pages.py');
  assert.match(pages, /^DEFAULT_PASS_MIN = 12$/m, 'the screens default to a different floor');
  const js = read('../atlas-pages/account.js');
  assert.match(js, /Number\(cfg\.pass_min\) \|\| 12/, 'the script falls back to a different floor');
  assert.doesNotMatch(js, /password\.length < 1\d/, 'the script holds a typed-in floor');
});
