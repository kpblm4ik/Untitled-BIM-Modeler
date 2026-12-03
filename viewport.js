// Самописная 3D-сцена на Canvas 2D: без three.js, без CDN, работает офлайн.
const $ = id => document.getElementById(id);
function showErr(m) {
  document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:70px;left:8px;right:8px;color:#bb0000;z-index:99;font:12px monospace;white-space:pre-wrap">' + m + '</pre>');
}
addEventListener('error', e => showErr(e.message));

// ---------- vec ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------- canvas + camera ----------
const view = $('view');
const cv = document.createElement('canvas');
cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;background:#fff';
view.appendChild(cv);
const ctx = cv.getContext('2d');
const cam = { yaw: .8, pitch: .55, dist: 14, t: [0, 0, 0] };
let W = 1, H = 1, dpr = 1, focal = 1, P = [0, 0, 0], R = [1, 0, 0], U = [0, 1, 0], F = [0, 0, -1];
function resize() {
  dpr = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
addEventListener('resize', resize); resize();
function setupCam() {
  const cp = Math.cos(cam.pitch);
  P = [cam.t[0] + cam.dist * cp * Math.sin(cam.yaw), cam.t[1] + cam.dist * Math.sin(cam.pitch), cam.t[2] + cam.dist * cp * Math.cos(cam.yaw)];
  F = nrm(sub(cam.t, P)); R = nrm(crs(F, [0, 1, 0])); U = crs(R, F);
  focal = (H / 2) / Math.tan(25 * Math.PI / 180);
}
const toView = p => { const v = sub(p, P); return [dot(v, R), dot(v, U), dot(v, F)]; };
const toScr = v => [W / 2 + v[0] / v[2] * focal, H / 2 - v[1] / v[2] * focal];
function line3(a, b, color, w) {
  let A = toView(a), B = toView(b); const n = .1;
  if (A[2] < n && B[2] < n) return;
  if (A[2] < n) { const t = (n - A[2]) / (B[2] - A[2]); A = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, n]; }
  else if (B[2] < n) { const t = (n - B[2]) / (A[2] - B[2]); B = [B[0] + (A[0] - B[0]) * t, B[1] + (A[1] - B[1]) * t, n]; }
  const s = toScr(A), e = toScr(B);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
}

// camera controls
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const ptrs = new Map(); let down = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  down = ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const nx = e.clientX, ny = e.clientY;
  if (ptrs.size === 1) {
    cam.yaw -= (nx - p.x) * .008; cam.pitch = clamp(cam.pitch + (ny - p.y) * .008, .05, 1.5);
  } else if (ptrs.size === 2) {
    const o = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
    const d0 = Math.hypot(p.x - o.x, p.y - o.y) || 1, d1 = Math.hypot(nx - o.x, ny - o.y) || 1;
    cam.dist = clamp(cam.dist * d0 / d1, 3, 80);
    const dmx = (nx - p.x) / 2, dmy = (ny - p.y) / 2, s = cam.dist / focal;
    const Rf = nrm([R[0], 0, R[2]]), Ff = nrm([F[0], 0, F[2]]);
    cam.t = add(sub(cam.t, mul(Rf, dmx * s)), mul(Ff, dmy * s));
  }
  p.x = nx; p.y = ny;
});
const up = e => {
  if (down && ptrs.size === 1 && !cursorOn && e.type === 'pointerup' &&
    Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400) act(e.clientX, e.clientY);
  ptrs.delete(e.pointerId); down = null;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { cam.dist = clamp(cam.dist * (1 + e.deltaY * .001), 3, 80); }, { passive: true });

