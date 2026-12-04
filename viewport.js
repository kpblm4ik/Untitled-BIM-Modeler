// Самописная 3D-сцена на Canvas 2D: без three.js, без CDN, работает офлайн.

const $ = id => document.getElementById(id);
function showErr(m) {
  document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:120px;left:8px;right:8px;color:#bb0000;z-index:99;font:12px monospace;white-space:pre-wrap">' + m + '</pre>');
}
addEventListener('error', e => showErr(e.message));

// ---------- vec ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const rot2 = (p, c, a) => { const dx = p[0] - c[0], dz = p[1] - c[1], s = Math.sin(a), k = Math.cos(a); return [c[0] + dx * k - dz * s, c[1] + dx * s + dz * k]; };

// ---------- canvas + camera ----------
const view = $('view');
const cv = document.createElement('canvas');
cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;background:#fff';
view.appendChild(cv);
const ctx = cv.getContext('2d');
const cam = { yaw: .8, pitch: .55, dist: 14, t: [0, 0, 0] };
let W = 1, H_ = 1, dpr = 1, focal = 1, P = [0, 0, 0], R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, -1];
function resize() { dpr = devicePixelRatio || 1; W = innerWidth; H_ = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H_ * dpr); }
addEventListener('resize', resize); resize();
function setupCam() {
  const cp = Math.cos(cam.pitch);
  P = [cam.t[0] + cam.dist * cp * Math.sin(cam.yaw), cam.t[1] + cam.dist * Math.sin(cam.pitch), cam.t[2] + cam.dist * cp * Math.cos(cam.yaw)];
  F = nrm(sub(cam.t, P)); R = nrm(crs(F, [0, 1, 0])); U = crs(R, F);
  focal = (H_ / 2) / Math.tan(25 * Math.PI / 180);
}
const toView = p => { const v = sub(p, P); return [dot(v, R), dot(v, U), dot(v, F)]; };
const toScr = v => [W / 2 + v[0] / v[2] * focal, H_ / 2 - v[1] / v[2] * focal];
function line3(a, b, color, w) {
  let A = toView(a), B = toView(b); const n = .1;
  if (A[2] < n && B[2] < n) return;
  if (A[2] < n) { const t = (n - A[2]) / (B[2] - A[2]); A = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, n]; }
  else if (B[2] < n) { const t = (n - B[2]) / (A[2] - B[2]); B = [B[0] + (A[0] - B[0]) * t, B[1] + (A[1] - B[1]) * t, n]; }
  const s = toScr(A), e = toScr(B);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
}

// ---------- состояние ----------
const TY = { wall: { t: .2, h: 3 }, floor: { t: .2 }, roof: { h: 1.5 }, column: { r: .15, h: 3 } };   // параметры типа
const TYF = { wall: [['t', 'Толщина, мм'], ['h', 'Высота по умолчанию, мм']], floor: [['t', 'Толщина, мм']], roof: [['h', 'Высота конька, мм']], column: [['r', 'Радиус, мм'], ['h', 'Высота по умолчанию, мм']] };
const names = { floor: 'перекрытие', wall: 'стена', roof: 'крыша', column: 'колонна' };
const catRu = { floor: 'Перекрытия', wall: 'Стены', roof: 'Крыши', column: 'Колонны' };
const colors = { floor: 0xcccccc, wall: 0xf2f2f2, roof: 0xbb0000, column: 0xdddddd };
const MAT = { 'По умолчанию': null, 'Бетон': 0xbfbfbf, 'Кирпич': 0xb5523b, 'Дерево': 0xc89a5b, 'Стекло': 0xaad4e6, 'Металл': 0x8a9199 };
const H = d => d.h ?? TY[d.type].h;      // экземпляр ?? тип
const T = d => d.t ?? TY[d.type].t;
const els = [];
let type = null, opState = null, sketch = null, selected = null, cursorOn = false, first = null, ghost = null, ghostKey = '';
let tab = 'Архитектура', prevTab = 'Архитектура', activeName = '';
let handlesCur = [], dimsCur = [], hDrag = null, iDrag = null, dimEdit = null;
const flt = { links: false, under: false, pinned: false, face: true, drag: true };
const info = t => $('info').textContent = t;

