import { parseSize, normSize, parseHeights, pickSize, fits, frictionOf, equivD, frCeil, maxVOf } from './sizing.js';

/* Field duct sizing chart, rectangular estimate (0.07 in.wg/100ft). Per duct height: [design CFM, width]. */
const DEFAULT_CHART = [
  [2.5, [[40, 10], [70, 14], [150, 30]]],
  [3.5, [[100, 14], [220, 30]]],
  [4, [[60, 6], [90, 8], [120, 10], [150, 12], [180, 14], [210, 16], [240, 18], [270, 20], [300, 22], [330, 24]]],
  [6, [[60, 4], [110, 6], [160, 8], [215, 10], [270, 12], [320, 14], [375, 16], [430, 18], [490, 20], [540, 22], [650, 26], [710, 28], [775, 30]]],
  [8, [[90, 4], [160, 6], [230, 8], [310, 10], [400, 12], [490, 14], [580, 16], [670, 18], [750, 20], [840, 22], [930, 24], [1020, 26], [1120, 28], [1200, 30], [1300, 32], [1400, 34], [1500, 36]]],
  [10, [[120, 4], [215, 6], [310, 8], [430, 10], [550, 12], [670, 14], [800, 16], [930, 18], [1060, 20], [1200, 22], [1320, 24], [1430, 26], [1550, 28], [1670, 30], [1800, 32], [1930, 34], [2060, 36], [2200, 38], [2350, 40]]],
  [12, [[150, 4], [270, 6], [390, 8], [550, 10], [680, 12], [800, 14], [950, 16], [1100, 18], [1250, 20], [1400, 22], [1600, 24], [1750, 26], [1950, 28], [2150, 30], [2300, 32], [2450, 34], [2600, 36], [2750, 38], [2900, 40], [3050, 42]]]
];
/* Round duct estimate: [diameter in, design CFM] */
export const ROUND_FLEX = [[5, 50], [6, 75], [7, 110], [8, 160], [9, 225], [10, 300], [12, 480], [14, 700], [16, 1000], [18, 1300], [20, 1700]];
export const ROUND_METAL = [[5, 50], [6, 85], [7, 125], [8, 180], [9, 240], [10, 325], [12, 525], [14, 750], [16, 1200], [18, 1500], [20, 2000]];
export const KEY = 'shaft-tracker-v1', THEME_KEY = 'shaft-tracker-theme';

export const uid = () => Math.random().toString(36).slice(2, 10);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const up = (t) => String(t == null ? '' : t).toUpperCase();
const numOr = (x) => (x === null || x === '' || x === undefined || !isFinite(+x) ? null : +x);

export function defaultChart() { return DEFAULT_CHART.map((g) => ({ h: g[0], rows: g[1].map((r) => r.slice()) })); }
export function defaultSettings() {
  return { mode: 'chart', dir: 'roof', showRoof: true, roofLabel: 'ROOF', maxAspect: 2, overshoot: 15, floorColor: '#FFF2CC', shaftColors: ['#D9E1F2', '#E2EFDA'], showCum: false, showFric: false, rangeOn: true, rangeIn: 'calc', rangeDefault: 100, tailFloors: 2, maxVel: 1500, heights: '6, 8', minW: 8, step: 2, showRef: true, evenUp: true, chartFriction: 0.07, chart: defaultChart() };
}

/* Chart must be [{h > 0, rows: [[cfm|null, width|null]]}] with unique heights, sorted. */
function cleanChart(ch) {
  if (!Array.isArray(ch) || !ch.length) return defaultChart();
  const seen = new Set(), out = [];
  ch.forEach((g) => {
    if (!isObj(g) || !(+g.h > 0) || seen.has(+g.h)) return;
    seen.add(+g.h);
    out.push({ h: +g.h, rows: (Array.isArray(g.rows) ? g.rows : []).map((r) => (Array.isArray(r) ? [numOr(r[0]), numOr(r[1])] : [null, null])) });
  });
  return out.length ? out.sort((a, b) => a.h - b.h) : defaultChart();
}

