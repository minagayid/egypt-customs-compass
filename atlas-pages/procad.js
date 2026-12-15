'use strict';
(function () {
  var t = window.atlasI18n();
  var cv = document.getElementById('pc-canvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var W = cv.width, H = cv.height;

  /* ---- parametric crown mesh (millimetres) ---- */
  var NU = 64, NV = 22, RAD = 4.6, HEIGHT = 8.6;
  var verts = [], tris = [];
  function prof(h) { return RAD * (0.74 + 0.26 * Math.sin(Math.PI * Math.min(h * 1.02, 1))) * (1 - 0.22 * h * h * h); }
  for (var i = 0; i <= NV; i++) {
    var h = i / NV, y = h * HEIGHT;
    for (var j = 0; j < NU; j++) {
      var a = (j / NU) * Math.PI * 2;
      var m = 1 + 0.17 * Math.cos(4 * a) * h * h;
      var r = prof(h) * m;
      verts.push([r * Math.cos(a), y - HEIGHT * 0.5, r * Math.sin(a)]);
    }
  }
  var top = verts.length; verts.push([0, HEIGHT * 0.5, 0]);
  var bot = verts.length; verts.push([0, -HEIGHT * 0.5, 0]);
  for (var i2 = 0; i2 < NV; i2++) {
    for (var j2 = 0; j2 < NU; j2++) {
      var a0 = i2 * NU + j2, a1 = i2 * NU + (j2 + 1) % NU;
      var b0 = (i2 + 1) * NU + j2, b1 = (i2 + 1) * NU + (j2 + 1) % NU;
      tris.push([a0, b0, b1], [a0, b1, a1]);
    }
  }
  for (var j3 = 0; j3 < NU; j3++) {
    tris.push([top, (NV) * NU + (j3 + 1) % NU, (NV) * NU + j3]);
    tris.push([bot, j3, (j3 + 1) % NU]);
  }

  /* ---- measurements from the mesh itself ---- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  verts.forEach(function (v) {
    minX = Math.min(minX, v[0]); maxX = Math.max(maxX, v[0]);
    minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]);
    minZ = Math.min(minZ, v[2]); maxZ = Math.max(maxZ, v[2]);
  });
  var area = 0, vol = 0;
  tris.forEach(function (tr) {
    var A = verts[tr[0]], B = verts[tr[1]], C = verts[tr[2]];
    area += 0.5 * len(cross(sub(B, A), sub(C, A)));
    vol += dot(A, cross(B, C)) / 6;
  });
  vol = Math.abs(vol);
  function put(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  put('pc-w', (maxX - minX).toFixed(1));
  put('pc-h', (maxY - minY).toFixed(1));
  put('pc-d', (maxZ - minZ).toFixed(1));
  put('pc-tris', tris.length.toLocaleString('en-US'));
  put('pc-vol', Math.round(vol).toLocaleString('en-US'));
  put('pc-area', Math.round(area).toLocaleString('en-US'));

  /* ---- render ---- */
  var yaw = -0.55, pitch = 0.38, zoom = 1, spin = false, raf = null;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var scale = (Math.min(W, H) / 19) * zoom;
    var pts = verts.map(function (v) {
      var x = v[0] * cy - v[2] * sy;
      var z = v[0] * sy + v[2] * cy;
      var y = v[1] * cp - z * sp;
      var zz = v[1] * sp + z * cp;
      return [W / 2 + x * scale, H / 2 - y * scale, zz];
    });
    var light = [-0.45, 0.78, 0.44];
    var faces = tris.map(function (tr) {
      var A = verts[tr[0]], B = verts[tr[1]], C = verts[tr[2]];
      var n = cross(sub(B, A), sub(C, A)); var nl = len(n) || 1;
      n = [n[0] / nl, n[1] / nl, n[2] / nl];
      var shade = Math.max(0.12, dot(n, light) * 0.5 + 0.5);
      return { p: [pts[tr[0]], pts[tr[1]], pts[tr[2]]], z: (pts[tr[0]][2] + pts[tr[1]][2] + pts[tr[2]][2]) / 3, s: shade };
    }).sort(function (a, b) { return a.z - b.z; });
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f6b52';
    var rgb = hex(accent);
    faces.forEach(function (f) {
      var c = Math.round(38 + f.s * 165);
      ctx.beginPath();
      ctx.moveTo(f.p[0][0], f.p[0][1]); ctx.lineTo(f.p[1][0], f.p[1][1]); ctx.lineTo(f.p[2][0], f.p[2][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgb(' + Math.round(rgb[0] * (0.42 + f.s * 0.62)) + ',' + Math.round(rgb[1] * (0.42 + f.s * 0.62)) + ',' + Math.round(rgb[2] * (0.42 + f.s * 0.62)) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.045)';
      ctx.lineWidth = 0.5; ctx.stroke();
    });
  }
  function hex(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  var drag = null;
  cv.addEventListener('pointerdown', function (e) {
    drag = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch };
    if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.011;
    pitch = Math.max(-1.25, Math.min(1.25, drag.pitch + (e.clientY - drag.y) * 0.009));
    draw();
  });
  cv.addEventListener('pointerup', function () { drag = null; });
  cv.addEventListener('pointercancel', function () { drag = null; });
  cv.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft') yaw -= 0.14; else if (k === 'ArrowRight') yaw += 0.14;
    else if (k === 'ArrowUp') pitch = Math.max(-1.25, pitch - 0.1); else if (k === 'ArrowDown') pitch = Math.min(1.25, pitch + 0.1);
    else return;
    e.preventDefault(); draw();
  });
  cv.tabIndex = 0;
  var z = document.getElementById('pc-zoom');
  if (z) z.addEventListener('input', function () { zoom = Number(z.value) / 100; draw(); });
  var rs = document.getElementById('pc-reset');
  if (rs) rs.addEventListener('click', function () {
    yaw = -0.55; pitch = 0.38; zoom = 1; if (z) z.value = 100; draw();
  });
  var sp = document.getElementById('pc-spin');
  if (sp) sp.addEventListener('click', function () {
    spin = !spin; sp.setAttribute('aria-pressed', String(spin));
    if (spin) {
      var step = function () { yaw += 0.012; draw(); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    } else if (raf) { cancelAnimationFrame(raf); raf = null; }
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && sp) sp.hidden = true;
  draw();
})();
