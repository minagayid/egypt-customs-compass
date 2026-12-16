// Forward pass of the ProCAD sparse-view research checkpoint (32^3 occupancy).
// Ported op for op from the published ONNX graph (ops: Conv3d, InstanceNormalization,
// SiLU, Resize(trilinear), Concat, Sigmoid). Weights come from weights.bin.
const S = 32, V = S * S * S;

export function parseWeights(buffer) {
  const f = new Float32Array(buffer);
  const w = {};
  const meta = JSON.parse(buffer.meta);
  for (const item of meta) {
    const n = item.count;
    w[item.name] = item.shape.length === 0 ? f[item.offset] : f.subarray(item.offset, item.offset + n);
    w[item.name + '|shape'] = item.shape;
  }
  return w;
}

function conv3d(x, cIn, dims, wt, bias, cOut, stride, pad, ks = 3) {
  const [D, H, W] = dims;
  const oD = Math.floor((D + 2 * pad - ks) / stride) + 1;
  const oH = Math.floor((H + 2 * pad - ks) / stride) + 1;
  const oW = Math.floor((W + 2 * pad - ks) / stride) + 1;
  const plane = oD * oH * oW, inPlane = D * H * W, inRow = W, inCol = H * W;
  const out = new Float32Array(cOut * plane);
  for (let co = 0; co < cOut; co++) {
    const base = co * plane;
    const b = bias ? bias[co] : 0;
    for (let i = 0; i < plane; i++) out[base + i] = b;
    for (let ci = 0; ci < cIn; ci++) {
      const xb = ci * inPlane;
      const wb = (co * cIn + ci) * ks * ks * ks;
      for (let kz = 0; kz < ks; kz++) {
        for (let ky = 0; ky < ks; ky++) {
          for (let kx = 0; kx < ks; kx++) {
            const wv = wt[wb + kz * ks * ks + ky * ks + kx];
            if (wv === 0) continue;
            for (let oz = 0; oz < oD; oz++) {
              const iz = oz * stride + kz - pad;
              if (iz < 0 || iz >= D) continue;
              for (let oy = 0; oy < oH; oy++) {
                const iy = oy * stride + ky - pad;
                if (iy < 0 || iy >= H) continue;
                const oRow = base + (oz * oH + oy) * oW;
                const iRow = xb + iz * inCol + iy * inRow;
                for (let ox = 0; ox < oW; ox++) {
                  const ix = ox * stride + kx - pad;
                  if (ix < 0 || ix >= W) continue;
                  out[oRow + ox] += wv * x[iRow + ix];
                }
              }
            }
          }
        }
      }
    }
  }
  return { data: out, dims: [oD, oH, oW] };
}

// The graph reshapes to (1, groups, -1) before InstanceNormalization, so this is a
// group norm: 3 groups over 12 channels and 6 groups over 24 channels (4 channels each),
// statistics over group channels x spatial, then a per-channel affine and SiLU.
function normSilu(x, c, groups, scale, bias, plane) {
  const out = new Float32Array(x.length);
  const per = c / groups;
  for (let g = 0; g < groups; g++) {
    let sum = 0;
    const from = g * per * plane, to = from + per * plane;
    for (let i = from; i < to; i++) sum += x[i];
    const mean = sum / (per * plane);
    let sq = 0;
    for (let i = from; i < to; i++) { const d = x[i] - mean; sq += d * d; }
    const inv = 1 / Math.sqrt(sq / (per * plane) + 1e-5);
    for (let ch = g * per; ch < (g + 1) * per; ch++) {
      const base = ch * plane, m = scale ? scale[ch] : 1, a = bias ? bias[ch] : 0;
      for (let i = 0; i < plane; i++) {
        const v = (x[base + i] - mean) * inv * m + a;
        out[base + i] = v / (1 + Math.exp(-v));
      }
    }
  }
  return out;
}

function siluInPlace(x) {
  for (let i = 0; i < x.length; i++) { const v = x[i]; x[i] = v / (1 + Math.exp(-v)); }
  return x;
}

