/* Atlas Form: reviewed static anatomy only, isolated from user uploads and exports. */
function principalAxes(points) {
  // Covariance of the vertices, then the three directions it varies along most.
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of points) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += p[i] * p[j];
  const n = Math.max(1, points.length);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] /= n;
  const axes = [];
  let work = cov.map(row => row.slice());
  for (const seed of [[0.4, 0.5, 0.75], [1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    let vec = seed.slice();
    let ok = true;
    for (let step = 0; step < 80; step++) {
      const out = work.map(row => row[0] * vec[0] + row[1] * vec[1] + row[2] * vec[2]);
      const length = Math.hypot(...out);
      if (length < 1e-12) { ok = false; break; }
      vec = out.map(x => x / length);
    }
    if (!ok) continue;
    if (axes.some(axis => Math.abs(axis[0] * vec[0] + axis[1] * vec[1] + axis[2] * vec[2]) > 0.999)) continue;
    const lambda = vec.reduce((sum, x, i) => sum + x * work[i].reduce((s, y, j) => s + y * vec[j], 0), 0);
    axes.push(vec);
    work = work.map((row, i) => row.map((x, j) => x - lambda * vec[i] * vec[j]));
    if (axes.length === 3) break;
  }
  while (axes.length < 3) axes.push(axes.length === 0 ? [0, 1, 0] : (axes.length === 1 ? [1, 0, 0] : [0, 0, 1]));
  return axes;
}

/* A tooth drawn in atlas coordinates can arrive with its long axis pointing at the
 * camera, which shows a crown and hides a root: the entry reads as a blob. This
 * turns the mesh so its longest axis is screen-up and its wider end - the crown - is
 * up, and the orbit control still turns it from there. */
export function orientTooth(points) {
  const axes = principalAxes(points);
  const turn = p => [
    p[0] * axes[1][0] + p[1] * axes[1][1] + p[2] * axes[1][2],
    p[0] * axes[0][0] + p[1] * axes[0][1] + p[2] * axes[0][2],
    p[0] * axes[2][0] + p[1] * axes[2][1] + p[2] * axes[2][2]
  ];
  let out = points.map(turn);
  let hi = -Infinity, lo = Infinity;
  for (const p of out) { hi = Math.max(hi, p[1]); lo = Math.min(lo, p[1]); }
  const spread = test => out.reduce((most, p) => test(p) ? Math.max(most, Math.hypot(p[0], p[2])) : most, 0);
  const crownEnd = spread(p => p[1] > lo + (hi - lo) * 0.75);
  const rootEnd = spread(p => p[1] < lo + (hi - lo) * 0.25);
  if (rootEnd > crownEnd) out = out.map(p => [p[0], -p[1], -p[2]]);
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const pt of out) pt.forEach((x, i) => { low[i] = Math.min(low[i], x); high[i] = Math.max(high[i], x); });
  const centre = low.map((x, i) => (x + high[i]) / 2);
  const shrink = Math.max(...high.map((x, i) => x - low[i])) / 1.6;
  return out.map(pt => pt.map((x, i) => (x - centre[i]) / shrink));
}

/** A tooth mesh is the only kind that gets turned crown-up: a bone keeps its atlas pose. */
export function isToothMesh(url) {
  return /(^|\/)tooth-\d+\.obj(\?|$)/.test(String(url || ''));
}

