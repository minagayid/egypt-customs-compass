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

import { parseLabRows } from './lab-report.mjs';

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

/* Every row carries the confidence of the word its value came from, and the box
   of that word on the prepared image, so the page can show the crop beside the
   field. A row whose value cannot be found in the OCR words, or is found below
   the floor, keeps its name and loses its value. */
export function gateRows(rows, words, floor = CONFIDENCE_FLOOR) {
  const candidates = valueWords(words);
  const used = new Set();
  const out = [];
  let blanks = 0;
  for (const row of rows || []) {
    /* A row whose unit is the second half of a ratio is matched against the whole
       printed word, so "124" and "/76" are found as the "124/76" the report shows. */
    const want = norm(String(row.unit || '').startsWith('/') ? String(row.value) + row.unit : row.value);
    let hit = null;
    for (let i = 0; i < candidates.length; i += 1) {
      if (used.has(i)) continue;
      if (norm(candidates[i].text) === want) { hit = candidates[i]; used.add(i); break; }
    }
    const conf = hit ? Math.round(Number(hit.confidence)) : 0;
    /* A value that only becomes a number after a letter was folded in has to clear a higher bar:
       the fold is a repair, and a repair read at 76 is not the same evidence as a clean 76. */
    const raised = (hit && hit.folded) || row.repaired;
    const bar = raised ? Math.min(99, floor + 10) : floor;
    const ok = Boolean(hit) && conf >= bar;
    if (!ok) blanks += 1;
    out.push({
      ...row,
      value: ok ? row.value : null,
      conf,
      box: hit ? { x0: hit.bbox.x0, y0: hit.bbox.y0, x1: hit.bbox.x1, y1: hit.bbox.y1 } : null,
      reason: ok ? '' : hit ? 'low_confidence' : 'not_located',
    });
  }
  return { rows: out, blanks };
}

/* Words in the shape the page needs, from whatever the engine returned. */
export function wordsOf(data) {
  const words = [];
  for (const block of (data && data.blocks) || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const word of line.words || []) {
          if (!word || !word.text) continue;
          words.push({ text: word.text, confidence: word.confidence, bbox: word.bbox });
        }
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
  /* The engine sometimes prints a letter where a digit belongs, and then the row is not parsed at
     all - the field arrives blank, which is safe but loses a real result. So the text is parsed a
     second time with those letters folded to digits, and a row that only the folded text produces is
     marked as repaired: it has to clear a higher confidence bar to be kept, and if it does not it
     arrives blank with the reason, exactly like any other uncertain value. */
  const foldedText = foldDigits(text).text;
  const repaired = [];
  if (foldedText !== text) {
    const again = parseLabRows(foldedText);
    const seen = new Set(parsed.rows.map((r) => `${r.name}|${r.value}`));
    for (const row of again.rows) {
      if (seen.has(`${row.name}|${row.value}`)) continue;
      repaired.push({ ...row, repaired: true });
    }
  }
  const gated = gateRows([...parsed.rows, ...repaired], words, floor);
  return {
    ok: gated.rows.length > 0,
    reason: gated.rows.length ? '' : 'no_rows',
    text,
    words,
    rows: gated.rows,
    blanks: gated.blanks,
    skipped: parsed.skipped,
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