// ---------- геометрия ----------
function box(c, u, sx, sy, sz) {
  const v = [-u[2], 0, u[0]], pts = [];
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) for (let k = -1; k <= 1; k += 2)
    pts.push(add(add(add(c, mul(u, i * sx / 2)), [0, j * sy / 2, 0]), mul(v, k * sz / 2)));
  return [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]].map(f => f.map(i => pts[i]));
}
function build(d) {
  const [x1, z1] = d.a, [x2, z2] = d.b, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const w = Math.max(Math.abs(x2 - x1), .5), dd = Math.max(Math.abs(z2 - z1), .5), h = H(d), t = T(d);
  let fs;
  if (d.type === 'wall') {
    const L0 = Math.hypot(x2 - x1, z2 - z1), L = Math.max(L0, .2), u = L0 > .2 ? [(x2 - x1) / L, 0, (z2 - z1) / L] : [1, 0, 0];
    fs = box([cx, h / 2, cz], u, L, h, t);
  } else if (d.type === 'floor') fs = box([cx, t / 2, cz], [1, 0, 0], w, t, dd);
  else if (d.type === 'roof') {
    const y = 3, a = [[cx - w / 2, y, cz - dd / 2], [cx + w / 2, y, cz - dd / 2], [cx, y + h, cz - dd / 2]];
    const b = a.map(p => [p[0], p[1], p[2] + dd]);
    fs = [a, [b[0], b[1], b[2]], [a[0], a[2], b[2], b[0]], [a[1], a[2], b[2], b[1]], [a[0], a[1], b[1], b[0]]];
  } else {
    const N = 8, r = TY.column.r, ring = y => Array.from({ length: N }, (_, i) => [x1 + r * Math.cos(i * 2 * Math.PI / N), y, z1 + r * Math.sin(i * 2 * Math.PI / N)]);
    const lo = ring(0), hi = ring(h); fs = [hi, lo];
    for (let i = 0; i < N; i++) fs.push([lo[i], lo[(i + 1) % N], hi[(i + 1) % N], hi[i]]);
  }
  const off = d.off || 0;
  return fs.map(f => f.map(p => {
    let q = p;
    if (d.rot && (d.type === 'floor' || d.type === 'roof')) { const r = rot2([p[0], p[2]], [cx, cz], d.rot); q = [r[0], p[1], r[1]]; }
    return [q[0], q[1] + off, q[2]];
  }));
}
function make(d, isGhost) {
  const faces = build(d).map(p => {
    const c = mul(p.reduce(add, [0, 0, 0]), 1 / p.length);
    return { p, c, n: nrm(crs(sub(p[1], p[0]), sub(p[2], p[0]))) };
  });
  return { d, faces, ghost: !!isGhost };
}
const refresh = o => { o.faces = make(o.d).faces; };
const add_ = d => { const o = make(d); els.push(o); return o; };
function newEl(t, a, b) { return { type: t, a, b, off: 0, rot: 0, color: colors[t], mat: null, pin: false }; }
const clearGhost = () => { ghost = null; ghostKey = ''; };
const shiftEl = (d, dx, dz) => { d.a = [d.a[0] + dx, d.a[1] + dz]; d.b = [d.b[0] + dx, d.b[1] + dz]; };
function rotateEl(d, c, ang) {
  if (d.type === 'floor' || d.type === 'roof') {
    const m = [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2], hf = [(d.b[0] - d.a[0]) / 2, (d.b[1] - d.a[1]) / 2], m2 = rot2(m, c, ang);
    d.a = [m2[0] - hf[0], m2[1] - hf[1]]; d.b = [m2[0] + hf[0], m2[1] + hf[1]]; d.rot = (d.rot || 0) + ang;
  } else { d.a = rot2(d.a, c, ang); d.b = rot2(d.b, c, ang); }
}
function corners(d) {
  const [x1, z1] = d.a, [x2, z2] = d.b, c = [(x1 + x2) / 2, (z1 + z2) / 2];
  return [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(p => d.rot ? rot2(p, c, d.rot) : p);
}
function cornerDrag(d, i, g) {
  const Q = corners(d)[(i + 2) % 4], m = [(g[0] + Q[0]) / 2, (g[1] + Q[1]) / 2];
  const v = rot2([g[0] - Q[0], g[1] - Q[1]], [0, 0], -(d.rot || 0)), hx = Math.abs(v[0]) / 2, hz = Math.abs(v[1]) / 2;
  d.a = [m[0] - hx, m[1] - hz]; d.b = [m[0] + hx, m[1] + hz];
}

// ---------- лучи ----------
const rayDir = (x, y) => nrm(add(F, add(mul(R, (x - W / 2) / focal), mul(U, -(y - H_ / 2) / focal))));
function ground(x, y, raw, yp = 0) {   // пересечение луча с горизонтальной плоскостью y = yp
  setupCam(); const d = rayDir(x, y); if (Math.abs(d[1]) < 1e-6) return null;
  const t = (yp - P[1]) / d[1]; if (!(t > 0)) return null;
  const p = add(P, mul(d, t));
  return raw ? [p[0], p[2]] : [Math.round(p[0] * 2) / 2, Math.round(p[2] * 2) / 2];
}
function vert(x, y, bx, bz) {   // высота точки на вертикали (bx,bz), ближайшей к лучу
  setupCam(); const d = rayDir(x, y), w0 = [P[0] - bx, P[1], P[2] - bz], b = d[1], den = 1 - b * b;
  if (den < 1e-6) return null; return (w0[1] - b * dot(d, w0)) / den;
}
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
  return c;
}
function edgeDist(x, y, pts) {
  let m = 1e9;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
    m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return m;
}
function hit(x, y) {
  setupCam(); const d = rayDir(x, y); let best = null, bt = 1e9;
  for (const e of els) {
    if (e.d.pin && !flt.pinned) continue;
    for (const f of e.faces) {
      const vs = f.p.map(toView); if (vs.some(v => v[2] < .1)) continue;
      const sp = vs.map(toScr);
      if (!inPoly(x, y, sp)) continue;
      if (!flt.face && edgeDist(x, y, sp) > 12) continue;
      const den = dot(d, f.n); if (Math.abs(den) < 1e-6) continue;
      const t = dot(sub(f.p[0], P), f.n) / den;
      if (t > 0 && t < bt) { bt = t; best = e; }
    }
  }
  return best;
}

