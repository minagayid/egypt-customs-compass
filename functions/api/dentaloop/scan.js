// POST /api/dentaloop/scan?ref=DL-XXXXXXXX   the clinic attaches the scan to its case
// GET  /api/dentaloop/scan?ref=DL-XXXXXXXX   the lab downloads it
//
// A case without its geometry is a work order, not a mill-ready case. The scan the clinic
// already loaded on the page travels with the case: stored against its reference, shown in
// the queue with its size and digest, and downloadable by the lab that owns it.
//
// The clinic uploads with a token issued at submit time (so a stranger who guesses a
// reference cannot overwrite its scan), the lab downloads with its claim token, and the
// store is the site's KV binding, which takes a value up to 25 MB. A file larger than the
// cap is refused with the size and the cap named, rather than silently dropped.

const PREFIX_CASE = 'dl:case:';
const PREFIX_SCAN = 'dl:scan:';
const PREFIX_LAB = 'dl:lab:';
export const MAX_SCAN_BYTES = 24 * 1024 * 1024;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

function kvOf(env) {
  const kv = env && (env.ATLAS_ACCOUNTS_KV || env.KV);
  if (!kv || typeof kv.get !== 'function') throw new Error('no store');
  return kv;
}

async function sha256Hex(bytes) {
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function loadCase(kv, ref) {
  const pointer = await kv.get('dl:ref:' + ref);
  if (!pointer) return null;
  const { lab_slug: slug } = JSON.parse(pointer);
  const raw = await kv.get(PREFIX_CASE + slug + ':' + ref);
  if (!raw) return null;
  return { record: JSON.parse(raw), slug };
}

export async function attachScan(ref, uploadToken, body, env) {
  const kv = kvOf(env);
  const found = await loadCase(kv, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case', message: 'No case with that reference.' };
  const { record, slug } = found;
  const given = await sha256Hex(new TextEncoder().encode(String(uploadToken || '')));
  if (!record.upload_hash || given !== record.upload_hash) {
    return { ok: false, code: 'bad_upload_token', message: 'That upload token does not belong to this case.' };
  }
  const bytes = new Uint8Array(body);
  if (!bytes.length) return { ok: false, code: 'empty', message: 'The upload was empty.' };
  if (bytes.length > MAX_SCAN_BYTES) {
    return {
      ok: false, code: 'too_big',
      message: 'This scan is ' + Math.round(bytes.length / (1024 * 1024)) + ' MB and the store takes up to ' + (MAX_SCAN_BYTES / (1024 * 1024)) + ' MB per file.',
      bytes: bytes.length, cap: MAX_SCAN_BYTES,
    };
  }
  const digest = await sha256Hex(bytes);
  // The clinic's file name is never stored: a scan file can be named after the patient.
  const name = 'scan.stl';
  await kv.put(PREFIX_SCAN + record.reference, bytes.buffer);
  record.scan = { name, bytes: bytes.length, sha256: digest, stored: true, stored_at: new Date().toISOString() };
  record.status = 'submitted';
  await kv.put(PREFIX_CASE + slug + ':' + record.reference, JSON.stringify(record));
  return { ok: true, reference: record.reference, scan: { name, bytes: bytes.length, sha256: digest, stored: true } };
}

export async function readScan(ref, labToken, env) {
  const kv = kvOf(env);
  const found = await loadCase(kv, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const { record } = found;
  const labRaw = await kv.get(PREFIX_LAB + found.slug);
  if (!labRaw) return { ok: false, code: 'no_lab' };
  const lab = JSON.parse(labRaw);
  if (!labToken) return { ok: false, code: 'need_token' };
  const hash = await sha256Hex(new TextEncoder().encode(String(labToken)));
  if (hash !== lab.token_hash) return { ok: false, code: 'bad_token' };
  const data = await kv.get(PREFIX_SCAN + record.reference, 'arrayBuffer');
  if (!data) return { ok: false, code: 'no_scan' };
  return { ok: true, data, name: (record.scan && record.scan.name) || 'scan.stl', bytes: (record.scan && record.scan.bytes) || data.byteLength };
}

export async function dropCase(ref, labToken, env) {
  const kv = kvOf(env);
  const found = await loadCase(kv, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const labRaw = await kv.get(PREFIX_LAB + found.slug);
  if (!labRaw) return { ok: false, code: 'no_lab' };
  const lab = JSON.parse(labRaw);
  const hash = await sha256Hex(new TextEncoder().encode(String(labToken || '')));
  if (hash !== lab.token_hash) return { ok: false, code: 'bad_token' };
  await kv.delete(PREFIX_CASE + found.slug + ':' + found.record.reference);
  await kv.delete(PREFIX_SCAN + found.record.reference);
  await kv.delete('dl:ref:' + found.record.reference);
  return { ok: true, reference: found.record.reference };
}

export async function onRequestPost({ request, env }) {
  try {
    const url = new URL(request.url);
    const ref = url.searchParams.get('ref');
    const token = request.headers.get('x-upload-token');
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_SCAN_BYTES) {
      return json({ ok: false, code: 'too_big', bytes: len, cap: MAX_SCAN_BYTES, message: 'This scan is ' + Math.round(len / (1024 * 1024)) + ' MB and the store takes up to ' + (MAX_SCAN_BYTES / (1024 * 1024)) + ' MB per file.' }, 413);
    }
    const body = await request.arrayBuffer();
    const out = await attachScan(ref, token, body, env);
    return json(out, out.ok ? 200 : out.code === 'too_big' ? 413 : 400);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String((error && error.message) || error) }, 503);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const out = await readScan(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env);
    if (!out.ok) return json({ ok: false, code: out.code }, out.code === 'bad_token' || out.code === 'need_token' ? 401 : 404);
    return new Response(out.data, {
      status: 200,
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="' + out.name.replace(/[^\w.\-]/g, '_') + '"',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}

