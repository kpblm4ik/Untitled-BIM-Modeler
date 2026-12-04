// Кнопка «Импорт» в ленте (между «Вставка» и «Аннотации») + меню импорта документов.
// Работает поверх готовой ленты: файл viewport.js не трогает. Подключается из index.html.
import { readText, parseCadastre, ringArea, parseSurvey, parseGeology, parseDxf, soilColor } from './import-parsers.js';

const KINDS = {
  cad: { t: 'Кадастр (XML / ЕГРН)', d: 'контур участка и поворотные точки', acc: '.xml,text/xml,application/xml', tests: [['тест', 'kadastr_test.xml']] },
  geod: { t: 'Геодезия (CSV / TXT)', d: 'точки тахеометра / GPS с отметками высот', acc: '.csv,.txt,text/csv,text/plain', tests: [['тест', 'geodesy_test.csv']] },
  geo: { t: 'Геология (CSV / AGS)', d: 'скважины, слои грунта (ИГЭ) и уровень грунтовых вод', acc: '.csv,.ags,.txt', tests: [['тест CSV', 'geology_test.csv'], ['тест AGS', 'geology_test.ags']] },
  under: { t: 'Подложка (DXF / PNG)', d: 'план этажа или чертёж для обводки', acc: '.dxf,.png,.jpg,.jpeg,.webp,image/*', tests: [['тест DXF', 'plan_test.dxf'], ['тест PNG', 'png']] },
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = v => v == null ? '—' : v.toFixed(2);

document.head.insertAdjacentHTML('beforeend', `<style>
#ubm-imp{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.35);display:none;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 8px 10px;box-sizing:border-box;font:14px sans-serif;color:#222}
#ubm-imp.open{display:flex}
#ubm-imp .box{background:#fff;border:2px solid #bb0000;border-radius:6px;width:100%;max-width:560px;max-height:100%;overflow:auto;padding:10px;box-sizing:border-box}
#ubm-imp h3{margin:0 0 8px;color:#bb0000;font-size:17px;display:flex;justify-content:space-between;align-items:center}
#ubm-imp button{background:#fff;color:#bb0000;border:1px solid #bb0000;border-radius:3px;padding:6px 10px;font-size:14px}
#ubm-imp button.main{font-weight:bold}
#ubm-imp .row{margin-bottom:8px}
#ubm-imp .row .bt{display:flex;gap:6px;flex-wrap:wrap}
#ubm-imp small{display:block;color:#666;margin-top:2px}
#ubm-imp .rep{border-top:1px solid #ddd;margin-top:8px;padding-top:8px;overflow-x:auto}
#ubm-imp table{border-collapse:collapse;font-size:13px;margin:4px 0}
#ubm-imp td,#ubm-imp th{border:1px solid #ccc;padding:2px 6px;text-align:right;white-space:nowrap}
#ubm-imp th{background:#f4f4f4}
#ubm-imp td.l{text-align:left;white-space:normal}
#ubm-imp .err{color:#bb0000;font-weight:bold}
#ubm-imp .sw{display:inline-block;width:10px;height:10px;border:1px solid #666;margin-right:4px}
#ubm-imp svg,#ubm-imp img{max-width:100%;border:1px solid #ccc}
#ubm-float{position:fixed;top:calc(env(safe-area-inset-top,0px) + 6px);right:6px;z-index:9999;background:#fff;color:#bb0000;border:1px solid #bb0000;border-radius:3px;padding:6px 10px;font-size:14px}
</style>`);
document.body.insertAdjacentHTML('beforeend', `<div id="ubm-imp"><div class="box">
<h3><span>Импорт</span><button id="ubm-x">✕</button></h3>
${Object.entries(KINDS).map(([k, v]) => `<div class="row"><div class="bt"><button class="main" data-k="${k}">${v.t}</button>${v.tests.map(t => `<button data-k="${k}" data-test="${t[1]}">${t[0]}</button>`).join('')}</div><small>${v.d}</small></div>`).join('')}
<div class="rep" id="ubm-rep">Выберите тип документа и загрузите файл — из него будут извлечены данные.</div>
<input id="ubm-fi" type="file" hidden></div></div>`);
const root = document.getElementById('ubm-imp'), rep = document.getElementById('ubm-rep'), fi = document.getElementById('ubm-fi');
const open = () => root.classList.add('open'), close = () => root.classList.remove('open');
document.getElementById('ubm-x').onclick = close;
root.addEventListener('click', e => { if (e.target === root) close(); });

// ---------- отчёты ----------
const tbl = (head, rows, cls) => `<table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => `<td${cls && cls[i] ? ' class="l"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const more = (n, lim) => n > lim ? `<small>… и ещё ${n - lim}</small>` : '';

function repCad(d) {
  const r0 = d.rings[0], a = ringArea(r0); let per = 0;
  const rows = r0.map((p, i) => { const q = r0[(i + 1) % r0.length], l = Math.hypot(q.n - p.n, q.e - p.e); per += l; return [esc(p.name || i + 1), p.n.toFixed(2), p.e.toFixed(2), l.toFixed(2)]; });
  const diff = d.area ? ` (в документе ${d.area}, расхождение ${(Math.abs(a - d.area) / d.area * 100).toFixed(2)} %)` : '';
  return `<b>Кадастровый номер:</b> ${esc(d.cad) || '—'}<br><b>Адрес:</b> ${esc(d.adr) || '—'}<br><b>Контуров:</b> ${d.rings.length}; точек в первом: ${r0.length}<br>` +
    `<b>Площадь по координатам:</b> ${a.toFixed(2)} м²${diff}<br><b>Периметр:</b> ${per.toFixed(2)} м` +
    tbl(['№', 'X (север)', 'Y (восток)', 'до след., м'], rows.slice(0, 80)) + more(rows.length, 80);
}
function repSurvey(pts) {
  const hs = pts.filter(p => p.h != null).map(p => p.h), ns = pts.map(p => p.n), es = pts.map(p => p.e);
  const rng = a => a.length ? `${Math.min(...a).toFixed(2)} … ${Math.max(...a).toFixed(2)}` : '—';
  return `<b>Точек:</b> ${pts.length}<br><b>X (север):</b> ${rng(ns)}<br><b>Y (восток):</b> ${rng(es)}<br><b>H:</b> ${rng(hs)}` +
    tbl(['Имя', 'X', 'Y', 'H', 'Код'], pts.slice(0, 80).map(p => [esc(p.name), p.n.toFixed(2), p.e.toFixed(2), f2(p.h), esc(p.code)]), [0, 0, 0, 0, 1]) + more(pts.length, 80);
}
function repGeo(bh) {
  return `<b>Скважин:</b> ${bh.length}` + bh.map(b => {
    const w = b.wl == null ? '—' : (b.wlAbs ? `${b.wl.toFixed(2)} (отметка)` : `${b.wl.toFixed(2)} м от устья` + (b.gl != null ? `, отметка ${(b.gl - b.wl).toFixed(2)}` : ''));
    return `<div style="margin-top:8px"><b>${esc(b.id)}</b> · X ${b.n.toFixed(2)}, Y ${b.e.toFixed(2)}, Z устья ${f2(b.gl)} · УГВ: ${w}` +
      tbl(['от', 'до', 'мощн.', 'ИГЭ', 'грунт'], b.layers.map(l => [f2(l.top), f2(l.base), f2(l.base - l.top), esc(l.ige),
        `<span class="sw" style="background:#${soilColor(l.desc, l.ige).toString(16).padStart(6, '0')}"></span>${esc(l.desc)}`]), [0, 0, 0, 0, 1]) + '</div>';
  }).join('');
}
function repDxf(d) {
  const [mx, my, Mx, My] = d.bbox, k = d.k, w = (Mx - mx) * k, h = (My - my) * k, W = Mx - mx || 1, Hh = My - my || 1;
  const paths = d.lines.map(l => 'M' + l.pts.map(p => `${(p[0] - mx).toFixed(1)} ${(My - p[1]).toFixed(1)}`).join('L') + (l.closed ? 'Z' : '')).join('');
  return `<b>Объектов:</b> ${d.lines.length}<br><b>Размер:</b> ${w.toFixed(2)} × ${h.toFixed(2)} м (единицы: ${d.units != null ? '$INSUNITS=' + d.units : 'определены по размеру'})<br>` +
    `<svg viewBox="${-W * .03} ${-Hh * .03} ${W * 1.06} ${Hh * 1.06}" width="320"><path d="${paths}" fill="none" stroke="#3b6fb0" stroke-width="${Math.max(W, Hh) / 250}"/></svg>`;
}
function repImg(blob, name) {
  return new Promise(res => {
    const u = URL.createObjectURL(blob), im = new Image();
    im.onload = () => res(`<b>Изображение:</b> ${esc(name)}, ${im.width} × ${im.height} px<br><img src="${u}" width="320">`);
    im.onerror = () => res('<span class="err">изображение не читается</span>');
    im.src = u;
  });
}
function testPng() {
  const c = document.createElement('canvas'); c.width = 800; c.height = 600;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600);
  x.strokeStyle = '#1d4e89'; x.lineWidth = 6; x.strokeRect(100, 100, 600, 400);
  x.beginPath(); x.moveTo(400, 100); x.lineTo(400, 500); x.moveTo(100, 300); x.lineTo(400, 300); x.stroke();
  x.fillStyle = '#1d4e89'; x.font = '28px sans-serif'; x.fillText('ТЕСТ: план 12 × 9 м', 130, 150);
  return new Promise(r => c.toBlob(r, 'image/png'));
}

const last = {};
async function run(kind, blob, name) {
  rep.innerHTML = 'Читаю…';
  try {
    let html, data;
    if (kind === 'under' && (/\.(png|jpe?g|webp)$/i.test(name) || (blob.type || '').startsWith('image/'))) { data = { image: blob, name }; html = await repImg(blob, name); }
    else {
      const text = await readText(blob);
      if (kind === 'cad') { data = parseCadastre(text); html = repCad(data); }
      else if (kind === 'geod') { data = parseSurvey(text); html = repSurvey(data); }
      else if (kind === 'geo') { data = parseGeology(text); if (!data.length) throw new Error('скважины не найдены'); html = repGeo(data); }
      else { data = parseDxf(text); html = repDxf(data); }
    }
    last[kind] = data;
    rep.innerHTML = `<div style="color:#1d6f42"><b>✓ ${esc(name)}</b> — данные прочитаны</div>` + html;
    window.dispatchEvent(new CustomEvent('ubm:import', { detail: { kind, name, data } }));   // сюда можно подписаться из viewport.js
  } catch (err) { rep.innerHTML = `<span class="err">Ошибка импорта (${esc(name)}): ${esc(err.message)}</span>`; }
}
root.addEventListener('click', async e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const k = b.dataset.k, t = b.dataset.test;
  if (t === 'png') return run(k, await testPng(), 'test.png');
  if (t) {
    try { const r = await fetch('test-docs/' + t); if (!r.ok) throw new Error(t + ': ' + r.status); await run(k, await r.blob(), t); }
    catch (err) { rep.innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    return;
  }
  fi.accept = KINDS[k].acc; fi.value = '';
  fi.onchange = () => { const f = fi.files[0]; if (f) run(k, f, f.name); };
  fi.click();
});
window.UBM_IMPORT = { open, close, last };

// ---------- кнопка в ленте: между «Вставка» и «Аннотации» ----------
let tab = null, floatBtn = null;
const leaf = label => [...document.querySelectorAll('body *')].find(e => !e.closest('#ubm-imp') && e.id !== 'ubm-float' && e.children.length === 0 && e.textContent.trim().toLowerCase() === label);
function inject() {
  if (tab && tab.isConnected) return;
  const a = leaf('вставка'), b = leaf('аннотации'); if (!a || !b) return;
  let x = a; while (x.parentElement && !x.parentElement.contains(b)) x = x.parentElement;
  let y = b; while (y.parentElement && y.parentElement !== x.parentElement) y = y.parentElement;
  if (!x.parentElement || y.parentElement !== x.parentElement) return;
  tab = x.cloneNode(true);
  for (const n of [tab, ...tab.querySelectorAll('*')]) {
    n.removeAttribute('id');
    [...n.attributes].filter(at => /^data-/.test(at.name)).forEach(at => n.removeAttribute(at.name));
    [...n.classList].filter(c => /active|selected|^on$/i.test(c)).forEach(c => n.classList.remove(c));
  }
  const w = document.createTreeWalker(tab, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) if (/вставка/i.test(n.nodeValue)) n.nodeValue = 'Импорт';
  tab.setAttribute('data-ubm-import', '1');
  y.parentElement.insertBefore(tab, y);
  if (floatBtn) { floatBtn.remove(); floatBtn = null; }
}
// клики по новой вкладке не должны доходить до обработчиков ленты
for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'])
  document.addEventListener(ev, e => { if (tab && tab.contains(e.target)) e.stopPropagation(); }, true);
document.addEventListener('click', e => { if (tab && tab.contains(e.target)) { e.stopPropagation(); e.preventDefault(); open(); } }, true);
let q = false;
new MutationObserver(() => { if (q) return; q = true; requestAnimationFrame(() => { q = false; inject(); }); }).observe(document.body, { childList: true, subtree: true });
inject();
// запасной вариант: если вкладки «Вставка»/«Аннотации» не найдены — плавающая кнопка
setTimeout(() => {
  if (tab && tab.isConnected) return;
  floatBtn = document.createElement('button'); floatBtn.id = 'ubm-float'; floatBtn.textContent = 'Импорт'; floatBtn.onclick = open; document.body.appendChild(floatBtn);
}, 6000);