/* Older saves used top/bottom plus a free text "rows below" list. Turn them into a floor list. */
function legacyFloors(raw) {
  if (!isObj(raw) || (raw.top === undefined && raw.bottom === undefined && raw.low === undefined)) return [];
  const nm = isObj(raw.floorNames) ? raw.floorNames : {}, out = [];
  let t = Math.round(+raw.top), b = Math.round(+(raw.low !== undefined ? raw.low : raw.bottom)), cel = [];
  if (raw.low === undefined) String(raw.extraRows || '').split(',').forEach((x) => { x = x.trim(); if (!x) return; if (/^-?\d+$/.test(x)) b = Math.min(isFinite(b) ? b : 1, parseInt(x, 10)); else cel.push(x); });
  if (isFinite(t) && isFinite(b)) { if (t < b) [t, b] = [b, t]; for (let f = t; f >= b && t - f <= 300; f--) out.push({ id: String(f), label: nm[f] || String(f) }); }
  if (raw.groundOn) out.push({ id: 'G', label: nm.G || String(raw.groundLabel || '').trim() || 'G' });
  const n = cel.length || Math.max(0, Math.min(10, Math.round(+raw.cellars) || 0)), cl = String(raw.cellarLabel || cel[0] || '').trim() || 'CELLAR';
  for (let c = 1; c <= n; c++) out.push({ id: 'C' + c, label: nm['C' + c] || cel[c - 1] || (n === 1 ? cl : cl + ' ' + c) });
  return out;
}

function cleanCfm(o) { const r = {}; if (isObj(o)) Object.keys(o).forEach((k) => { const v = numOr(o[k]); if (v !== null && v >= 0) r[k] = v; }); return r; }
function cleanOver(o) { const r = {}; if (isObj(o)) Object.keys(o).forEach((k) => { if (parseSize(o[k])) r[k] = normSize(o[k]); }); return r; }

/* Validate and repair anything loaded from storage, a file or a paste. Throws when it is not a project. */
export function normalizeProject(d) {
  if (!isObj(d) || !Array.isArray(d.shafts)) throw new Error('This is not a shaft project (no shafts list).');
  const raw = isObj(d.settings) ? d.settings : {}, def = defaultSettings(), st = { ...def };
  Object.keys(def).forEach((k) => { if (raw[k] !== undefined && raw[k] !== null) st[k] = raw[k]; });
  if (['chart', 'calc'].includes(st.mode) === false) st.mode = 'chart';
  if (['roof', 'cellar'].includes(st.dir) === false) st.dir = 'roof';
  if (['calc', 'both'].includes(st.rangeIn) === false) st.rangeIn = 'calc';
  ['showRoof', 'showCum', 'showFric', 'rangeOn', 'showRef', 'evenUp'].forEach((k) => { st[k] = !!st[k]; });
  ['maxAspect', 'overshoot', 'rangeDefault', 'tailFloors', 'maxVel', 'minW', 'step', 'chartFriction'].forEach((k) => { const v = numOr(st[k]); st[k] = v !== null && v >= 0 ? v : def[k]; });
  if (!(st.chartFriction > 0)) st.chartFriction = def.chartFriction;
  st.heights = String(st.heights ?? '');
  st.roofLabel = up(st.roofLabel || 'ROOF');
  st.floorColor = /^#[0-9a-f]{6}$/i.test(st.floorColor) ? st.floorColor : def.floorColor;
  st.shaftColors = Array.isArray(st.shaftColors) ? st.shaftColors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) : def.shaftColors;
  st.chart = cleanChart(st.chart);

  const seenF = new Set(), seenS = new Set();
  let floors = Array.isArray(d.floors) ? d.floors : legacyFloors(raw);
  floors = floors.filter(isObj).map((f) => { let id = f.id != null && f.id !== '' ? String(f.id) : uid(); if (seenF.has(id)) id = uid(); seenF.add(id); return { id, label: up(f.label) }; });
  let shafts = d.shafts.filter(isObj).map((s) => { let id = s.id ? String(s.id) : uid(); if (seenS.has(id)) id = uid(); seenS.add(id);
    return { id, name: up(s.name || 'TX'), cfm: cleanCfm(s.cfm), over: cleanOver(s.over), heights: String(s.heights || ''), minW: +s.minW > 0 ? +s.minW : '', range: +s.range > 0 ? +s.range : '', fric: +s.fric > 0 ? +s.fric : '', overshoot: numOr(s.overshoot) !== null && +s.overshoot >= 0 ? +s.overshoot : '' }; });
  if (d.sample) { floors = []; shafts = []; }

  const ids = shafts.map((s) => s.id);
  let groups = (Array.isArray(d.groups) && !d.sample ? d.groups : []).filter((g) => isObj(g) && Array.isArray(g.ids))
    .map((g) => ({ id: g.id ? String(g.id) : uid(), name: up(g.name || 'SHEET'), ids: [...new Set(g.ids.map(String))].filter((i) => ids.includes(i)) }));
  if (!groups.length) groups = [{ id: uid(), name: 'SHEET 1', ids: ids.slice() }];
  const c = isObj(d.calc) ? d.calc : {};
  const calc = { q: numOr(c.q) ?? 1000, dp: numOr(c.dp) ?? 0.08, w: numOr(c.w) ?? 12, h: +c.h > 0 ? +c.h : '' };
  return { name: up(d.name || 'Untitled project'), settings: st, floors, shafts, groups, calc, activeGroup: groups.some((g) => g.id === d.activeGroup) ? d.activeGroup : groups[0].id };
}