// ---------- ручки (Shape Handles) ----------
function getHandles(o) {
  const d = o.d, hs = [], y0 = d.off || 0, [x1, z1] = d.a, [x2, z2] = d.b, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, h = H(d), t = T(d);
  const pt = (p, fn) => hs.push({ k: 'c', p, drag: fn });
  const ar = (p, dir, fn) => hs.push({ k: 'a', p, dir, drag: fn });
  const cornerPts = () => corners(d).forEach((c, i) => pt([c[0], y0 + (d.type === 'roof' ? 3 : t), c[1]], (x, y) => { const g = ground(x, y); if (g) cornerDrag(d, i, g); }));
  if (sketch) { cornerPts(); return hs; }
  if (d.pin) return hs;
  // зелёная ручка: перенос по Y (смещение от уровня)
  const hy = { k: 'y', p: [cx, y0 - .4, cz], cx, cz, drag: (x, y) => { const s = vert(x, y, cx, cz); if (s != null && hy.s0 != null) { d.off = Math.round((hy.off0 + s - hy.s0) * 20) / 20; info('Смещение по Y: ' + Math.round(d.off * 1000) + ' мм'); } } };
  hs.push(hy);
  if (d.type === 'wall') {
    const L0 = Math.hypot(x2 - x1, z2 - z1), u = L0 ? [(x2 - x1) / L0, 0, (z2 - z1) / L0] : [1, 0, 0], n = [-u[2], 0, u[0]];
    pt([x1, y0 + h / 2, z1], (x, y) => { const g = ground(x, y, 0, y0 + h / 2); if (g) d.a = g; });
    pt([x2, y0 + h / 2, z2], (x, y) => { const g = ground(x, y, 0, y0 + h / 2); if (g) d.b = g; });
    ar([cx, y0 + h, cz], [0, 1, 0], (x, y) => { const s = vert(x, y, cx, cz); if (s != null) d.h = Math.max(Math.round((s - y0) * 10) / 10, .1); });
    ar([cx + n[0] * t / 2, y0 + h / 2, cz + n[2] * t / 2], n, (x, y) => { const g = ground(x, y, 1, y0 + h / 2); if (g) d.t = Math.max(Math.round(2 * ((g[0] - cx) * n[0] + (g[1] - cz) * n[2]) * 20) / 20, .1); });
  } else if (d.type === 'floor') {
    cornerPts();
    ar([cx, y0 + t, cz], [0, 1, 0], (x, y) => { const s = vert(x, y, cx, cz); if (s != null) d.t = Math.max(Math.round((s - y0) * 20) / 20, .05); });
  } else if (d.type === 'roof') {
    cornerPts();
    ar([cx, y0 + 3 + h, cz], [0, 1, 0], (x, y) => { const s = vert(x, y, cx, cz); if (s != null) d.h = Math.max(Math.round((s - y0 - 3) * 10) / 10, .1); });
  } else {
    pt([x1, y0, z1], (x, y) => { const g = ground(x, y, 0, y0); if (g) { d.a = g; d.b = g; } });
    ar([x1, y0 + h, z1], [0, 1, 0], (x, y) => { const s = vert(x, y, x1, z1); if (s != null) d.h = Math.max(Math.round((s - y0) * 10) / 10, .1); });
  }
  return hs;
}
function drawHandles(hs) {
  handlesCur = [];
  for (const h of hs) {
    const v = toView(h.p); if (v[2] < .1) continue;
    h.s = toScr(v);
    ctx.fillStyle = sketch ? '#ff4fa0' : '#2f7bff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    if (h.k === 'c') { ctx.beginPath(); ctx.arc(h.s[0], h.s[1], 7, 0, 7); ctx.fill(); ctx.stroke(); }
    else if (h.k === 'y') {
      ctx.fillStyle = '#1fa84f'; const [sx, sy] = h.s;
      ctx.beginPath(); ctx.moveTo(sx, sy - 13); ctx.lineTo(sx - 8, sy - 2); ctx.lineTo(sx + 8, sy - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy + 13); ctx.lineTo(sx - 8, sy + 2); ctx.lineTo(sx + 8, sy + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      const q = toScr(toView(add(h.p, mul(h.dir, .5)))), a = Math.atan2(q[1] - h.s[1], q[0] - h.s[0]);
      ctx.save(); ctx.translate(h.s[0], h.s[1]); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    handlesCur.push(h);
  }
}

// ---------- временные размеры ----------
function dimsFor(o) {
  const d = o.d, out = [], y = (d.off || 0) + .05, [x1, z1] = d.a, [x2, z2] = d.b, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, mm = v => Math.round(v * 1000);
  if (d.type === 'wall') {
    const L0 = Math.hypot(x2 - x1, z2 - z1), L = L0 || .2, u = L0 ? [(x2 - x1) / L0, 0, (z2 - z1) / L0] : [1, 0, 0], n = [-u[2], 0, u[0]], t = T(d);
    out.push({ a: [x1, y, z1], b: [x2, y, z2], o: mul(n, .8), mm: mm(L), apply: v => { d.b = [x1 + u[0] * v, z1 + u[2] * v]; } });
    let best = null;
    for (const q of els) {
      if (q === o || q.d.type !== 'wall') continue;
      const e = q.d, L2 = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); if (!L2) continue;
      const u2 = [(e.b[0] - e.a[0]) / L2, 0, (e.b[1] - e.a[1]) / L2];
      if (Math.abs(u[0] * u2[2] - u[2] * u2[0]) > .02) continue;
      const dl = ((e.a[0] + e.b[0]) / 2 - cx) * n[0] + ((e.a[1] + e.b[1]) / 2 - cz) * n[2]; if (Math.abs(dl) < .05) continue;
      const s1 = (e.a[0] - cx) * u[0] + (e.a[1] - cz) * u[2], s2 = (e.b[0] - cx) * u[0] + (e.b[1] - cz) * u[2];
      if (Math.max(s1, s2) < -L / 2 || Math.min(s1, s2) > L / 2) continue;
      if (!best || Math.abs(dl) < Math.abs(best.dl)) best = { dl, t: T(e) };
    }
    if (best) {
      const sg = Math.sign(best.dl), far = Math.abs(best.dl) - best.t / 2, clear = far - t / 2;
      out.push({ a: [cx + n[0] * sg * t / 2, y, cz + n[2] * sg * t / 2], b: [cx + n[0] * sg * far, y, cz + n[2] * sg * far], o: mul(u, L / 2 + .5), mm: mm(clear),
        apply: v => { const k = clear - v; shiftEl(d, n[0] * sg * k, n[2] * sg * k); } });
    }
  } else if (d.type === 'floor' || d.type === 'roof') {
    const c = corners(d), mid = [cx, cz];
    const side = (p, q, fn) => {
      const ex = q[0] - p[0], ez = q[1] - p[1], l = Math.hypot(ex, ez) || 1;
      let n = [-ez / l, 0, ex / l]; if (n[0] * ((p[0] + q[0]) / 2 - mid[0]) + n[2] * ((p[1] + q[1]) / 2 - mid[1]) < 0) n = mul(n, -1);
      out.push({ a: [p[0], y, p[1]], b: [q[0], y, q[1]], o: mul(n, .6), mm: mm(l), apply: fn });
    };
    side(c[0], c[1], v => { d.b = [x1 + (Math.sign(x2 - x1) || 1) * v, z2]; });
    side(c[1], c[2], v => { d.b = [x2, z1 + (Math.sign(z2 - z1) || 1) * v]; });
  }
  out.push({ a: [0, y, cz], b: [cx, y, cz], o: [0, 0, .6], mm: mm(Math.abs(cx)), apply: v => shiftEl(d, (cx < 0 ? -1 : 1) * v - cx, 0) });
  out.push({ a: [cx, y, 0], b: [cx, y, cz], o: [.6, 0, 0], mm: mm(Math.abs(cz)), apply: v => shiftEl(d, 0, (cz < 0 ? -1 : 1) * v - cz) });
  return out;
}
function drawDims(o) {
  dimsCur = []; ctx.font = '11px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  for (const dm of dimsFor(o)) {
    const A = dm.a, B = dm.b, A2 = add(A, dm.o), B2 = add(B, dm.o);
    line3(A, A2, '#8fd0ff', 1); line3(B, B2, '#8fd0ff', 1); line3(A2, B2, '#2aa5ff', 1.5);
    const v = toView(mul(add(A2, B2), .5)); if (v[2] < .1) continue;
    const s = toScr(v), txt = String(dm.mm), w = ctx.measureText(txt).width + 10, r = { x: s[0] - w / 2, y: s[1] - 9, w, h: 18, dm };
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2aa5ff'; ctx.lineWidth = 1; ctx.fillRect(r.x, r.y, r.w, r.h); ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#0a5fa8'; ctx.fillText(txt, s[0], s[1] + 1); dimsCur.push(r);
  }
}
function tapDim(x, y) {
  const r = dimsCur.find(r => x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6); if (!r) return false;
  dimEdit = r.dm; const i = $('dimin'); i.value = r.dm.mm; i.style.left = Math.max(4, r.x - 10) + 'px'; i.style.top = (r.y - 4) + 'px'; i.hidden = false; i.focus(); i.select(); return true;
}

