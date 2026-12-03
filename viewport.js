import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------- 3D scene ----------
const el = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
el.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
camera.position.set(8, 7, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.GridHelper(40, 80, 0xbb0000, 0xd0d0d0));
scene.add(new THREE.AxesHelper(3));
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(5, 10, 7); scene.add(sun);
const els = new THREE.Group(); scene.add(els);
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- UI ----------
document.head.insertAdjacentHTML('beforeend', `<style>
#view{background:#fff}
#bar{position:fixed;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:#fff;border-bottom:3px solid #bb0000;display:flex;gap:8px;z-index:5}
#bar button,#go{background:#bb0000;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-size:16px}
#bar button.off{background:#fff;color:#bb0000;box-shadow:inset 0 0 0 2px #bb0000}
#panel,#edit{position:fixed;top:calc(env(safe-area-inset-top,0px) + 62px);left:10px;background:#fff;border-radius:16px;padding:10px;z-index:5;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:8px;font:15px sans-serif;color:#bb0000}
#edit{left:auto;right:10px}
#panel[hidden],#edit[hidden],#cross[hidden],#stick[hidden],#go[hidden]{display:none}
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
<div id="bar"><button id="bEl">Элемент ▾</button><button id="bCur" class="off">Курсор</button></div>
<div id="panel" hidden>
 <div class="seg" id="mode"><button data-v="create" class="on">Создать</button><button data-v="delete">Удалить</button><button data-v="edit">Править</button></div>
 <div class="seg" id="type"><button data-v="floor" class="on">Пол</button><button data-v="wall">Стена</button><button data-v="roof">Крыша</button><button data-v="column">Колонна</button></div>
</div>
<div id="edit" hidden>
 <label>Высота <input id="eh" type="number" step="0.1" min="0.1"></label>
 <label>Цвет <input id="ec" type="color"></label>
 <button id="eok">Применить</button>
</div>
<div id="info"></div>
<div id="cross" hidden><i></i></div>
<div id="stick" hidden><div id="knob"></div></div>
<button id="go" hidden>✓</button>`);
const $ = id => document.getElementById(id);
const info = t => $('info').textContent = t;

// ---------- elements ----------
let mode = 'create', type = 'floor', cursorOn = false, first = null, selected = null, ghost = null, ghostKey = '';
const names = { floor: 'пол', wall: 'стена', roof: 'крыша', column: 'колонна' };
const colors = { floor: 0xcccccc, wall: 0xf2f2f2, roof: 0xbb0000, column: 0xdddddd };
const defH = { floor: .2, wall: 3, roof: 1.5, column: 3 };

function make(d, ghostMat) {
  const m = new THREE.MeshStandardMaterial({ color: d.color, transparent: !!ghostMat, opacity: ghostMat ? .5 : 1 });
  const [x1, z1] = d.a, [x2, z2] = d.b, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const w = Math.max(Math.abs(x2 - x1), .5), dd = Math.max(Math.abs(z2 - z1), .5);
  let mesh;
  if (d.type === 'wall') {
    const L = Math.max(Math.hypot(x2 - x1, z2 - z1), .2);
    mesh = new THREE.Mesh(new THREE.BoxGeometry(L, d.h, .2), m);
    mesh.position.set(cx, d.h / 2, cz); mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  } else if (d.type === 'floor') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(w, d.h, dd), m); mesh.position.set(cx, d.h / 2, cz);
  } else if (d.type === 'roof') {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, d.h);
    const g = new THREE.ExtrudeGeometry(s, { depth: dd, bevelEnabled: false }); g.translate(0, 0, -dd / 2);
    mesh = new THREE.Mesh(g, m); mesh.position.set(cx, 3, cz);
  } else {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, d.h, 16), m); mesh.position.set(x1, d.h / 2, z1);
  }
  mesh.userData.d = d; return mesh;
}
function add(d) { els.add(make(d)); }
function clearGhost() { if (ghost) { scene.remove(ghost); ghost.geometry.dispose(); ghost = null; } ghostKey = ''; }
function deselect() { if (selected) selected.material.emissive.setHex(0); selected = null; $('edit').hidden = true; }
function select(o) {
  deselect(); selected = o; o.material.emissive.setHex(0x550000);
  $('eh').value = o.userData.d.h; $('ec').value = '#' + new THREE.Color(o.userData.d.color).getHexString(); $('edit').hidden = false;
  info('Выбрано: ' + names[o.userData.d.type]);
}
$('eok').onclick = () => {
  if (!selected) return;
  const d = { ...selected.userData.d, h: Math.max(+$('eh').value || .1, .1), color: parseInt($('ec').value.slice(1), 16) };
  els.remove(selected); selected.geometry.dispose();
  const n = make(d); els.add(n); select(n);
};

