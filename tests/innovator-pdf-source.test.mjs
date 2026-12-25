// A paper a person already has becomes a record the concepts step can read.
//
// The route used to refuse anything without a DOI or an arXiv number, which threw
// away the one document a person can hand over that is certain to be the paper
// they mean.

import test from 'node:test';
import assert from 'node:assert/strict';
import { titleFromText, textId, readPaperFile } from '../lib/innovator/pdf-source.mjs';
import { validateConceptRequest } from '../functions/_lib/innovator-concepts.mjs';
import { resolveAll } from '../functions/_lib/innovator-fulltext.mjs';

async function buildPdf(content, { compress = false } = {}) {
  const enc = new TextEncoder();
  const head = enc.encode('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n4 0 obj << /Length 9 >>\nstream\n');
  let stream;
  if (compress) {
    const cs = new Blob([enc.encode(content)]).stream().pipeThrough(new CompressionStream('deflate'));
    stream = new Uint8Array(await new Response(cs).arrayBuffer());
  } else {
    stream = enc.encode(content);
  }
  const tail = enc.encode('\nendstream\nendobj\n%%EOF\n');
  const out = new Uint8Array(head.length + stream.length + tail.length);
  out.set(head, 0); out.set(stream, head.length); out.set(tail, head.length + stream.length);
  return out;
}

const PAPER = `BT /F1 9 Tf 40 720 Td (Passive cooling in hot climates: a field study of three) Tj
0 -14 Td (building envelopes in Upper Egypt) Tj
0 -14 Td (A. Author, B. Author) Tj
0 -14 Td (doi:10.1234/example.2026.001) Tj
0 -14 Td (Abstract: we measured indoor temperatures in twelve rooms across one) Tj
0 -14 Td (summer and report the effect of shading, mass and night ventilation on) Tj
0 -14 Td (peak temperature, with the method and the limits of the sample set out.) Tj ET`;

test('the title is the first line of words, not a page number, a URL or a DOI', () => {
  const text = '12\nhttps://example.org/paper\nPassive cooling in hot climates: a field study\nA. Author\n';
  assert.equal(titleFromText(text), 'Passive cooling in hot climates: a field study');
  assert.equal(titleFromText('short\n'), '');
});

test('the id is stable for the same paper and different for another', () => {
  const a = textId('Title one', 'x'.repeat(400));
  assert.equal(a, textId('Title one', 'x'.repeat(400)));
  assert.notEqual(a, textId('Title two', 'x'.repeat(400)));
  assert.notEqual(a, textId('Title one', 'x'.repeat(401)));
  assert.match(a, /^text:[0-9a-f]{1,8}$/);
});

test('a PDF becomes a record with its title, its text and an id', async () => {
  const got = await readPaperFile({ name: 'paper.pdf', type: 'application/pdf', bytes: await buildPdf(PAPER) });
  assert.equal(got.ok, true);
  assert.match(got.title, /Passive cooling/);
  assert.match(got.text, /Abstract/);
  assert.ok(got.text.length > 200);
  assert.match(got.id, /^text:/);
});

test('a scan with no text layer, a file that is not a PDF, and an empty one are refused', async () => {
  const scan = await readPaperFile({ name: 'scan.pdf', type: 'application/pdf', bytes: await buildPdf('q 612 0 0 792 0 0 cm /Im0 Do Q') });
  assert.equal(scan.reason, 'no_text_layer');

  const notPdf = await readPaperFile({ name: 'notes.docx', type: 'application/msword', bytes: new Uint8Array([1, 2, 3, 4]) });
  assert.equal(notPdf.reason, 'not_pdf');

  assert.equal((await readPaperFile({ name: 'x.pdf', bytes: null })).reason, 'empty');
});

