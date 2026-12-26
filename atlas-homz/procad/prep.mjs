// ProCAD input preparation and surface extraction.
//
// This follows the published input contract of the ProCAD research Space: each
// view is a grayscale radiograph cropped around the tooth, resampled to 64x64,
// scaled by 1/4095 and cone-backprojected at -10, 0 and +10 degrees into a
// 6-channel 32^3 volume (three intensity channels and three presence masks).
// Units are the model's own: a 36 mm grid, focal length 220, normalized output.

export const SIZE = 32;
export const PIXELS = 64;
export const VOXELS = SIZE * SIZE * SIZE;

// 8-bit luma to the model's intensity scale (0-4095).
export function lumaToValues(rgba, width, height) {
  const values = new Float32Array(width * height);
  for (let i = 0; i < values.length; i++) {
    values[i] = (0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2]) * 16;
  }
  return values;
}

export function largestRegionBounds(values, width, height, threshold = 100) {
  if (values.length !== width * height) throw new Error('Image dimensions do not match.');
  const seen = new Uint8Array(values.length);
  const queue = new Int32Array(values.length);
  let best = null;
  for (let start = 0; start < values.length; start++) {
    if (seen[start] || values[start] <= threshold) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    while (head < tail) {
      const pos = queue[head++];
      const x = pos % width;
      const y = (pos - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x > 0 && !seen[pos - 1] && values[pos - 1] > threshold) { seen[pos - 1] = 1; queue[tail++] = pos - 1; }
      if (x + 1 < width && !seen[pos + 1] && values[pos + 1] > threshold) { seen[pos + 1] = 1; queue[tail++] = pos + 1; }
      if (y > 0 && !seen[pos - width] && values[pos - width] > threshold) { seen[pos - width] = 1; queue[tail++] = pos - width; }
      if (y + 1 < height && !seen[pos + width] && values[pos + width] > threshold) { seen[pos + width] = 1; queue[tail++] = pos + width; }
    }
    if (!best || tail > best.count) best = { minX, maxX, minY, maxY, count: tail };
  }
  if (!best || best.count < 200) throw new Error('No tooth-shaped region was found in the reference view. Crop to one isolated tooth.');
  return best;
}

export function interpolate(values, width, height, x, y) {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const a = x - x0;
  const b = y - y0;
  return (1 - b) * ((1 - a) * values[y0 * width + x0] + a * values[y0 * width + x1])
    + b * ((1 - a) * values[y1 * width + x0] + a * values[y1 * width + x1]);
}

// views: [A, B, C] where each is a Float32Array or null. Two-view mode passes
// [A, null, C] and crops from A and C together, which is the contract for the
// shifted-only path.
export function prepareImages(views, width, height) {
  const present = views.filter((v) => v !== null);
  if (views.length !== 3 || present.some((v) => v.length !== width * height)) {
    throw new Error('The views must be the same size.');
  }
  const references = views[1] ? [views[1]] : [views[0], views[2]];
  if (references.some((v) => !v)) throw new Error('Two views are needed: A and C.');
  // A flat exposure contains no spatial information. Reject it before padding
  // or a model prior can turn the blank pixels into a plausible-looking shape.
  for (const view of present) {
    let lo = Infinity, hi = -Infinity;
    for (const value of view) {
      if (!Number.isFinite(value)) throw new Error('Invalid image intensity.');
      if (value < lo) lo = value;
      if (value > hi) hi = value;
    }
    if (lo === hi) throw Object.assign(new Error('A view is blank or entirely uniform.'), {code: 'flat_view'});
  }
  // Compare decoded intensities, not just the input file hash: metadata or a
  // different lossless encoding does not make two copies independent views.
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      if (present[i].every((value, index) => value === present[j][index])) {
        throw Object.assign(new Error('The same image was used for two views.'), {code: 'same_view'});
      }
    }
  }
  /* Two views that differ only by noise are not two views. The checkpoint reads its input as a
     fixed pair of projections, about -10 and about +10 degrees, and its output cannot tell the
     two apart; so a pair that is really one picture twice comes back as a confident shape that
     means nothing. The pair the page ships as its example correlates at 0.93, and two fixture
     views three pixels apart correlate at 0.87, so the line sits at 0.99: only a near-copy is
     refused, and the refusal carries the number it measured rather than a verdict. */
  const corr = (a, b) => {
    const N = a.length;
    let ma = 0, mb = 0;
    for (let i = 0; i < N; i++) { ma += a[i]; mb += b[i]; }
    ma /= N; mb /= N;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < N; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
    return da && db ? num / Math.sqrt(da * db) : 1;
  };
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const r = corr(present[i], present[j]);
      if (r >= 0.99) {
        throw Object.assign(new Error('The two views are the same picture to within ' + r.toFixed(3) + '.'), { code: 'views_too_alike', correlation: r });
      }
    }
  }
  const bounds = references.map((v) => largestRegionBounds(v, width, height));
  const minX = Math.min(...bounds.map((b) => b.minX));
  const maxX = Math.max(...bounds.map((b) => b.maxX));
  const minY = Math.min(...bounds.map((b) => b.minY));
  const maxY = Math.max(...bounds.map((b) => b.maxY));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const side = Math.max(maxX - minX + 1, maxY - minY + 1) * 1.3;
  return views.map((view) => {
    if (!view) return null;
    const out = new Float32Array(PIXELS * PIXELS);
    for (let y = 0; y < PIXELS; y++) {
      for (let x = 0; x < PIXELS; x++) {
        const px = cx + ((x + 0.5) / PIXELS - 0.5) * side;
        const py = cy + ((y + 0.5) / PIXELS - 0.5) * side;
        out[y * PIXELS + x] = Math.max(0, Math.min(1, interpolate(view, width, height, px, py) / 4095));
      }
    }
    return out;
  });
}

