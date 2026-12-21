import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupSources, normalizeGooglePatents } from '../functions/_lib/innovator-sources.mjs';

const payload = {
  results: {
    total_num_results: 125048,
    cluster: [{
      result: [
        { id: 'patent/US9906190B2/en', patent: {
          title: ' Soil monitoring system',
          snippet: ' 20. A <b>solar panel soiling</b> monitoring system for a photo-voltaic (PV) system.',
          publication_number: 'US9906190B2',
          publication_date: '2018-02-27',
          assignee: 'Ryan Bower Jones',
          inventor: 'Ryan Bower Jones',
        } },
        { id: 'patent/EP4369598A1/en', patent: {
          title: 'Cleaning device',
          snippet: 'A brush on a rail.',
          publication_number: 'EP4369598A1',
          publication_date: '2024-05-15',
          assignee: '',
        } },
        { id: 'patent/XX1A/en', patent: { title: '', publication_number: '', snippet: '' } },
      ],
    }],
  },
};

test('a Google Patents result list becomes rows with the register on each one', () => {
  const rows = normalizeGooglePatents(payload);
  assert.equal(rows.length, 2);
  const first = rows[0];
  assert.equal(first.number, 'US9906190B2');
  assert.equal(first.title, 'Soil monitoring system');
  assert.equal(first.abstract, '20. A solar panel soiling monitoring system for a photo-voltaic (PV) system.');
  assert.equal(first.date, '2018-02-27');
  assert.equal(first.assignee, 'Ryan Bower Jones');
  assert.equal(first.source, 'Google Patents');
  assert.equal(first.type, 'grant');
  assert.equal(first.country, 'US');
  assert.equal(first.url, 'https://patents.google.com/patent/US9906190B2/en');
  assert.equal(rows[1].type, 'application');
  assert.equal(rows[1].country, 'EP');
});

test('a payload with no result clusters is an error, not an empty list', () => {
  assert.throws(() => normalizeGooglePatents({ results: {} }), /invalid_response/);
});

test('the patent topic search answers from Google Patents and names EPO OPS separately', async () => {
  const fetcher = async (url) => {
    assert.match(String(url), /patents\.google\.com\/xhr\/query/);
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const out = await lookupSources('solar panel soiling', {}, fetcher, { publicPatentOnly: true });
  assert.equal(out.patents.length, 2);
  assert.equal(out.patents[0].availability.state, 'metadata_only');
  const gp = out.sources.find((s) => s.id === 'google-patents');
  assert.equal(gp.status, 'ok');
  assert.equal(gp.returned, 2);
  assert.match(gp.scope, /Google does not publish how complete/);
  const ops = out.sources.find((s) => s.id === 'epo-ops');
  assert.equal(ops.status, 'not_configured');
});

test('when Google Patents refuses, the source line says failed and no record is invented', async () => {
  const fetcher = async () => new Response('nope', { status: 503 });
  const out = await lookupSources('solar panel soiling', {}, fetcher, { publicPatentOnly: true });
  assert.deepEqual(out.patents, []);
  const gp = out.sources.find((s) => s.id === 'google-patents');
  assert.equal(gp.status, 'failed');
  assert.equal(gp.count, 0);
  assert.ok(gp.reason);
});

test('Google refusing an automated query is named as a refusal, not an outage', async () => {
  const fetcher = async () => new Response('<html><title>Sorry...</title></html>', { status: 503 });
  const out = await lookupSources('solar panel soiling', {}, fetcher, { publicPatentOnly: true });
  const gp = out.sources.find((s) => s.id === 'google-patents');
  assert.equal(gp.status, 'failed');
  assert.equal(gp.reason, 'blocked');
  assert.deepEqual(out.patents, []);
});