test('the concepts request takes a text record and still refuses an empty one', () => {
  const ok = validateConceptRequest({ items: [{ title: 'A paper about cooling', text: 'x'.repeat(500) }] });
  assert.ok(ok);
  assert.equal(ok.items.length, 1);
  assert.match(ok.items[0].id, /^text:/);
  assert.equal(ok.items[0].text.length, 500);
  assert.equal(validateConceptRequest({ items: [{}] }), null);
  const capped = validateConceptRequest({ items: [{ title: 'Long', text: 'y'.repeat(50000) }] });
  assert.equal(capped.items[0].text.length, 20000);
});

test('a text record is resolved without a request, and keeps its place in the list', async () => {
  let called = false;
  const items = [
    { id: 'text:abc', title: 'Uploaded paper', text: 'the text of the paper' },
  ];
  const got = await resolveAll(items, async () => { called = true; throw new Error('must not fetch'); });
  assert.equal(called, false);
  assert.equal(got.length, 1);
  assert.equal(got[0].kind, 'text');
  assert.equal(got[0].text, 'the text of the paper');
  assert.equal(got[0].id, 'text:abc');
});

test('the route reads a posted PDF and answers with its title and text', async () => {
  const { onRequestPost } = await import('../functions/api/innovator/paper-text.js');
  const res = await onRequestPost({
    request: new Request('https://atlas.example/api/innovator/paper-text', {
      method: 'POST', headers: { 'content-type': 'application/pdf' }, body: await buildPdf(PAPER),
    }),
  });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.ok, true);
  assert.match(data.title, /Passive cooling/);
  assert.match(data.text, /Abstract/);
});

test('the route refuses a file that is not a PDF and a scan, with the reason', async () => {
  const { onRequestPost } = await import('../functions/api/innovator/paper-text.js');
  const word = await onRequestPost({
    request: new Request('https://atlas.example/api/innovator/paper-text', {
      method: 'POST', headers: { 'content-type': 'application/msword' }, body: new Uint8Array([1, 2, 3]),
    }),
  });
  assert.equal(word.status, 415);
  assert.equal((await word.json()).reason, 'not_pdf');

  const scan = await onRequestPost({
    request: new Request('https://atlas.example/api/innovator/paper-text', {
      method: 'POST', headers: { 'content-type': 'application/pdf' },
      body: await buildPdf('q 612 0 0 792 0 0 cm /Im0 Do Q'),
    }),
  });
  assert.equal(scan.status, 422);
  assert.equal((await scan.json()).reason, 'no_text_layer');
});

test('the page turns the route answer into a ticked record the studio sends', async () => {
  const { readUpload } = await import('../lib/innovator/paper-upload.mjs');
  const seen = {};
  const got = await readUpload(
    { name: 'paper.pdf', type: 'application/pdf', size: 8, arrayBuffer: async () => new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]) },
    { fetchImpl: async (url, init) => { seen.url = url; seen.body = init.body; return { json: async () => ({ ok: true, id: 'text:abc', title: 'Passive cooling', text: 'the paper', chars: 9 }) }; } },
  );
  assert.equal(seen.url, '/api/innovator/paper-text');
  assert.equal(got.ok, true);
  assert.equal(got.record.id, 'text:abc');
  assert.equal(got.record.text, 'the paper');
  assert.equal(got.record.local, true);
  assert.equal(got.record.doi, '');
});

test('the page shows the reason when the route refuses the file', async () => {
  const { readUpload } = await import('../lib/innovator/paper-upload.mjs');
  const got = await readUpload(
    { name: 'scan.pdf', type: 'application/pdf', size: 8, arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]) },
    { fetchImpl: async () => ({ json: async () => ({ ok: false, reason: 'no_text_layer' }) }) },
  );
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'no_text_layer');
  assert.equal((await readUpload({ name: 'big.pdf', type: 'application/pdf', size: 21 * 1024 * 1024 }, {})).reason, 'too_large');
  assert.equal((await readUpload({ name: 'notes.txt', type: 'text/plain', size: 4 }, {})).reason, 'not_pdf');
});