// ---------- пиксельные SVG-иконки 8x8 (класс .px) ----------
// '#' = закрашенный пиксель. Все иконки рисуются в одной сетке 8x8 и красятся через currentColor.
const ICONS = {
  cursor: ['#.......', '##......', '###.....', '####....', '#####...', '##.##...', '#...##..', '....##..'],
  cube: ['..######', '..#....#', '######.#', '#....#.#', '#....#.#', '#....###', '#....#..', '######..'],
  more: ['###.###.', '###.###.', '###.###.', '........', '###.###.', '###.###.', '###.###.', '........'],
  soil: ['#.#.#.#.', '########', '........', '.#.#.#.#', '########', '........', '#.#.#.#.', '########']
};
function ico(name) {
  let d = '';
  ICONS[name].forEach((row, y) => { for (let x = 0; x < 8; x++) if (row[x] === '#') d += 'M' + x + ' ' + y + 'h1v1h-1z'; });
  return '<svg class="px" viewBox="0 0 8 8" aria-hidden="true"><path d="' + d + '"/></svg>';
}

// ---------- грунты: ГОСТ 25100-2020 ----------
const SOIL_CLASSES = {
  'Скальные': ['Магматические', 'Метаморфические', 'Осадочные сцементированные'],
  'Дисперсные': ['Гравийный (крупнообломочный)', 'Песок гравелистый', 'Песок крупный', 'Песок средний', 'Песок мелкий', 'Песок пылеватый', 'Супесь', 'Суглинок', 'Глина', 'Ил', 'Торф'],
  'Мёрзлые': ['Многолетнемёрзлый', 'Сезонномёрзлый'],
  'Техногенные': ['Насыпной', 'Намывной', 'Перемещённый']
};
// [ключ, обозначение, название, единица, значение по умолчанию, шаг]
const SP = [
  ['rho', 'ρ', 'Плотность', 'г/см³', 1.9, .01],
  ['w', 'w', 'Влажность', '%', 20, .1],
  ['e', 'e', 'Пористость', 'д.е.', .7, .01],
  ['Ip', 'I<sub>p</sub>', 'Число пласт.', '%', 12, .1],
  ['IL', 'I<sub>L</sub>', 'Текучесть', 'д.е.', .3, .01],
  ['phi', 'φ', 'Угол трения', '°', 22, .5],
  ['c', 'c', 'Сцепление', 'кПа', 20, 1],
  ['E', 'E', 'Модуль деформ.', 'МПа', 15, .5],
  ['k', 'k', 'Фильтрация', 'м/сут', .1, .01]
];
const soilRows = SP.map(p => '<label class="sr"><span class="sy">' + p[1] + '</span><span>' + p[2] + ', ' + p[3] + '</span><input type="number" inputmode="decimal" step="' + p[5] + '" data-k="' + p[0] + '" value="' + p[4] + '"></label>').join('');

