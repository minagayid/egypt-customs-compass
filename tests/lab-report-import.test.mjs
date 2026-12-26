// A lab report becomes rows, on the device, without a third party seeing it.
//
// The parser carries no medical knowledge: it splits a line into a name, a
// number, a unit and a written interval, and the case form and the server do the
// interpretation. The PDF path reads the report's own text layer, and a scan
// with no text layer is reported as such instead of guessed at.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLabLine, parseLabRows, textFromContent, pdfText, readLabReport, normalizeDigits } from '../lib/homz/lab-report.mjs';

test('a printed line splits into name, value, unit and interval', () => {
  assert.deepEqual(parseLabLine('Hemoglobin 13.2 g/dL 13.5 - 17.5'), {
    name: 'Hemoglobin', value: 13.2, unit: 'g/dL', ref_low: 13.5, ref_high: 17.5,
  });
});

test('a printed high marker travels with the row', () => {
  assert.deepEqual(parseLabLine('CRP: 28 mg/L 0 - 5 H'), {
    name: 'CRP', value: 28, unit: 'mg/L', ref_low: 0, ref_high: 5, marker: 'high',
  });
});

test('Arabic digits and the Arabic decimal separator are read', () => {
  assert.deepEqual(parseLabLine('الهيموجلوبين ١٣٫٢ g/dL ١٣٫٥ - ١٧٫٥'), {
    name: 'الهيموجلوبين', value: 13.2, unit: 'g/dL', ref_low: 13.5, ref_high: 17.5,
  });
});

test('an Arabic high marker is read', () => {
  const row = parseLabLine('الكرياتينين 1.4 mg/dL 0.6 - 1.2 مرتفع');
  assert.equal(row.marker, 'high');
});

test('a unit that starts with a power of ten is kept', () => {
  assert.deepEqual(parseLabLine('WBC 11.2 10^9/L 4.0 - 11.0'), {
    name: 'WBC', value: 11.2, unit: '10^9/L', ref_low: 4, ref_high: 11,
  });
});

test('an inverted interval remains visible for invalid-range refusal', () => {
  const row = parseLabLine('Creatinine 1.1 mg/dL 1.2 - 0.6');
  assert.equal(row.name, 'Creatinine');
  assert.equal(row.ref_low, 1.2);
  assert.equal(row.ref_high, 0.6);
});

test('a heading, a date and a patient line are not rows', () => {
  assert.equal(parseLabLine('Complete blood count'), null);
  assert.equal(parseLabLine('Collected 24/12/2026 09:15'), null);
  assert.equal(parseLabLine('Patient: Mina Maged'), null);
});

test('the report caps at twelve rows and counts what it skipped', () => {
  const lines = [];
  for (let i = 0; i < 20; i += 1) lines.push(`Test${i} 1.${i} mg/L 0 - 5`);
  lines.push('Report printed by a laboratory');
  const got = parseLabRows(lines.join('\n'));
  assert.equal(got.rows.length, 12);
  assert.equal(got.skipped, 1);
  assert.equal(got.overflow.length, 8);
  assert.equal(got.rows[0].name, 'Test0');
});

test('text operators become text, and glyph-number strings are dropped', () => {
  const content = 'BT /F1 9 Tf 40 700 Td (Hemoglobin 13.2 g/dL) Tj 0 -12 Td [(CRP ) -20 (28 mg/L)] TJ <00480065> Tj ET';
  const text = textFromContent(content);
  assert.match(text, /Hemoglobin 13\.2 g\/dL/);
  assert.match(text, /CRP/);
  assert.match(text, /28 mg\/L/);
  assert.doesNotMatch(text, /\u0000/);
});

function pdf(content, { compress = false } = {}) {
  const body = compress
    ? null
    : `4 0 obj << /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`;
  return { content, compress, body };
}

