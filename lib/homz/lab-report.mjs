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
const RANGE = new RegExp(`^(${NUMBER})\\s*(?:-|–|—|to|إلى)\\s*(${NUMBER})(?:\\s+([^\\s]+))?$`, 'i');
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

const MARK_ONLY = /^(?:H|HH|high|عالي|مرتفع|زائد|L|LL|low|منخفض|ناقص)$/i;
const RANGE_LABEL = /^(?:(?:reference\s+)?range|reference\s+interval|ref\s*(?:range|interval)|reference|ref|المدى(?:\s+المرجعي)?|القيم\s+المرجعية)(?:\s*[:=]\s*|\s+|$)/i;
const ambiguousNumber = s => /^-?\d{1,3},\d{3}$/.test(s);
// Never discard a printed but unsupported interval. Carry an unmistakably invalid
// ref_low into the editable form so the server cannot substitute a default range.
function unresolvedReference(raw) {
  const ref_text = String(raw ?? '').trim().slice(0, 240);
  return {ref_low: '[unread] ' + ref_text, ref_high: '', ref_text, ref_uncertain: true};
}
function referenceTail(raw) {
  const original = String(raw ?? '').trim();
  const words = original.split(/\s+/);
  if (MARK_ONLY.test(words.at(-1) || '')) words.pop();
  const body = words.join(' ').replace(RANGE_LABEL,'').trim();
  if (!body && (!original || MARK_ONLY.test(original))) return {};
  const m = RANGE.exec(body);
  if (!m || ambiguousNumber(m[1]) || ambiguousNumber(m[2]) || (m[3] && !UNIT.test(m[3]))) return unresolvedReference(original);
  const low = toNumber(m[1]), high = toNumber(m[2]);
  if (!Number.isFinite(low) || !Number.isFinite(high)) return unresolvedReference(original);
  return {ref_low: low, ref_high: high, ...(m[3] ? {ref_unit:m[3]} : {})};
}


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
  // A numeric token must not be a prefix of an exponent or grouped value.
  if (/^[.,eE][+\-\d]/.test(m[3]) || /^-?\d{1,3},\d{3}$/.test(m[2])) return null;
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
  if (first && UNIT.test(first) && !MARK_ONLY.test(first) && !RANGE_LABEL.test(rest)) {
    unit = first;
    rest = rest.slice(first.length).trim();
  }
  const out = { name, value, unit, ...referenceTail(rest) };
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
  const text = normalizeDigits(line).trim();
  if (!/\d/.test(text)) return false;
  // A short test name followed by a comparator is a result we cannot read as
  // a single number. Preserve the original line for review; never strip the
  // comparison operator or turn its bound into a measured value.
  const shortComparison = /^[A-Za-z\u0600-\u06FF]{1,2}\s*:?\s*(?:[<>]=?|[≤≥])\s*[+\-]?\d/.test(text);
  if (!/[A-Za-z\u0600-\u06FF]{3}/.test(text) && !shortComparison) return false;
  if (DATE_ONLY.test(text)) return false;
  return true;
}

/* Some printouts put the name on one line and the value on the next:
   "Fasting glucose" then "Result: 126 mg/dL   Range: 70 - 100". Read one line at
   a time, the name is a heading and the number has no name, so a whole panel came
   back empty. The two lines are joined here and read by the same rule as any
   other row. */
const RESULT_HEAD = /^result\s*[:=\-]\s*/i;
const RANGE_HEAD = RANGE_LABEL;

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
  let lastRetained = null;
  const record = (row, raw) => {
    lastRetained = null;
    if (rows.length < limit) { rows.push(row); lastRetained = row; }
    else overflow.push({text: raw.trim().slice(0,80)});
  };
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
      const joinedText = heldName ? heldName + ' ' + plain.replace(RESULT_HEAD, '') : '';
      const joined = joinedText ? parseLabLine(joinedText) : null;
      heldName = '';
      if (joined) {
        if (heldEntry) { const at = unread.indexOf(heldEntry); if (at >= 0) unread.splice(at, 1); }
        heldEntry = null;
        record(joined, joinedText);
        continue;
      }
      lastRetained = null;
      if (plain) { skipped++; if (looksLikeResult(plain)) unread.push({text:plain.slice(0,80)}); }
      continue;
    }
    if (RANGE_HEAD.test(plain)) {
      const last = lastRetained;
      lastRetained = null;
      heldName = '';
      heldEntry = null;
      const ref = referenceTail(plain);
      if (!last) unread.push({text:plain.slice(0,240),reason:'detached_reference'});
      else if (last.ref_low != null || last.ref_high != null || last.ref_unit) {
        // Two intervals cannot be resolved by silently retaining the first.
        const first = last.ref_text || [last.ref_low,last.ref_high,last.ref_unit].filter(x=>x!=null).join(' ');
        Object.assign(last, unresolvedReference(first + ' | ' + plain));
        delete last.ref_unit;
        unread.push({text:plain.slice(0,240),reason:'conflicting_reference'});
      } else {
        Object.assign(last, ref);
        if (ref.ref_uncertain) unread.push({text:plain.slice(0,240),reason:'unresolved_reference'});
      }
      if (plain) skipped += 1;
      continue;
    }
    const row = parseLabLine(line);
    if (row) {
      heldName = '';
      heldEntry = null;
      record(row, line);
      continue;
    }
    lastRetained = null;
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
    const parsed = parseLabRows(text);
    return { ok: parsed.rows.length > 0, ...parsed, ...(parsed.rows.length?{}:{reason:'no_rows'}), source: 'text' };
  }
  if (!bytes) return { ok: false, reason: 'empty' };
  const isPdf = /pdf/i.test(type) || /\.pdf$/i.test(name) || (bytes[0] === 0x25 && bytes[1] === 0x50);
  if (isPdf) {
    const got = await pdfText(bytes);
    if (!got.ok) return { ok: false, reason: got.reason, streams: got.streams, compressed: got.compressed };
    const parsed = parseLabRows(got.text);
    if (!parsed.rows.length) return { ok: false, reason: 'no_rows', text: got.text, ...parsed };
    return { ok: true, ...parsed, source: 'pdf' };
  }
  const decoded = new TextDecoder('utf-8').decode(bytes);
  const parsed = parseLabRows(decoded);
  if (!parsed.rows.length) return { ok: false, reason: 'no_rows', text: decoded, ...parsed };
  return { ok: true, ...parsed, source: 'text-file' };
}