// ---------- UI ----------
document.head.insertAdjacentHTML('beforeend', `<style>
#view{background:#fff}
#bar{position:fixed;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:#fff;border-bottom:3px solid #bb0000;display:flex;gap:8px;z-index:5}
#bar button,#go{background:#bb0000;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-size:16px}
.px{width:24px;height:24px;fill:currentColor;shape-rendering:crispEdges;display:block}
#bar button.tb,#more button.tb{width:44px;height:44px;padding:0;border:0;border-radius:12px;background:#fff;color:#bb0000;box-shadow:inset 0 0 0 2px #bb0000;display:flex;align-items:center;justify-content:center}
#bar button.tb.on,#more button.tb.on{background:#bb0000;color:#fff}
#panel,#edit{position:fixed;top:calc(env(safe-area-inset-top,0px) + 62px);left:10px;background:#fff;border-radius:16px;padding:10px;z-index:5;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:8px;font:15px sans-serif;color:#bb0000}
#edit{left:auto;right:10px}
#right{position:fixed;top:calc(env(safe-area-inset-top,0px) + 62px);right:10px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;z-index:5;max-width:calc(100vw - 20px);pointer-events:none}
#right>*{pointer-events:auto}
#right #edit{position:static}
#more{width:min(236px,64vw);box-sizing:border-box;background:rgba(255,255,255,.9);border-radius:16px;padding:8px;box-shadow:0 4px 16px rgba(0,0,0,.3);display:flex;flex-direction:column;gap:6px;font:13px sans-serif;color:#bb0000}
#more .mt{font-weight:600}
#more .frow{display:flex;gap:6px;flex-wrap:wrap}
#soil{display:flex;flex-direction:column;gap:5px;max-height:42vh;overflow-y:auto;overscroll-behavior:contain}
#soil select{font-size:16px;width:100%;box-sizing:border-box;color:#bb0000;border:2px solid #bb0000;border-radius:10px;padding:3px 4px;background:#fff}
#snote{font-weight:600;font-size:13px}
.sr{display:grid;grid-template-columns:22px 1fr 64px;align-items:center;gap:4px;font-size:12px}
.sr .sy{font:italic 600 15px serif}
.sr input{width:64px;box-sizing:border-box;font-size:16px;padding:2px 4px;border:1px solid #bb0000;border-radius:6px;color:#bb0000;background:#fff}
#panel[hidden],#edit[hidden],#more[hidden],#soil[hidden],#cross[hidden],#stick[hidden],#go[hidden]{display:none}
.seg{display:flex;gap:6px;flex-wrap:wrap}
.seg button{background:#fff;color:#bb0000;border:2px solid #bb0000;border-radius:999px;padding:7px 12px;font-size:15px}
.seg button.on{background:#bb0000;color:#fff}
#edit input{font-size:16px;width:90px}
#edit button{background:#bb0000;color:#fff;border:0;border-radius:999px;padding:8px 14px;font-size:15px}
#info{position:fixed;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 66px);text-align:center;color:#bb0000;font:14px sans-serif;pointer-events:none;z-index:4;text-shadow:0 0 3px #fff,0 0 3px #fff}
#cross{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:4}
#cross::before,#cross::after{content:'';position:absolute;background:#bb0000;box-shadow:0 0 0 1px #fff}
#cross::before{left:16px;top:0;width:2px;height:34px}#cross::after{top:16px;left:0;height:2px;width:34px}
#cross i{position:absolute;inset:9px;border:2px solid #bb0000;border-radius:50%;box-shadow:0 0 0 1px #fff}
#stick{position:fixed;left:24px;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);width:120px;height:120px;border-radius:50%;background:rgba(187,0,0,.12);border:2px solid #bb0000;touch-action:none;z-index:5}
#knob{position:absolute;left:36px;top:36px;width:48px;height:48px;border-radius:50%;background:#bb0000;border:2px solid #fff}
#go{position:fixed;right:24px;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);width:84px;height:84px;padding:0;font-size:36px;z-index:5;box-shadow:0 0 0 3px #fff}
</style>`);
document.body.insertAdjacentHTML('beforeend', `
<div id="bar"><button class="tb" id="bEl" title="Элемент" aria-label="Элемент">${ico('cube')}</button><button class="tb" id="bCur" title="Курсор" aria-label="Курсор">${ico('cursor')}</button><button class="tb" id="bMore" title="Дополнительные функции" aria-label="Дополнительные функции" style="margin-left:auto">${ico('more')}</button></div>
<div id="panel" hidden>
<div class="seg" id="mode"><button data-v="create" class="on">Создать</button><button data-v="delete">Удалить</button><button data-v="edit">Править</button></div>
<div class="seg" id="type"><button data-v="floor" class="on">Пол</button><button data-v="wall">Стена</button><button data-v="roof">Крыша</button><button data-v="column">Колонна</button></div>
</div>
<div id="right">
<div id="more" hidden>
<div class="mt">Дополнительные функции</div>
<div class="frow"><button class="tb" id="bSoil" title="Грунт" aria-label="Грунт">${ico('soil')}</button></div>
<div id="soil" hidden>
<select id="scls" title="Класс по ГОСТ 25100-2020">${Object.keys(SOIL_CLASSES).map(c => '<option>' + c + '</option>').join('')}</select>
<select id="stype" title="Тип грунта"></select>
<div id="snote"></div>
${soilRows}
</div>
</div>
<div id="edit" hidden>
<label>Высота <input id="eh" type="number" step="0.1" min="0.1"></label>
<label>Цвет <input id="ec" type="color"></label>
<button id="eok">Применить</button>
</div>
</div>
<div id="info"></div>
<div id="cross" hidden><i></i></div>
<div id="stick" hidden><div id="knob"></div></div>
<button id="go" hidden>✓</button>`);
const info = t => $('info').textContent = t;

