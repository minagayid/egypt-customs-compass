// One PDF chosen in the page, turned into a record the concepts step can send.
//
// The reading happens on this deployment (see /api/innovator/paper-text), so the
// page only has to move the bytes and shape the answer. Kept out of the page so
// the shape can be tested without a browser.

export const MAX_BYTES = 20 * 1024 * 1024;

export async function readUpload(file, options) {
  const fetchImpl = (options && options.fetchImpl) || fetch;
  if (!file) return { ok: false, reason: 'empty' };
  if (typeof file.size === 'number' && file.size > MAX_BYTES) return { ok: false, reason: 'too_large' };
  const name = String(file.name || 'paper.pdf');
  if (!/\.pdf$/i.test(name) && file.type && !/pdf/i.test(String(file.type))) {
    return { ok: false, reason: 'not_pdf' };
  }
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, reason: 'empty' };
  }
  let data = null;
  try {
    const res = await fetchImpl('/api/innovator/paper-text', {
      method: 'POST',
      headers: { 'content-type': 'application/pdf' },
      body: bytes,
      cache: 'no-store',
    });
    data = await res.json();
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  if (!data || !data.ok) return { ok: false, reason: (data && data.reason) || 'unreadable' };
  /* A record with its own text: no identifier to fetch by, and none needed. The
     page shows it beside the search results and the studio sends it as it is. */
  return {
    ok: true,
    record: {
      id: data.id,
      title: data.title || name.replace(/\.pdf$/i, ''),
      text: data.text,
      abstract: '',
      doi: '',
      arxiv: '',
      source: 'file',
      type: 'paper',
      local: true,
      chars: data.chars,
    },
  };
}