// ---------- выбор / операции ----------
function selectEl(o) {
  if (tab !== 'Изменить') prevTab = tab;
  selected = o; tab = 'Изменить'; renderAll(); info('Выбрано: ' + names[o.d.type]);
}
function deselect() {
  selected = null; sketch = null; opState = null; dimEdit = null; $('dimin').hidden = true;
  if (tab === 'Изменить') tab = prevTab; renderAll();
}
function esc() {
  if (!$('dimin').hidden) { $('dimin').hidden = true; dimEdit = null; return; }
  if (sketch) sketch = null; else if (opState || type) { opState = null; type = null; clearGhost(); first = null; } else if (selected) { deselect(); }
  activeName = ''; info('Выбор'); renderAll();
}
function startOp(op) {
  if (!selected) { info('Сначала выберите элемент'); return; }
  const d = selected.d;
  if (op === 'delete') { els.splice(els.indexOf(selected), 1); deselect(); info('Удалено'); return; }
  if (op === 'pin') { d.pin = !d.pin; info(d.pin ? 'Закреплено' : 'Откреплено'); renderAll(); return; }
  if (d.pin && op !== 'done') { info('Элемент закреплён — сначала открепите'); return; }
  if (op === 'boundary') { sketch = { o: selected }; opState = null; info('Эскиз границы: тяните розовые кружки, затем «Готово»'); renderAll(); return; }
  if (op === 'done' || op === 'cancel') { sketch = null; info('Эскиз завершён'); renderAll(); return; }
  if (op === 'trim') { if (d.type !== 'wall') { info('Только для стен'); return; } opState = { op, step: 1, first: selected }; info('Выберите вторую стену'); }
  else if (op === 'split') { if (d.type !== 'wall') { info('Только для стен'); return; } opState = { op, step: 0 }; info('Укажите точку разделения на стене'); }
  else { opState = { op, step: 0 }; info(op === 'rotate' ? 'Укажите центр поворота' : 'Укажите базовую точку'); }
  type = null; renderAll();
}
function opTap(x, y) {
  const s = opState, d = selected && selected.d, g = ground(x, y);
  if (s.op === 'trim') {
    const o = hit(x, y); if (!o || o.d.type !== 'wall' || o === s.first) { info('Нужна другая стена'); return; }
    const a = s.first.d, b = o.d, r = [a.b[0] - a.a[0], a.b[1] - a.a[1]], q = [b.b[0] - b.a[0], b.b[1] - b.a[1]], den = r[0] * q[1] - r[1] * q[0];
    if (Math.abs(den) < 1e-9) { info('Стены параллельны'); return; }
    const t = ((b.a[0] - a.a[0]) * q[1] - (b.a[1] - a.a[1]) * q[0]) / den, I = [Math.round((a.a[0] + t * r[0]) * 100) / 100, Math.round((a.a[1] + t * r[1]) * 100) / 100];
    for (const w of [a, b]) { if (Math.hypot(w.a[0] - I[0], w.a[1] - I[1]) < Math.hypot(w.b[0] - I[0], w.b[1] - I[1])) w.a = I; else w.b = I; }
    refresh(s.first); refresh(o); opState = null; info('Обрезано до угла'); renderAll(); return;
  }
  if (s.op === 'split') {
    const gr = ground(x, y, 1); if (!gr) return;
    const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || 1, u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], t = (gr[0] - d.a[0]) * u[0] + (gr[1] - d.a[1]) * u[1];
    if (t < .1 || t > L - .1) { info('Точка слишком близко к концу'); return; }
    const p = [Math.round((d.a[0] + u[0] * t) * 100) / 100, Math.round((d.a[1] + u[1] * t) * 100) / 100], nd = structuredClone(d);
    nd.a = p; d.b = p; refresh(selected); add_(nd); opState = null; info('Стена разделена'); renderAll(); return;
  }
  if (!g) return;
  if (s.op === 'move' || s.op === 'copy') {
    if (s.step === 0) { s.p0 = g; s.step = 1; info(s.op === 'move' ? 'Укажите точку назначения' : 'Укажите точки копий (Esc — конец)'); return; }
    const dx = g[0] - s.p0[0], dz = g[1] - s.p0[1];
    if (s.op === 'move') { shiftEl(d, dx, dz); refresh(selected); opState = null; info('Перенесено'); renderAll(); }
    else { const nd = structuredClone(d); shiftEl(nd, dx, dz); add_(nd); info('Скопировано'); }
    return;
  }
  if (s.op === 'rotate') {
    if (s.step === 0) { s.c = g; s.step = 1; info('Укажите начальное направление'); }
    else if (s.step === 1) { s.a0 = Math.atan2(g[1] - s.c[1], g[0] - s.c[0]); s.step = 2; info('Укажите конечное направление'); }
    else { rotateEl(d, s.c, Math.atan2(g[1] - s.c[1], g[0] - s.c[0]) - s.a0); refresh(selected); opState = null; info('Повёрнуто'); renderAll(); }
  }
}
function act(x, y) {
  if (type) {
    const s = ground(x, y); if (!s) return;
    if (type === 'column') { add_(newEl('column', s, s)); return; }
    if (!first) { first = s; info(names[type] + ': укажите вторую точку'); }
    else if (s[0] !== first[0] || s[1] !== first[1]) { add_(newEl(type, first, s)); first = null; clearGhost(); info(names[type] + ' создан(а)'); }
    return;
  }
  if (sketch) return;
  if (tapDim(x, y)) return;
  if (opState) { opTap(x, y); return; }
  const o = hit(x, y);
  if (o) selectEl(o); else if (selected) { deselect(); info('Ничего не выбрано'); }
}