// ---------- elements ----------
let mode = 'create', type = 'floor', cursorOn = false, first = null, selected = null, ghost = null, ghostKey = '';
const els = [];
const names = { floor: 'пол', wall: 'стена', roof: 'крыша', column: 'колонна' };
const colors = { floor: 0xcccccc, wall: 0xf2f2f2, roof: 0xbb0000, column: 0xdddddd };
const defH = { floor: .2, wall: 3, roof: 1.5, column: 3 };
function box(c, u, sx, sy, sz) {
  const v = [-u[2], 0, u[0]], pts = [];
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) for (let k = -1; k <= 1; k += 2)
    pts.push(add(add(add(c, mul(u, i * sx / 2)), [0, j * sy / 2, 0]), mul(v, k * sz / 2)));
  return [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]].map(f => f.map(i => pts[i]));
}
function build(d) {
  const [x1, z1] = d.a, [x2, z2] = d.b, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const w = Math.max(Math.abs(x2 - x1), .5), dd = Math.max(Math.abs(z2 - z1), .5);
  if (d.type === 'wall') {
    const L = Math.max(Math.hypot(x2 - x1, z2 - z1), .2);
    const u = L > .2 ? [(x2 - x1) / L, 0, (z2 - z1) / L] : [1, 0, 0];
    return box([cx, d.h / 2, cz], u, L, d.h, .2);
  }
  if (d.type === 'floor') return box([cx, d.h / 2, cz], [1, 0, 0], w, d.h, dd);
  if (d.type === 'roof') {
    const y = 3, a = [[cx - w / 2, y, cz - dd / 2], [cx + w / 2, y, cz - dd / 2], [cx, y + d.h, cz - dd / 2]];
    const b = a.map(p => [p[0], p[1], p[2] + dd]);
    return [a, [b[0], b[1], b[2]], [a[0], a[2], b[2], b[0]], [a[1], a[2], b[2], b[1]], [a[0], a[1], b[1], b[0]]];
  }
  const N = 8, r = .15, ring = (y) => Array.from({ length: N }, (_, i) => [x1 + r * Math.cos(i * 2 * Math.PI / N), y, z1 + r * Math.sin(i * 2 * Math.PI / N)]);
  const lo = ring(0), hi = ring(d.h), fs = [hi, lo];
  for (let i = 0; i < N; i++) fs.push([lo[i], lo[(i + 1) % N], hi[(i + 1) % N], hi[i]]);
  return fs;
}
function mkFaces(polys) {
  return polys.map(p => {
    const c = mul(p.reduce(add, [0, 0, 0]), 1 / p.length);
    return { p, c, n: nrm(crs(sub(p[1], p[0]), sub(p[2], p[0]))) };
  });
}
function make(d, isGhost) {
  return { d, faces: mkFaces(build(d)), ghost: !!isGhost };
}
const add_ = d => els.push(make(d));
function clearGhost() { ghost = null; ghostKey = ''; }
function deselect() { selected = null; $('edit').hidden = true; }
function select(o) {
  selected = o; $('eh').value = o.d.h; $('ec').value = '#' + o.d.color.toString(16).padStart(6, '0'); $('edit').hidden = false;
  info('Выбрано: ' + names[o.d.type]);
}
$('eok').onclick = () => {
  if (!selected) return;
  const d = { ...selected.d, h: Math.max(+$('eh').value || .1, .1), color: parseInt($('ec').value.slice(1), 16) };
  const n = make(d); els[els.indexOf(selected)] = n; select(n);
};

