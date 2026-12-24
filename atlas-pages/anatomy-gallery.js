/* Atlas Form: reviewed static anatomy only, isolated from user uploads and exports. */
export function parseStaticOBJ(raw) {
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
  const vertices = points.map(pt => pt.map((x, i) => (x - center[i]) / scale));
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
        mesh = parseStaticOBJ(await response.text());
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
