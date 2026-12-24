import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProject, buildModel, numOrNull, keysBetween, stFor } from './core.js';
import { importTsv, buildTsv } from './io.js';

test('numOrNull', () => {
  assert.equal(numOrNull(''), null);
  assert.equal(numOrNull('1,050'), 1050);
  assert.equal(numOrNull('12abc'), undefined);
  assert.equal(numOrNull('-5'), undefined);
});

test('normalize repairs junk and keeps data', () => {
  const p = normalizeProject({ shafts: [{ name: 'tx', cfm: { a: '25', b: 'x', c: -1 }, over: { a: '10 x 8', b: 'nope' } }, { id: 'dup' }, { id: 'dup' }],
    floors: [{ id: 'a', label: 'one' }, { id: 'a', label: 'two' }, null], settings: { minW: 'abc', chart: [{ h: 0 }] } });
  assert.deepEqual(p.shafts[0].cfm, { a: 25 });
  assert.deepEqual(p.shafts[0].over, { a: '10X8' });
  assert.equal(p.shafts[0].name, 'TX');
  assert.notEqual(p.shafts[1].id, p.shafts[2].id);
  assert.equal(p.floors.length, 2); assert.notEqual(p.floors[0].id, p.floors[1].id);
  assert.equal(p.settings.minW, 8);
  assert.ok(p.settings.chart.length > 3);
  assert.equal(p.groups[0].ids.length, 3);
  assert.throws(() => normalizeProject({}));
});

test('legacy top/low settings become floors', () => {
  const p = normalizeProject({ shafts: [], settings: { top: 3, low: 1, cellars: 1 } });
  assert.deepEqual(p.floors.map((f) => f.label), ['3', '2', '1', 'CELLAR']);
});

test('model accumulates toward roof and never shrinks', () => {
  const p = normalizeProject({ shafts: [{ id: 's', cfm: { a: 25, b: 25, c: 500 } }], floors: [{ id: 'a', label: '3' }, { id: 'b', label: '2' }, { id: 'c', label: '1' }] });
  const [m] = buildModel(p.settings, p.floors, p.shafts);
  assert.deepEqual(m.rows.map((r) => r.cum), [550, 525, 500]);
  const area = (s) => s.split('X').map(Number);
  const [top, , bot] = m.rows.map((r) => area(r.size));
  assert.ok(top[0] >= bot[0] && top[1] >= bot[1]);
  assert.equal(m.sz.filter((z) => !z.skip).reduce((a, z) => a + z.span, 0), 3);
  assert.deepEqual(keysBetween(p.floors, 'c', 'a'), ['a', 'b', 'c']);
});

test('tsv round trip', () => {
  const p = normalizeProject({ shafts: [{ id: 's', name: 'TX-1', cfm: { a: 25, b: 50 } }], floors: [{ id: 'a', label: '2' }, { id: 'b', label: '1' }] });
  const m = buildModel(p.settings, p.floors, p.shafts);
  const r = importTsv(buildTsv(p.settings, m, p.floors));
  assert.equal(r.roofLabel, 'ROOF');
  assert.equal(r.shafts[0].name, 'TX-1');
  assert.deepEqual(Object.values(r.shafts[0].cfm), [25, 50]);
});

test('minimum CFM between size changes', () => {
  const floors = Array.from({ length: 30 }, (_, i) => ({ id: 'f' + i, label: String(30 - i) }));
  const run = (cfm, R) => {
    const cf = {}; floors.forEach((f) => { cf[f.id] = cfm; });
    const p = normalizeProject({ shafts: [{ id: 's', cfm: cf }], floors, settings: { mode: 'calc', rangeOn: R > 0, rangeDefault: R } });
    const [m] = buildModel(p.settings, p.floors, p.shafts);
    const up = [...m.rows].reverse(); // upstream (bottom) first
    const changes = []; let last = null, lastCum = 0;
    up.forEach((r) => { if (r.size !== last) { changes.push(r.cum - r.cfm - lastCum); lastCum = r.cum - r.cfm; last = r.size; } });
    return { n: changes.length, gaps: changes.slice(1), m };
  };
  const off = run(120, 0), on = run(120, 1000);
  assert.ok(on.n < off.n, 'fewer changes with a minimum: ' + on.n + ' vs ' + off.n);
  on.gaps.forEach((g) => assert.ok(g >= 1000, 'every change is at least 1000 CFM after the last: ' + g));
  /* small loads: sizes still wait for the limit (never more changes), and short runs are combined to reach the minimum */
  const small = run(35, 100);
  assert.ok(small.n <= run(35, 0).n);
  small.gaps.forEach((g) => assert.ok(g >= 100, 'gap ' + g));
  /* a minimum far below every natural run changes nothing */
  assert.equal(run(35, 20).n, run(35, 0).n);
  /* never shrinks along the flow */
  const sz = [...on.m.rows].reverse().map((r) => r.size.split('X').map(Number));
  for (let i = 1; i < sz.length; i++) assert.ok(sz[i][0] >= sz[i - 1][0] && sz[i][1] >= sz[i - 1][1]);
});