// ---------- picking ----------
function rayDir(x, y) { return nrm(add(F, add(mul(R, (x - W / 2) / focal), mul(U, -(y - H / 2) / focal)))); }
function ground(x, y) {
  setupCam(); const d = rayDir(x, y); if (d[1] > -1e-6) return null;
  const t = -P[1] / d[1], p = add(P, mul(d, t));
  return [Math.round(p[0] * 2) / 2, Math.round(p[2] * 2) / 2];
}
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
  return c;
}
function hit(x, y) {
  setupCam(); const d = rayDir(x, y); let best = null, bt = 1e9;
  for (const e of els) for (const f of e.faces) {
    const vs = f.p.map(toView); if (vs.some(v => v[2] < .1)) continue;
    if (!inPoly(x, y, vs.map(toScr))) continue;
    const den = dot(d, f.n); if (Math.abs(den) < 1e-6) continue;
    const t = dot(sub(f.p[0], P), f.n) / den;
    if (t > 0 && t < bt) { bt = t; best = e; }
  }
  return best;
}
function act(x, y) {
  if (mode === 'create') {
    const s = ground(x, y); if (!s) return;
    if (type === 'column') { add_({ type, a: s, b: s, h: defH.column, color: colors.column }); return; }
    if (!first) { first = s; info(names[type] + ': укажите вторую точку'); }
    else if (s[0] !== first[0] || s[1] !== first[1]) { add_({ type, a: first, b: s, h: defH[type], color: colors[type] }); first = null; clearGhost(); info(names[type] + ' создан(а)'); }
  } else {
    const o = hit(x, y);
    if (!o) { deselect(); info('Ничего не выбрано'); return; }
    if (mode === 'delete') { if (o === selected) deselect(); els.splice(els.indexOf(o), 1); info('Удалено'); }
    else select(o);
  }
}
function hint() {
  deselect(); first = null; clearGhost();
  info(mode === 'create' ? (type === 'column' ? 'Колонна: укажите точку' : names[type] + ': укажите первую точку') : mode === 'delete' ? 'Тапните по элементу, чтобы удалить' : 'Тапните по элементу, чтобы править');
}
hint();

// ---------- грунт ----------
const CLAY = ['Супесь', 'Суглинок', 'Глина'];
const soil = { cls: 'Дисперсные', type: 'Суглинок' };
SP.forEach(p => soil[p[0]] = p[4]);
let soilOn = false, soilEl = null;
function soilColor() {
  const t = soil.type;
  if (soil.cls === 'Скальные') return 0x777777;
  if (soil.cls === 'Мёрзлые') return 0xb8d4e3;
  if (soil.cls === 'Техногенные') return 0x8c8472;
  if (/^Песок/.test(t)) return 0xd8c18a;
  if (t === 'Супесь') return 0xc9a46c;
  if (t === 'Суглинок') return 0xa97c50;
  if (t === 'Глина') return 0x8b5a3c;
  if (t === 'Ил') return 0x6e6a58;
  if (t === 'Торф') return 0x4a3a2a;
  return 0xa0a0a0;
}
function updateSoil() {
  soilEl = soilOn ? { d: { color: soilColor() }, faces: mkFaces(box([0, -1.5, 0], [1, 0, 0], 40, 3, 40)), ghost: true } : null;
}
function soilNote() {
  let n = '';
  if (CLAY.includes(soil.type)) {
    const L = soil.IL;
    if (soil.type === 'Супесь') n = L < 0 ? 'твёрдая' : L <= 1 ? 'пластичная' : 'текучая';
    else n = L < 0 ? 'твёрдый' : L <= .25 ? 'полутвёрдый' : L <= .5 ? 'тугопластичный' : L <= .75 ? 'мягкопластичный' : L <= 1 ? 'текучепластичный' : 'текучий';
  } else if (/^Песок/.test(soil.type)) {
    const lim = /пылеватый/.test(soil.type) ? [.6, .8] : /мелкий/.test(soil.type) ? [.6, .75] : [.55, .7];
    n = soil.e < lim[0] ? 'плотный' : soil.e <= lim[1] ? 'средней плотности' : 'рыхлый';
  }
  $('snote').textContent = soil.type + (n ? ' · ' + n : '');
}
function fillTypes() {
  const list = SOIL_CLASSES[soil.cls];
  $('stype').innerHTML = list.map(t => '<option>' + t + '</option>').join('');
  if (!list.includes(soil.type)) soil.type = list[0];
  $('stype').value = soil.type;
}
$('scls').value = soil.cls; fillTypes(); soilNote();
$('scls').onchange = () => { soil.cls = $('scls').value; fillTypes(); soilNote(); updateSoil(); };
$('stype').onchange = () => { soil.type = $('stype').value; soilNote(); updateSoil(); };
$('soil').addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.k; if (!k) return;
  const v = parseFloat(e.target.value); if (isNaN(v)) return;
  soil[k] = v;
  if (k === 'Ip' && CLAY.includes(soil.type)) {
    const t = v < 1 ? null : v < 7 ? 'Супесь' : v < 17 ? 'Суглинок' : 'Глина'; // ГОСТ 25100: по числу пластичности
    if (t) { soil.type = t; $('stype').value = t; updateSoil(); }
  }
  soilNote();
});
$('bSoil').onclick = () => {
  soilOn = !soilOn; $('bSoil').classList.toggle('on', soilOn); $('soil').hidden = !soilOn; updateSoil();
  info(soilOn ? 'Грунт включён' : 'Грунт выключен');
};

