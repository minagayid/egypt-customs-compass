// I10 from Mina's Round 3 audit: the PDF path accepted a file because of what it was called,
// and inflated streams with no ceiling.
//
// Two things a stranger can do to this page: name any bytes "paper.pdf" and have them read as
// text, and upload a few kilobytes of zlib that expand to gigabytes. Both are refused or
// bounded now, and the report says what happened rather than pretending the whole file was read.

import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { readPaperFile, MAX_BYTES } from '../lib/innovator/pdf-source.mjs';
import { MAX_INFLATED_STREAM, MAX_INFLATED_TOTAL, pdfText } from '../lib/text/pdf.mjs';

const bytesOf = (text) => new Uint8Array(Buffer.from(text, 'latin1'));

test('a file called .pdf with no PDF header is refused, whatever its MIME type says', async () => {
  const fake = bytesOf('this is not a pdf at all, it is a text file with a nice name');
  for (const claim of [{ name: 'paper.pdf', type: 'text/plain' }, { name: 'paper.txt', type: 'application/pdf' }]) {
    const got = await readPaperFile({ ...claim, bytes: fake });
    assert.equal(got.ok, false, JSON.stringify(claim) + ' was accepted');
    assert.equal(got.reason, 'not_pdf');
  }
});

test('a real PDF header is accepted, and the header is what decides', async () => {
  const real = bytesOf('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  const got = await readPaperFile({ name: 'x', type: 'application/octet-stream', bytes: real });
  assert.notEqual(got.reason, 'not_pdf', 'a file with the header was refused as not a PDF');
});

test('a file over the byte ceiling is refused before it is read', async () => {
  const big = new Uint8Array(MAX_BYTES + 1);
  big.set([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  const got = await readPaperFile({ name: 'big.pdf', type: 'application/pdf', bytes: big });
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'too_large');
});

function pdfWithStream(payload) {
  const head = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length ' + payload.length + ' >>\nstream\n', 'latin1');
  const tail = Buffer.from('\nendstream\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');
  return new Uint8Array(Buffer.concat([head, payload, tail]));
}

test('a stream that would inflate past the ceiling is cut, not followed', async () => {
  /* Forty megabytes of zeros compress to a few kilobytes: the shape of a decompression bomb. */
  const bomb = deflateSync(Buffer.alloc(40 * 1024 * 1024, 0));
  assert.ok(bomb.length < 200 * 1024, 'the fixture is ' + bomb.length + ' bytes of compressed zeros');
  const got = await pdfText(pdfWithStream(bomb));
  assert.ok(got.inflatedBytes <= MAX_INFLATED_TOTAL, 'inflated ' + got.inflatedBytes + ' bytes');
  assert.ok(got.cappedStreams >= 1 || got.cappedTotal === true, 'the ceiling never fired');
});

test('an ordinary compressed stream still reads, and reports what it inflated', async () => {
  const content = 'BT /F1 12 Tf (A paper about passive cooling in buildings) Tj ET';
  const got = await pdfText(pdfWithStream(deflateSync(Buffer.from(content, 'latin1'))));
  assert.equal(got.ok, true, 'a normal stream was refused: ' + got.reason);
  assert.match(got.text, /passive cooling/);
  assert.ok(got.inflatedBytes > 0 && got.inflatedBytes < MAX_INFLATED_STREAM);
  assert.equal(got.cappedStreams, 0);
});