// ---------- камера и жесты ----------
const ptrs = new Map(); let down = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  down = ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  if (ptrs.size !== 1 || type) return;
  // 1) ручки выбранного элемента
  let best = null, bd = 24;
  for (const h of handlesCur) { const dd = Math.hypot(h.s[0] - e.clientX, h.s[1] - e.clientY); if (dd < bd) { bd = dd; best = h; } }
  if (best && selected) {
    hDrag = best;
    if (best.k === 'y') { best.s0 = vert(e.clientX, e.clientY, best.cx, best.cz); best.off0 = selected.d.off || 0; }
    down = null; return;
  }
  // 2) зажать деталь и тянуть по X/Z
  if (flt.drag && !opState && !sketch && !cursorOn) {
    const o = hit(e.clientX, e.clientY);
    if (o) {
      if (o !== selected) selectEl(o);
      const d = o.d;
      if (d.pin) info('Элемент закреплён');
      else { const p0 = ground(e.clientX, e.clientY, 1, d.off || 0); if (p0) iDrag = { p0, a: [...d.a], b: [...d.b] }; }
      down = null;
    }
  }
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const nx = e.clientX, ny = e.clientY;
  if (hDrag && selected) { hDrag.drag(nx, ny); refresh(selected); p.x = nx; p.y = ny; return; }
  if (iDrag && selected) {
    const d = selected.d, g = ground(nx, ny, 1, d.off || 0);
    if (g) {
      const dx = Math.round((g[0] - iDrag.p0[0]) * 20) / 20, dz = Math.round((g[1] - iDrag.p0[1]) * 20) / 20;
      d.a = [iDrag.a[0] + dx, iDrag.a[1] + dz]; d.b = [iDrag.b[0] + dx, iDrag.b[1] + dz]; refresh(selected);
      info('Перенос: X ' + Math.round(dx * 1000) + ' мм, Z ' + Math.round(dz * 1000) + ' мм');
    }
    p.x = nx; p.y = ny; return;
  }
  if (ptrs.size === 1) {
    cam.yaw -= (nx - p.x) * .008; cam.pitch = clamp(cam.pitch + (ny - p.y) * .008, .05, 1.5);
  } else if (ptrs.size === 2) {
    const o = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
    const d0 = Math.hypot(p.x - o.x, p.y - o.y) || 1, d1 = Math.hypot(nx - o.x, ny - o.y) || 1;
    cam.dist = clamp(cam.dist * d0 / d1, 3, 200);
    const dmx = (nx - p.x) / 2, dmy = (ny - p.y) / 2, s = cam.dist / focal;
    const Rf = nrm([R[0], 0, R[2]]), Ff = nrm([F[0], 0, F[2]]);
    cam.t = add(sub(cam.t, mul(Rf, dmx * s)), mul(Ff, dmy * s));
  }
  p.x = nx; p.y = ny;
});
const up = e => {
  if (hDrag || iDrag) { hDrag = null; iDrag = null; renderProps(); }
  else if (down && ptrs.size === 1 && !cursorOn && e.type === 'pointerup' &&
    Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400) act(e.clientX, e.clientY);
  ptrs.delete(e.pointerId); down = null;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { cam.dist = clamp(cam.dist * (1 + e.deltaY * .001), 3, 200); }, { passive: true });

// ---------- лента (как в Revit) ----------
// [рус, англ, хоткей, действие]: 'tool:..' — создание, 'op:..' — операция над выбранным, '' — пока нет
const RIBBON = {
  'Архитектура': [
    ['Стена', 'Wall', 'WA', 'tool:wall'], ['Дверь', 'Door', 'DR', ''], ['Окно', 'Window', 'WN', ''], ['Компонент', 'Component', 'CM', ''],
    ['Колонна', 'Column', 'CL', 'tool:column'], ['Крыша', 'Roof', '—', 'tool:roof'], ['Потолок', 'Ceiling', '—', ''], ['Перекрытие', 'Floor', '—', 'tool:floor'],
    ['Стеновая панель', 'Curtain System', '—', ''], ['Схема разрезки', 'Curtain Grid', '—', ''], ['Импост', 'Mullion', '—', ''], ['Ограждение', 'Railing', '—', ''],
    ['Пандус', 'Ramp', '—', ''], ['Лестница', 'Stair', '—', ''], ['Линия модели', 'Model Line', 'LI', ''], ['Текст модели', 'Model Text', '—', ''],
    ['Группа моделей', 'Model Group', 'GP', ''], ['Помещение', 'Room', 'RM', ''], ['Разделитель помещений', 'Room Separator', '—', ''], ['Марка помещения', 'Tag Room', 'RT', ''],
    ['Проем', 'Opening', '—', ''], ['Уровень', 'Level', 'LL', ''], ['Ось', 'Grid', 'GR', '']
  ],
  'Конструкция': [], 'Системы': [], 'Вставка': [], 'Аннотации': [], 'Анализ': [],
  'Формы и генплан': [], 'Совместная работа': [], 'Вид': [], 'Управление': [], 'Надстройки': [], 'Изменить': []
};
const HK = { MV: ['Перенести', 'Move', 'MV', 'op:move'], CO: ['Копировать', 'Copy', 'CO', 'op:copy'], RO: ['Повернуть', 'Rotate', 'RO', 'op:rotate'],
  TR: ['Обрезать до угла', 'Trim/Extend to Corner', 'TR', 'op:trim'], SL: ['Разделить', 'Split Element', 'SL', 'op:split'],
  PN: ['Закрепить', 'Pin', 'PN', 'op:pin'], DE: ['Удалить', 'Delete', 'DE', 'op:delete'] };