async function buildPdf(content, { compress = false } = {}) {
  const enc = new TextEncoder();
  const head = enc.encode(`%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n4 0 obj << /Length 999 >>\nstream\n`);
  let streamBytes;
  if (compress) {
    const cs = new Blob([enc.encode(content)]).stream().pipeThrough(new CompressionStream('deflate'));
    streamBytes = new Uint8Array(await new Response(cs).arrayBuffer());
  } else {
    streamBytes = enc.encode(content);
  }
  const tail = enc.encode(`\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
  const out = new Uint8Array(head.length + streamBytes.length + tail.length);
  out.set(head, 0);
  out.set(streamBytes, head.length);
  out.set(tail, head.length + streamBytes.length);
  return out;
}

const REPORT = `BT /F1 9 Tf 40 720 Td (Complete blood count) Tj
0 -14 Td (Hemoglobin 13.2 g/dL 13.5 - 17.5) Tj
0 -14 Td (WBC 11.2 10^9/L 4.0 - 11.0 H) Tj
0 -14 Td (CRP 28 mg/L 0 - 5 H) Tj ET`;

test('an uncompressed PDF gives its rows', async () => {
  const bytes = await buildPdf(REPORT);
  const got = await pdfText(bytes);
  assert.equal(got.ok, true);
  const rows = parseLabRows(got.text).rows;
  assert.equal(rows.length, 3);
  assert.equal(rows[1].name, 'WBC');
  assert.equal(rows[2].marker, 'high');
});

test('a compressed PDF gives its rows', async () => {
  const bytes = await buildPdf(REPORT, { compress: true });
  const got = await pdfText(bytes);
  assert.equal(got.ok, true);
  assert.equal(got.compressed, 1);
  assert.equal(parseLabRows(got.text).rows.length, 3);
});

test('a PDF with no text layer says so instead of inventing rows', async () => {
  const bytes = await buildPdf('q 612 0 0 792 0 0 cm /Im0 Do Q');
  const got = await pdfText(bytes);
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'no_text_layer');
});

test('readLabReport takes pasted text, a PDF, and a plain text file', async () => {
  const fromText = await readLabReport({ text: 'Glucose 96 mg/dL 70 - 99' });
  assert.equal(fromText.ok, true);
  assert.equal(fromText.source, 'text');
  assert.equal(fromText.rows[0].name, 'Glucose');

  const fromPdf = await readLabReport({ name: 'report.pdf', type: 'application/pdf', bytes: await buildPdf(REPORT) });
  assert.equal(fromPdf.ok, true);
  assert.equal(fromPdf.source, 'pdf');
  assert.equal(fromPdf.rows.length, 3);

  const fromFile = await readLabReport({ name: 'labs.txt', type: 'text/plain', bytes: new TextEncoder().encode('TSH 2.1 mIU/L 0.4 - 4.0') });
  assert.equal(fromFile.ok, true);
  assert.equal(fromFile.source, 'text-file');
  assert.equal(fromFile.rows[0].name, 'TSH');
});

test('normalizeDigits leaves Latin text alone', () => {
  assert.equal(normalizeDigits('Hb 13.2'), 'Hb 13.2');
  assert.equal(normalizeDigits('١٣٫٢'), '13.2');
});

import { takeRows } from '../atlas-homz/homzdoctor/lab-import.mjs';

test('the form takes what fits and says how many were left out', () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ name: `T${i}`, value: i }));
  const full = takeRows(rows, 6, 12);
  assert.equal(full.take.length, 6);
  assert.equal(full.rest, 3);
  const none = takeRows(rows, 12, 12);
  assert.equal(none.take.length, 0);
  assert.equal(none.rest, 9);
  const all = takeRows(rows, 2, 12);
  assert.equal(all.take.length, 9);
  assert.equal(all.rest, 0);
});

test('a result line the reader cannot split comes back with its own text', () => {
  // A report of nine values that returns eight is worse than one that says which line it could
  // not read: the person can type that line in, and nobody has to notice the gap alone. A header
  // and a date are not losses and must not be listed as one.
  const report = ['Complete blood count', 'Haemoglobin 11.2 g/dL (13.0-17.0)',
    'CRP <5 mg/L (<5)', 'Collected 24/12/2026', 'Platelets 250 x10^9/L (150-400)'].join('\n');
  const got = parseLabRows(report);
  assert.equal(got.rows.length, 2);
  assert.deepEqual(got.unread.map((u) => u.text), ['CRP <5 mg/L (<5)'], 'the unread result line was not carried back');
  assert.equal(got.skipped, 3, 'the header and the date are skipped but not unread');
  // A line with no number at all is a header, not a value that went missing.
  assert.deepEqual(parseLabRows('Blood film: normocytic, no blasts').unread, []);
});

test('the box shows what it could not read, and never adds it to a field', () => {
  const src = readFileSync(new URL('../atlas-homz/homzdoctor/lab-import.mjs', import.meta.url), 'utf8');
  assert.match(src, /got\.unread/, 'the box does not look at what was not read');
  assert.match(src, /t\('labImportUnread'/, 'the box does not say how many lines it could not read');
  assert.match(src, /item\.text/, 'the box does not show the line it could not read');
  // Only rows the reader understood reach addLabRow: the unread list is text, never a field.
  /* The unread block is one helper now, shared by the row path and the no-row path, so
     the check follows it there rather than to a copy inside one branch. */
  const unreadAt = src.indexOf('const showUnread = (unread) =>');
  const unreadBlock = src.slice(unreadAt, src.indexOf('\n  };', unreadAt));
  assert.ok(unreadBlock.length > 0, 'the unread block is missing');
  assert.doesNotMatch(unreadBlock, /addLabRow\(/, 'an unread line is being written into a form field');
});

test('a printout that numbers its tests still reads, and a comma stays in the name', () => {
  // Real printouts put the lab's own row number before the name, and put a comma inside it:
  // "1014 CREATININE, SERUM 1.1". Both defeated the reader on a real report from Wikimedia
  // Commons, and a row that is dropped for its punctuation is a row the person types by hand.
  const cmp = [
    '1010 AST(SGOT) 26',
    '1014 CREATININE, SERUM 1.1',
    '1016 CALCIUM 9.5',
    '1021 ALBUMIN 4.2',
  ].join('\n');
  const got = parseLabRows(cmp);
  assert.deepEqual(got.rows.map((r) => [r.name, r.value]), [
    ['AST(SGOT)', 26], ['CREATININE, SERUM', 1.1], ['CALCIUM', 9.5], ['ALBUMIN', 4.2],
  ]);
  // The leading number is a row code, never part of the name and never the value.
  assert.equal(got.rows[1].name.startsWith('1014'), false);
  assert.equal(got.rows[1].value, 1.1);
  // A date at the start of a line is still a date, not a test code followed by a name.
  assert.equal(parseLabLine('24/12/2026 Collected'), null);
  assert.equal(parseLabLine('Collected 24/12/2026'), null);
});

test('a picture that yields no rows still shows back every line that was read', () => {
  // The worst outcome measured today: nine legible lines were read off a real report and the
  // page said "No test rows were found", discarding all nine. The unread block is one helper,
  // called on the row path and on the no-row path.
  const src = readFileSync(new URL('../atlas-homz/homzdoctor/lab-import.mjs', import.meta.url), 'utf8');
  assert.match(src, /const showUnread = \(unread\) =>/, 'the unread block is not one helper');
  const failBranch = src.slice(src.indexOf('if (!got.ok) {'), src.indexOf('if (!got.ok) {') + 220);
  assert.match(failBranch, /showUnread\(got\.unread\)/, 'the no-row path drops what was read');
  assert.equal((src.match(/showUnread\(got\.unread\)/g) || []).length, 4,
    'the unread lines are shown on one path only');
});

test('a thirteenth line on a twelve-row form is named, not dropped', () => {
  // P0 from the register: thirteen lines pasted, "12 rows read", and the thirteenth - "Vitamin D 28
  // ng/mL" - gone without a word. The row was read; the form had no room. A line that is read and
  // then left out is said out loud, with its own text.
  const lines = [
    'Hemoglobin 13.2 g/dL 13.5 - 17.5', 'WBC 7.2 10^9/L 4 - 11', 'Platelets 250 10^9/L 150 - 400',
    'CRP 3 mg/L 0 - 5', 'Glucose 95 mg/dL 70 - 99', 'HbA1c 5.6 % 4 - 5.6', 'Creatinine 0.9 mg/dL 0.6 - 1.2',
    'TSH 2.0 mIU/L 0.4 - 4', 'Ferritin 80 ng/mL 15 - 150', 'Sodium 140 mmol/L 135 - 145',
    'Potassium 4.2 mmol/L 3.5 - 5.1', 'ALT 30 U/L 0 - 45', 'Vitamin D 28 ng/mL',
  ];
  const got = parseLabRows(lines.join('\n'));
  assert.equal(got.rows.length, 12);
  assert.equal(got.overflow.length, 1, 'the thirteenth line was dropped without a word');
  assert.match(got.overflow[0].text, /Vitamin D/);
  const roomy = parseLabRows(lines.join('\n'), { limit: 20 });
  assert.equal(roomy.rows.length, 13);
  assert.equal(roomy.overflow.length, 0);
  assert.equal(roomy.rows[12].name.toLowerCase(), 'vitamin d');
});

test('the page says which lines did not fit, and that the form is full', () => {
  // The guard has to sit where the input is lost. The reader reports the overflow, the import box
  // prints the line's own text under a sentence that names the limit, and "Add a value" at twelve
  // rows says it is at the limit instead of doing nothing. Both are wiring, so both are pinned
  // here rather than left to a hand walk.
  const box = readFileSync(new URL('../atlas-homz/homzdoctor/lab-import.mjs', import.meta.url), 'utf8');
  assert.match(box, /showOverflow\(got\.overflow\)/, 'the overflow is not shown');
  assert.match(box, /labImportOverflow/, 'the overflow has no sentence of its own');
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  assert.match(app, /labFormFull/, 'the add button does not say the form is full');
  const render = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
  assert.equal((render.match(/labFormFull:/g) || []).length, 2, 'labFormFull is not in both languages');
  assert.equal((render.match(/labImportOverflow:/g) || []).length, 2, 'labImportOverflow is not in both languages');
});