export function backprojectViews(images, slots) {
  const out = new Float32Array(6 * VOXELS);
  const angles = [-10, 0, 10].map((a) => (a * Math.PI) / 180);
  const focal = (220 * PIXELS) / 36;
  const centre = (PIXELS - 1) / 2;
  for (const slot of slots) {
    const c = Math.cos(angles[slot]);
    const s = Math.sin(angles[slot]);
    for (let iz = 0; iz < SIZE; iz++) {
      for (let iy = 0; iy < SIZE; iy++) {
        for (let ix = 0; ix < SIZE; ix++) {
          const x = ((ix + 0.5) / SIZE - 0.5) * 36;
          const y = ((iy + 0.5) / SIZE - 0.5) * 36;
          const z = ((iz + 0.5) / SIZE - 0.5) * 36;
          const d = 220 - s * x - c * y;
          const px = (focal * (c * x - s * y)) / d + centre;
          const py = (-focal * z) / d + centre;
          const index = (iz * SIZE + iy) * SIZE + ix;
          out[slot * VOXELS + index] = interpolate(images[slot], PIXELS, PIXELS, px, py);
          out[(slot + 3) * VOXELS + index] = 1;
        }
      }
    }
  }
  return out;
}

// Occupancy above the threshold becomes an indexed triangle surface, one quad per
// exposed voxel face. Coordinates are normalized to the model grid.
export function surfaceFromLogits(logits, threshold = 0) {
  if (logits.length !== VOXELS) throw new Error('Unexpected output volume.');
  if (!Number.isFinite(threshold) || !logits.every(Number.isFinite)) throw new Error('Output volume must be finite.');
  const points = [];
  const indices = [];
  // One index per exact lattice point, with no tolerance, smoothing or geometry change.
  const vertices = new Map();
  function vertex(x, y, z) {
    const key = (z * (SIZE + 1) + y) * (SIZE + 1) + x;
    if (vertices.has(key)) return vertices.get(key);
    const id = points.length / 3;
    vertices.set(key, id);
    points.push(x / SIZE - 0.5, z / SIZE - 0.5, y / SIZE - 0.5);
    return id;
  }
  const inside = (x, y, z) => x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE
    && logits[(z * SIZE + y) * SIZE + x] > threshold;
  const faces = [
    [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
    [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
    [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  ];
  let occupied = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (!inside(x, y, z)) continue;
        occupied += 1;
        for (const [direction, corners] of faces) {
          if (inside(x + direction[0], y + direction[1], z + direction[2])) continue;
          const [a,b,c,d] = corners.map(([dx,dy,dz]) => vertex(x+dx,y+dy,z+dz));
          // Swapping Y/Z changes handedness; reverse face winding to stay outward.
          indices.push(a,c,b,a,d,c);
        }
      }
    }
  }
  if (!occupied) throw new Error('The checkpoint produced an empty volume. Try a clearer, more tightly cropped radiograph.');
  return { points, indices, occupied };
}

export function toObj(surface, meta = {}) {
  const lines = [
    '# ProCAD research estimate. Not for clinical use.',
    `# views: ${meta.views || 'A and C'}; grid 32 x 32 x 32; coordinates normalized and dimensionless`,
    '# model: minagayid/procad-tooth-shape-research (CC BY-NC-SA 4.0), evaluated in the page',
    /* The case identifier travels inside the file, so a mesh on disk can be matched to the page
       it came from and to the manifest beside it. */
    ...(meta.case_id ? [`# case: ${meta.case_id}`] : []),
    ...(meta.inputs ? [`# inputs: ${meta.inputs}`] : []),
  ];
  for (let i = 0; i < surface.points.length; i += 3) {
    lines.push(`v ${surface.points[i].toFixed(5)} ${surface.points[i + 1].toFixed(5)} ${surface.points[i + 2].toFixed(5)}`);
  }
  for (let i = 0; i < surface.indices.length; i += 3) {
    lines.push(`f ${surface.indices[i] + 1} ${surface.indices[i + 1] + 1} ${surface.indices[i + 2] + 1}`);
  }
  return lines.join('\n') + '\n';
}