// Trilinear Resize, coordinate_transformation_mode=half_pixel, from 16^3 to 32^3.
function resizeTri(x, cIn, from, to) {
  const out = new Float32Array(cIn * to * to * to);
  const ratio = from / to;
  const src = new Int32Array(to), fr = new Float32Array(to);
  for (let o = 0; o < to; o++) {
    let v = (o + 0.5) * ratio - 0.5;
    if (v < 0) v = 0;
    if (v > from - 1) v = from - 1;
    const i0 = Math.floor(v);
    src[o] = i0;
    fr[o] = v - i0;
  }
  const fp = from * from * from, tp = to * to * to;
  for (let ch = 0; ch < cIn; ch++) {
    const xb = ch * fp, ob = ch * tp;
    for (let zi = 0; zi < to; zi++) {
      const z0 = src[zi], z1 = Math.min(z0 + 1, from - 1), wz = fr[zi];
      for (let yi = 0; yi < to; yi++) {
        const y0 = src[yi], y1 = Math.min(y0 + 1, from - 1), wy = fr[yi];
        for (let xi = 0; xi < to; xi++) {
          const x0 = src[xi], x1 = Math.min(x0 + 1, from - 1), wx = fr[xi];
          const c000 = x[xb + z0 * from * from + y0 * from + x0], c001 = x[xb + z0 * from * from + y0 * from + x1];
          const c010 = x[xb + z0 * from * from + y1 * from + x0], c011 = x[xb + z0 * from * from + y1 * from + x1];
          const c100 = x[xb + z1 * from * from + y0 * from + x0], c101 = x[xb + z1 * from * from + y0 * from + x1];
          const c110 = x[xb + z1 * from * from + y1 * from + x0], c111 = x[xb + z1 * from * from + y1 * from + x1];
          const c00 = c000 + (c001 - c000) * wx, c01 = c010 + (c011 - c010) * wx;
          const c10 = c100 + (c101 - c100) * wx, c11 = c110 + (c111 - c110) * wx;
          const c0 = c00 + (c01 - c00) * wy, c1 = c10 + (c11 - c10) * wy;
          out[ob + zi * to * to + yi * to + xi] = c0 + (c1 - c0) * wz;
        }
      }
    }
  }
  return out;
}

export function runModel(w, views, fdi) {
  // Input: 14 channels = 6 view channels + 4-wide FDI embedding + 3 fixed FDI channels + 1 normalized field.
  const input = new Float32Array(14 * V);
  input.set(views.subarray(0, 6 * V), 0);
  const emb = w['fdi_embedding.weight'].subarray(fdi * 4, fdi * 4 + 4);
  for (let ch = 0; ch < 4; ch++) input.fill(emb[ch], (6 + ch) * V, (7 + ch) * V);
  const fixed = w['onnx::Expand_62'];
  input.set(fixed.subarray(0, 3 * V), 10 * V);
  const g = w['onnx::Gather_48'].subarray(fdi * 3, fdi * 3 + 3);
  const c6 = w['/Constant_6_output_0'];
  const residual = new Float32Array(V);
  for (let i = 0; i < V; i++) {
    const a = c6[i] / g[0], b = c6[V + i] / g[1], c = c6[2 * V + i] / g[2];
    let v = 1 - Math.sqrt(a * a + b * b + c * c);
    if (v < -3) v = -3;
    input[13 * V + i] = v;
    residual[i] = v * 5;
  }

  const stem = conv3d(input, 14, [S, S, S], w['stem.0.weight'], w['stem.0.bias'], 12, 1, 1);
  let x = normSilu(stem.data, 12, 3, w['onnx::Mul_163'], w['onnx::Add_164'], V);

  const down1 = conv3d(x, 12, [S, S, S], w['down.0.weight'], w['down.0.bias'], 24, 2, 1);
  let y = normSilu(down1.data, 24, 6, w['onnx::Mul_165'], w['onnx::Add_166'], 16 * 16 * 16);
  const down2 = conv3d(y, 24, [16, 16, 16], w['down.3.weight'], w['down.3.bias'], 24, 1, 1);
  y = siluInPlace(down2.data);

  const up = resizeTri(y, 24, 16, 32);
  const merged = new Float32Array(36 * V);
  merged.set(x, 0);
  merged.set(up, 12 * V);
  const out1 = conv3d(merged, 36, [S, S, S], w['output.0.weight'], w['output.0.bias'], 12, 1, 1);
  const z = siluInPlace(out1.data);
  const out2 = conv3d(z, 12, [S, S, S], w['output.2.weight'], w['output.2.bias'], 1, 1, 0, 1);
  // The graph ends with Add(conv_1x1, 5*clip(1 - ||field||)), a per-voxel shape prior.
  const logits = out2.data;
  for (let i = 0; i < V; i++) logits[i] += residual[i];
  return logits;
}