export const emptyProject = () => normalizeProject({ shafts: [] });

export function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { return emptyProject(); }
  if (!raw) return emptyProject();
  try { return normalizeProject(JSON.parse(raw)); }
  catch (e) {
    /* keep the unreadable save so the next autosave does not destroy it */
    try { localStorage.setItem(KEY + '-corrupt-' + Date.now(), raw); } catch (x) { /* storage full */ }
    return emptyProject();
  }
}

export function projectJson(state) {
  return JSON.stringify({ app: 'shaft-cfm-tracker', version: 2, name: state.name, settings: state.settings, floors: state.floors, groups: state.groups, activeGroup: state.activeGroup, calc: state.calc, shafts: state.shafts }, null, 2);
}

/* ---- per-shaft sizing ---- */
export function heightsFor(s, st) { return parseHeights(s && s.heights, parseHeights(st.heights, [6, 8])); }
/* settings with this shaft's own minimum width and friction limit applied */
export function stFor(s, st) {
  const ov = s && s.overshoot !== '' && s.overshoot !== null && s.overshoot !== undefined && +s.overshoot >= 0;
  if (!s || !(+s.minW > 0 || +s.fric > 0 || ov)) return st;
  return { ...st, minW: +s.minW > 0 ? +s.minW : st.minW, chartFriction: +s.fric > 0 ? +s.fric : st.chartFriction, overshoot: ov ? +s.overshoot : st.overshoot };
}
export function rangeActive(st) { return !!st.rangeOn; }
export function sizeFor(q, s, mode, st) {
  const r = pickSize(q, [0, 0], null, heightsFor(s, st), stFor(s, st), mode || st.mode);
  return r ? r[0] + 'X' + r[1] : 'N/A';
}
/* friction within limit + overshoot (and velocity in Calculator mode), whatever the sizing method */
function withinOvershoot(q, p, st) {
  const Q = Math.max(q, 1);
  return frictionOf(Q, equivD(p[0], p[1])) <= frCeil(st) + 1e-9 && (st.mode === 'chart' || Q / (p[0] * p[1] / 144) <= maxVOf(st, 'calc'));
}
/* Minimum CFM that must be added between two size changes (0 = off). */
function minRun(s, st) {
  if (!rangeActive(st)) return 0;
  const R = +s.range > 0 ? +s.range : +st.rangeDefault;
  return R > 0 ? R : 0;
}
/*
  Sizes one shaft. rows: per floor; flow: floor indexes of served rows, upstream first.
  A size is kept until it no longer fits (friction limit + overshoot, velocity). When it must change, the new
  size is picked for the combined load of the next floors, until at least the minimum run CFM has been added
  since this change, so sizes never step up more often than that, and never before the limit is reached.
*/
function sizeShaft(s, rows, flow, fl, gst) {
  const st = stFor(s, gst), allowed = heightsFor(s, gst), ma = +st.maxAspect > 0 ? +st.maxAspect : 0, R = minRun(s, gst), T = Math.round(+gst.tailFloors) || 0;
  const ovs = flow.map((i) => { const o = s.over[fl[i].id]; return o ? parseSize(o) : null; });
  const caps = new Array(flow.length); let c = null;
  for (let k = flow.length - 1; k >= 0; k--) { caps[k] = c; if (ovs[k]) c = c ? [Math.min(c[0], ovs[k][0]), Math.min(c[1], ovs[k][1])] : ovs[k]; }
  let prev = [0, 0];
  flow.forEach((i, k) => {
    const r = rows[i], o = s.over[fl[i].id];
    const hs = allowed.some((h) => h >= prev[1]) ? allowed : [prev[1]];
    r.band = ''; r.broke = false;
    let res = pickSize(r.cum, prev, caps[k], hs, st, st.mode);
    let changes = !res || res[0] !== prev[0] || res[1] !== prev[1];
    /* the last few floors keep the previous size when it stays within the friction limit plus overshoot */
    if (changes && !o && prev[0] > 0 && T > 0) {
      let j = k; while (j < flow.length && !ovs[j]) j++;
      if (j === flow.length && j - k <= T && flow.slice(k).every((fi) => withinOvershoot(rows[fi].cum, prev, st))) {
        res = prev.slice(); changes = false; r.band = 'kept for the last ' + (j - k) + ' floor' + (j - k > 1 ? 's' : '') + ', within the overshoot';
      }
    }
    if (changes && R && !o && res) {
      /* how far the natural size would last before hitting the limit */
      const start = r.cum - r.cfm; let reach = r.cum, j = k + 1;
      for (; j < flow.length && !ovs[j] && fits(rows[flow[j]].cum, res[0], res[1], st, st.mode); j++) reach = rows[flow[j]].cum;
      const more = j < flow.length && !ovs[j]; // the natural run ends by hitting the limit, not the end of the shaft
      /* too short: size for the next floors combined, until R CFM has been added since this change (stop at a manual size) */
      let t = r.cum;
      if (more && reach - start < R) for (let q = k + 1; q < flow.length && t - start < R && !ovs[q]; q++) t = rows[flow[q]].cum;
      if (t > r.cum) {
        const big = pickSize(t, prev, caps[k], hs, st, st.mode);
        if (big) { res = big; r.band = 'sized for ' + t + ' CFM so it covers the next ' + R + ' CFM'; }
      }
    }
    if (!res && caps[k]) { res = pickSize(r.cum, prev, null, hs, st, st.mode); r.broke = !!res; }
    if (res && hs !== allowed) r.broke = true;
    if (res && ma && Math.max(res[0], res[1]) / Math.min(res[0], res[1]) > ma + 1e-9) r.broke = true;
    r.auto = res ? res[0] + 'X' + res[1] : 'N/A';
    r.manual = !!o; r.size = o || r.auto;
    if (o) {
      const p = ovs[k];
      r.broke = !!p && (p[0] < prev[0] || p[1] < prev[1] || !fits(r.cum, p[0], p[1], st, st.mode));
      if (p) prev = [Math.max(prev[0], p[0]), Math.max(prev[1], p[1])];
    } else if (res) prev = res;
  });
}
/* One entry per shaft: per-floor rows, merged size bands (sz), totals. */
export function buildModel(st, floors, shafts) {
  const fl = floors, n = fl.length, toRoof = st.dir === 'roof';
  return shafts.map((s) => {
    const rows = new Array(n), flow = []; let cum = 0, total = 0, served = 0;
    const idx = []; for (let a = 0; a < n; a++) idx.push(a);
    if (toRoof) idx.reverse();
    idx.forEach((i) => {
      const v = s.cfm[fl[i].id];
      if (typeof v !== 'number' || !isFinite(v)) { rows[i] = { served: false }; return; }
      cum += v; total += v; served++;
      rows[i] = { served: true, cfm: v, cum };
      flow.push(i);
    });
    sizeShaft(s, rows, flow, fl, st);
    const sz = new Array(n); let i = 0;
    while (i < n) {
      let j = i + 1; const r = rows[i];
      if (!r.served) { while (j < n && !rows[j].served) j++; } else { while (j < n && rows[j].served && rows[j].size === r.size) j++; }
      let cumMax = 0, manual = false, auto = '', band = '', broke = false;
      for (let k = i; k < j; k++) if (rows[k].served) { if (rows[k].cum >= cumMax) { cumMax = rows[k].cum; auto = rows[k].auto; band = rows[k].band; } manual = manual || rows[k].manual; broke = broke || rows[k].broke; }
      sz[i] = { span: j - i, blank: !r.served, size: r.size, from: fl[i].id, to: fl[j - 1].id, cumMax, auto, manual, band, broke };
      for (let k2 = i + 1; k2 < j; k2++) sz[k2] = { skip: true };
      i = j;
    }
    return { s, rows, sz, total, served };
  });
}

/* ---- edits on an immer draft ---- */
export function writeCfm(s, key, v) { if (v === null) { delete s.cfm[key]; delete s.over[key]; } else s.cfm[key] = v; }
export function keysBetween(floors, a, b) {
  const i = floors.findIndex((f) => f.id === a), j = floors.findIndex((f) => f.id === b);
  if (i < 0 || j < 0) return null;
  return floors.slice(Math.min(i, j), Math.max(i, j) + 1).map((f) => f.id);
}
/* '' -> null (clear), valid non-negative number -> number, anything else -> undefined (reject) */
export function numOrNull(raw) {
  const t = String(raw ?? '').trim().replace(/,/g, '');
  if (t === '') return null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return undefined;
  return parseFloat(t);
}
export function mkShaftName(name, extra) {
  return { id: uid(), name: up(name), cfm: {}, over: {}, heights: '', minW: '', range: '', fric: '', overshoot: '', ...extra };
}