export function parseStaticOBJ(raw, options = {}) {
  if (raw.length > 5_000_000) throw Error('Mesh exceeds viewer limit');
  const points = [], faces = [];
  for (const line of raw.split(/\r?\n/)) {
    const [kind, ...args] = line.trim().split(/\s+/);
    if (kind === 'v') {
      const point = args.slice(0, 3).map(Number);
      if (point.length !== 3 || !point.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) throw Error('Invalid mesh vertex');
      points.push(point);
      if (points.length > 100_000) throw Error('Mesh exceeds viewer limit');
    } else if (kind === 'f') {
      if (args.length !== 3) throw Error('Expected triangulated mesh');
      const indices = args.map(x => Number(x.split('/')[0]));
      if (indices.some(i => !Number.isInteger(i) || i < 1 || i > points.length) || new Set(indices).size !== 3) throw Error('Invalid mesh face');
      faces.push(indices.map(i => i - 1));
      if (faces.length > 90_000) throw Error('Mesh exceeds viewer limit');
    }
  }
  if (points.length < 4 || faces.length < 4) throw Error('Missing mesh geometry');
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const pt of points) pt.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); });
  if (lo.some((x, i) => hi[i] <= x)) throw Error('Missing mesh extent');
  const center = lo.map((x, i) => (x + hi[i]) / 2);
  const scale = Math.max(...hi.map((x, i) => x - lo[i])) / 1.6;
  let vertices = points.map(pt => pt.map((x, i) => (x - center[i]) / scale));
  if (options.orient) vertices = orientTooth(vertices);
  const normals = vertices.map(() => [0, 0, 0]);
  for (const face of faces) {
    const [a, b, c] = face.map(i => vertices[i]);
    const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]);
    const normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    if (Math.hypot(...normal) < 1e-14) throw Error('Degenerate mesh face');
    for (const i of face) normal.forEach((x, k) => { normals[i][k] += x; });
  }
  for (const normal of normals) {
    const length = Math.hypot(...normal);
    if (length > 1e-14) normal.forEach((x, k) => { normal[k] = x / length; });
    else normal[2] = 1;
  }
  const buffer = new Float32Array(faces.length * 18);
  let offset = 0;
  for (const face of faces) for (const i of face) {
    buffer.set(vertices[i], offset);
    buffer.set(normals[i], offset + 3);
    offset += 6;
  }
  return buffer;
}

export function initRenderer(canvas) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: true});
  if (!gl) throw Error('WebGL unavailable');
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Anatomy shader failed');
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, `
attribute vec3 p;
attribute vec3 n;
uniform vec2 angle;
uniform vec2 scale;
varying vec3 normal;
vec3 rotate(vec3 v) {
  float a = cos(angle.x), b = sin(angle.x);
  float c = cos(angle.y), d = sin(angle.y);
  vec3 y = vec3(a*v.x + b*v.z, v.y, -b*v.x + a*v.z);
  return vec3(y.x, c*y.y - d*y.z, d*y.y + c*y.z);
}
void main() {
  vec3 q = rotate(p);
  normal = rotate(n);
  gl_Position = vec4(q.xy * scale, -q.z * 0.4, 1.0);
}`));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `
precision mediump float;
varying vec3 normal;
void main() {
  vec3 n = normalize(normal);
  if (!gl_FrontFacing) n = -n;
  vec3 l = normalize(vec3(-0.6, 0.9, 1.4));
  float diffuse = max(0.0, dot(n, l));
  float rim = pow(1.0 - abs(n.z), 2.0) * 0.10;
  vec3 fill = vec3(0.39, 0.45, 0.51);
  vec3 ivory = vec3(0.95, 0.88, 0.75);
  gl_FragColor = vec4(mix(fill, ivory, 0.20 + 0.80*diffuse) + rim, 1.0);
}`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Anatomy program failed');
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, offset] of [['p', 0], ['n', 12]]) {
    const loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, offset);
  }
  const angle = gl.getUniformLocation(program, 'angle'), scale = gl.getUniformLocation(program, 'scale');
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  let count = 0;
  return {
    setMesh(data) {
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      count = data.length / 6;
    },
    clear() { count = 0; gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    render(yaw, pitch, zoom) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(angle, yaw, pitch);
      gl.uniform2f(scale, zoom*Math.min(1, h/w), zoom*Math.min(1, w/h));
      if (count) gl.drawArrays(gl.TRIANGLES, 0, count);
    }
  };
}

