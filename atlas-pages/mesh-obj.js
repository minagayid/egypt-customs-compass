/* One OBJ reader for every page that opens a mesh: the geometry, and the policy that
 * decides what an input file is allowed to be.
 *
 * Two pages read OBJ and they need different answers. The static anatomy gallery shows
 * reviewed reference meshes, so anything that is not a clean triangulated surface is a
 * fault in the asset and must be refused by name. ProCAD opens a file the visitor has,
 * and a real crown export often carries quads, stray indices or a line the writer got
 * wrong; refusing the whole file there loses a mesh the person can still read, so that
 * path can parse valid polygons and reports discarded geometry explicitly.
 *
 * Those two policies used to live in two files, as two parsers, so a fix to OBJ reading
 * had to be made twice - and the second time is the one that gets forgotten. The policy
 * is now an option here, one body, and both pages load this unit.
 *
 *   readOBJ(text, {strict: true})   refuses anything that is not a clean triangle mesh,
 *                                   with the message the gallery has always used
 *   readOBJ(text, {strict: false})  preserves declaration indices and reports discarded geometry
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

/* A malformed vertex occupies an OBJ declaration index even when the preview cannot
 * use it. Never silently renumber later faces or salvage half a polygon. A caller
 * performing measurements must reject a file when discarded geometry is reported. */
function lenient(raw) {
  if (raw.length > LIMITS.source) throw Error('Mesh exceeds viewer limit');
  const points = [], faces = [], vertexMap = [];
  const discarded = {vertices: 0, faces: 0};
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  for (const line of raw.split(/\r\n?|\n/)) {
    const [kind, ...args] = line.split('#', 1)[0].trim().split(/\s+/);
    if (kind === 'v') {
      if (vertexMap.length >= LIMITS.vertices) throw Error('Mesh exceeds viewer limit');
      const coords = args.slice(0, 3);
      const p = coords.map(Number);
      if (p.length !== 3 || !coords.every(x => decimal.test(x)) ||
          !p.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) {
        vertexMap.push(-1); discarded.vertices++;
      } else {
        vertexMap.push(points.length); points.push(p);
      }
    } else if (kind === 'f') {
      const idx = args.map(tok => {
        const parts = tok.split('/'), head = parts[0];
        if (parts.length > 3 || !parts.at(-1) || parts.slice(1).some((v,i) =>
            !(i === 0 && v === '' && parts.length === 3) &&
            (!/^[+-]?\d+$/.test(v) || !Number.isSafeInteger(+v) || +v === 0))) return -1;
        if (!/^[+-]?\d+$/.test(head)) return -1;
        const n = Number(head);
        if (!Number.isSafeInteger(n) || n === 0) return -1;
        const declared = n < 0 ? vertexMap.length + n : n - 1;
        return vertexMap[declared] ?? -1;
      });
      if (idx.length < 3 || idx.some(i => i < 0) || new Set(idx).size !== idx.length) {
        discarded.faces++; continue;
      }
      if (faces.length + idx.length - 2 > LIMITS.faces) throw Error('Mesh exceeds viewer limit');
      for (let i = 1; i + 1 < idx.length; i++) faces.push([idx[0], idx[i], idx[i + 1]]);
    }
  }
  return discarded.vertices || discarded.faces ? {points, faces, discarded} : {points, faces};
}