for (const it of Object.values(RIBBON).flat()) if (it[2] !== '—') HK[it[2]] = it;
function ctxItems() {
  if (sketch) return [['Готово', 'Finish Edit Mode', '—', 'op:done'], ['Отмена', 'Cancel', '—', 'op:cancel']];
  if (!selected) return [];
  const t = selected.d.type, a = [HK.MV, HK.CO, HK.RO];
  if (t === 'wall') a.push(HK.TR, HK.SL);
  if (t === 'floor' || t === 'roof') a.push(['Редактировать границу', 'Edit Boundary', '—', 'op:boundary']);
  a.push([selected.d.pin ? 'Открепить' : 'Закрепить', 'Pin', 'PN', 'op:pin'], HK.DE);
  return a;
}
document.head.insertAdjacentHTML('beforeend', `<style>
#view{background:#fff}
#bar{position:fixed;top:0;left:0;right:0;padding-top:env(safe-area-inset-top,0px);background:#fff;border-bottom:2px solid #bb0000;z-index:5;font-family:sans-serif}
#tabs,#tools{display:flex;gap:3px;padding:3px 4px;overflow-x:auto;scrollbar-width:none}
#tabs::-webkit-scrollbar,#tools::-webkit-scrollbar{display:none}
#bar button{flex:none;background:#fff;color:#bb0000;border:1px solid #bb0000;border-radius:0;padding:2px 6px;font-size:11px;line-height:1.25;white-space:nowrap}
#tabs button.on{background:#bb0000;color:#fff}
#tools{border-top:1px solid #eee;min-height:46px;align-items:stretch}
#tools>button{min-width:52px;display:flex;flex-direction:column;align-items:center;justify-content:center}
#tools button small{font-size:8px;color:#999}
#tools button.on{background:#fde8e8;box-shadow:inset 0 0 0 1px #bb0000}
#tools button.ok{background:#1a9e3a;color:#fff;border-color:#1a9e3a}#tools button.ok small{color:#dfd}
#tools .soon{align-self:center;font-size:11px;color:#999;padding:0 6px}
#mod{flex:none;display:flex;flex-direction:column;width:58px;border:1px solid #bb0000}
#mod button{border:0!important;padding:1px 2px!important;width:100%}
#modArrow{flex:1;font-size:16px!important}
#modMenu{font-size:9px!important;border-top:1px solid #bb0000!important}
#bCur.on{background:#bb0000;color:#fff}
#flt{position:fixed;background:#fff;border:1px solid #bb0000;padding:6px;z-index:8;font:12px sans-serif;color:#bb0000;box-shadow:0 4px 16px rgba(0,0,0,.3)}
#flt label{display:flex;gap:6px;align-items:center;padding:3px 2px;white-space:nowrap}
#flt[hidden],#props[hidden],#dimin[hidden],#tyd[hidden],#sb[hidden],#cross[hidden],#stick[hidden],#go[hidden]{display:none}
#props{position:fixed;left:6px;top:calc(env(safe-area-inset-top,0px) + 96px);width:176px;background:#fff;border:1px solid #bb0000;padding:6px;z-index:4;font:11px sans-serif;color:#bb0000;display:flex;flex-direction:column;gap:4px;max-height:50vh;overflow:auto}
#props label,#tyd label{display:flex;flex-direction:column;gap:1px}
#props input,#props select,#tyd input{font-size:12px;width:100%;box-sizing:border-box;border:1px solid #bb0000;border-radius:0}
#props button,#tyd button{background:#fff;color:#bb0000;border:1px solid #bb0000;border-radius:0;padding:3px 6px;font-size:11px}
#tyd{position:fixed;left:50%;top:30%;transform:translateX(-50%);background:#fff;border:2px solid #bb0000;padding:10px;z-index:9;font:12px sans-serif;color:#bb0000;display:flex;flex-direction:column;gap:6px;width:220px;box-shadow:0 8px 30px rgba(0,0,0,.4)}
#sb{position:fixed;right:6px;top:calc(env(safe-area-inset-top,0px) + 96px);width:150px;background:#fff;border:1px solid #1a9e3a;padding:6px;z-index:4;font:11px sans-serif;color:#0d6b27;display:flex;flex-direction:column;gap:3px}
#sb input{font-size:12px;width:100%;box-sizing:border-box;border:1px solid #1a9e3a;border-radius:0}
#dimin{position:fixed;z-index:9;width:64px;font-size:13px;border:2px solid #2aa5ff;border-radius:0;padding:1px 3px;text-align:center}
#info{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);text-align:center;color:#bb0000;font:11px sans-serif;pointer-events:none;z-index:4;text-shadow:0 0 3px #fff,0 0 3px #fff}
#cross{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:4}
#cross::before,#cross::after{content:'';position:absolute;background:#bb0000;box-shadow:0 0 0 1px #fff}
#cross::before{left:16px;top:0;width:2px;height:34px}#cross::after{top:16px;left:0;height:2px;width:34px}
#cross i{position:absolute;inset:9px;border:2px solid #bb0000;border-radius:50%;box-shadow:0 0 0 1px #fff}
#stick{position:fixed;left:24px;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);width:90px;height:90px;border-radius:50%;background:rgba(187,0,0,.12);border:2px solid #bb0000;touch-action:none;z-index:5}
#knob{position:absolute;left:27px;top:27px;width:36px;height:36px;border-radius:50%;background:#bb0000;border:2px solid #fff}
#go{position:fixed;right:24px;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);width:63px;height:63px;padding:0;font-size:27px;z-index:5;background:#bb0000;color:#fff;border:0;border-radius:999px;box-shadow:0 0 0 3px #fff}
</style>`);
document.body.insertAdjacentHTML('beforeend', `
<div id="bar"><div id="tabs"></div><div id="tools"></div></div>
<div id="flt" hidden></div>
<div id="props" hidden></div>
<div id="tyd" hidden></div>
<div id="sb" hidden><b>Участок</b><label>Отступ от забора, м<input id="sbv" type="number" step="0.5" min="0" value="3"></label><span id="sbi"></span></div>
<input id="dimin" type="number" inputmode="numeric" hidden>
<div id="info"></div>
<div id="cross" hidden><i></i></div>
<div id="stick" hidden><div id="knob"></div></div>
<button id="go" hidden>✓</button>`);

