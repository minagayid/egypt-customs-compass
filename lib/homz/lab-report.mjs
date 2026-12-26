// Reads a lab report into the rows the HomzDoctor case form takes.
//
// Two steps, both on the device: pull the text out of a PDF's own text layer,
// then split the text into name, value, unit and any written reference interval.
// Nothing here decides whether a value is high or low: the case form and the
// server do that against the report's own interval or the published one, so this
// module carries no medical knowledge and cannot contradict them.
//
// A scanned report has no text layer. That is reported as such rather than
// guessed at, because a wrong number in a lab row is worse than a blank one.

const ARABIC = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

export function normalizeDigits(text) {
  return String(text == null ? '' : text)
    .replace(/[٠-٩]/g, (d) => ARABIC[d])
    .replace(/[٫،]/g, '.');
}

const NUMBER = '-?\\d+(?:[.,]\\d+)?';
const RANGE = new RegExp(`(${NUMBER})\\s*(?:-|–|—|to|إلى)\\s*(${NUMBER})`, 'i');
/* A name may carry digits (T4, HbA1c, 25-OH vitamin D) but it cannot start with
   one, which is what keeps a date or a phone number out of the name column. */
const ROW = new RegExp(`^([A-Za-z\\u0600-\\u06FF][A-Za-z0-9\\u0600-\\u06FF .()+,;\\-/:µ%]{0,58}?)\\s+(${NUMBER})\\s*(.*)$`);
/* A printout often numbers its tests: "1014 CREATININE, SERUM 1.1". The code is the
   lab's own row number, not part of the name and not the value, and without this the
   whole line is dropped. Only a short run of digits followed by a space counts, so a
   date or a phone number at the start of a line is untouched. */
const LEADING_CODE = /^\d{1,6}\s+(?=[A-Za-z\u0600-\u06FF])/;
const UNIT = /^(?:[%A-Za-zµμ][A-Za-z0-9%µμ/^.·*]*|\d+\^\d+\/[A-Za-z]+)$/;

const toNumber = (v) => Number(String(v).replace(',', '.'));
const MARK_HIGH = /(?:^|\s)(?:H|HH|high|عالي|مرتفع|زائد)(?:\s|$)/i;
const MARK_LOW = /(?:^|\s)(?:L|LL|low|منخفض|ناقص)(?:\s|$)/i;

/* One line of a report: a name, a number, then a unit and a written interval in
   either order. Lines with no number (headings, patient details, dates) are
   skipped and counted, never guessed at. */
export function parseLabLine(rawLine) {
  const line = normalizeDigits(rawLine).replace(/\s+/g, ' ').trim();
  if (!line || line.length < 4) return null;
  const m = ROW.exec(line.replace(LEADING_CODE, ''));
  if (!m) return null;
  const name = m[1].replace(/[.:;,]+$/, '').trim();
  if (!name || /^\d/.test(name)) return null;
  const value = toNumber(m[2]);
  if (!Number.isFinite(value)) return null;
  let rest = m[3].trim();
  /* A ratio is two numbers, and the form takes one: the second is kept in the unit
     so both reach the person ("124 /76") instead of the pair being dropped or one
     half of it being invented as a value. A date is still a date: "24/12/2026" has a
     second slash, and that is what tells the two apart. */
  let ratioUnit = '';
  const ratio = /^\/\s*(\d{1,4})(?![\d/])/.exec(rest);
  if (ratio) { ratioUnit = '/' + ratio[1]; rest = rest.slice(ratio[0].length).trim(); }
  /* "Collected 24/12/2026" is a date, not a result: the number is followed by
     the rest of the date. */
  else if (/^[/.-]\d/.test(rest)) return null;
  let unit = ratioUnit;
  const first = rest.split(' ')[0] || '';
  if (first && UNIT.test(first)) {
    unit = first;
    rest = rest.slice(first.length).trim();
  }
  const range = RANGE.exec(rest);
  const out = { name, value, unit };
  if (range) {
    const low = toNumber(range[1]);
    const high = toNumber(range[2]);
    // Only a written interval that runs low to high counts, the same rule the
    // server applies, so the row cannot arrive with an inverted interval.
    if (Number.isFinite(low) && Number.isFinite(high) && low < high) {
      out.ref_low = low;
      out.ref_high = high;
    }
  }
  if (MARK_HIGH.test(rest)) out.marker = 'high';
  else if (MARK_LOW.test(rest)) out.marker = 'low';
  return out;
}

/* The whole report. Twelve rows is the case form's limit, and the count of
   lines that carried no number travels back so the page can say what it did not
   read instead of silently dropping half a report. */
/* A line that was not read, and that looked enough like a result to be worth showing back.
 *
 * The count of skipped lines was already carried, but a count says "something was left out" and
 * not what: a report with nine values came back with eight and the eighth was nowhere on the page.
 * A header line ("Complete blood count") has no number and is not a loss; a result line the reader
 * could not split is, and its own text is the only thing that lets a person type it in by hand. */
const DATE_ONLY = /^\s*[^\d]{0,24}\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\s*$/;

export function looksLikeResult(line) {
  const text = String(line == null ? '' : line).trim();
  if (!/\d/.test(text)) return false;
  if (!/[A-Za-z\u0600-\u06FF]{3}/.test(text)) return false;
  if (DATE_ONLY.test(text)) return false;
  return true;
}

