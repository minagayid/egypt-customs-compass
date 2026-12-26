// A photograph or a scan of a lab report, read on the device.
//
// The engine is Tesseract compiled to WebAssembly, served from this site
// (/vendor/tesseract). Nothing is sent anywhere: the image is read in the
// browser, and the numbers it produces are shown beside the picture they came
// from so a misread digit is visible before it reaches a case.
//
// Two rules this module exists to enforce:
//   - the text goes through the same parser as a typed or PDF report, so a row
//     means the same thing however it arrived;
//   - a value read with low confidence arrives blank, with the reason, never as
//     a plausible number. A wrong lab value is worse than a missing one.

import { parseLabRows, parseLabLine, normalizeDigits } from './lab-report.mjs';

/* Measured on the constructed layouts: true values scored 91-97, a garbled token
   scored 14. The floor sits between them, nearer the junk, because a blank field
   someone fills in is cheap and a wrong number that looks right is not. */
export const CONFIDENCE_FLOOR = 75;

/* A phone photo of one page is a few megabytes; this is a ceiling on what is
   handed to the engine, not a rule about what a report may be. */
export const MAX_BYTES = 12 * 1024 * 1024;

export const ASSETS = {
  workerPath: '/vendor/tesseract/worker.min.js',
  corePath: '/vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
  langPath: '/vendor/tesseract',
  lang: 'eng',
};

/* Twice the size, grey, contrast stretched. On a photographed printout this is
   what removed the lost decimal points: 11.2 read as 112 went back to 11.2. */
export function prepareImage(bitmap, doc = typeof document === 'undefined' ? null : document) {
  const width = Math.max(1, Math.round(bitmap.width * 2));
  const height = Math.max(1, Math.round(bitmap.height * 2));
  const canvas = doc.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  const img = ctx.getImageData(0, 0, width, height);
  const px = img.data;
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < px.length; i += 4) {
    const grey = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    px[i] = px[i + 1] = px[i + 2] = grey;
    if (grey < lo) lo = grey;
    if (grey > hi) hi = grey;
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.round(((px[i] - lo) * 255) / span);
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, scale: 2 };
}

/* The letters an engine confuses with digits, in the two shapes that actually appear in a value
   column: O and o for zero, l and I for one, S for five, B for eight. Folding them recovers a row
   that would otherwise be dropped entirely - the word failed the "is this a number" test and the
   field arrived blank - without ever turning one digit into another. */
const DIGIT_CONFUSIONS = new Map([
  ['O', '0'], ['o', '0'], ['D', '0'], ['Q', '0'],
  ['l', '1'], ['I', '1'], ['|', '1'], ['i', '1'],
  ['S', '5'], ['s', '5'], ['B', '8'], ['Z', '2'], ['z', '2'],
]);

/** A value word as the engine read it, and the same word with the confusable letters folded. */
export function foldDigits(text) {
  let out = '';
  let folded = false;
  for (const ch of String(text == null ? '' : text)) {
    const mapped = DIGIT_CONFUSIONS.get(ch);
    if (mapped) { out += mapped; folded = true; } else out += ch;
  }
  return { text: out, folded };
}

/* The words that could be a value: a number, possibly with a decimal part. */
export function valueWords(words) {
  const out = [];
  for (const w of words || []) {
    const raw = String(w.text || '').trim();
    /* A ratio is one printed word carrying two numbers ("124/76"), so it is a value
       word even though it is not a single number. */
    if (/^\d{1,4}\s*\/\s*\d{1,4}$/.test(raw)) { out.push({ ...w, folded: false }); continue; }
    const clean = (text) => /^\d{1,4}([.,]\d{1,3})?$/.test(text.replace(/[^\d.,]/g, '')) && /^[\d.,]+$/.test(text);
    if (clean(raw)) { out.push({ ...w, folded: false }); continue; }
    const folded = foldDigits(raw);
    if (folded.folded && clean(folded.text)) out.push({ ...w, folded: true, text: folded.text });
  }
  return out;
}

const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').replace(',', '.');

/* Evidence must come from the same OCR line as the named measurement, not a
 * matching number anywhere in the document. A missing, ambiguous or repaired
 * row is left blank for comparison against the original image. */
const nameKey = s => normalizeDigits(s).replace(/\s+/g,' ').trim().toLowerCase();
const rowMatches = (a,b) => a && nameKey(a.name) === nameKey(b.name) &&
  a.value === b.value && norm(a.unit) === norm(b.unit) &&
  a.ref_low === b.ref_low && a.ref_high === b.ref_high && norm(a.ref_unit) === norm(b.ref_unit) &&
  a.ref_uncertain === b.ref_uncertain && norm(a.ref_text) === norm(b.ref_text) && a.marker === b.marker;
const validBox = b => b && [b.x0,b.y0,b.x1,b.y1].every(Number.isFinite) &&
  b.x0>=0 && b.y0>=0 && b.x1>b.x0 && b.y1>b.y0;

