// Is this file an STL, and is it the STL it claims to be?
//
// The upload route used to check the token and the digest and then store whatever bytes arrived:
// the only thing standing between a lab and an unopenable file was the browser that produced it.
// This is the server's own reading, and it is deliberately narrow. It answers three questions and
// refuses rather than guesses:
//
//   - is this a binary or an ASCII STL at all,
//   - does its own triangle count agree with its length (binary) or its facet count (ASCII),
//   - are its coordinates real numbers in a range a dental scan can be in.
//
// It does not judge the geometry. A watertight, manifold, correctly oriented mesh is a clinical
// question (D-01), and a file that passes this check can still be unusable for a crown. What this
// check stops is the class of file that is not an STL at all, or is truncated in transit, being
// stored as a case's scan and read by a lab that cannot open it.

export const MAX_TRIANGLES = 2000000;
// A dental arch is measured in millimetres. A coordinate beyond this is not a scan of a mouth.
export const MAX_COORD = 100000;

const BINARY_HEADER = 80;
const BINARY_TRIANGLE = 50;

const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

function binaryCount(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(BINARY_HEADER, true);
}

function binaryLooksRight(bytes) {
  if (bytes.length < BINARY_HEADER + 4) return false;
  const count = binaryCount(bytes);
  return count > 0 && BINARY_HEADER + 4 + count * BINARY_TRIANGLE === bytes.length;
}

function checkBinary(bytes) {
  const count = binaryCount(bytes);
  if (count === 0) return fail('empty', 'That STL has no triangles in it.');
  if (count > MAX_TRIANGLES) {
    return fail('too_many_triangles', 'That STL has ' + count + ' triangles; the limit is ' + MAX_TRIANGLES + '.', { triangles: count, cap: MAX_TRIANGLES });
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const expected = BINARY_HEADER + 4 + count * BINARY_TRIANGLE;
  if (bytes.length !== expected) {
    return fail('truncated', 'That STL says it holds ' + count + ' triangles, which is ' + expected + ' bytes, and the file is ' + bytes.length + '.', { triangles: count, expected_bytes: expected, bytes: bytes.length });
  }
  // 12 floats per triangle: normal, then three vertices. The attribute bytes are ignored.
  for (let t = 0; t < count; t += 1) {
    const base = BINARY_HEADER + 4 + t * BINARY_TRIANGLE;
    for (let i = 0; i < 12; i += 1) {
      const value = view.getFloat32(base + i * 4, true);
      if (!Number.isFinite(value) || Math.abs(value) > MAX_COORD) {
        return fail('bad_vertex', 'Triangle ' + (t + 1) + ' has a coordinate that is not a number in range: ' + value + '.', { triangle: t + 1 });
      }
    }
  }
  return { ok: true, format: 'binary', triangles: count, bytes: bytes.length };
}

function checkAscii(text) {
  const body = text.trim();
  if (!/^solid(\s|$)/i.test(body)) return fail('not_stl', 'That file is neither a binary STL nor an ASCII STL.');
  // `endsolid` may carry the solid's name after it: "endsolid synthetic" is the usual ending.
  if (!/endsolid(\s+\S+)?\s*$/i.test(body)) return fail('truncated', 'That ASCII STL has no endsolid line: the file was cut short.');
  const facets = body.match(/\bfacet\s+normal\b/gi) || [];
  const ends = body.match(/\bendfacet\b/gi) || [];
  if (!facets.length) return fail('empty', 'That STL has no triangles in it.');
  if (facets.length !== ends.length) {
    return fail('truncated', 'That ASCII STL opens ' + facets.length + ' facets and closes ' + ends.length + '.', { triangles: facets.length, closed: ends.length });
  }
  if (facets.length > MAX_TRIANGLES) {
    return fail('too_many_triangles', 'That STL has ' + facets.length + ' triangles; the limit is ' + MAX_TRIANGLES + '.', { triangles: facets.length, cap: MAX_TRIANGLES });
  }
  const vertices = body.match(/\bvertex\s+\S+\s+\S+\s+\S+/gi) || [];
  if (vertices.length !== facets.length * 3) {
    return fail('truncated', 'That ASCII STL has ' + facets.length + ' facets and ' + vertices.length + ' vertices; each facet needs three.', { triangles: facets.length, vertices: vertices.length });
  }
  const number = /^vertex\s+(\S+)\s+(\S+)\s+(\S+)$/i;
  for (const line of vertices) {
    const m = line.match(number);
    if (!m) return fail('bad_vertex', 'A vertex line does not hold three numbers: ' + line.slice(0, 40));
    for (const raw of [m[1], m[2], m[3]]) {
      const value = Number(raw);
      if (!Number.isFinite(value) || Math.abs(value) > MAX_COORD) {
        return fail('bad_vertex', 'A vertex coordinate is not a number in range: ' + raw);
      }
    }
  }
  return { ok: true, format: 'ascii', triangles: facets.length, bytes: text.length };
}

/* The entry point. `input` is an ArrayBuffer, a Uint8Array, or a string. */
export function checkStl(input) {
  let bytes;
  let text = null;
  if (typeof input === 'string') {
    text = input;
    bytes = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else {
    return fail('not_stl', 'No file was read.');
  }
  if (!bytes.length) return fail('empty', 'The upload was empty.');

  if (binaryLooksRight(bytes)) return checkBinary(bytes);

  // A file that starts with "solid" is read as ASCII, not as a binary whose first 80 bytes happen
  // to be a header: a short ASCII STL would otherwise be read as a binary claiming a million
  // triangles. A binary STL that begins with those five bytes is already accepted above, by its
  // exact length.
  const head = new TextDecoder('utf-8').decode(bytes.subarray(0, 5)).toLowerCase();
  const looksAscii = head === 'solid';

  // A binary STL whose count disagrees with its length is truncated or padded, and that is a
  // refusal even though the header looks binary: storing it would hand a lab a file it cannot open.
  if (!looksAscii && bytes.length >= BINARY_HEADER + 4) {
    const count = binaryCount(bytes);
    const expected = BINARY_HEADER + 4 + count * BINARY_TRIANGLE;
    if (count > MAX_TRIANGLES) {
      return fail('too_many_triangles', 'That STL says it holds ' + count + ' triangles; the limit is ' + MAX_TRIANGLES + '.', { triangles: count, cap: MAX_TRIANGLES });
    }
    if (count > 0 && expected > bytes.length) {
      return fail('truncated', 'That STL says it holds ' + count + ' triangles, which is ' + expected + ' bytes, and the file is ' + bytes.length + '.', { triangles: count, expected_bytes: expected, bytes: bytes.length });
    }
  }

  if (text === null) {
    // Only decode as ASCII when the bytes look like text; a binary file decoded as UTF-8 would
    // produce replacement characters and a confusing refusal.
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return fail('not_stl', 'That file is neither a binary STL nor an ASCII STL.');
    }
  }
  return checkAscii(text);
}