// toolbar
$('bEl').onclick = () => {
  const h = $('panel').hidden = !$('panel').hidden; $('bEl').classList.toggle('on', !h);
  if (!h && innerWidth < 600) { $('more').hidden = true; $('bMore').classList.remove('on'); }
};
$('bMore').onclick = () => {
  const h = $('more').hidden = !$('more').hidden; $('bMore').classList.toggle('on', !h);
  if (!h && innerWidth < 600) { $('panel').hidden = true; $('bEl').classList.remove('on'); }
};
for (const [id, set] of [['mode', v => mode = v], ['type', v => type = v]])
  $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); [...$(id).children].forEach(c => c.classList.toggle('on', c === b)); hint(); };
$('bCur').onclick = () => {
  cursorOn = !cursorOn; $('bCur').classList.toggle('on', cursorOn);
  for (const id of ['cross', 'stick', 'go']) $(id).hidden = !cursorOn;
  if (!cursorOn) clearGhost();
};

// crosshair + joystick
const cross = { x: innerWidth / 2, y: innerHeight / 2 }, vel = { x: 0, y: 0 };
const stick = $('stick');
function stickMove(e) {
  const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + 60), dy = e.clientY - (r.top + 60);
  const l = Math.hypot(dx, dy), max = 36; if (l > max) { dx *= max / l; dy *= max / l; }
  $('knob').style.transform = `translate(${dx}px,${dy}px)`; vel.x = dx / max; vel.y = dy / max;
}
stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); stickMove(e); });
stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) stickMove(e); });
const stickEnd = () => { $('knob').style.transform = ''; vel.x = vel.y = 0; };
stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
$('go').onclick = () => act(cross.x, cross.y);

// ---------- render ----------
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
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  setupCam();
  if (soilEl) drawList([soilEl]);
  for (let i = -20; i <= 20; i++) {
    const col = i === 0 ? '#bb0000' : (i % 5 === 0 ? '#aaa' : '#ddd');
    line3([i, 0, -20], [i, 0, 20], col, i === 0 ? 1.5 : 1);
    line3([-20, 0, i], [20, 0, i], col, i === 0 ? 1.5 : 1);
  }
  line3([0, 0, 0], [3, 0, 0], '#e00', 3); line3([0, 0, 0], [0, 3, 0], '#0a0', 3); line3([0, 0, 0], [0, 0, 3], '#00e', 3);
  drawList(els.filter(e => e.d.type === 'floor'));
  drawList(els.filter(e => e.d.type !== 'floor').concat(ghost ? [ghost] : []));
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
    mk = mode === 'create' ? ground(cross.x, cross.y) : null;
    if (mk && first && type !== 'column') {
      const k = type + first + mk;
      if (k !== ghostKey) { ghostKey = k; ghost = make({ type, a: first, b: mk, h: defH[type], color: colors[type] }, true); }
    }
  }
  render();
  if (mk) {
    const s = toScr(toView([mk[0], .02, mk[1]]));
    ctx.fillStyle = '#bb0000'; ctx.beginPath(); ctx.arc(s[0], s[1], 4, 0, 7); ctx.fill();
  }
})(last);
