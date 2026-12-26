// The scan that travels with a case, and the lab's download of it.
//
// The scan belongs to the same tenant as its case, and both the upload token and the lab's
// claim token carry their tenant, so neither can reach a row in another tenant. A reference
// guessed in the wrong tenant is simply absent: the key is built from the token's tenant.

import { tenantKey, parseToken, loadCase, labFor, CASE_TTL_SECONDS } from './case.js';
import { checkStl } from '../../_lib/stl-check.mjs';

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

const RAW_SCHEME = 'raw-bytes-v1';
async function digestHex(bytes) {
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const sha256Hex = (text) => digestHex(new TextEncoder().encode(text));
const rawDigest = (bytes) => digestHex(bytes);

function matchesCase(found, tenant, ref) {
  const {record, slug}=found;
  return record && record.tenant === tenant && record.reference === ref &&
    record.lab_slug === slug && Number.isSafeInteger(record.revision) && record.revision >= 1;
}
function bindKey(tenant, slug, record) {
  return tenantKey(tenant, 'scanbind', slug + ':' + record.reference + ':' + record.revision);
}

export async function attachScan(ref, uploadToken, body, env) {
  const kv = kvOf(env);
  const parsed = parseToken(uploadToken);
  if (!parsed) return { ok: false, code: 'bad_upload_token', message: 'That upload token does not belong to this case.' };
  const reference = String(ref || '').trim();
  const found = await loadCase(kv, parsed.tenant, reference);
  if (!found || !matchesCase(found, parsed.tenant, reference)) return { ok: false, code: 'no_case', message: 'No case with that reference.' };
  const { record, slug } = found;
  if (!record.upload_hash || (await sha256Hex(parsed.secret)) !== record.upload_hash) {
    return { ok: false, code: 'bad_upload_token', message: 'That upload token does not belong to this case.' };
  }
  // This is only a sequential guard. KV is not an atomic one-use token store.
  if (record.scan?.stored || record.scan_sha256) return { ok: false, code: 'scan_already_stored' };
  const bytes = body instanceof ArrayBuffer ? new Uint8Array(body) : ArrayBuffer.isView(body)
    ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength).slice() : new Uint8Array();
  if (!bytes.length) return { ok: false, code: 'empty', message: 'The upload was empty.' };
  if (bytes.length > MAX_SCAN_BYTES) {
    return {
      ok: false, code: 'too_big',
      message: 'This scan is ' + Math.round(bytes.length / (1024 * 1024)) + ' MB and the store takes up to ' + (MAX_SCAN_BYTES / (1024 * 1024)) + ' MB per file.',
      bytes: bytes.length, cap: MAX_SCAN_BYTES,
    };
  }
  /* The token and the digest say who may upload. They say nothing about what was uploaded, and
     the only thing that had read the file was the browser that produced it. A file that is not an
     STL, or one cut short in transit, was stored as the case's scan and handed to a lab that could
     not open it. This is the server's own reading, before anything is written. */
  const shape = checkStl(bytes);
  if (!shape.ok) {
    return { ok: false, code: shape.code, message: shape.message, ...(shape.triangles ? { triangles: shape.triangles } : {}) };
  }
  const digest = await rawDigest(bytes);
  const at = new Date().toISOString();
  await kv.put(tenantKey(parsed.tenant, 'scan', record.reference), bytes.buffer, { expirationTtl: CASE_TTL_SECONDS });
  record.scan = { name: 'scan.stl', bytes: bytes.length, sha256: digest, sha256_scheme: RAW_SCHEME, stored: true, stored_at: at, format: shape.format, triangles: shape.triangles };
  record.scan_sha256 = digest;
  /* Clear the token for later sequential requests. Concurrent KV writers can still
     race; an atomic reservation is required before opening real transfers. */
  record.upload_hash = null;
  record.scan_uploaded_at = at;
  /* Bind the receipt to the revision. Reads compare this row and the actual bytes.
     The binding is not immutable under concurrent KV writes. */
  await kv.put(bindKey(parsed.tenant, slug, record), JSON.stringify({
    tenant: parsed.tenant, lab_slug: slug, reference: record.reference, revision: record.revision, sha256: digest, sha256_scheme: RAW_SCHEME, bytes: bytes.length, at, format: shape.format, triangles: shape.triangles,
  }), { expirationTtl: CASE_TTL_SECONDS });
  await kv.put(tenantKey(parsed.tenant, 'case', slug + ':' + record.reference), JSON.stringify(record), { metadata: { at: record.created_at }, expirationTtl: CASE_TTL_SECONDS });
  return { ok: true, reference: record.reference, scan: { name: 'scan.stl', bytes: bytes.length, sha256: digest, sha256_scheme: RAW_SCHEME, stored: true, format: shape.format, triangles: shape.triangles } };
}