// ---------- picking ----------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const setRay = (x, y) => ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, camera);
function ground(x, y) {
  setRay(x, y); const p = new THREE.Vector3();
  return ray.ray.intersectPlane(plane, p) ? [Math.round(p.x * 2) / 2, Math.round(p.z * 2) / 2] : null;
}
function hit(x, y) { setRay(x, y); const h = ray.intersectObjects(els.children, false); return h[0] ? h[0].object : null; }

function act(x, y) {
  if (mode === 'create') {
    const s = ground(x, y); if (!s) return;
    if (type === 'column') { add({ type, a: s, b: s, h: defH.column, color: colors.column }); return; }
    if (!first) { first = s; info(names[type] + ': укажите вторую точку'); }
    else if (s[0] !== first[0] || s[1] !== first[1]) { add({ type, a: first, b: s, h: defH[type], color: colors[type] }); first = null; clearGhost(); info(names[type] + ' создан(а)'); }
  } else {
    const o = hit(x, y);
    if (!o) { deselect(); info('Ничего не выбрано'); return; }
    if (mode === 'delete') { if (o === selected) deselect(); els.remove(o); o.geometry.dispose(); info('Удалено'); }
    else select(o);
  }
}
function hint() {
  deselect(); first = null; clearGhost();
  info(mode === 'create' ? (type === 'column' ? 'Колонна: укажите точку' : names[type] + ': укажите первую точку') : mode === 'delete' ? 'Тапните по элементу, чтобы удалить' : 'Тапните по элементу, чтобы править');
}
hint();

// toolbar
$('bEl').onclick = () => { $('panel').hidden = !$('panel').hidden; };
for (const [id, set] of [['mode', v => mode = v], ['type', v => type = v]])
  $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); [...$(id).children].forEach(c => c.classList.toggle('on', c === b)); hint(); };
$('bCur').onclick = () => {
  cursorOn = !cursorOn; $('bCur').classList.toggle('off', !cursorOn);
  for (const id of ['cross', 'stick', 'go']) $(id).hidden = !cursorOn;
  if (!cursorOn) clearGhost();
};

// tap on the 3D field (when cursor is off)
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || cursorOn) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400) act(e.clientX, e.clientY);
  down = null;
});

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

// ---------- loop ----------
const marker = new THREE.Mesh(new THREE.SphereGeometry(.1), new THREE.MeshBasicMaterial({ color: 0xbb0000 }));
marker.visible = false; scene.add(marker);
let last = performance.now();
(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, .05); last = now;
  if (cursorOn) {
    cross.x = Math.min(Math.max(cross.x + vel.x * dt * 380, 0), innerWidth);
    cross.y = Math.min(Math.max(cross.y + vel.y * dt * 380, 0), innerHeight);
    $('cross').style.transform = `translate(${cross.x}px,${cross.y}px)`;
    const s = mode === 'create' ? ground(cross.x, cross.y) : null;
    marker.visible = !!s; if (s) marker.position.set(s[0], .05, s[1]);
    if (s && first && type !== 'column') {
      const k = type + first + s;
      if (k !== ghostKey) { clearGhost(); ghostKey = k; ghost = make({ type, a: first, b: s, h: defH[type], color: colors[type] }, true); scene.add(ghost); }
    }
  } else marker.visible = false;
  controls.update(); renderer.render(scene, camera);
})(last);
