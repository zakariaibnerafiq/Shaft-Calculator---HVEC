/* Pure sizing logic, ported unchanged from the original single-file app. */
export function parseSize(str) {
  var m = /^\s*(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*$/.exec(String(str || ''));
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}
export function normSize(str) {
  var p = parseSize(str);
  return p ? (p[0] + 'X' + p[1]) : String(str || '').trim().toUpperCase();
}
export function equivD(a, b) { return 1.30 * Math.pow(a * b, 0.625) / Math.pow(a + b, 0.25); }
export function roundDiaFor(q, fr) { return Math.pow(0.109136 * Math.pow(q, 1.9) / fr, 1 / 5.02); }
export function frictionOf(q, d) { return 0.109136 * Math.pow(q, 1.9) / Math.pow(d, 5.02); }
export function velocityOf(q, w, h) { return q / (w * h / 144); }
export function parseHeights(str, fallback) {
  var hs = String(str == null ? '' : str).split(/[,\s]+/).map(Number).filter(function (x) { return x > 0; });
  return hs.length ? hs : fallback;
}
/* chart = [{ h: duct height, rows: [[design CFM, width], ...] }]. Returns "WXH" or null when no row is big enough. */
export function sizeFromChart(q, chart, heights, minW) {
  var best = null;
  (chart || []).forEach(function (g) {
    if (heights.indexOf(+g.h) < 0) return;
    var rows = (g.rows || []).filter(function (r) { return isFinite(r[0]) && +r[1] > 0 && +r[1] >= minW; })
      .slice().sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < rows.length; i++) {
      if (q <= rows[i][0]) {
        var area = +rows[i][1] * +g.h;
        if (!best || area < best.area || (area === best.area && +g.h < best.h)) best = { w: +rows[i][1], h: +g.h, area: area };
        break;
      }
    }
  });
  return best ? (best.w + 'X' + best.h) : null;
}
/* "10X" -> {w:10,h:null}, "X8" -> {w:null,h:8}, "10X8" -> both, "10" -> width only */
export function parsePartial(str) {
  var t = String(str || '').toUpperCase().replace(/×/g, 'X').replace(/\s+/g, '');
  if (!t) return null;
  var parts = t.split('X');
  if (parts.length > 2) return null;
  var num = function (x) { return x === '' ? null : (/^\d+(\.\d+)?$/.test(x) ? parseFloat(x) : NaN); };
  var w = num(parts[0]), h = parts.length === 2 ? num(parts[1]) : null;
  if ((w !== null && !(w > 0)) || (h !== null && !(h > 0))) return null;
  if (w === null && h === null) return null;
  return { w: w, h: h };
}
export function evenUp(x) { return (Math.floor(x) === x && x % 2 !== 0) ? x + 1 : x; }
/* Fill the missing side of a size. ctx: {mode, chart, heights, fr}. Chart mode looks in the chart only. */
export function completeSize(q, w, h, ctx) {
  if (w && h) return { w: w, h: h, filled: false, src: '' };
  var Q = Math.max(q, 1), need = roundDiaFor(Q, ctx.fr > 0 ? ctx.fr : 0.07);
  if (ctx.mode === 'chart') {
    var best = null, bestKey = null;
    (ctx.chart || []).forEach(function (g) {
      (g.rows || []).forEach(function (r) {
        if (!(r[0] >= q)) return;
        if (ctx.ceil && ctx.mode !== 'chart' && frictionOf(Math.max(q, 1), equivD(w || +r[1], h || +g.h)) > ctx.ceil + 1e-9) return;
        var rw = +r[1], gh = +g.h, key = null, cand = null;
        if (w && rw === w) { key = [(ctx.heights || []).indexOf(gh) >= 0 ? 0 : 1, gh, +r[0]]; cand = { w: rw, h: gh }; }
        else if (h && gh === h) { key = [0, rw, +r[0]]; cand = { w: rw, h: gh }; }
        if (!cand) return;
        var better = !bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])));
        if (better) { best = cand; bestKey = key; }
      });
    });
    if (best) return { w: best.w, h: best.h, filled: true, src: 'chart' };
    return null; // chart mode never falls back to friction
  }
  for (var x = 2; x <= 120; x += 2) {
    if (w && equivD(w, x) >= need) return { w: w, h: x, filled: true, src: 'calc' };
    if (h && equivD(x, h) >= need) return { w: x, h: h, filled: true, src: 'calc' };
  }
  return null;
}
/* ---- auto sizing core ---- */
export function frLimit(st) { return +st.chartFriction > 0 ? +st.chartFriction : 0.07; }
/* Hard ceiling for every auto size: friction limit plus the allowed overshoot. */
export function frCeil(st) { return frLimit(st) * (1 + Math.max(0, +st.overshoot || 0) / 100); }
export function minWOf(st) { return +st.minW > 0 ? +st.minW : 8; }
export function maxVOf(st, mode) { return mode === 'chart' ? Infinity : (+st.maxVel > 0 ? +st.maxVel : 1500); }
/* Most CFM the chart allows for a W x H duct (either way round), or -Infinity when the chart has no row for it. */
export function chartCap(w, h, chart) {
  var best = -Infinity;
  (chart || []).forEach(function (g) {
    var side = +g.h === h ? w : (+g.h === w ? h : null);
    if (side === null) return;
    (g.rows || []).forEach(function (r) { if (r[0] !== null && isFinite(r[0]) && +r[1] > 0 && +r[1] <= side && +r[0] > best) best = +r[0]; });
  });
  return best;
}
export function fits(q, w, h, st, mode) {
  /* chart mode: the chart alone decides, friction is not checked */
  if (mode === 'chart') return Math.max(q, 0) <= chartCap(w, h, st.chart);
  var Q = Math.max(q, 1);
  return frictionOf(Q, equivD(w, h)) <= frCeil(st) + 1e-9 && velocityOf(Q, w, h) <= maxVOf(st, mode);
}
/* Smallest width for q at height h. Chart mode takes the chart width as is. */
export function minWidth(q, h, st, mode, atCeil) {
  var Q = Math.max(q, 1), step = +st.step > 0 ? +st.step : 2, mv = maxVOf(st, mode);
  var chart = mode === 'chart' ? sizeFromChart(q, st.chart, [h], minWOf(st)) : null;
  if (mode === 'chart') return chart ? parseSize(chart)[0] : null;
  var need = roundDiaFor(Q, chart || atCeil ? frCeil(st) : frLimit(st));
  for (var w = chart ? parseSize(chart)[0] : minWOf(st); w <= 200; w += step) if (equivD(w, h) >= need && velocityOf(Q, w, h) <= mv) return w;
  return null;
}
/* Squarest duct that is not oversized: no candidate can be matched or beaten on BOTH sides by another. */
export function squarest(q, lo, cap, heights, st, mode, atCeil) {
  var floorW = Math.max(minWOf(st), lo[0]), narrowest = Infinity, best = null;
  var list = heights.filter(function (x) { return x >= lo[1]; }).sort(function (x, y) { return x - y; });
  for (var i = 0; i < list.length; i++) {
    var h = list[i];
    if (cap && h > cap[1]) break;
    var w0 = minWidth(q, h, st, mode, atCeil); if (w0 === null) continue;
    var w = Math.max(w0, floorW);
    if (w >= narrowest) continue;
    narrowest = w;
    if (!cap || w <= cap[0]) {
      var c = { w: w, h: h, ratio: Math.max(w, h) / Math.min(w, h), area: w * h };
      if (!best || c.ratio < best.ratio - 1e-9 || (c.ratio < best.ratio + 1e-9 && (c.area < best.area || (c.area === best.area && c.w > best.w)))) best = c;
    }
    if (h >= w || w <= floorW) break;
  }
  if (!best) return null;
  var a = best.w, b = best.h;
  if (a < b && b >= floorW && a >= lo[1] && heights.indexOf(a) >= 0 && (!cap || (b <= cap[0] && a <= cap[1]))) return [b, a];
  return [a, b];
}
/* lo = previous size along the airflow (never shrink below it). cap = manual size further downstream. */
export function pickSize(q, lo, cap, heights, st, mode) {
  if (lo[0] >= minWOf(st) && heights.indexOf(lo[1]) >= 0 && (!cap || (lo[0] <= cap[0] && lo[1] <= cap[1])) && fits(q, lo[0], lo[1], st, mode)) return lo.slice();
  return squarest(q, lo, cap, heights, st, mode, false) || squarest(q, lo, cap, heights, st, mode, true);
}
/* Every chart size for q (one per chart height) beside the calculator size for the same width.
   A width the calculator finds too wide even at the minimum height drops to the narrowest one that works. */