export async function readScan(ref, labToken, env) {
  const kv = kvOf(env);
  const parsed = parseToken(labToken);
  if (!parsed) return { ok: false, code: 'need_token' };
  const reference = String(ref || '').trim();
  const found = await loadCase(kv, parsed.tenant, reference);
  if (!found || !matchesCase(found, parsed.tenant, reference)) return { ok: false, code: 'no_case' };
  const { record, slug } = found;
  // An attempted download must not migrate an unscoped legacy lab or write a row.
  const labRaw = await kv.get(tenantKey(parsed.tenant, 'lab', slug));
  if (!labRaw) return { ok: false, code: 'no_lab' };
  const lab = JSON.parse(labRaw);
  if (lab.tenant !== parsed.tenant || lab.slug !== slug) return { ok: false, code: 'no_lab' };
  const who = await labFor(parsed, lab);
  if (!who.ok) return { ok: false, code: who.code };

  const scan = record.scan;
  if (!scan?.stored) return { ok: false, code: 'no_scan' };
  // Older receipts hashed the decimal string representation, not file bytes.
  // Preserve their data, but never silently promote them to a raw-byte receipt.
  const expected = scan.sha256;
  if (scan.sha256_scheme !== RAW_SCHEME || !/^[0-9a-f]{64}$/.test(expected || '') ||
      expected !== record.scan_sha256 || !Number.isSafeInteger(scan.bytes) ||
      scan.bytes <= 0 || scan.bytes > MAX_SCAN_BYTES) {
    return { ok: false, code: 'scan_integrity_unverified' };
  }
  const raw = await kv.get(bindKey(parsed.tenant, slug, record));
  let bind;
  try { bind = raw && JSON.parse(raw); } catch { bind = null; }
  if (!bind || bind.tenant !== parsed.tenant || bind.lab_slug !== slug ||
      bind.reference !== reference || bind.revision !== record.revision ||
      bind.sha256_scheme !== RAW_SCHEME || bind.sha256 !== expected || bind.bytes !== scan.bytes ||
      bind.format !== scan.format || bind.triangles !== scan.triangles) {
    return { ok: false, code: 'scan_integrity_unverified' };
  }
  const data = await kv.get(tenantKey(parsed.tenant, 'scan', record.reference), 'arrayBuffer');
  if (!data) return { ok: false, code: 'no_scan' };
  if (data.byteLength !== scan.bytes || await rawDigest(data) !== expected) {
    return { ok: false, code: 'scan_hash_mismatch' };
  }
  return { ok: true, data, name: 'scan.stl', bytes: scan.bytes, sha256: expected, sha256_scheme: RAW_SCHEME,
    opened_by: who.member ? { member: who.member.name } : { lab_link: true } };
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
  const who = await labFor(parsed, lab);
  if (!who.ok) return { ok: false, code: who.code };
  await kv.delete(tenantKey(parsed.tenant, 'case', found.slug + ':' + found.record.reference));
  await kv.delete(tenantKey(parsed.tenant, 'scan', found.record.reference));
  await kv.delete(tenantKey(parsed.tenant, 'ref', found.record.reference));
  return { ok: true, reference: found.record.reference };
}

// Content-Length is only a hint; chunked or understated bodies must also stop at the
// actual byte limit. No KV access or STL parser runs for an oversized transfer.
async function boundedScanBody(request) {
  if (!request.body) return { body: new ArrayBuffer(0) };
  const reader = request.body.getReader();
  // Geometric bounded storage avoids retaining millions of tiny stream chunks.
  let bytes = new Uint8Array(0);
  let total = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new TypeError('Invalid upload stream');
      const next = total + value.byteLength;
      if (next > MAX_SCAN_BYTES) {
        // Best-effort cancellation, without waiting for the sender to finish.
        try { void reader.cancel('scan exceeds byte limit').catch(() => {}); } catch {}
        return { tooBig: true, bytes: next };
      }
      if (next > bytes.byteLength) {
        const grown = new Uint8Array(Math.min(MAX_SCAN_BYTES, Math.max(next, 65536, bytes.byteLength * 2)));
        grown.set(bytes.subarray(0, total)); bytes = grown;
      }
      bytes.set(value, total); total = next;
    }
    return { body: total === bytes.byteLength ? bytes.buffer : bytes.slice(0, total).buffer };
  } finally { reader.releaseLock(); }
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
    if (!parseToken(token)) return json({ok:false,code:'bad_upload_token',message:'That upload token does not belong to this case.'},400);
    const upload = await boundedScanBody(request);
    if (upload.tooBig) return json({ ok: false, code: 'too_big', bytes: upload.bytes, cap: MAX_SCAN_BYTES,
      message: 'The scan exceeds the ' + (MAX_SCAN_BYTES / (1024 * 1024)) + ' MB file limit.' }, 413);
    const out = await attachScan(ref, token, upload.body, env);
    return json(out, out.ok ? 200 : out.code === 'too_big' ? 413 : 400);
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable', message: String((error && error.message) || error) }, 503);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const out = await readScan(url.searchParams.get('ref'), request.headers.get('x-lab-token'), env);
    if (!out.ok) return json({ ok: false, code: out.code }, out.code === 'bad_token' || out.code === 'need_token' ? 401 : ['scan_integrity_unverified','scan_hash_mismatch'].includes(out.code) ? 409 : 404);
    return new Response(out.data, {
      status: 200,
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="scan.stl"',
        'x-scan-sha256': out.sha256,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    return json({ ok: false, code: 'store_unavailable' }, 503);
  }
}