import { buildLabels } from './floors.js';
test('floor builder', () => {
  assert.deepEqual(buildLabels({ kind: 'num', from: 3, to: 1 }).labels, ['3', '2', '1']);
  assert.deepEqual(buildLabels({ kind: 'num', from: -1, to: -3 }).labels, ['-1', '-2', '-3']);
  assert.deepEqual(buildLabels({ kind: 'num', from: 1, to: 3, reverse: true }).labels, ['3', '2', '1']);
  assert.deepEqual(buildLabels({ kind: 'pre', prefix: 'cellar ', start: 1, count: 2 }).labels, ['CELLAR 1', 'CELLAR 2']);
  assert.deepEqual(buildLabels({ kind: 'list', list: 'ph\n mech ,12\n\n' }).labels, ['PH', 'MECH', '12']);
  assert.ok(buildLabels({ kind: 'num', from: 1, to: 999 }).err);
  assert.ok(buildLabels({ kind: 'num', from: '', to: 2 }).err);
});

import { chartCap, pickSize } from './sizing.js';
test('chart mode uses only the chart', () => {
  const p = normalizeProject({ shafts: [] }), st = { ...p.settings, mode: 'chart', chartFriction: 0.0001 }; // absurd friction limit must not matter
  assert.equal(chartCap(12, 8, st.chart), 400);
  assert.equal(chartCap(8, 12, st.chart), 400); // either way round
  assert.deepEqual(pickSize(380, [0, 0], null, [6, 8], st, 'chart'), [12, 8]);
  assert.deepEqual(pickSize(400, [12, 8], null, [6, 8], st, 'chart'), [12, 8]); // kept while the chart allows it
  assert.notDeepEqual(pickSize(401, [12, 8], null, [6, 8], st, 'chart'), [12, 8]);
});

test('shaft friction limit overrides the setting', () => {
  const floors = [{ id: 'a', label: '2' }, { id: 'b', label: '1' }];
  const p = normalizeProject({ shafts: [{ id: 'x', cfm: { a: 400, b: 400 } }, { id: 'y', cfm: { a: 400, b: 400 }, fric: 0.2 }], floors, settings: { mode: 'calc', rangeOn: false } });
  const [x, y] = buildModel(p.settings, p.floors, p.shafts);
  const area = (r) => r.size.split('X').reduce((m, v) => m * v, 1);
  assert.ok(area(y.rows[0]) < area(x.rows[0]), 'looser limit gives a smaller duct: ' + y.rows[0].size + ' vs ' + x.rows[0].size);
  assert.equal(p.shafts[1].fric, 0.2);
});

test('last floors keep the previous size within the overshoot', () => {
  /* chart mode: 12X8 carries 400 CFM in the chart; the top floor pushes the total to 420 */
  const floors = [{ id: 'a', label: '3' }, { id: 'b', label: '2' }, { id: 'c', label: '1' }];
  const mk = (tail) => {
    const p = normalizeProject({ shafts: [{ id: 's', cfm: { a: 20, b: 200, c: 200 } }], floors, settings: { mode: 'chart', rangeOn: false, tailFloors: tail, heights: '8', overshoot: 15 } });
    return buildModel(p.settings, p.floors, p.shafts)[0].rows.map((r) => r.size);
  };
  assert.notEqual(mk(0)[0], mk(0)[1], 'without the rule the top floor steps up');
  const on = mk(2);
  assert.equal(on[0], on[1], 'with the rule the top floor keeps ' + on[1]);
});

test('shaft overshoot overrides the setting, 0 included', () => {
  const p = normalizeProject({ shafts: [{ id: 'a', overshoot: 0 }, { id: 'b', overshoot: '' }, { id: 'c', overshoot: 40 }], settings: { overshoot: 15 } });
  assert.deepEqual(p.shafts.map((s) => s.overshoot), [0, '', 40]);
  assert.deepEqual(p.shafts.map((s) => stFor(s, p.settings).overshoot), [0, 15, 40]);
});