function renderTabs() {
  $('tabs').innerHTML = Object.keys(RIBBON).map(k => `<button data-v="${k}" class="${k === tab ? 'on' : ''}">${k === 'Изменить' && selected ? 'Изменить | ' + catRu[selected.d.type] : k}</button>`).join('') +
    `<button id="bCur" class="${cursorOn ? 'on' : ''}">Курсор</button>`;
}
function renderTools() {
  const items = tab === 'Изменить' ? ctxItems() : RIBBON[tab];
  const big = `<div id="mod"><button id="modArrow" title="Изменить (Esc)">➤</button><button id="modMenu">Изменить ▾</button></div>`;
  const cls = it => it[3] === 'op:done' ? 'ok' : (type && it[3] === 'tool:' + type) || (opState && it[3] === 'op:' + opState.op) ? 'on' : '';
  $('tools').innerHTML = big + (items.length
    ? items.map((it, i) => `<button data-i="${i}" title="${it[1]}${it[2] !== '—' ? ' (' + it[2] + ')' : ''}" class="${cls(it)}">${it[0]}<small>${it[2]}</small></button>`).join('')
    : `<span class="soon">${tab === 'Изменить' ? 'Выберите элемент' : 'Скоро'}</span>`);
}
function renderProps() {
  const p = $('props'); if (!selected) { p.hidden = true; return; }
  const d = selected.d, ty = d.type; p.hidden = false;
  const hk = ty === 'floor' ? 't' : 'h', hl = ty === 'floor' ? 'Толщина' : ty === 'roof' ? 'Высота конька' : 'Высота', val = hk === 't' ? T(d) : H(d);
  let ang = '';
  if (ty === 'wall') ang = Math.round(Math.atan2(d.b[1] - d.a[1], d.b[0] - d.a[0]) * 1800 / Math.PI) / 10;
  else if (ty !== 'column') ang = Math.round((d.rot || 0) * 1800 / Math.PI) / 10;
  p.innerHTML = `<b>Свойства — ${names[ty]}</b>
<label>${hl}, мм<input data-k="${hk}" type="number" value="${Math.round(val * 1000)}"></label>
<label>Смещение от уровня, мм<input data-k="off" type="number" value="${Math.round((d.off || 0) * 1000)}"></label>
${ang !== '' ? `<label>Угол поворота, °<input data-k="ang" type="number" value="${ang}"></label>` : ''}
<label>Материал<select data-k="mat">${Object.keys(MAT).map(k => `<option${k === (d.mat || 'По умолчанию') ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
<button id="eType">Изменить тип</button>`;
}
function renderAll() { renderTabs(); renderTools(); renderProps(); }

$('props').onchange = e => {
  const k = e.target.dataset.k; if (!k || !selected) return;
  const d = selected.d, v = e.target.value;
  if (k === 'mat') { d.mat = v === 'По умолчанию' ? null : v; d.color = MAT[v] ?? colors[d.type]; }
  else {
    const n = parseFloat(v); if (!isFinite(n)) return;
    if (k === 'off') d.off = n / 1000;
    else if (k === 'ang') {
      if (d.type === 'wall') { const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) || .2, a = n * Math.PI / 180; d.b = [d.a[0] + L * Math.cos(a), d.a[1] + L * Math.sin(a)]; }
      else d.rot = n * Math.PI / 180;
    } else d[k] = Math.max(n / 1000, .05);
  }
  refresh(selected); renderProps();
};
$('props').onclick = e => {
  if (e.target.id !== 'eType' || !selected) return;
  const ty = selected.d.type, d = $('tyd');
  d.innerHTML = `<b>Свойства типа — ${names[ty]}</b>` + TYF[ty].map(([k, l]) => `<label>${l}<input data-k="${k}" type="number" value="${Math.round(TY[ty][k] * 1000)}"></label>`).join('') +
    `<div style="display:flex;gap:6px"><button id="tOk">ОК</button><button id="tNo">Отмена</button></div><small>Меняется у всех элементов этого типа, у которых параметр не задан вручную.</small>`;
  d.dataset.ty = ty; d.hidden = false;
};
$('tyd').onclick = e => {
  const d = $('tyd');
  if (e.target.id === 'tOk') {
    const ty = d.dataset.ty;
    d.querySelectorAll('input').forEach(i => { const n = parseFloat(i.value); if (isFinite(n) && n > 0) TY[ty][i.dataset.k] = Math.max(n / 1000, .05); });
    els.forEach(o => { if (o.d.type === ty) refresh(o); }); renderProps(); d.hidden = true;
  } else if (e.target.id === 'tNo') d.hidden = true;
};
$('dimin').onkeydown = e => {
  if (e.key === 'Escape') { $('dimin').hidden = true; dimEdit = null; }
  else if (e.key === 'Enter' && dimEdit && selected) {
    const v = parseFloat($('dimin').value);
    if (isFinite(v) && v > 0 && !selected.d.pin) { dimEdit.apply(v / 1000); refresh(selected); renderProps(); info('Размер изменён'); }
    else if (selected.d.pin) info('Элемент закреплён');
    $('dimin').hidden = true; dimEdit = null;
  }
  e.stopPropagation();
};

function setTool(it) {
  const [ru, en, , a] = it;
  if (a.startsWith('tool:')) { if (selected) deselect(); opState = null; sketch = null; type = a.slice(5); activeName = ru; first = null; clearGhost(); info(names[type] + ': укажите ' + (type === 'column' ? 'точку' : 'первую точку')); renderAll(); }
  else if (a.startsWith('op:')) startOp(a.slice(3));
  else info('«' + ru + '» (' + en + ') — пока не реализовано');
}
$('tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'bCur') {
    cursorOn = !cursorOn; b.classList.toggle('on', cursorOn);
    for (const id of ['cross', 'stick', 'go']) $(id).hidden = !cursorOn;
    if (!cursorOn) clearGhost(); return;
  }
  if (!b.dataset.v) return;
  tab = b.dataset.v; if (tab !== 'Изменить') prevTab = tab; renderTabs(); renderTools();
};
// выпадающее меню фильтров выбора
const FLT = [['links', 'Выбрать связи'], ['under', 'Выбрать элементы подложки'], ['pinned', 'Выбрать прикреплённые элементы'], ['face', 'Выбрать элементы по граням'], ['drag', 'Перетаскивать элементы при выборе']];
$('tools').onclick = e => {
  if (e.target.closest('#modArrow')) { $('flt').hidden = true; esc(); return; }
  if (e.target.closest('#modMenu')) {
    const f = $('flt'); if (!f.hidden) { f.hidden = true; return; }
    const r = $('mod').getBoundingClientRect();
    f.innerHTML = FLT.map(([k, l]) => `<label><input type="checkbox" data-k="${k}"${flt[k] ? ' checked' : ''}>${l}</label>`).join('');
    f.style.left = Math.max(4, r.left) + 'px'; f.style.top = r.bottom + 2 + 'px'; f.hidden = false; return;
  }
  const b = e.target.closest('button[data-i]'); if (!b) return;
  setTool((tab === 'Изменить' ? ctxItems() : RIBBON[tab])[+b.dataset.i]);
};
$('flt').onchange = e => { flt[e.target.dataset.k] = e.target.checked; };
addEventListener('pointerdown', e => { if (!$('flt').hidden && !e.target.closest('#flt,#modMenu')) $('flt').hidden = true; }, true);

let keyBuf = '';
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape') { esc(); return; }
  if (e.key === 'Delete' && selected) { startOp('delete'); return; }
  if (e.ctrlKey || e.metaKey || e.key.length !== 1) return;
  keyBuf = (keyBuf + e.key.toUpperCase()).slice(-2);
  const it = HK[keyBuf]; if (it) { keyBuf = ''; setTool(it); }
});
renderAll(); info('Выбор: тапните по элементу, зажмите и тяните — перенос');

// ---------- импорт: граница участка и зона застройки ----------
// Приходит событие ubm:import из import-ui.js. Координаты геодезические: X — север, Y — восток.
// В сцене: x = Y − Y0 (восток), z = −(X − X0) (север «вверх»); начало — центр первого загруженного контура.
const IMP = { o: null, parcel: null, names: [], old: [], zone: [], zoneArea: 0 };
let setback = 3;   // отступ от границы (забора), м; обычно 3 м — по правилам землепользования и застройки / СП 42.13330
const toLoc = (n, e) => [e - IMP.o[1], -(n - IMP.o[0])];
function calcZone() {
  IMP.zone = []; IMP.zoneArea = 0; const pl = IMP.parcel; if (!pl || pl.length < 3) return;
  const c = .25, xs = pl.map(p => p[0]), zs = pl.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), nx = Math.ceil((Math.max(...xs) - x0) / c), nz = Math.ceil((Math.max(...zs) - z0) / c);
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * c; let run = -1;
    for (let i = 0; i <= nx; i++) {
      const cx = x0 + i * c + c / 2, cz = z + c / 2, ok = i < nx && inPoly(cx, cz, pl) && edgeDist(cx, cz, pl) >= setback;
      if (ok) { if (run < 0) run = i; }
      else if (run >= 0) { IMP.zone.push([x0 + run * c, z, x0 + i * c, z + c]); IMP.zoneArea += (i - run) * c * c; run = -1; }
    }
  }
}
function updSb() { $('sbi').textContent = 'Зона застройки: ' + IMP.zoneArea.toFixed(1) + ' м²'; }
$('sbv').oninput = () => { const v = parseFloat($('sbv').value); if (isFinite(v) && v >= 0) { setback = v; calcZone(); updSb(); } };
addEventListener('ubm:import', e => {
  const { kind, data } = e.detail || {};
  if (kind !== 'cad') { info('Загружено (' + kind + '): отрисовка этого типа пока не добавлена'); return; }
  const r = data.rings.find(x => !x.old) || data.rings[0];
  if (!r || r.length < 3) { info('В контуре меньше 3 точек'); return; }
  if (!IMP.o) { const ns = r.map(p => p.n), es = r.map(p => p.e); IMP.o = [(Math.min(...ns) + Math.max(...ns)) / 2, (Math.min(...es) + Math.max(...es)) / 2]; }
  IMP.parcel = r.map(p => toLoc(p.n, p.e)); IMP.names = r.map((p, i) => p.name || String(i + 1));
  IMP.old = data.rings.filter(x => x.old).map(x => x.map(p => toLoc(p.n, p.e)));
  calcZone(); $('sb').hidden = false; updSb();
  const xs = IMP.parcel.map(p => p[0]), zs = IMP.parcel.map(p => p[1]);
  cam.t = [(Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2];
  cam.dist = clamp(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1.6, 10, 200); cam.pitch = 1.1;
  info('Участок ' + (data.cad || '') + ': ' + r.length + ' точек, зона застройки (отступ ' + setback + ' м) ' + IMP.zoneArea.toFixed(1) + ' м²');
});
function drawImported() {
  const pl = IMP.parcel; if (!pl) return;
  // зелёная зона: один общий путь, чтобы между ячейками не было швов
  ctx.beginPath();
  for (const [xa, za, xb, zb] of IMP.zone) {
    const q = [[xa, za], [xb, za], [xb, zb], [xa, zb]].map(p => toView([p[0], .01, p[1]]));
    if (q.some(v => v[2] < .1)) continue;
    const s = q.map(toScr); ctx.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(s[i][0], s[i][1]); ctx.closePath();
  }
  ctx.globalAlpha = .5; ctx.fillStyle = '#1fa84f'; ctx.fill(); ctx.globalAlpha = 1;
  // прежние границы — тонкая серая линия
  for (const o of IMP.old) for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; line3([a[0], .02, a[1]], [b[0], .02, b[1]], '#999', 1.5); }
  // граница участка — жирные красные линии
  for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; line3([a[0], .03, a[1]], [b[0], .03, b[1]], '#d40000', 5); }
  ctx.font = '10px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  pl.forEach((p, i) => {
    const v = toView([p[0], .03, p[1]]); if (v[2] < .1) return; const s = toScr(v);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#d40000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s[0], s[1], 4, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a0000'; ctx.fillText(IMP.names[i], s[0] + 6, s[1] - 6);
  });
}

// ---------- крестик + джойстик ----------
const cross = { x: innerWidth / 2, y: innerHeight / 2 }, vel = { x: 0, y: 0 };
const stick = $('stick');
function stickMove(e) {
  const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + 45), dy = e.clientY - (r.top + 45);
  const l = Math.hypot(dx, dy), max = 27; if (l > max) { dx *= max / l; dy *= max / l; }
  $('knob').style.transform = `translate(${dx}px,${dy}px)`; vel.x = dx / max; vel.y = dy / max;
}
stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); stickMove(e); });
stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) stickMove(e); });
const stickEnd = () => { $('knob').style.transform = ''; vel.x = vel.y = 0; };
stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
$('go').onclick = () => act(cross.x, cross.y);

// ---------- отрисовка ----------
const LIGHT = nrm([.4, .8, .5]);
function drawFace(e, f) {
  const vs = f.p.map(toView); if (vs.some(v => v[2] < .1)) return;
  const sp = vs.map(toScr), c = e.d.color;
  let rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  if (e === selected) rgb = [rgb[0] * .65 + 187 * .35, rgb[1] * .65, rgb[2] * .65];
  const k = .55 + .45 * Math.abs(dot(f.n, LIGHT));
  ctx.fillStyle = `rgb(${rgb[0] * k | 0},${rgb[1] * k | 0},${rgb[2] * k | 0})`;
  ctx.strokeStyle = e === selected ? '#bb0000' : '#555'; ctx.lineWidth = e === selected ? 2 : 1;
  ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]);
  for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawList(list) {
  const items = [];
  for (const e of list) for (const f of e.faces) items.push([Math.hypot(f.c[0] - P[0], f.c[1] - P[1], f.c[2] - P[2]), e, f]);
  items.sort((a, b) => b[0] - a[0]);
  for (const [, e, f] of items) { ctx.globalAlpha = e.ghost ? .5 : 1; drawFace(e, f); }
  ctx.globalAlpha = 1;
}
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H_);
  setupCam();
  for (let i = -20; i <= 20; i++) {
    const col = i === 0 ? '#bb0000' : (i % 5 === 0 ? '#aaa' : '#ddd');
    line3([i, 0, -20], [i, 0, 20], col, i === 0 ? 1.5 : 1);
    line3([-20, 0, i], [20, 0, i], col, i === 0 ? 1.5 : 1);
  }
  line3([0, 0, 0], [3, 0, 0], '#e00', 3); line3([0, 0, 0], [0, 3, 0], '#0a0', 3); line3([0, 0, 0], [0, 0, 3], '#00e', 3);
  drawImported();   // участок под элементами модели
  drawList(els.filter(e => e.d.type === 'floor'));
  drawList(els.filter(e => e.d.type !== 'floor').concat(ghost ? [ghost] : []));
  handlesCur = []; dimsCur = [];
  if (selected) {
    if (sketch) {
      const d = selected.d, c = corners(d), y = (d.off || 0) + (d.type === 'roof' ? 3 : T(d));
      for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; line3([p[0], y, p[1]], [q[0], y, q[1]], '#ff4fa0', 3); }
    } else drawDims(selected);
    drawHandles(getHandles(selected));
  }
}
let last = performance.now();
(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, .05); last = now;
  let mk = null;
  if (cursorOn) {
    cross.x = clamp(cross.x + vel.x * dt * 380, 0, innerWidth);
    cross.y = clamp(cross.y + vel.y * dt * 380, 0, innerHeight);
    $('cross').style.transform = `translate(${cross.x}px,${cross.y}px)`;
    mk = type ? ground(cross.x, cross.y) : null;
    if (mk && first && type !== 'column') {
      const k = type + first + mk;
      if (k !== ghostKey) { ghostKey = k; ghost = make(newEl(type, first, mk), true); }
    }
  }
  render();
  if (mk) {
    const s = toScr(toView([mk[0], .02, mk[1]]));
    ctx.fillStyle = '#bb0000'; ctx.beginPath(); ctx.arc(s[0], s[1], 4, 0, 7); ctx.fill();
  }
})(last);
