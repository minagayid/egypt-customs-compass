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
const ROW = new RegExp(`^([A-Za-z\\u0600-\\u06FF][A-Za-z0-9\\u0600-\\u06FF .()+\\-/:µ%]{0,58}?)\\s+(${NUMBER})\\s*(.*)$`);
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
  const m = ROW.exec(line);
  if (!m) return null;
  const name = m[1].replace(/[.:;,]+$/, '').trim();
  if (!name || /^\d/.test(name)) return null;
  const value = toNumber(m[2]);
  if (!Number.isFinite(value)) return null;
  let rest = m[3].trim();
  /* "Collected 24/12/2026" is a date, not a result: the number is followed by
     the rest of the date. */
  if (/^[/.-]\d/.test(rest)) return null;
  let unit = '';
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

export function parseLabRows(text, { limit = 12 } = {}) {
  const rows = [];
  const unread = [];
  let skipped = 0;
  for (const line of String(text == null ? '' : text).split(/\r?\n/)) {
    const row = parseLabLine(line);
    if (!row) {
      if (line.trim()) {
        skipped += 1;
        if (looksLikeResult(line)) unread.push({ text: line.trim().slice(0, 80) });
      }
      continue;
    }
    if (rows.length < limit) rows.push(row);
  }
  return { rows, skipped, unread };
}

// ---- the PDF text layer -----------------------------------------------------

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* A PDF's text operators. Literal strings in parentheses carry an escape set of
   their own, and a font that maps to glyph numbers rather than characters (the
   usual case for Arabic) comes back as hex strings full of zero bytes: those are
   dropped here rather than turned into nonsense words. */
export function textFromContent(content) {
  let out = '';
  let i = 0;
  const n = content.length;
  const push = (s) => { out += s; };
  while (i < n) {
    const ch = content[i];
    if (ch === '(') {
      let depth = 1;
      let s = '';
      i += 1;
      while (i < n && depth > 0) {
        const c = content[i];
        if (c === '\\') {
          const next = content[i + 1];
          const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
          if (next in map) { s += map[next]; i += 2; continue; }
          if (next >= '0' && next <= '7') {
            const oct = /^[0-7]{1,3}/.exec(content.slice(i + 1, i + 4));
            s += String.fromCharCode(parseInt(oct[0], 8));
            i += 1 + oct[0].length;
            continue;
          }
          i += 2;
          continue;
        }
        if (c === '(') { depth += 1; s += c; i += 1; continue; }
        if (c === ')') { depth -= 1; if (depth === 0) { i += 1; break; } s += c; i += 1; continue; }
        s += c;
        i += 1;
      }
      push(s);
      continue;
    }
    if (ch === '<' && content[i + 1] !== '<') {
      const end = content.indexOf('>', i);
      if (end > 0) {
        const hex = content.slice(i + 1, end).replace(/\s+/g, '');
        if (/^[0-9A-Fa-f]*$/.test(hex) && hex.length % 2 === 0) {
          let s = '';
          for (let k = 0; k < hex.length; k += 2) {
            const code = parseInt(hex.slice(k, k + 2), 16);
            if (code === 0) { s = ''; break; } // glyph ids, not characters
            s += String.fromCharCode(code);
          }
          push(s);
        }
        i = end + 1;
        continue;
      }
    }
    if (ch === 'T' && (content[i + 1] === 'd' || content[i + 1] === 'D' || content[i + 1] === '*')) {
      push('\n');
      i += 2;
      continue;
    }
    if (ch === 'E' && content[i + 1] === 'T') {
      push('\n');
      i += 2;
      continue;
    }
    i += 1;
  }
  return out;
}

/* Every stream in the file, inflated where it is compressed. A stream that is
   not Flate-encoded is read as it stands, which is how an uncompressed PDF is
   read and how a font file is skipped without stopping the report. */
export async function pdfText(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const raw = new TextDecoder('latin1').decode(bytes);
  let text = '';
  let streams = 0;
  let compressed = 0;
  let i = 0;
  while (true) {
    const at = raw.indexOf('stream', i);
    if (at < 0) break;
    const before = raw[at - 1];
    if (before !== '\n' && before !== '\r') { i = at + 6; continue; }
    let start = at + 6;
    if (raw[start] === '\r') start += 1;
    if (raw[start] === '\n') start += 1;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    streams += 1;
    /* A stream is followed by an end-of-line before "endstream"; zlib data ends
       before it, so the trailing bytes come off before inflating or the
       decompressor rejects the stream. */
    let slice = bytes.subarray(start, end);
    while (slice.length && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) slice = slice.subarray(0, slice.length - 1);
    let body = null;
    try {
      body = await inflate(slice);
      compressed += 1;
    } catch {
      body = null;
    }
    const content = body ? new TextDecoder('latin1').decode(body) : new TextDecoder('latin1').decode(bytes.subarray(start, end));
    if (/\bTj\b|\bTJ\b|\bBT\b/.test(content)) text += `${textFromContent(content)}\n`;
    i = end + 9;
  }
  const cleaned = text
    .replace(/\u0000/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
  const printable = cleaned.replace(/[^\x20-\x7E\u0600-\u06FF\n]/g, '');
  if (printable.length < 24) {
    return { ok: false, reason: 'no_text_layer', streams, compressed, text: '' };
  }
  return { ok: true, text: cleaned, streams, compressed };
}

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
