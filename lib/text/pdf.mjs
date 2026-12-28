// The text out of a PDF's own text layer, with no dependency.
//
// A PDF stores its text in content streams, usually compressed. This finds every
// stream, inflates the Flate-encoded ones with the platform's own
// DecompressionStream, and reads the text operators. A font that maps to glyph
// numbers rather than characters (the usual case for Arabic) comes back as hex
// strings full of zero bytes: those are dropped rather than turned into nonsense.
//
// It reads a text layer. It does not OCR a scan: a PDF with no text layer is
// reported as such, because a wrong number read from a picture is worse than a
// blank.

/* A stream is inflated with a ceiling on what it may become. A few kilobytes of zlib can
   expand to gigabytes, and a reader who uploads a paper must not be able to make this page
   allocate that: the output is read in chunks and stops at the limit, and the caller is told
   the stream was cut rather than left to believe it read the whole thing. */
export const MAX_INFLATED_STREAM = 8 * 1024 * 1024;
export const MAX_INFLATED_TOTAL = 24 * 1024 * 1024;

async function inflate(bytes, limit = MAX_INFLATED_STREAM) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  let capped = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = limit - total;
    if (room <= 0) { capped = true; try { await reader.cancel(); } catch (error) { /* already closed */ } break; }
    if (value.byteLength > room) {
      chunks.push(value.subarray(0, room));
      total += room;
      capped = true;
      try { await reader.cancel(); } catch (error) { /* already closed */ }
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.byteLength; }
  out.capped = capped;
  return out;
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
  let inflatedTotal = 0;
  let inflatedCapped = 0;
  let cappedTotal = false;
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
      const room = MAX_INFLATED_TOTAL - inflatedTotal;
      body = await inflate(slice, Math.max(0, Math.min(MAX_INFLATED_STREAM, room)));
      compressed += 1;
      inflatedTotal += body.byteLength;
      if (body.capped) inflatedCapped += 1;
      if (inflatedTotal >= MAX_INFLATED_TOTAL) {
        /* Nothing more is read: the report says the file was larger than this page will
           inflate, which is a fact about the file rather than a failure of the reader. */
        streams += 1;
        cappedTotal = true;
        break;
      }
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
  const limits = { streams, compressed, inflatedBytes: inflatedTotal, cappedStreams: inflatedCapped, cappedTotal };
  if (printable.length < 24) {
    return { ok: false, reason: cappedTotal ? 'too_much_to_inflate' : 'no_text_layer', text: '', ...limits };
  }
  return { ok: true, text: cleaned, ...limits };
}
