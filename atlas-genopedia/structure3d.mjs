'use strict';
/* A protein chain, and a transcript, drawn as things you can turn.
   No library: raw WebGL, the same approach the anatomy gallery uses. One scene
   builder serves both, so the shader, the camera and the gestures exist once.
   Nothing here invents a coordinate: the protein points are the ones the service
   already sends ([residueIndex, x, y, z, pLDDT], angstroms), and the transcript
   blocks are placed from the exon coordinates of the record. */

const BAND = [
  [90, [0.467, 0.725, 1.0]],
  [70, [0.396, 0.871, 0.816]],
  [50, [1.0, 0.839, 0.451]],
  [-1, [1.0, 0.576, 0.471]]
];
function colourOf(score) {
  for (const [floor, rgb] of BAND) if (score >= floor) return rgb;
  return BAND[BAND.length - 1][1];
}

export function available() {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch (error) {
    return false;
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function unit(v) {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

const VERTEX = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol;
uniform mat4 uMvp; uniform mat4 uRot;
varying vec3 vN; varying vec3 vC;
void main(){ gl_Position = uMvp * vec4(aPos, 1.0); vN = (uRot * vec4(aNrm, 0.0)).xyz; vC = aCol; }`;
const FRAGMENT = `
precision mediump float;
varying vec3 vN; varying vec3 vC;
void main(){
  vec3 n = normalize(vN);
  float lambert = max(dot(n, normalize(vec3(0.35, 0.62, 0.70))), 0.0);
  float rim = pow(1.0 - abs(n.z), 2.0) * 0.22;
  gl_FragColor = vec4(vC * (0.34 + 0.76 * lambert) + rim, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
  return shader;
}
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
    out[c * 4 + r] = sum;
  }
  return out;
}
function rotation(yawDeg, pitchDeg) {
  const y = yawDeg * Math.PI / 180, p = pitchDeg * Math.PI / 180;
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  return [cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, 0, 1];
}
function translation(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }

/* One canvas, one scene: program, buffers, camera, gestures. Both shapes below
   hand it triangles and share everything else. */
function createScene(canvas, geometry, options = {}) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true })
    || canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
  if (!gl || !geometry.position.length) return null;
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program');
  gl.useProgram(program);
  const bind = (data, size, name) => {
    const loc = gl.getAttribLocation(program, name);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  bind(geometry.position, 3, 'aPos');
  bind(geometry.normal, 3, 'aNrm');
  bind(geometry.colour, 3, 'aCol');
  const uMvp = gl.getUniformLocation(program, 'uMvp');
  const uRot = gl.getUniformLocation(program, 'uRot');
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  const distance = options.distance ?? 3.6;
  let yaw = options.yaw ?? 24, pitch = options.pitch ?? -18, zoom = 1;
  let frame = null, lost = false;
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; });

  function render() {
    if (lost) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const rot = rotation(yaw, pitch);
    gl.uniformMatrix4fv(uMvp, false, new Float32Array(multiply(perspective(0.62, width / height, 0.1, 20), multiply(translation(0, 0, -distance / zoom), rot))));
    gl.uniformMatrix4fv(uRot, false, new Float32Array(rot));
    gl.drawArrays(gl.TRIANGLES, 0, geometry.position.length / 3);
  }
  function draw() {
    if (frame != null) return;
    frame = requestAnimationFrame(() => { frame = null; render(); });
  }

  // Drag to turn, pinch or wheel to zoom, arrow keys when the canvas has focus.
  let drag = null;
  const pointers = new Map();
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', event => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture?.(event.pointerId);
    drag = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag?.pinch) zoom = Math.min(3, Math.max(0.5, zoom * (span / drag.pinch)));
      drag = { pinch: span };
      draw();
      return;
    }
    if (!drag || drag.pinch) { drag = { x: event.clientX, y: event.clientY }; return; }
    yaw += (event.clientX - drag.x) * 0.6;
    pitch = Math.max(-89, Math.min(89, pitch + (event.clientY - drag.y) * 0.6));
    drag = { x: event.clientX, y: event.clientY };
    options.onChange?.(yaw, pitch);
    draw();
  });
  const release = event => { pointers.delete(event.pointerId); drag = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom = Math.min(3, Math.max(0.5, zoom * (event.deltaY > 0 ? 0.92 : 1.08)));
    draw();
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const step = event.shiftKey ? 15 : 5;
    if (event.key === 'ArrowLeft') yaw -= step;
    else if (event.key === 'ArrowRight') yaw += step;
    else if (event.key === 'ArrowUp') pitch = Math.max(-89, pitch - step);
    else if (event.key === 'ArrowDown') pitch = Math.min(89, pitch + step);
    else if (event.key === '+' || event.key === '=') zoom = Math.min(3, zoom * 1.1);
    else if (event.key === '-') zoom = Math.max(0.5, zoom / 1.1);
    else return;
    event.preventDefault();
    options.onChange?.(yaw, pitch);
    draw();
  });
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null;
  observer?.observe(canvas);
  draw();

  return {
    draw(angles) {
      if (angles && Number.isFinite(angles.yaw)) yaw = angles.yaw;
      if (angles && Number.isFinite(angles.pitch)) pitch = angles.pitch;
      draw();
    },
    destroy() {
      observer?.disconnect();
      if (frame != null) cancelAnimationFrame(frame);
      lost = true;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

/* Split the trace where the sequence skips, so a missing loop is not drawn as a
   bond that does not exist. Same rule the flat plot uses. */
function runsOf(points) {
  const clean = points.filter(p => Array.isArray(p) && p.length >= 5 && p.slice(1, 5).every(Number.isFinite));
  const runs = [];
  let run = [];
  for (let i = 0; i < clean.length; i++) {
    const p = clean[i];
    if (run.length) {
      const last = run[run.length - 1];
      const gap = p[0] - last[0] !== 1 || Math.hypot(p[1] - last[1], p[2] - last[2], p[3] - last[3]) > 4.5;
      if (gap) { if (run.length > 1) runs.push(run); run = []; }
    }
    run.push(p);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/* A tube around the trace: rings of six points carried along with a parallel
   frame, so the surface does not spin where the chain bends. */
function tubeGeometry(runs, radius) {
  const RING = 6;
  const position = [], normal = [], colour = [];
  const push = (p, n, c) => { position.push(p[0], p[1], p[2]); normal.push(n[0], n[1], n[2]); colour.push(c[0], c[1], c[2]); };
  for (const run of runs) {
    const pts = run.map(p => [p[1], p[2], p[3]]);
    const rings = [];
    let carry = null;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let tangent = sub(next, prev);
      if (Math.hypot(tangent[0], tangent[1], tangent[2]) < 1e-6) tangent = [0, 1, 0];
      tangent = unit(tangent);
      if (!carry) {
        const seed = Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        carry = unit(cross(tangent, seed));
      } else {
        carry = unit(sub(carry, tangent.map(v => v * dot(carry, tangent))));
      }
      const binormal = unit(cross(tangent, carry));
      const ring = [];
      for (let r = 0; r < RING; r++) {
        const a = (r / RING) * Math.PI * 2;
        const dir = [
          carry[0] * Math.cos(a) + binormal[0] * Math.sin(a),
          carry[1] * Math.cos(a) + binormal[1] * Math.sin(a),
          carry[2] * Math.cos(a) + binormal[2] * Math.sin(a)
        ];
        ring.push({
          pos: [pts[i][0] + dir[0] * radius, pts[i][1] + dir[1] * radius, pts[i][2] + dir[2] * radius],
          nrm: dir,
          col: colourOf(run[i][4])
        });
      }
      rings.push(ring);
    }
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1], b = rings[i];
      for (let r = 0; r < RING; r++) {
        const r2 = (r + 1) % RING;
        push(a[r].pos, a[r].nrm, a[r].col); push(a[r2].pos, a[r2].nrm, a[r2].col); push(b[r].pos, b[r].nrm, b[r].col);
        push(a[r2].pos, a[r2].nrm, a[r2].col); push(b[r2].pos, b[r2].nrm, b[r2].col); push(b[r].pos, b[r].nrm, b[r].col);
      }
    }
  }
  return { position, normal, colour };
}

/* The predicted model: a tube along the trace, coloured by pLDDT. Returns null
   when WebGL is not usable, so the caller keeps its flat plot rather than
   showing nothing. */
export function mount(canvas, points, options = {}) {
  const runs = runsOf(points);
  if (!runs.length) return null;
  const centre = [0, 0, 0];
  let count = 0;
  for (const run of runs) for (const p of run) { centre[0] += p[1]; centre[1] += p[2]; centre[2] += p[3]; count++; }
  for (let i = 0; i < 3; i++) centre[i] /= count;
  let radius = 1;
  for (const run of runs) for (const p of run) radius = Math.max(radius, Math.hypot(p[1] - centre[0], p[2] - centre[1], p[3] - centre[2]));
  // Centre at the origin and normalise to a unit sphere, so the camera distance
  // means the same thing for a 60-residue peptide and a 900-residue chain.
  const local = runs.map(run => run.map(p => [p[0], (p[1] - centre[0]) / radius, (p[2] - centre[1]) / radius, (p[3] - centre[2]) / radius, p[4]]));
  return createScene(canvas, tubeGeometry(local, 0.038), options);
}

/* The transcript, as a map you can turn. Blocks sit where the exons sit in the
   gene; the track winds slightly so turning shows depth, and the coding part is
   a second colour. This is a map of real exon coordinates, not a folded RNA, and
   the page says so in words beside it. */
export function mountTranscript(canvas, model, options = {}) {
  const length = Number(model?.length);
  const exons = Array.isArray(model?.exons) ? model.exons.filter(e => Number.isFinite(e.start) && Number.isFinite(e.end) && e.end >= e.start) : [];
  if (!Number.isFinite(length) || length < 1 || !exons.length) return null;
  const cdsStart = Number.isFinite(model?.cdsStart) ? model.cdsStart : null;
  const cdsEnd = Number.isFinite(model?.cdsEnd) ? model.cdsEnd : null;
  const EXON = [0.42, 0.55, 0.68], CODING = [0.45, 0.94, 0.81];
  const WIND = 1.15;
  const position = [], normal = [], colour = [];
  const at = t => {
    const angle = t * Math.PI * 2 * WIND - Math.PI / 2;
    return [Math.cos(angle) * 0.86, (t - 0.5) * 1.9, Math.sin(angle) * 0.86];
  };
  function box(t0, t1, tint) {
    const steps = Math.max(2, Math.min(64, Math.round((t1 - t0) * 220)));
    const half = 0.055;
    for (let i = 1; i < steps; i++) {
      const a = at(t0 + (t1 - t0) * ((i - 1) / steps)), b = at(t0 + (t1 - t0) * (i / steps));
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const axis = unit(sub(b, a));
      const out = unit([mid[0] || 1e-4, 1e-4, mid[2] || 1e-4]);
      const side = unit(cross(axis, out));
      for (const sign of [1, -1]) {
        const n = [out[0] * sign, out[1] * sign, out[2] * sign];
        const quad = [
          [a[0] + n[0] * half + side[0] * half, a[1] + n[1] * half + side[1] * half, a[2] + n[2] * half + side[2] * half],
          [a[0] + n[0] * half - side[0] * half, a[1] + n[1] * half - side[1] * half, a[2] + n[2] * half - side[2] * half],
          [b[0] + n[0] * half - side[0] * half, b[1] + n[1] * half - side[1] * half, b[2] + n[2] * half - side[2] * half],
          [b[0] + n[0] * half + side[0] * half, b[1] + n[1] * half + side[1] * half, b[2] + n[2] * half + side[2] * half]
        ];
        const order = sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const k of order) { position.push(...quad[k]); normal.push(...n); colour.push(...tint); }
      }
    }
  }
  for (const exon of exons) {
    const t0 = Math.max(0, Math.min(1, (exon.start - 1) / length));
    const t1 = Math.max(0, Math.min(1, exon.end / length));
    if (t1 <= t0) continue;
    if (cdsStart != null && cdsEnd != null) {
      const c0 = Math.max(0, Math.min(1, (cdsStart - 1) / length));
      const c1 = Math.max(0, Math.min(1, cdsEnd / length));
      const pieces = [[t0, Math.min(t1, c0), EXON], [Math.max(t0, c0), Math.min(t1, c1), CODING], [Math.max(t0, c1), t1, EXON]];
      for (const [s, e, tint] of pieces) if (e - s > 1e-4) box(s, e, tint);
    } else box(t0, t1, EXON);
  }
  return createScene(canvas, { position, normal, colour }, { distance: 3.9, yaw: 22, pitch: -12, ...options });
}
