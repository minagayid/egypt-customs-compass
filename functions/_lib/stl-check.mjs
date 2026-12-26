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
// It rejects impossible extents and all-degenerate meshes, but does not establish clinical fit.
// A watertight, manifold, correctly oriented mesh is a clinical
// question (D-01), and a file that passes this check can still be unusable for a crown. What this
// check stops is the class of file that is not an STL at all, or is truncated in transit, being
// stored as a case's scan and read by a lab that cannot open it.

export const MAX_TRIANGLES = 2000000;
// A dental arch is measured in millimetres. A coordinate beyond this is not a scan of a mouth.
export const MAX_COORD = 1000000;
const MAX_EXTENT = 500;
const MIN_AREA2 = 4e-18;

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

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
function number(raw, max = MAX_COORD) {
  if (!decimal.test(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
}
function meshStats() {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let valid = 0;
  return {
    face(tri) {
      for (const p of tri) for (let i=0;i<3;i++) { lo[i]=Math.min(lo[i],p[i]); hi[i]=Math.max(hi[i],p[i]); }
      const [a,b,c]=tri, u=b.map((v,i)=>v-a[i]), v=c.map((v,i)=>v-a[i]);
      const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if (cross.reduce((sum,x)=>sum+x*x,0)>MIN_AREA2) valid++;
    },
    finish(format, triangles, bytes) {
      if (!valid) return fail('degenerate', 'That STL has no nondegenerate triangles.');
      if (hi.some((x,i)=>x-lo[i]>MAX_EXTENT)) return fail('dimensions','That STL exceeds the supported dental scan extent.');
      return {ok:true,format,triangles,bytes};
    }
  };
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
  const stats = meshStats();
  // 12 floats per triangle: normal, then three vertices. The attribute bytes are ignored.
  for (let t = 0; t < count; t += 1) {
    const base = BINARY_HEADER + 4 + t * BINARY_TRIANGLE;
    const tri = [[],[],[]];
    for (let i = 0; i < 12; i += 1) {
      const value = view.getFloat32(base + i * 4, true);
      if (!Number.isFinite(value) || Math.abs(value) > MAX_COORD) {
        return fail('bad_vertex', 'Triangle ' + (t + 1) + ' has a coordinate that is not a number in range: ' + value + '.', { triangle: t + 1 });
      }
      if (i >= 3) tri[Math.floor((i-3)/3)].push(value);
    }
    stats.face(tri);
  }
  return stats.finish('binary', count, bytes.length);
}

function checkAscii(text, byteLength) {
  // A cursor over lines avoids materializing multiple arrays of the entire uploaded file.
  let pos=0, count=0;
  const stats=meshStats();
  function next() {
    while (pos < text.length) {
      const end=text.indexOf('\n',pos);
      const stop=end<0?text.length:end;
      const line=text.slice(pos,stop).trim();
      pos=stop+1;
      if (line) return line;
    }
    return null;
  }
  const first=next();
  if (!first || !/^solid(\s|$)/.test(first)) return fail('not_stl','That file is neither a binary STL nor an ASCII STL.');
  for (;;) {
    const line=next();
    if (line===null) return fail('truncated','That ASCII STL has no endsolid line.');
    if (/^endsolid(\s|$)/.test(line)) {
      if (next()!==null) return fail('not_stl','Unexpected content after endsolid.');
      break;
    }
    if (!/^facet\s+normal\s+/.test(line)) return fail('not_stl','Expected a facet normal.');
    const normal=line.replace(/^facet\s+normal\s+/,'').split(/\s+/);
    if (normal.length!==3 || normal.some(x=>number(x,MAX_EXTENT)===null)) return fail('bad_vertex','Invalid facet normal.');
    if (!/^outer\s+loop$/.test(next()||'')) return fail('not_stl','Expected an outer loop.');
    const tri=[];
    for (let i=0;i<3;i++) {
      const vertex=next();
      if (!vertex || !/^vertex\s+/.test(vertex)) return fail('truncated','Each facet needs three vertices.');
      const fields=vertex.replace(/^vertex\s+/,'').split(/\s+/);
      const p=fields.map(x=>number(x));
      if (p.length!==3 || p.some(x=>x===null)) return fail('bad_vertex','Invalid vertex.');
      tri.push(p);
    }
    if (!/^endloop$/.test(next()||'') || !/^endfacet$/.test(next()||'')) return fail('truncated','Facet is incomplete or has extra vertices.');
    if (++count>MAX_TRIANGLES) return fail('too_many_triangles','That STL exceeds the triangle limit.',{cap:MAX_TRIANGLES});
    stats.face(tri);
  }
  if (!count) return fail('empty','That STL has no triangles in it.');
  return stats.finish('ascii',count,byteLength);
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
  if (text === null) { try { text = new TextDecoder('utf-8', {fatal:true}).decode(bytes); } catch {} }
  const looksAscii = text !== null && /^\s*solid(?:\s|$)/.test(text);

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

  if (text === null) return fail('not_stl', 'That file is neither a binary STL nor an ASCII STL.');
  return checkAscii(text, bytes.length);
}