export function gateRows(rows, words, floor = CONFIDENCE_FLOOR) {
  const lines = new Map();
  for (const w of words || []) {
    if (w.lineId == null) continue;
    if (!lines.has(w.lineId)) lines.set(w.lineId, []);
    lines.get(w.lineId).push(w);
  }
  const parsed = [...lines.values()].map(line => ({
    line, row: parseLabLine(line.map(w=>w.text).join(' '))
  }));
  const used = new Set(), out = [];
  let blanks = 0;
  for (const row of rows || []) {
    const matching = parsed.filter(p=>rowMatches(p.row,row));
    const selected = matching.length === 1 && !used.has(matching[0]) ? matching[0] : null;
    const want = norm(normalizeDigits(String(row.unit||'').startsWith('/') ? String(row.value)+row.unit : row.value));
    const exact = selected ? selected.line.filter(w=>norm(normalizeDigits(w.text))===want) : [];
    const hit = exact.length===1 && validBox(exact[0].bbox) ? exact[0] : null;
    const conf = hit ? Math.round(selected.line.reduce((min,w)=>Math.min(min,Number(w.confidence)),100)) : 0;
    const ok = Boolean(hit) && Number.isFinite(conf) && conf>=floor && !row.repaired;
    if(selected) used.add(selected);
    if(!ok) blanks++;
    // Unverified unit/range/marker must not be transferred as a trusted observation.
    const hadRef = row.ref_low != null || row.ref_high != null || Boolean(row.ref_unit || row.ref_text);
    const rawRef = row.ref_text || [row.ref_low,row.ref_high,row.ref_unit].filter(v=>v!=null).join(' ');
    const safe = ok ? row : {name:row.name,unit:'', ...(hadRef ? {
      ref_low:'[unverified] '+rawRef, ref_high:'', ref_text:rawRef, ref_uncertain:true,
    } : {})};
    out.push({...safe, value:ok?row.value:null, conf:Number.isFinite(conf)?conf:0,
      box:hit?{...hit.bbox}:null, reason:ok?'':hit?'low_confidence':'not_located'});
  }
  return {rows:out,blanks};
}

/* Words in the shape the page needs, from whatever the engine returned. */
export function wordsOf(data) {
  const words = [];
  let lineId = 0;
  for (const block of (data && data.blocks) || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const word of line.words || []) {
          if (!word || !word.text) continue;
          words.push({ text: word.text, confidence: word.confidence, bbox: word.bbox, lineId });
        }
        lineId++;
      }
    }
  }
  return words;
}

/* One image in, rows out. `engine` is passed in so this stays testable and so the
   page owns when the 9 MB of engine is fetched: nothing here runs until an image
   is chosen. */
export async function readReportImage({ file, engine, onStatus = () => {}, floor = CONFIDENCE_FLOOR }) {
  if (!file) return { ok: false, reason: 'empty' };
  if (file.size > MAX_BYTES) return { ok: false, reason: 'too_large' };
  if (!/^image\//.test(String(file.type || '')) && !/\.(png|jpe?g|webp|bmp|heic)$/i.test(String(file.name || ''))) {
    return { ok: false, reason: 'not_image' };
  }
  onStatus('prepare');
  const bitmap = await createImageBitmap(file);
  const { canvas, scale } = prepareImage(bitmap);
  onStatus('read');
  const data = await engine(canvas);
  const text = String((data && data.text) || '');
  const words = wordsOf(data);
  const parsed = parseLabRows(text);
  // Do not fold ambiguous letters over the entire report: it also changes names,
  // units and reference limits. Unread lines are shown for manual review instead.
  const gated = gateRows(parsed.rows, words, floor);
  return {
    ok: gated.rows.length > 0,
    reason: gated.rows.length ? '' : 'no_rows',
    text,
    words,
    rows: gated.rows,
    blanks: gated.blanks,
    skipped: parsed.skipped,
    unread: parsed.unread,
    overflow: parsed.overflow,
    scale,
    canvas,
    width: canvas.width,
    height: canvas.height,
  };
}

/* The piece of the image a value was read from, as a data URL: the page shows it
   beside the field, so a digit that was misread is visible next to the number it
   produced rather than discovered later. */
export function cropOf(canvas, box, pad = 4) {
  if (!canvas || !box) return '';
  /* The crop is there to be looked at, not to make the import work: if a browser
     cannot draw it, the row still arrives with its number. */
  try {
    return cropOrEmpty(canvas, box, pad);
  } catch {
    return '';
  }
}

function cropOrEmpty(canvas, box, pad) {
  const w = Math.max(8, box.x1 - box.x0);
  const h = Math.max(8, box.y1 - box.y0);
  const out = canvas.ownerDocument.createElement('canvas');
  out.width = w + pad * 2;
  out.height = h + pad * 2;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, box.x0 - pad, box.y0 - pad, w + pad * 2, h + pad * 2, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
