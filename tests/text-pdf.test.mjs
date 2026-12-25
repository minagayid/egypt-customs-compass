// The PDF text reader on its own, because two pages now depend on it: the lab
// report import and, next, a paper a person already has.

import test from 'node:test';
import assert from 'node:assert/strict';
import { textFromContent, pdfText } from '../lib/text/pdf.mjs';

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

test('text operators become text, and glyph-number strings are dropped', () => {
  const text = textFromContent('BT /F1 9 Tf 40 700 Td (Citation title here) Tj 0 -12 Td [(Second ) -20 (line)] TJ <00480065> Tj ET');
  assert.match(text, /Citation title here/);
  assert.match(text, /Second/);
  assert.doesNotMatch(text, /\u0000/);
});

test('an uncompressed and a compressed PDF both give their text', async () => {
  const plain = await pdfText(await buildPdf('BT (A paper about passive cooling in buildings) Tj ET'));
  assert.equal(plain.ok, true);
  assert.match(plain.text, /A paper about passive cooling in buildings/);

  const packed = await pdfText(await buildPdf('BT (A paper about passive cooling in buildings) Tj ET', { compress: true }));
  assert.equal(packed.ok, true);
  assert.equal(packed.compressed, 1);
  assert.match(packed.text, /A paper about passive cooling in buildings/);
});

test('a PDF with no text layer is reported, not guessed at', async () => {
  const scan = await pdfText(await buildPdf('q 612 0 0 792 0 0 cm /Im0 Do Q'));
  assert.equal(scan.ok, false);
  assert.equal(scan.reason, 'no_text_layer');
});
