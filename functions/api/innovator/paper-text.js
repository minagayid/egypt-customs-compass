// POST /api/innovator/paper-text
//
// Body: the bytes of one PDF, content-type application/pdf. Returns
// { ok, title, text, id, chars } or { ok: false, reason }.
//
// A paper someone already has is read here, on this deployment, so the concepts
// step can use it. The file goes to no outside service: the text is pulled from
// its own layer and handed back.
//
// What it does not do: it does not read a scan. A PDF of photographs of pages
// comes back as no_text_layer rather than as a guess.

import { readPaperFile, MAX_BYTES } from '../../../lib/innovator/pdf-source.mjs';

const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

async function readBytes(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return { tooLarge: true }; }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.byteLength; }
  return out;
}

export async function onRequestPost({ request }) {
  const type = String(request.headers.get('content-type') || '');
  if (type && !/pdf/i.test(type)) return response({ ok: false, reason: 'not_pdf' }, 415);
  const bytes = await readBytes(request);
  if (!bytes) return response({ ok: false, reason: 'empty' }, 400);
  if (bytes.tooLarge) return response({ ok: false, reason: 'too_large' }, 413);
  const got = await readPaperFile({ name: 'upload.pdf', type: 'application/pdf', bytes });
  return response(got, got.ok ? 200 : 422);
}
