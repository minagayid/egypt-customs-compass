// #207: a refusal that names the cause still leaves a person stuck if it does not say what to do
// next. There is no public forgot-password form on purpose - the owner issues one link, once - so
// the sign-in refusal ends with the next step, in both languages, naming who to ask and what they
// will send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const copy = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

test('the next step is in the page copy in both languages', () => {
  const english = copy.match(/'in_recovery': '([^']+)'/);
  const arabic = copy.match(/'in_recovery': '([^']*[\u0600-\u06FF][^']*)'/);
  assert.ok(english, 'English next step is declared');
  assert.ok(arabic, 'Arabic next step is declared');
  assert.match(english[1], /recovery link/);
  assert.match(english[1], /ask for it/, 'it says what to do, not only who to ask');
  assert.match(arabic[1], /رابط استرجاع/);
  assert.notEqual(english[1], arabic[1]);
});

test('the refusal shows the next step, and only on a refusal', () => {
  assert.match(page, /var recovery = S\.in_recovery \|\|/, 'the page reads the copy table');
  assert.match(page, /cfg\.lang === 'ar'/, 'with an Arabic fallback for a page built before the table carried it');
  const handler = page.slice(page.indexOf("post('/api/auth/signin'"), page.indexOf("post('/api/auth/signin'") + 2600);
  assert.match(handler, /rejected = result\.status === 401/);
  assert.match(handler, /\+ ' ' \+ recovery/, 'the refusal carries the next step');
  assert.ok(!/say\([^)]*recovery[^)]*\)/.test(page.slice(0, page.indexOf("post('/api/auth/signin'"))), 'and nothing else says it');
});
