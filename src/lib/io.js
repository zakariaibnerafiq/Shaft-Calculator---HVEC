import { normSize, parseSize } from './sizing.js';
import { mkShaftName, numOrNull } from './core.js';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* a tab or newline inside a name would shift every cell after it */
const cell = (t) => String(t ?? '').replace(/[\t\r\n]+/g, ' ');

export function buildTsv(st, model, floors) {
  const L = [], r1 = ['FLOOR'], r2 = [''], r3 = [st.roofLabel];
  model.forEach((x) => { r1.push(cell(x.s.name), ''); r2.push('CFM', 'SIZE'); r3.push('', ''); });
  L.push(r1.join('\t'), r2.join('\t'));
  if (st.showRoof) L.push(r3.join('\t'));
  floors.forEach((f, i) => {
    const row = [cell(f.label)];
    model.forEach((x) => { const z = x.sz[i]; row.push(x.rows[i].served ? String(x.rows[i].cfm) : '', !z.skip && !z.blank ? z.size : ''); });
    L.push(row.join('\t'));
  });
  return L.join('\n');
}

export function buildHtml(st, model, floors) {
  const base = 'font-family:Cambria,Georgia,serif;font-size:11pt;text-align:center;vertical-align:middle;border:.5pt solid #000000;';
  const yel = base + 'background:' + (st.floorColor || '#FFF2CC') + ';font-weight:bold;';
  const sc = (i) => { const c = st.shaftColors || []; return c.length ? 'background:' + c[i % c.length] + ';' : ''; };
  let h = '<table style="border-collapse:collapse"><tbody><tr><td style="' + yel + '">FLOOR</td>';
  model.forEach((x) => { h += '<td colspan="2" style="' + yel + '">' + esc(x.s.name) + '</td>'; });
  h += '</tr><tr><td style="' + yel + '"></td>';
  model.forEach(() => { h += '<td style="' + yel + '">CFM</td><td style="' + yel + '">SIZE</td>'; });
  h += '</tr>';
  if (st.showRoof) {
    h += '<tr><td style="' + yel + '">' + esc(st.roofLabel) + '</td>';
    model.forEach((x, i) => { h += '<td style="' + base + sc(i) + '"></td><td style="' + base + sc(i) + '"></td>'; });
    h += '</tr>';
  }
  floors.forEach((f, i) => {
    h += '<tr><td style="' + yel + '">' + esc(f.label) + '</td>';
    model.forEach((x, si) => {
      const r = x.rows[i], z = x.sz[i];
      h += '<td style="' + base + sc(si) + '">' + (r.served ? r.cfm : '') + '</td>';
      if (!z.skip) h += '<td rowspan="' + z.span + '" style="' + base + sc(si) + '">' + (z.blank ? '' : esc(z.size)) + '</td>';
    });
    h += '</tr>';
  });
  return h + '</tbody></table>';
}

/* Pasted Excel block starting at the FLOOR header. Sizes become manual overrides; a merged size carries down. */
export function importTsv(text) {
  const rows = text.replace(/\r/g, '').split('\n').map((r) => r.split('\t').map((c) => c.trim().replace(/^"|"$/g, '')));
  const hi = rows.findIndex((r) => (r[0] || '').toUpperCase() === 'FLOOR');
  if (hi < 0) throw new Error('Could not find a FLOOR header cell in the pasted data.');
  const cols = [];
  for (let c = 1; c < rows[hi].length; c++) if (rows[hi][c]) cols.push({ c, name: rows[hi][c] });
  if (!cols.length) throw new Error('No shaft names found next to FLOOR.');
  const shafts = cols.map((x) => mkShaftName(x.name)), curSize = cols.map(() => '');
  const floors = []; let roofLabel = null, bad = 0;
  for (let r = hi + 1; r < rows.length; r++) {
    const row = rows[r], lab = row[0] || '';
    if (!lab || /^(CFM|SIZE)$/i.test(lab)) continue;
    const has = cols.some((x) => row[x.c] !== undefined && row[x.c] !== '');
    if (!has && !floors.length && roofLabel === null) { roofLabel = lab.toUpperCase(); continue; }
    const key = 'r' + floors.length; floors.push({ key, label: lab.toUpperCase() });
    cols.forEach((x, k) => {
      const v = numOrNull(row[x.c]), sv = row[x.c + 1] || '';
      if (v === undefined) bad++;
      if (v === null || v === undefined) { curSize[k] = ''; return; }
      shafts[k].cfm[key] = v;
      if (sv && parseSize(sv)) curSize[k] = normSize(sv);
      if (curSize[k]) shafts[k].over[key] = curSize[k];
    });
  }
  if (!floors.length) throw new Error('No floor rows found under the FLOOR header.');
  return { shafts, floors, roofLabel, bad };
}
