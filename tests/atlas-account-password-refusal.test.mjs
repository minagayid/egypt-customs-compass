// A Google sign-in refused because the address already has a password account.
//
// The refusal is right - an address is not proof of owning the account that carries it - but it
// used to be a dead end for exactly the person who asked for Google sign-in because they do not
// keep passwords. The page now puts the address the credential proved into the email field, puts
// the cursor in the password field, and says what to do if the password is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = () => readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
const strings = () => readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');

test('the refusal fills the address and points at the password field', () => {
  const source = page();
  const start = source.indexOf("result.data.error === 'account_has_password'");
  assert.notEqual(start, -1, 'the refusal is recognised by its own error code');
  const body = source.slice(start, start + 700);
  assert.match(body, /emailInCredential/, 'the address comes from the credential Google signed');
  assert.match(body, /in-email/, 'and is put in the email field');
  assert.match(body, /in-pass/, 'the cursor goes to the password field');
  assert.match(body, /can_connect/, 'and the refusal says the page may finish the connection');
});

test('the sentence a person reads comes from the server, in the state it describes', () => {
  /* The page used to bolt its own hint onto the server's refusal. The refusal now carries the
     whole sentence and a can_connect flag, so there is one place that decides what a person in
     this state is told - and no second copy of the wording to drift. */
  const source = strings();
  assert.doesNotMatch(source, /password_account_hint/, 'the bolted-on hint is gone');
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(page, /result\.data\.message \|\| S\.err_generic/);
});