/* Some printouts put the name on one line and the value on the next:
   "Fasting glucose" then "Result: 126 mg/dL   Range: 70 - 100". Read one line at
   a time, the name is a heading and the number has no name, so a whole panel came
   back empty. The two lines are joined here and read by the same rule as any
   other row. */
const RESULT_HEAD = /^result\s*[:=\-]\s*/i;
const RANGE_HEAD = /^range\s*[:=\-]\s*/i;

/* A line that could be a name on its own: words, no digits, not a heading. A name
   that carries digits (T4, HbA1c) is read by parseLabLine in the usual way, so it
   never reaches here. */
function nameOnly(line) {
  const text = normalizeDigits(line).replace(/\s+/g, ' ').trim().replace(/[.:;,]+$/, '');
  if (text.length < 3 || text.length > 60) return '';
  /* HbA1c, T4 and 25-OH vitamin D carry digits, so digits are not disqualifying;
     a line that is mostly digits (a date, a phone number, a page number) is. */
  const digits = (text.match(/\d/g) || []).length;
  if (digits > text.replace(/\s/g, '').length / 2) return '';
  /* A line with a colon or an equals sign is a label, not a test name. */
  if (/[:=]/.test(text)) return '';
  if (!/^[A-Za-z\u0600-\u06FF]/.test(text)) return '';
  return text;
}

export function parseLabRows(text, { limit = 12 } = {}) {
  const rows = [];
  const unread = [];
  /* Rows that were read and had nowhere to go because the form is full. They used to be dropped
     without a word: a person pasted thirteen lines, the page said "twelve rows read", and the
     thirteenth was gone. A line that was read and then left out is said out loud, with its text. */
  const overflow = [];
  let skipped = 0;
  let heldName = '';
  /* The line held as a name is also in the unread list until it becomes a row: a
     name with no value under it really was not read, and the person can type it. */
  let heldEntry = null;
  for (const line of String(text == null ? '' : text).split(/\r?\n/)) {
    const plain = normalizeDigits(line).replace(/\s+/g, ' ').trim();
    /* "Result:" and "Range:" are checked before the row rule, because the word
       before the colon reads as a name to that rule: "Result: 126 mg/dL" would
       otherwise arrive as a measurement called Result. */
    if (RESULT_HEAD.test(plain)) {
      /* A value with no name above it is not a row: "Result: 126" alone says
         nothing about what was measured. */
      const joined = heldName ? parseLabLine(heldName + ' ' + plain.replace(RESULT_HEAD, '')) : null;
      heldName = '';
      if (joined) {
        if (heldEntry) { const at = unread.indexOf(heldEntry); if (at >= 0) unread.splice(at, 1); }
        heldEntry = null;
        if (rows.length < limit) rows.push(joined);
        else overflow.push({ text: line.trim().slice(0, 80) });
        continue;
      }
      if (plain) skipped += 1;
      continue;
    }
    if (RANGE_HEAD.test(plain)) {
      /* An interval on its own line belongs to the row above it, when that row
         arrived without one. It is never a row of its own. */
      const last = rows[rows.length - 1];
      const m = RANGE.exec(plain.replace(RANGE_HEAD, ''));
      heldName = '';
      heldEntry = null;
      if (last && m && last.ref_low == null) {
        const low = toNumber(m[1]);
        const high = toNumber(m[2]);
        if (Number.isFinite(low) && Number.isFinite(high) && low < high) {
          last.ref_low = low;
          last.ref_high = high;
        }
      }
      if (plain) skipped += 1;
      continue;
    }
    const row = parseLabLine(line);
    if (row) {
      heldName = '';
      heldEntry = null;
      if (rows.length < limit) rows.push(row);
      else overflow.push({ text: line.trim().slice(0, 80) });
      continue;
    }
    heldName = nameOnly(plain);
    heldEntry = null;
    if (plain) {
      skipped += 1;
      if (looksLikeResult(line)) {
        heldEntry = { text: line.trim().slice(0, 80) };
        unread.push(heldEntry);
      }
    }
  }
  return { rows, skipped, unread, overflow };
}

// The PDF text layer lives in /lib/text/pdf.mjs, shared with the Innovator page,
// which reads a paper a person already has the same way.
export { textFromContent, pdfText } from '../text/pdf.mjs';
import { pdfText } from '../text/pdf.mjs';

/* The one entry point the page needs: a file in, rows out, or a reason. */
export async function readLabReport({ name = '', type = '', bytes = null, text = '' } = {}) {
  if (typeof text === 'string' && text.trim()) {
    return { ok: true, ...parseLabRows(text), source: 'text' };
  }
  if (!bytes) return { ok: false, reason: 'empty' };
  const isPdf = /pdf/i.test(type) || /\.pdf$/i.test(name) || (bytes[0] === 0x25 && bytes[1] === 0x50);
  if (isPdf) {
    const got = await pdfText(bytes);
    if (!got.ok) return { ok: false, reason: got.reason, streams: got.streams, compressed: got.compressed };
    const parsed = parseLabRows(got.text);
    if (!parsed.rows.length) return { ok: false, reason: 'no_rows', text: got.text };
    return { ok: true, ...parsed, source: 'pdf' };
  }
  const decoded = new TextDecoder('utf-8').decode(bytes);
  const parsed = parseLabRows(decoded);
  if (!parsed.rows.length) return { ok: false, reason: 'no_rows', text: decoded };
  return { ok: true, ...parsed, source: 'text-file' };
}