export function checkSizes(q, st, heights) {
  var minH = Math.min.apply(null, heights);
  var Q = Math.max(q, 1), narrow = minWidth(Q, minH, st, 'calc', false), need = roundDiaFor(Q, frLimit(st));
  var info = function (w, h) { var fr = frictionOf(Q, equivD(w, h)), turn = h > w && heights.indexOf(w) >= 0; return { size: (turn ? h + 'X' + w : w + 'X' + h), fr: fr.toFixed(3), bad: fr > frCeil(st) + 1e-9 }; };
  return (st.chart || []).filter(function (g) { return heights.indexOf(+g.h) >= 0; }).map(function (g) {
    var c = sizeFromChart(q, st.chart, [+g.h], minWOf(st));
    if (!c) return null;
    var p = parseSize(c); if (p[0] < p[1] && heights.indexOf(p[0]) >= 0) p = [p[1], p[0]];
    var w = narrow === null ? p[0] : Math.min(p[0], narrow), list = heights.slice().sort(function (x, y) { return x - y; }), k = 0, h = list[0];
    while (h !== undefined && !(equivD(w, h) >= need && velocityOf(Q, w, h) <= maxVOf(st, 'calc'))) h = list[++k];
    return { h: +g.h, chart: info(p[0], p[1]), calc: h !== undefined ? info(w, h) : null };
  }).filter(Boolean).sort(function (a, b) { return b.h - a.h; }).filter(function (r, i, all) {
    return all.findIndex(function (x) { return x.chart.size === r.chart.size; }) === i;
  }).map(function (r, i, all) {
    if (r.calc && all.slice(0, i).some(function (x) { return x.calc && x.calc.size === r.calc.size; })) return { h: r.h, chart: r.chart, calc: null };
    return r;
  });
}
/* Other sizes (wider side first) whose friction sits closest to the limit, never above the ceiling. */
export function nearLimit(q, st, heights, skip) {
  var Q = Math.max(q, 1), step = +st.step > 0 ? +st.step : 2, ma = +st.maxAspect > 0 ? +st.maxAspect : 0, lim = frLimit(st), out = [];
  for (var i = 0; i < heights.length; i++) {
    var h = heights[i];
    for (var w = minWOf(st); w <= 200; w += step) {
      if (w < h) continue;
      if (ma && w / h > ma + 1e-9) break;
      var fr = frictionOf(Q, equivD(w, h)), size = w + 'X' + h;
      if (fr >= lim * 0.5 && fits(Q, w, h, st, 'calc') && skip.indexOf(size) < 0) out.push({ size: size, v: fr, fr: fr.toFixed(3), ratio: (w / h).toFixed(1), over: fr > lim + 1e-9 });
    }
  }
  return out.sort(function (a, b) { return Math.abs(a.v - lim) - Math.abs(b.v - lim); }).slice(0, 8);
}
export function analyze(q, size) {
  var p = parseSize(size);
  if (!p || q <= 0) return null;
  var de = equivD(p[0], p[1]);
  return { de: de, vel: velocityOf(q, p[0], p[1]), fr: frictionOf(q, de) };
}
export function colLabel(i) {
  var s = '';
  i = i + 1;
  while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