export function mountGallery(root) {
  const canvas = root.querySelector('canvas');
  const choices = [...root.querySelectorAll('[data-mesh]')];
  if (!canvas || !choices.length) return;
  const label = root.querySelector('[data-model-label]');
  const credit = root.querySelector('[data-model-credit]');
  const status = root.querySelector('[role="status"]');
  const still = root.querySelector('[data-anatomy-still]');
  const zoomControl = root.querySelector('input[type="range"]');
  const reset = root.querySelector('[data-reset]');
  const controls = [zoomControl, reset];
  function choose(button) {
    active = button;
    const name = button.textContent.trim();
    choices.forEach(choice => choice.setAttribute('aria-pressed', String(button === choice)));
    label.textContent = name;
    canvas.setAttribute('aria-label',name);
    return name;
  }
  function creditModel(button) {
    credit.href = button.dataset.credit;
    credit.textContent = button.dataset.creditText;
    credit.hidden = false;
  }
  function showStill(button, message) {
    const name = choose(button);
    status.textContent = message;
    root.dataset.state = 'error';
    const url = new URL(button.dataset.mesh, location.href);
    url.pathname = url.pathname.replace(/\.obj$/, '.webp');
    still.src = url.href;
    still.alt = name;
    still.hidden = false;
    canvas.hidden = true;
    controls.forEach(control => { control.disabled = true; });
    creditModel(button);
  }
  let renderer, pending, frame, active, yaw, pitch, zoom;
  let drag, contextLost = false;
  const cache = new Map();
  function draw() {
    if (frame != null) return;
    frame = requestAnimationFrame(() => { frame = null; if (!contextLost) renderer.render(yaw, pitch, zoom); });
  }
  function setZoom(value) {
    zoom = Math.min(2.3, Math.max(.65, value));
    zoomControl.value = String(Math.round(zoom * 100));
    draw();
  }
  function resetView() {
    yaw = Number(active?.dataset.yaw || .35); pitch = Number(active?.dataset.pitch || .14);
    setZoom(1);
  }
  try { renderer = initRenderer(canvas); }
  catch {
    choices.forEach(button => button.addEventListener('click', () => showStill(button, root.dataset.unavailable)));
    showStill(choices[0], root.dataset.unavailable);
    return;
  }
  async function load(button) {
    if (contextLost) { showStill(button, root.dataset.unavailable); return; }
    pending?.abort();
    pending = new AbortController();
    const request = pending;
    choose(button);
    status.textContent = root.dataset.loading;
    root.dataset.state = 'loading';
    canvas.hidden = false;
    still.hidden = true;
    controls.forEach(control => { control.disabled = true; });
    credit.hidden = true;
    renderer.clear();
    resetView();
    try {
      const url = button.dataset.mesh;
      let mesh = cache.get(url);
      if (!mesh) {
        const response = await fetch(url, {signal: request.signal});
        if (!response.ok) throw Error('No mesh');
        mesh = parseStaticOBJ(await response.text(), {orient: isToothMesh(url)});
        if (request.signal.aborted) return;
        cache.set(url, mesh);
      }
      if (request.signal.aborted) return;
      renderer.setMesh(mesh);
      draw();
      status.textContent = root.dataset.ready;
      root.dataset.state = 'ready';
      controls.forEach(control => { control.disabled = false; });
      creditModel(button);
    } catch {
      if (request.signal.aborted) return;
      showStill(button, root.dataset.failed);
    }
  }
  choices.forEach(button => button.addEventListener('click', () => load(button)));
  zoomControl.addEventListener('input', () => setZoom(Number(zoomControl.value)/100));
  reset.addEventListener('click', resetView);
  canvas.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') yaw -= .15;
    else if (e.key === 'ArrowRight') yaw += .15;
    else if (e.key === 'ArrowUp') pitch -= .15;
    else if (e.key === 'ArrowDown') pitch += .15;
    else if (e.key === '+' || e.key === '=') setZoom(zoom + .1);
    else if (e.key === '-') setZoom(zoom - .1);
    else return;
    e.preventDefault();
    draw();
  });
  canvas.addEventListener('pointerdown', e => {
    if (drag || e.button !== 0) return;
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    yaw = drag.yaw + (e.clientX - drag.x)*.011;
    pitch = drag.pitch + (e.clientY - drag.y)*.011;
    draw();
  });
  function endDrag(e) {
    if (drag?.id !== e.pointerId) return;
    drag = undefined;
    canvas.classList.remove('dragging');
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, endDrag);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    contextLost = true;
    pending?.abort();
    showStill(active || choices[0], root.dataset.unavailable);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try { renderer = initRenderer(canvas); contextLost = false; load(active); } catch {}
  });
  load(choices[0]);
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-anatomy-gallery]').forEach(mountGallery);
