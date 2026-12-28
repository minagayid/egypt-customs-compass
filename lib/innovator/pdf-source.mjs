// A paper a person already has, read from its own PDF.
//
// The concepts step builds on records that have a DOI or an arXiv number, because
// that is how it fetches text. A paper someone downloaded is a record too: its
// text is in the file, and refusing it because it has no identifier threw away the
// strongest evidence a person can bring.
//
// What it does not do: it reads a text layer, not a scan. A PDF of photographs of
// pages is refused with that reason rather than half-read.

import { pdfText } from '../text/pdf.mjs';

export const MAX_TEXT = 20000;
export const MAX_BYTES = 20 * 1024 * 1024;

/* A paper's title is the first line that is words rather than furniture: not a
   page number, not a URL, not a DOI, not a list of authors, and it comes before
   the abstract. Taking the longest line instead picked up the abstract's last
   line, which is where the words pile up. */
export function titleFromText(text) {
  const lines = String(text == null ? '' : text)
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 14);
  for (const line of lines) {
    if (/^(abstract|keywords|introduction|contents|article|research article)\b/i.test(line)) return '';
    if (line.length < 20) continue;
    if (/^[\d\s.,:;\-/]+$/.test(line)) continue;
    if (/^(doi|https?:|www\.)\S*$/i.test(line)) continue;
    if (/@/.test(line)) continue;
    const words = line.split(' ');
    const initials = words.filter((w) => /^[A-Z]\.?$/.test(w)).length;
    if (initials >= 2) continue;
    return line.slice(0, 300);
  }
  return '';
}

/* A short id that survives a round trip through the route: the concepts step
   dedupes by id, and a PDF has no DOI to dedupe on. */
export function textId(title, text) {
  let hash = 2166136261;
  const source = `${title}\u0000${String(text).length}`;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `text:${(hash >>> 0).toString(16)}`;
}

export async function readPaperFile({ name = '', type = '', bytes = null } = {}) {
  if (!bytes) return { ok: false, reason: 'empty' };
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.byteLength > MAX_BYTES) return { ok: false, reason: 'too_large' };
  /* A MIME type and a file name are what the sender claims, not what the file is. Both used
     to be enough on their own, so anything labelled application/pdf reached the text reader
     and a non-PDF could come back as synthetic text. The header decides now: %PDF- within the
     first kilobyte, which is where a reader looks for it, and the claim only helps a file
     whose header is further in than that. */
  const head = new TextDecoder('latin1').decode(data.subarray(0, 1024));
  const hasMagic = head.includes('%PDF-');
  if (!hasMagic) return { ok: false, reason: 'not_pdf' };
  const got = await pdfText(data);
  if (!got.ok) return { ok: false, reason: got.reason };
  const text = got.text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  if (text.length < 200) return { ok: false, reason: 'no_text' };
  const title = titleFromText(got.text) || name.replace(/\.pdf$/i, '');
  return { ok: true, title, text, id: textId(title, text), chars: text.length };
}
