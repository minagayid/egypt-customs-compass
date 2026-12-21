// The scan that travels with a case, and the lab's download of it.
//
// The scan belongs to the same tenant as its case, and both the upload token and the lab's
// claim token carry their tenant, so neither can reach a row in another tenant. A reference
// guessed in the wrong tenant is simply absent: the key is built from the token's tenant.

import { tenantKey, parseToken, findLab, loadCase } from './case.js';

const MAX_SCAN_BYTES = 24 * 1024 * 1024;
export { MAX_SCAN_BYTES };

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

function kvOf(env) {
  const kv = env && (env.ATLAS_ACCOUNTS_KV || env.KV);
  if (!kv || typeof kv.get !== 'function') throw new Error('no store');
  return kv;
}

function timingSafeEqualHex(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function attachScan(ref, uploadToken, body, env) {
  const kv = kvOf(env);
  const parsed = parseToken(uploadToken);
  if (!parsed) return { ok: false, code: 'bad_upload_token', message: 'That upload token does not belong to this case.' };
  const found = await loadCase(kv, parsed.tenant, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case', message: 'No case with that reference.' };
  const { record, slug } = found;
  if (!record.upload_hash || (await sha256Hex(parsed.secret)) !== record.upload_hash) {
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
  await kv.put(tenantKey(parsed.tenant, 'scan', record.reference), bytes.buffer);
  record.scan = { name: 'scan.stl', bytes: bytes.length, sha256: digest, stored: true, stored_at: new Date().toISOString() };
  await kv.put(tenantKey(parsed.tenant, 'case', slug + ':' + record.reference), JSON.stringify(record));
  return { ok: true, reference: record.reference, scan: { name: 'scan.stl', bytes: bytes.length, sha256: digest, stored: true } };
}

export async function readScan(ref, labToken, env) {
  const kv = kvOf(env);
  const parsed = parseToken(labToken);
  if (!parsed) return { ok: false, code: 'need_token' };
  const found = await loadCase(kv, parsed.tenant, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const { record } = found;
  const foundLab = await findLab(kv, parsed.tenant, found.slug);
  if (!foundLab) return { ok: false, code: 'no_lab' };
  const lab = foundLab.lab;
  if ((await sha256Hex(parsed.secret)) !== lab.token_hash) return { ok: false, code: 'bad_token' };
  const data = await kv.get(tenantKey(parsed.tenant, 'scan', record.reference), 'arrayBuffer');
  if (!data) return { ok: false, code: 'no_scan' };
  return { ok: true, data, name: 'scan.stl', bytes: (record.scan && record.scan.bytes) || data.byteLength };
}

/* Destroying a case is the owner's action, not a lab's.
 *
 * A lab that received a scan must never be able to destroy the clinic's case: the clinic
 * cannot recreate it, and no lab workflow needs that power. The queue page archives instead.
 * This path stays for the owner, and it opens only with the owner token, which is a secret on
 * the deployment and never handed to a lab. With no token set it refuses everything. */
export async function dropCase(ref, labToken, env, ownerToken = null) {
  const kv = kvOf(env);
  const configured = env && env.ATLAS_OWNER_TOKEN;
  if (!configured) return { ok: false, code: 'owner_only' };
  if (!ownerToken || !timingSafeEqualHex(await sha256Hex(String(ownerToken)), await sha256Hex(String(configured)))) {
    return { ok: false, code: 'owner_only' };
  }
  const parsed = parseToken(labToken);
  if (!parsed) return { ok: false, code: 'need_token' };
  const found = await loadCase(kv, parsed.tenant, String(ref || '').trim());
  if (!found) return { ok: false, code: 'no_case' };
  const labRaw = await kv.get(tenantKey(parsed.tenant, 'lab', found.slug));
  if (!labRaw) return { ok: false, code: 'no_lab' };
  const lab = JSON.parse(labRaw);
  if ((await sha256Hex(parsed.secret)) !== lab.token_hash) return { ok: false, code: 'bad_token' };
  await kv.delete(tenantKey(parsed.tenant, 'case', found.slug + ':' + found.record.reference));
  await kv.delete(tenantKey(parsed.tenant, 'scan', found.record.reference));
  await kv.delete(tenantKey(parsed.tenant, 'ref', found.record.reference));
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
        'content-disposition': 'attachment; filename="scan.stl"',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
