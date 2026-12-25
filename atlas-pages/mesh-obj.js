/* One OBJ reader for every page that opens a mesh: the geometry, and the policy that
 * decides what an input file is allowed to be.
 *
 * Two pages read OBJ and they need different answers. The static anatomy gallery shows
 * reviewed reference meshes, so anything that is not a clean triangulated surface is a
 * fault in the asset and must be refused by name. ProCAD opens a file the visitor has,
 * and a real crown export often carries quads, stray indices or a line the writer got
 * wrong; refusing the whole file there loses a mesh the person can still read, so that
 * path keeps what parses and drops what does not.
 *
 * Those two policies used to live in two files, as two parsers, so a fix to OBJ reading
 * had to be made twice - and the second time is the one that gets forgotten. The policy
 * is now an option here, one body, and both pages load this unit.
 *
 *   readOBJ(text, {strict: true})   refuses anything that is not a clean triangle mesh,
 *                                   with the message the gallery has always used
 *   readOBJ(text, {strict: false})  keeps every vertex and triangle it can read
 *
 * Both return {points, faces}; the strict path also returns the file's own bounds, which
 * it has to compute anyway to prove the mesh has an extent.
 */

export const LIMITS = {source: 5_000_000, vertices: 100_000, faces: 90_000};

export function readOBJ(text, options = {}) {
  const raw = String(text == null ? '' : text);
  return options.strict === false ? lenient(raw) : strict(raw);
}

function strict(raw) {
  if (raw.length > LIMITS.source) throw Error('Mesh exceeds viewer limit');
  const points = [], faces = [];
  for (const line of raw.split(/\r?\n/)) {
    const [kind, ...args] = line.trim().split(/\s+/);
    if (kind === 'v') {
      const point = args.slice(0, 3).map(Number);
      if (point.length !== 3 || !point.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) throw Error('Invalid mesh vertex');
      points.push(point);
      if (points.length > LIMITS.vertices) throw Error('Mesh exceeds viewer limit');
    } else if (kind === 'f') {
      if (args.length !== 3) throw Error('Expected triangulated mesh');
      const indices = args.map(x => Number(x.split('/')[0]));
      if (indices.some(i => !Number.isInteger(i) || i < 1 || i > points.length) || new Set(indices).size !== 3) throw Error('Invalid mesh face');
      faces.push(indices.map(i => i - 1));
      if (faces.length > LIMITS.faces) throw Error('Mesh exceeds viewer limit');
    }
  }
  if (points.length < 4 || faces.length < 4) throw Error('Missing mesh geometry');
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const pt of points) pt.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); });
  if (lo.some((x, i) => hi[i] <= x)) throw Error('Missing mesh extent');
  return {points, faces, lo, hi};
}

/* The visitor's own file: keep what reads, drop what does not, refuse nothing. A vertex
 * with a non-number in it is not a vertex, and a face that names a vertex the file never
 * declared is not a face; both are dropped rather than taken as a reason to lose the mesh.
 * Polygons are fanned from their first corner, and negative indices count back from the
 * end of the vertex list, as the format says they do. */
function lenient(raw) {
  const points = [], faces = [];
  raw.split(/\n/).forEach(line => {
    const s = line.trim();
    if (s.slice(0, 2) === 'v ') {
      const p = s.slice(2).trim().split(/\s+/).map(Number);
      if (p.length >= 3 && p.every(n => isFinite(n))) points.push([p[0], p[1], p[2]]);
    } else if (s.slice(0, 2) === 'f ') {
      const idx = s.slice(2).trim().split(/\s+/).map(tok => {
        const n = Number(tok.split('/')[0]);
        return n < 0 ? points.length + n : n - 1;
      }).filter(i => i >= 0 && i < points.length);
      for (let i = 1; i + 1 < idx.length; i++) faces.push([idx[0], idx[i], idx[i + 1]]);
    }
  });
  return {points, faces};
}
