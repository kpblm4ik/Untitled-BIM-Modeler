// Парсеры импорта для Untitled BIM Modeler. Чистые функции: текст -> данные, без отрисовки.
// Координаты как в геодезии РФ: X — север, Y — восток, H — отметка (Балтийская система).
// В возвращаемых данных: n = X (север), e = Y (восток), h = H.

export const num = s => {
  if (s == null) return null;
  const t = String(s).replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  const v = Number(t); return isNaN(v) ? null : v;
};

// CSV из Excel и тахеометров часто в windows-1251
export async function readText(blob) {
  const b = await blob.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('windows-1251').decode(b); }
}

function splitRows(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(s => s && !/^(#|\/\/)/.test(s));
  if (!lines.length) throw new Error('файл пуст');
  const l = lines[0];
  const d = l.includes(';') ? ';' : l.includes('\t') ? '\t' : (l.split(',').length >= 3 ? ',' : null);
  return lines.map(s => (d ? s.split(d) : s.split(/\s+/)).map(c => c.trim().replace(/^"|"$/g, '')));
}
const normH = s => s.toLowerCase().replace(/[,(\[].*$/, '').trim();

// ---- Кадастр: XML ЕГРН / КПТ / межевой план (MP) -> { rings:[[{n,e,name,delta}]], cad, area, adr } ----
// Поддержаны теги координат: ordinate, new_ordinate / NewOrdinate (новые границы), old_ordinate / OldOrdinate (старые границы).
// Старые границы возвращаются отдельным кольцом с флагом .old = true и стоят после новых.
export function parseCadastre(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML не читается');
  const ln = e => e.localName.toLowerCase(), all = [...doc.getElementsByTagName('*')];
  const kid = (e, n) => [...e.children].find(c => ln(c) === n);
  const attr = (e, n) => { for (const a of e.attributes) if (a.localName.toLowerCase() === n) return a.value; return null; };
  const isOrd = e => /^(new_?|old_?)?ordinate$/.test(ln(e));
  const ordsOf = root => [...root.getElementsByTagName('*')].filter(isOrd).map(o => {
    const x = num(attr(o, 'x') ?? kid(o, 'x')?.textContent), y = num(attr(o, 'y') ?? kid(o, 'y')?.textContent);
    const nm = attr(o, 'num_geopoint') ?? attr(o, 'numgeopoint') ?? kid(o, 'num_geopoint')?.textContent ?? kid(o, 'numgeopoint')?.textContent ?? '';
    const dl = num(attr(o, 'delta_geopoint') ?? attr(o, 'deltageopoint') ?? kid(o, 'delta_geopoint')?.textContent);
    return { n: x, e: y, name: String(nm).trim(), delta: dl, old: ln(o).startsWith('old') };
  }).filter(p => p.n !== null && p.e !== null);
  const closeRing = r => { const a = r[0], b = r[r.length - 1]; return (r.length > 3 && a.n === b.n && a.e === b.e) ? r.slice(0, -1) : r; };
  let rings = [];
  const spatial = all.filter(e => ln(e) === 'spatial_element' || ln(e) === 'spatialelement');
  for (const se of (spatial.length ? spatial : [doc.documentElement])) {
    const ps = ordsOf(se);
    for (const old of [false, true]) {
      const r = ps.filter(p => p.old === old);
      if (r.length >= 2) { const c = closeRing(r); c.old = old; rings.push(c); }
    }
  }
  if (!rings.length) throw new Error('не найдены координаты (ordinate / NewOrdinate x,y)');
  rings.sort((a, b) => (a.old ? 1 : 0) - (b.old ? 1 : 0));   // новые границы — первыми
  const withAttr = all.find(e => attr(e, 'cadastralnumber'));
  const cadEl = all.find(e => ['cad_number', 'cadastral_number', 'cadastralnumber'].includes(ln(e)) && e.children.length === 0);
  const cad = withAttr ? attr(withAttr, 'cadastralnumber') : (cadEl ? cadEl.textContent.trim() : '');
  const areaEl = all.find(e => ln(e) === 'area' && e.children.length === 0) || kid(all.find(e => ln(e) === 'area' && kid(e, 'value')) || doc.documentElement, 'value');
  const area = areaEl ? num(areaEl.textContent) : null;
  const inacc = all.find(e => ln(e) === 'inaccuracy');
  const adr = all.find(e => ln(e) === 'readable_address');
  return { rings, cad, area, inaccuracy: inacc ? num(inacc.textContent) : null, adr: adr ? adr.textContent.trim() : '' };
}
export const ringArea = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.e * b.n - b.e * a.n; } return Math.abs(s) / 2; };

// ---- Геодезия: CSV/TXT -> [{name,n,e,h,code}] ----
export function parseSurvey(text) {
  const rows = splitRows(text), nc = r => r.filter(c => num(c) !== null).length;
  let head = null; const ix = {};
  if (nc(rows[0]) < 2) head = rows.shift().map(normH);
  if (head) {
    const R_ = { n: /^(x|n|north|север.*)$/, e: /^(y|e|east|восток|восточ.*)$/, h: /^(h|z|отм.*|выс.*|hgt|elev.*)$/, name: /^(name|id|pt|point|номер|№|имя|назв.*|точка|т\.?)$/, code: /^(code|код|desc.*|опис.*|прим.*)$/ };
    for (const k in R_) ix[k] = head.findIndex(h => R_[k].test(h));
    if (ix.n < 0 || ix.e < 0) throw new Error('не найдены колонки X (север) и Y (восток)');
  }
  const out = [];
  rows.forEach((r, k) => {
    const v = r.map(num); let nm, n, e, h, code = '';
    if (head) { n = v[ix.n]; e = v[ix.e]; h = ix.h >= 0 ? v[ix.h] : null; nm = ix.name >= 0 ? r[ix.name] : String(k + 1); code = ix.code >= 0 ? r[ix.code] : ''; }
    else if (v[0] === null || nc(r) >= 4) { nm = r[0]; n = v[1]; e = v[2]; h = v[3] ?? null; code = r[4] || ''; }
    else { nm = String(k + 1); n = v[0]; e = v[1]; h = v[2] ?? null; }
    if (n != null && e != null) out.push({ name: nm, n, e, h: h ?? null, code });
  });
  if (!out.length) throw new Error('нет строк с координатами');
  return out;
}

// ---- Геология: CSV или AGS4 -> [{id,n,e,gl,wl,wlAbs,layers:[{top,base,desc,ige}]}] ----
function csvSplit(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
const igeOf = s => { const m = String(s || '').match(/(?:иге|ige)[\s\-№]*([\wа-я]+)/i); return m ? 'ИГЭ-' + m[1] : ''; };
const normIge = s => { s = String(s || '').trim(); return /^\d+[а-яa-z]?$/i.test(s) ? 'ИГЭ-' + s : s; };
export function parseAgs(text) {
  const G = {}; let g = null, heads = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const r = csvSplit(raw), k = r[0].trim();
    if (k === 'GROUP') { g = r[1]; G[g] = { rows: [] }; heads = null; }
    else if (k === 'HEADING') heads = r.slice(1);
    else if (k === 'DATA' && g && heads) { const o = {}; heads.forEach((h, i) => o[h] = r[i + 1]); G[g].rows.push(o); }
  }
  const geol = G.GEOL?.rows || [], ws = G.WSTG?.rows || [];
  const bh = (G.LOCA?.rows || []).map(l => ({
    id: l.LOCA_ID, n: num(l.LOCA_NATN), e: num(l.LOCA_NATE), gl: num(l.LOCA_GL), wl: null, wlAbs: false,
    layers: geol.filter(x => x.LOCA_ID === l.LOCA_ID).map(x => ({ top: num(x.GEOL_TOP), base: num(x.GEOL_BASE), desc: x.GEOL_DESC || x.GEOL_LEG || '', ige: igeOf(x.GEOL_DESC) || normIge(x.GEOL_LEG) })),
  })).filter(b => b.n != null && b.e != null);
  for (const b of bh) { const w = ws.find(x => x.LOCA_ID === b.id); if (w) b.wl = num(w.WSTG_DPTH); }
  return bh;
}
export function parseGeoCsv(text) {
  const rows = splitRows(text), head = rows.shift().map(normH), raw = head.slice();
  const C = [['id', /^(скв.*|borehole|loca_id|id|hole|номер|№)$/], ['n', /^(x|n|north|loca_natn)\b|север/], ['e', /^(y|e|east|loca_nate)\b|восток/], ['gl', /^(z|h|gl|loca_gl)\b|устье|отметк/],
    ['from', /^(от|from|top|geol_top)$|кровл|глубина от/], ['to', /^(до|to|base|geol_base)$|подошв|глубина до/], ['ige', /игэ|ige|слой|layer/], ['desc', /опис|desc|грунт|наимен/], ['wl', /угв|water|wl|воды/]];
  const ix = {};
  head.forEach((h, i) => { for (const [k, re] of C) if (ix[k] === undefined && re.test(h)) { ix[k] = i; break; } });
  for (const k of ['id', 'n', 'e', 'from', 'to']) if (ix[k] === undefined) throw new Error('нет колонки: ' + { id: 'Скважина', n: 'X', e: 'Y', from: 'От', to: 'До' }[k]);
  const map = new Map();
  for (const r of rows) {
    const id = r[ix.id]; if (!id) continue;
    let b = map.get(id); if (!b) { b = { id, n: null, e: null, gl: null, wl: null, wlAbs: false, layers: [] }; map.set(id, b); }
    const g = k => ix[k] === undefined ? null : num(r[ix[k]]);
    if (b.n === null) b.n = g('n'); if (b.e === null) b.e = g('e'); if (b.gl === null) b.gl = g('gl');
    if (b.wl === null) { b.wl = g('wl'); if (b.wl !== null) b.wlAbs = /отм/.test(raw[ix.wl]); }
    const top = g('from'), base = g('to'); if (top == null || base == null) continue;
    const desc = ix.desc === undefined ? '' : r[ix.desc];
    b.layers.push({ top, base, desc, ige: normIge(ix.ige === undefined ? '' : r[ix.ige]) || igeOf(desc) });
  }
  return [...map.values()].filter(b => b.n != null && b.e != null);
}
export const parseGeology = text => text.trimStart().startsWith('"GROUP"') ? parseAgs(text) : parseGeoCsv(text);

// Цвет грунта по названию (ГОСТ 25100: главное слово названия стоит первым — берём совпадение, ближайшее к началу)
const SOIL = [[/торф/i, 0x5b4636], [/насып|техног|отвал/i, 0xa89f91], [/почв|растит|чернозем/i, 0x6b5a3a], [/суглин/i, 0xc9a066], [/супес/i, 0xdcc48e], [/глин/i, 0xb5651d],
  [/скальн|известняк|гранит|песчаник|мергел|сланец/i, 0x6e7378], [/гравий|гравел|галеч|щеб|дресв/i, 0x9aa3a8], [/песок|песч/i, 0xf0e08a], [/сапропел|\bил\b/i, 0x4a5a4a]];
const PAL = [0x8fbf8f, 0xbf8fbf, 0x8fb0bf, 0xbfb08f, 0xbf8f8f, 0x9f9fdf];
export function soilColor(desc, ige) {
  let best = null, bi = 1e9;
  for (const [re, c] of SOIL) { const m = String(desc).search(re); if (m >= 0 && m < bi) { bi = m; best = c; } }
  if (best !== null) return best;
  let h = 0; for (const ch of ige || desc) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PAL[h % PAL.length];
}

// ---- Подложка DXF (ASCII) -> { lines:[{pts:[[x,y]],closed}], units, bbox:[minx,miny,maxx,maxy], k } ; k — множитель в метры ----
export function parseDxf(text) {
  const L = text.split(/\r?\n/), pr = [];
  for (let i = 0; i + 1 < L.length; i += 2) pr.push([parseInt(L[i], 10), L[i + 1].trim()]);
  let units = null;
  pr.forEach((p, i) => { if (p[0] === 9 && p[1] === '$INSUNITS' && pr[i + 1]) units = parseInt(pr[i + 1][1], 10); });
  const s = pr.findIndex((p, k) => p[0] === 2 && p[1] === 'ENTITIES' && pr[k - 1] && pr[k - 1][1] === 'SECTION');
  if (s < 0) throw new Error('в DXF нет секции ENTITIES (нужен ASCII DXF)');
  const ents = []; let cur = null;
  for (let k = s + 1; k < pr.length; k++) {
    const [c, v] = pr[k];
    if (c === 0) { if (v === 'ENDSEC') break; cur = { t: v, p: [] }; ents.push(cur); } else if (cur) cur.p.push([c, v]);
  }
  const lines = []; let poly = null;
  for (const e of ents) {
    const g = c => { const f = e.p.find(q => q[0] === c); return f ? parseFloat(f[1]) : 0; };
    if (e.t === 'LINE') lines.push({ pts: [[g(10), g(20)], [g(11), g(21)]] });
    else if (e.t === 'LWPOLYLINE') {
      const vs = []; let x = null;
      for (const [c, v] of e.p) { if (c === 10) x = parseFloat(v); else if (c === 20 && x !== null) { vs.push([x, parseFloat(v)]); x = null; } }
      lines.push({ pts: vs, closed: !!(g(70) & 1) });
    }
    else if (e.t === 'POLYLINE') { poly = { pts: [], closed: !!(g(70) & 1) }; lines.push(poly); }
    else if (e.t === 'VERTEX' && poly) poly.pts.push([g(10), g(20)]);
    else if (e.t === 'SEQEND') poly = null;
    else if (e.t === 'CIRCLE' || e.t === 'ARC') {
      const cx = g(10), cy = g(20), r = g(40); let a0 = 0, a1 = 360;
      if (e.t === 'ARC') { a0 = g(50); a1 = g(51); if (a1 <= a0) a1 += 360; }
      const n = Math.max(4, Math.ceil((a1 - a0) / 7.5)), pts = [];
      for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      lines.push({ pts, closed: false });
    }
  }
  const ok = lines.filter(l => l.pts.length >= 2);
  if (!ok.length) throw new Error('нет линий (поддерживаются LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC)');
  let mx = 1e18, my = 1e18, Mx = -1e18, My = -1e18;
  for (const l of ok) for (const [x, y] of l.pts) { mx = Math.min(mx, x); my = Math.min(my, y); Mx = Math.max(Mx, x); My = Math.max(My, y); }
  const U_ = { 1: .0254, 2: .3048, 4: .001, 5: .01, 6: 1, 7: 1000 };
  const k = U_[units] ?? (Math.max(Mx - mx, My - my) > 1000 ? .001 : 1);
  return { lines: ok, units, bbox: [mx, my, Mx, My], k };
}
