// The owner's queue, as a shape rather than as a network call: one block per site, the person who
// has waited longest first, and a record that cannot be read counted apart instead of printed as
// if it were a request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupQueue, requestKey } from '../scripts/access-requests.mjs';

const record = (tenant, email, at) => ({ key: requestKey(tenant, email), value: JSON.stringify({ tenant, email, at }) });

test('the queue is grouped by site, oldest request first', () => {
  const { sites, unreadable } = groupQueue([
    record('innovator', 'later@example.com', '2026-12-25T18:10:00.000Z'),
    record('innovator', 'earlier@example.com', '2026-12-25T18:02:00.000Z'),
    record('genopedia', 'other@example.com', '2026-12-25T18:05:00.000Z'),
  ]);
  assert.equal(unreadable, 0);
  const innovator = sites.find((s) => s.tenant === 'innovator');
  assert.deepEqual(innovator.requests.map((r) => r.email), ['earlier@example.com', 'later@example.com']);
  assert.equal(innovator.name, 'Innovator', 'the site is named the way the person knows it');
  assert.deepEqual(sites.map((s) => s.tenant), ['genopedia', 'innovator']);
});

test('a record that cannot be read is counted apart, not shown as a request', () => {
  const { sites, unreadable } = groupQueue([
    { key: 'access_request:innovator:broken@example.com', value: 'not json' },
    record('innovator', 'real@example.com', '2026-12-25T18:00:00.000Z'),
  ]);
  assert.equal(unreadable, 1);
  assert.deepEqual(sites.find((s) => s.tenant === 'innovator').requests.map((r) => r.email), ['real@example.com']);
});

test('an address is stored and looked up the same way, whatever case it was typed in', () => {
  assert.equal(requestKey('innovator', ' Mina@Example.COM '), 'access_request:innovator:mina@example.com');
});
