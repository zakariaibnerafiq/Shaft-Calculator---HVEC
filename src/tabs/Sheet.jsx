import { useEffect, useRef, useState, Fragment } from 'react';
import { useApp } from '../App.jsx';
import { useReorder } from '../reorder.js';
import { Txt, ScrollBox, Icon } from '../ui.jsx';
import { analyze, colLabel, frCeil } from '../lib/sizing.js';
import { writeCfm, numOrNull, mkShaftName, uid, stFor } from '../lib/core.js';
import Properties from '../Properties.jsx';
import { ContextMenu } from '../Menu.jsx';

/*
  Spreadsheet model (like Google Sheets): cells are plain text, the <table> holds keyboard focus,
  and one editor input appears only in the cell being edited.
  sel = { a: anchor, b: moving end }, each { si: shaft column, ri: floor row }. a is the active cell.
  edit = { si, ri, text, mode: 'enter' (typing replaced the value; arrows commit) | 'edit' (F2/Enter/double-click; arrows move caret) }
*/
/* What the sheet last copied: the text that went to the clipboard plus each cell's custom size.
   A paste whose text matches brings the custom sizes along; anything else (e.g. from Excel) pastes CFM only. */
let clip = null;
const clipKey = (t) => String(t).replace(/\r/g, '').replace(/\n+$/, '');

export default function Sheet({ hidden }) {
  const { state, update, model, say, setTab, openOverride, activeShafts, activeG, sheetApi, toggleInGroup, prop, setProp, zoom } = useApp();
  const [cm, setCm] = useState(null);
  const st = state.settings, floors = state.floors;
  const [sel, setSel] = useState({ a: { si: 0, ri: 0 }, b: { si: 0, ri: 0 } });
  const [edit, setEdit] = useState(null);
  const [drag, setDrag] = useState(null);
  const [rd, startReorder] = useReorder();
  const scroller = useRef(), grid = useRef(), editor = useRef(), committing = useRef(false);
  const live = useRef(); live.current = { model, floors };

  const nC = model.length, nR = floors.length;
  const clampC = (x) => Math.max(0, Math.min(nC - 1, x)), clampR = (x) => Math.max(0, Math.min(nR - 1, x));
  const box = { c0: Math.min(sel.a.si, sel.b.si), c1: Math.max(sel.a.si, sel.b.si), r0: Math.min(sel.a.ri, sel.b.ri), r1: Math.max(sel.a.ri, sel.b.ri) };
  const multi = box.c0 !== box.c1 || box.r0 !== box.r1;
  const rowOn = (ri) => nC > 0 && ri >= box.r0 && ri <= box.r1, colOn = (si) => nR > 0 && si >= box.c0 && si <= box.c1;
  const inBox = (si, ri) => si >= box.c0 && si <= box.c1 && ri >= box.r0 && ri <= box.r1;

  const colsPer = 2 + (st.showCum ? 1 : 0) + (st.showFric ? 1 : 0);
  const RN = st.showRef ? 36 : 0, FL = 80, W = { cfm: 64, cum: 64, fric: 64, size: 80, add: 40 };
  const tableWidth = RN + FL + W.add + nC * (W.cfm + W.size + (st.showCum ? W.cum : 0) + (st.showFric ? W.fric : 0));
  const rowOff = st.showRoof ? 4 : 3;
  const labelOf = (id) => (floors.find((f) => f.id === id) || { label: id }).label;
  const setShaft = (sid, fn) => update((d) => { const s = d.shafts.find((x) => x.id === sid); if (s) fn(s); });
  const valAt = (si, ri) => { const r = model[si]?.rows[ri]; return r && r.served ? r.cfm : ''; };

  /* keep the selection inside the grid when shafts or floors are removed */
  useEffect(() => {
    if (!nC || !nR) return;
    const fix = (p) => ({ si: clampC(p.si), ri: clampR(p.ri) });
    if (sel.a.si >= nC || sel.a.ri >= nR || sel.b.si >= nC || sel.b.ri >= nR) setSel({ a: fix(sel.a), b: fix(sel.b) });
  }, [nC, nR]); // eslint-disable-line
  /* the active cell follows into view (scroll-padding keeps it clear of the sticky headers) */
  useEffect(() => {
    scroller.current?.querySelector('td[data-c="' + sel.b.si + '-' + sel.b.ri + '"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [sel.b.si, sel.b.ri]);
  useEffect(() => { if (edit && editor.current && document.activeElement !== editor.current) { const el = editor.current; el.focus(); const n = el.value.length; el.setSelectionRange(n, n); } }, [edit]);

  function focusGrid() { grid.current?.focus({ preventScroll: true }); }
  function select(a, b = a) {
    setSel({ a, b });
    if (prop && model[a.si]) setProp(model[a.si].s.id);
  }

  /* ---- writing ---- */
  function writeCells(cells) { // [{si, ri, v, over?}] v: number | null; over: size string, '' to clear, undefined to leave
    const { model: mdl, floors: fl } = live.current;
    update((d) => cells.forEach(({ si, ri, v, over }) => {
      const m = mdl[si], f = fl[ri]; if (!m || !f) return;
      const s = d.shafts.find((x) => x.id === m.s.id); if (!s) return;
      writeCfm(s, f.id, v);
      if (over !== undefined && v !== null) { if (over) s.over[f.id] = over; else delete s.over[f.id]; }
    }));
  }
  const overAt = (si, ri) => { const m = model[si], f = floors[ri]; return (m && f && m.s.over[f.id]) || ''; };
  /* remember the copied block (text + custom sizes) for an in-app paste */
  function remember(text) {
    const rows = [];
    for (let ri = box.r0; ri <= box.r1; ri++) { const row = []; for (let si = box.c0; si <= box.c1; si++) row.push(overAt(si, ri)); rows.push(row); }
    clip = { key: clipKey(text), over: rows };
  }
  function boxCells(fn) { const out = []; for (let si = box.c0; si <= box.c1; si++) for (let ri = box.r0; ri <= box.r1; ri++) out.push({ si, ri, v: fn(si, ri) }); return out; }
  function clearBox() { writeCells(boxCells(() => null)); }

  /* ---- editing ---- */
  function startEdit(text, mode) { if (!nC || !nR) return; setEdit({ si: sel.a.si, ri: sel.a.ri, text, mode }); }
  function commit(moveC, moveR) {
    if (!edit || committing.current) return;
    committing.current = true;
    const v = numOrNull(edit.text), { si, ri } = edit;
    if (v === undefined) say('CFM must be a number of 0 or more. "' + edit.text + '" was not saved.');
    else if (v !== (valAt(si, ri) === '' ? null : valAt(si, ri))) writeCells([{ si, ri, v }]);
    setEdit(null);
    if (moveC || moveR) { const p = { si: clampC(si + moveC), ri: clampR(ri + moveR) }; select(p); }
    focusGrid();
    requestAnimationFrame(() => { committing.current = false; });
  }
  function cancel() { setEdit(null); focusGrid(); }
  function editorKey(e) {
    const k = e.key;
    if (k === 'Enter') { e.preventDefault(); commit(0, e.shiftKey ? -1 : 1); }
    else if (k === 'Tab') { e.preventDefault(); commit(e.shiftKey ? -1 : 1, 0); }
    else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
    else if (edit.mode === 'enter' && k.startsWith('Arrow')) {
      e.preventDefault();
      commit(k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0);
    }
  }

  /* ---- grid keyboard ---- */
  function onKey(e) {
    if (e.target !== grid.current || !nC || !nR) return;
    const k = e.key, mod = e.ctrlKey || e.metaKey, arrows = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] };
    if (arrows[k]) {
      e.preventDefault();
      const [dc, dr] = arrows[k], from = e.shiftKey ? sel.b : sel.a;
      const p = mod ? { si: dc ? (dc > 0 ? nC - 1 : 0) : from.si, ri: dr ? (dr > 0 ? nR - 1 : 0) : from.ri } : { si: clampC(from.si + dc), ri: clampR(from.ri + dr) };
      if (e.shiftKey) setSel({ a: sel.a, b: p }); else select(p);
    } else if (k === 'Tab') { e.preventDefault(); select({ si: clampC(sel.a.si + (e.shiftKey ? -1 : 1)), ri: sel.a.ri }); }
    else if (k === 'Enter' || k === 'F2') { e.preventDefault(); startEdit(String(valAt(sel.a.si, sel.a.ri)), 'edit'); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearBox(); }
    else if (k === 'Escape') { setSel({ a: sel.a, b: sel.a }); }
    else if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); setSel({ a: { si: 0, ri: 0 }, b: { si: nC - 1, ri: nR - 1 } }); }
    else if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); fillDown(); }
    else if (mod && (k === 'r' || k === 'R')) { e.preventDefault(); fillRight(); } else if (!mod && !e.altKey && k.length === 1) { e.preventDefault(); startEdit(k, 'enter'); }
  }
  /* fill down: top row of the selection into the rest, or the cell above into a single cell */
  function fillDown() {
    if (box.r0 === box.r1) { if (box.r0 > 0) writeCells(boxCells((si) => numOrNull(valAt(si, box.r0 - 1)))); }
    else writeCells(boxCells((si) => numOrNull(valAt(si, box.r0))));
  }
  function fillRight() {
    if (box.c0 === box.c1) { if (box.c0 > 0) writeCells(boxCells((si, ri) => numOrNull(valAt(box.c0 - 1, ri)))); }
    else writeCells(boxCells((si, ri) => numOrNull(valAt(box.c0, ri))));
  }
  /* menu and toolbar clipboard: async API (paste asks the browser for permission) */
  function copyBox(cut) {
    if (!nC || !nR) return;
    const t = boxTsv(); remember(t);
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { if (cut) clearBox(); say(cut ? 'Cut' : 'Copied'); }, () => say('The browser blocked the clipboard. Use Ctrl+C / Ctrl+X.'));
  }
  function pasteMenu() {
    if (!navigator.clipboard || !navigator.clipboard.readText) { say('Use Ctrl+V to paste'); return; }
    navigator.clipboard.readText().then(pasteText, () => say('The browser blocked reading the clipboard. Use Ctrl+V.'));
  }
  function insertFloor(ri, below) {
    const name = window.prompt('Name of the new floor', ''); if (name === null) return;
    const f = { id: uid(), label: name.trim().toUpperCase() };
    update((d) => { d.floors.splice(Math.max(0, Math.min(d.floors.length, ri + (below ? 1 : 0))), 0, f); });
    const at = nR ? ri + (below ? 1 : 0) : 0; select({ si: sel.a.si, ri: at });
  }
  function deleteFloors() {
    const ids = floors.slice(box.r0, box.r1 + 1).map((f) => f.id); if (!ids.length) return;
    if (!window.confirm('Delete ' + (ids.length === 1 ? 'floor ' + floors[box.r0].label : ids.length + ' floors') + ' and their CFM in every shaft?')) return;
    update((d) => { d.floors = d.floors.filter((f) => !ids.includes(f.id)); d.shafts.forEach((s) => ids.forEach((k) => { delete s.cfm[k]; delete s.over[k]; })); });
    select({ si: sel.a.si, ri: clampR(box.r0) });
  }
  function overrideSel() {
    const m = model[sel.a.si]; if (!m || !nR) return;
    openOverride(m, { blank: false, from: floors[box.r0].id, to: floors[box.r1].id, manual: false, size: '' });
  }
  function resetOverrides() {
    const keys = floors.slice(box.r0, box.r1 + 1).map((f) => f.id), ids = model.slice(box.c0, box.c1 + 1).map((m) => m.s.id);
    update((d) => ids.forEach((id) => { const s = d.shafts.find((x) => x.id === id); if (s) keys.forEach((k) => { delete s.over[k]; }); }));
    say('Sizes back to automatic');
  }
  sheetApi.current = { ready: nC > 0 && nR > 0, multi, cut: () => copyBox(true), copy: () => copyBox(false), paste: pasteMenu, clear: clearBox, fillDown, fillRight,
    selectAll: () => setSel({ a: { si: 0, ri: 0 }, b: { si: nC - 1, ri: nR - 1 } }), addShaft: () => addShaft(), insertFloor: (below) => insertFloor(nR ? sel.a.ri : 0, below), deleteFloors, overrideSel, resetOverrides,
    props: () => model[sel.a.si] && setProp(model[sel.a.si].s.id) };

  function cellItems() {
    const m = model[sel.a.si];
    return [
      { label: 'Cut', kbd: 'Ctrl+X', on: () => copyBox(true) }, { label: 'Copy', kbd: 'Ctrl+C', on: () => copyBox(false) }, { label: 'Paste', kbd: 'Ctrl+V', on: pasteMenu }, '-',
      { label: multi ? 'Clear selected cells' : 'Clear cell', kbd: 'Del', on: clearBox }, { label: 'Fill down', kbd: 'Ctrl+D', on: fillDown }, { label: 'Fill right', kbd: 'Ctrl+R', on: fillRight }, '-',
      { label: 'Override size for ' + (box.r0 === box.r1 ? 'this floor' : 'these floors') + '…', on: overrideSel, disabled: !m, primary: true }, { label: 'Reset sizes to automatic', on: resetOverrides }, '-',
      { label: 'Insert floor above', on: () => insertFloor(box.r0, false) }, { label: 'Insert floor below', on: () => insertFloor(box.r1, true) }, { label: box.r0 === box.r1 ? 'Delete floor' : 'Delete floors', on: deleteFloors, danger: true }, '-',
      { label: 'Shaft properties', on: () => m && setProp(m.s.id), disabled: !m },
    ];
  }
  function cellContext(e, si, ri) {
    e.preventDefault();
    if (edit) commit(0, 0);
    if (!inBox(si, ri)) select({ si, ri });
    focusGrid();
    /* items read the selection on the next render */
    requestAnimationFrame(() => setCm({ x: e.clientX, y: e.clientY, kind: 'cell' }));
  }
  function floorContext(e, ri) {
    e.preventDefault();
    if (!(ri >= box.r0 && ri <= box.r1)) setSel({ a: { si: sel.a.si < nC ? sel.a.si : 0, ri }, b: { si: sel.a.si < nC ? sel.a.si : 0, ri } });
    setCm({ x: e.clientX, y: e.clientY, kind: 'floor' });
  }
  function shaftContext(e, m, si) {
    e.preventDefault();
    setCm({ x: e.clientX, y: e.clientY, items: [
      { label: 'Shaft properties', on: () => setProp(m.s.id) },
      { label: 'Select column', on: () => setSel({ a: { si, ri: 0 }, b: { si, ri: Math.max(0, nR - 1) } }) }, '-',
      { label: 'Add shaft', on: addShaft },
      { label: 'Duplicate shaft', on: () => { const c = { ...JSON.parse(JSON.stringify(m.s)), id: uid(), name: m.s.name + ' COPY' };
        update((d) => { d.shafts.splice(d.shafts.findIndex((x) => x.id === m.s.id) + 1, 0, c); (d.groups.find((g) => g.id === activeG.id) || d.groups[0]).ids.push(c.id); }); } },
      { label: 'Clear CFM in this shaft', on: () => setShaft(m.s.id, (s) => { s.cfm = {}; s.over = {}; }) }, '-',
      { label: 'Remove from this group', on: () => toggleInGroup(m.s.id) },
      { label: 'Delete shaft', danger: true, on: () => { if (window.confirm('Delete shaft ' + m.s.name + ' and all its CFM?')) update((d) => { d.shafts = d.shafts.filter((x) => x.id !== m.s.id); d.groups.forEach((g) => { g.ids = g.ids.filter((x) => x !== m.s.id); }); }); } },
    ] });
  }
  const cmItems = cm && (cm.items || (cm.kind === 'floor'
    ? [{ label: 'Insert floor above', on: () => insertFloor(box.r0, false) }, { label: 'Insert floor below', on: () => insertFloor(box.r1, true) }, '-',
       { label: box.r0 === box.r1 ? 'Delete floor' : 'Delete floors', on: deleteFloors, danger: true }, { label: 'Edit floors…', on: () => setTab('floors') }]
    : cellItems()));

  function boxTsv() {
    const L = [];
    for (let ri = box.r0; ri <= box.r1; ri++) { const row = []; for (let si = box.c0; si <= box.c1; si++) row.push(valAt(si, ri)); L.push(row.join('\t')); }
    return L.join('\n');
  }
  function onCopy(e) { if (e.target !== grid.current) return; e.preventDefault(); const t = boxTsv(); remember(t); e.clipboardData.setData('text/plain', t); }
  function onCut(e) { if (e.target !== grid.current) return; onCopy(e); clearBox(); }
  /* Paste a block at the active cell. One value pasted over a selection fills the whole selection. */
  function onPaste(e) {
    if (e.target !== grid.current || !nC || !nR) return;
    e.preventDefault();
    pasteText((e.clipboardData || window.clipboardData).getData('text'));
  }
  function pasteText(text) {
    if (!nC || !nR) return;
    const lines = String(text).replace(/\r/g, '').split('\n');
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    const block = lines.map((l) => l.split('\t'));
    const ov = clip && clip.key === clipKey(text) ? clip.over : null; // custom sizes travel with an in-app copy
    let cells = [], bad = 0;
    if (block.length === 1 && block[0].length === 1) {
      const v = numOrNull(block[0][0]); if (v === undefined) { say('Paste skipped: "' + block[0][0] + '" is not a number'); return; }
      cells = boxCells(() => v).map((c) => (ov ? { ...c, over: ov[0][0] } : c));
    } else {
      block.forEach((row, dr) => row.forEach((c, dc) => {
        const si = box.c0 + dc, ri = box.r0 + dr; if (si >= nC || ri >= nR) return;
        const v = numOrNull(c); if (v === undefined) { bad++; return; }
        cells.push(ov ? { si, ri, v, over: ov[dr]?.[dc] ?? '' } : { si, ri, v });
      }));
      const h = Math.min(block.length, nR - box.r0), w = Math.min(Math.max(...block.map((r) => r.length)), nC - box.c0);
      setSel({ a: { si: box.c0, ri: box.r0 }, b: { si: box.c0 + w - 1, ri: box.r0 + h - 1 } });
    }
    writeCells(cells);
    const nOver = ov ? cells.filter((c) => c.over && c.v !== null).length : 0;
    say('Pasted ' + cells.length + ' cells' + (nOver ? ' with ' + nOver + ' custom size' + (nOver > 1 ? 's' : '') : '') + (bad ? ', skipped ' + bad + ' that were not numbers' : ''));
  }

  /* ---- mouse ---- */
  function cellAt(x, y) {
    const el = document.elementFromPoint(x, y), td = el && el.closest ? el.closest('td[data-c]') : null;
    if (!td) return null;
    const [si, ri] = td.getAttribute('data-c').split('-').map(Number);
    return { si, ri };
  }
  /* pointer loop with autoscroll near the edges */
  function track(e, upd, done, cls = '') {
    let pt = { x: e.clientX, y: e.clientY };
    document.body.classList.add('nosel'); if (cls) document.body.classList.add(cls);
    const tick = () => {
      const sc = scroller.current;
      if (sc) {
        const rc = sc.getBoundingClientRect();
        if (pt.y > rc.bottom - 28) sc.scrollTop += 16; else if (pt.y < rc.top + 76 && pt.y > rc.top - 40) sc.scrollTop -= 16;
        if (pt.x > rc.right - 28) sc.scrollLeft += 16; else if (pt.x < rc.left + 110 && pt.x > rc.left - 40) sc.scrollLeft -= 16;
      }
      upd(pt);
    };
    const move = (ev) => { pt = { x: ev.clientX, y: ev.clientY }; upd(pt); };
    const timer = setInterval(tick, 40);
    const end = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      clearInterval(timer); document.body.classList.remove('nosel'); if (cls) document.body.classList.remove(cls); done(ev);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  function cellDown(e, si, ri) {
    if (e.button !== 0 || (edit && edit.si === si && edit.ri === ri)) return;
    e.preventDefault();
    if (edit) commit(0, 0);
    focusGrid();
    if (e.shiftKey) { setSel({ a: sel.a, b: { si, ri } }); return; }
    const a = { si, ri }; let b = a;
    select(a);
    track(e, (pt) => { const c = cellAt(pt.x, pt.y); if (c && (c.si !== b.si || c.ri !== b.ri)) { b = c; setSel({ a, b }); } }, () => {});
  }
  /* fill handle: drag up or down to repeat the selected block's pattern into new rows */
  function startFill(e) {
    e.preventDefault(); e.stopPropagation();
    if (edit) commit(0, 0);
    const src = { ...box }, d = { ...src, to: src.r1 };
    setDrag({ ...d });
    track(e, (pt) => {
      const el = document.elementFromPoint(pt.x, pt.y), tr = el && el.closest ? el.closest('tr[data-r]') : null;
      const row = tr ? parseInt(tr.getAttribute('data-r'), 10) : -1;
      if (row >= 0 && row !== d.to) { d.to = row; setDrag({ ...d }); }
    }, (ev) => {
      setDrag(null); focusGrid();
      if (ev.type === 'pointercancel') return;
      const n = src.r1 - src.r0 + 1, rows = d.to > src.r1 ? [src.r1 + 1, d.to] : d.to < src.r0 ? [d.to, src.r0 - 1] : null;
      if (!rows) return;
      const mod = (x) => ((x % n) + n) % n, cells = [];
      for (let si = src.c0; si <= src.c1; si++) for (let ri = rows[0]; ri <= rows[1]; ri++) cells.push({ si, ri, v: numOrNull(valAt(si, src.r0 + mod(ri - src.r0))) });
      writeCells(cells);
      setSel({ a: { si: src.c0, ri: Math.min(src.r0, d.to) }, b: { si: src.c1, ri: Math.max(src.r1, d.to) } });
    }, 'filling');
  }

  function addShaft() {
    const s = mkShaftName('TX - ' + (state.shafts.length + 1));
    update((d) => { d.shafts.push(s); (d.groups.find((g) => g.id === activeG.id) || d.groups[0]).ids.push(s.id); });
    setProp(s.id); say('Added ' + s.name);
    requestAnimationFrame(() => { const el = document.getElementById('pName'); if (el) { el.focus(); el.select(); } if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; });
  }
  function fricOf(m, ri) {
    const r = m.rows[ri], none = { txt: '', bad: false, tip: '' };
    if (!r.served) return none;
    const a = analyze(r.cum, r.size); if (!a) return none;
    return { txt: a.fr.toFixed(3), bad: st.mode !== 'chart' && a.fr > frCeil(stFor(m.s, st)) + 1e-9, tip: r.cum + ' CFM in ' + r.size + ': ' + a.fr.toFixed(3) + ' in.wg/100ft, ' + Math.round(a.vel) + ' fpm' };
  }
  function sizeTip(z) {
    if (z.blank) return '';
    const a = analyze(z.cumMax, z.size);
    let t = z.size + ' - floors ' + labelOf(z.from) + (z.from !== z.to ? ' to ' + labelOf(z.to) : '') + ' - carries ' + z.cumMax + ' CFM';
    if (z.band) t += ' (' + z.band + ')';
    if (z.broke) t += ' - breaks a rule: ' + (st.mode === 'chart' ? 'over the chart capacity' : 'friction ceiling') + ', never shrink, max aspect, or allowed heights';
    if (a) t += ' - ' + Math.round(a.vel) + ' fpm, ' + a.fr.toFixed(3) + ' in.wg/100ft';
    return t;
  }
  /* value a fill drag will write into (si, ri), or undefined when the cell is not being filled */
  function fillPreview(si, ri) {
    if (!drag || si < drag.c0 || si > drag.c1) return undefined;
    if (!(ri > drag.r1 && ri <= drag.to) && !(ri < drag.r0 && ri >= drag.to)) return undefined;
    const n = drag.r1 - drag.r0 + 1;
    return valAt(si, drag.r0 + (((ri - drag.r0) % n) + n) % n);
  }
  const dcol = (id) => (rd && rd.id === id ? ' dcol' : '');
  const isNum = (t) => /^-?\d+$/.test(String(t).trim());
  /* roof row summary (screen only, not copied to Excel): the shaft total and the riser size at its largest airflow */
  function roofOf(m) {
    let best = -1;
    m.rows.forEach((r, i) => { if (r.served && (best < 0 || r.cum > m.rows[best].cum)) best = i; });
    if (best < 0) return { cum: '', size: '' };
    let k = best; while (k > 0 && m.sz[k].skip) k--;
    return { cum: m.rows[best].cum, size: m.sz[k].blank ? '' : m.sz[k].size };
  }
  const act = model[sel.a.si] && floors[sel.a.ri] ? model[sel.a.si].s.name + ' · Floor ' + floors[sel.a.ri].label : '';
  const z = zoom / 100;
  /* sticky offsets: row numbers at 0, floor column after them */
  const SL0 = { left: 0 }, SL1 = { left: RN };
  const TH_SUB = 'px-gutter-sm py-1 font-label text-label-sm ';
  const tint = (on) => (on ? 'bg-selection-tint text-primary' : 'bg-surface-container-low');

  return <main hidden={hidden} className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
    {/* left: hint + spreadsheet grid */}
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      <div className="flex items-center justify-between gap-gutter-sm px-gutter-md xl:px-gutter-lg py-gutter-xs bg-surface-container-low border-b border-outline-variant shrink-0">
        <p className="font-body text-body-sm text-on-surface-variant truncate min-w-0">Click or drag to select · type to edit · Ctrl+C/V · drag the square to fill · click a size to override</p>
        {act && <div className="flex items-center gap-gutter-md font-mono text-mono-sm text-on-surface-variant shrink-0 whitespace-nowrap">
          <span className="inline-flex items-center gap-gutter-xs"><span className="w-2 h-2 rounded-xs bg-accent inline-block"></span><span>{act}</span></span>
        </div>}
      </div>
      {!floors.length ? <p className="m-gutter-md px-gutter-md py-gutter-sm rounded-sm bg-selection-tint border border-accent/40 font-body text-body-sm">No floors yet. Set them up on the <button className="underline text-primary font-semibold" onClick={() => setTab('floors')}>Floors</button> page.</p>
        : !activeShafts.length && <p className="m-gutter-md px-gutter-md py-gutter-sm rounded-sm bg-selection-tint border border-accent/40 font-body text-body-sm">No shafts in this sheet yet. Use the <b>+</b> at the end of the header, or Edit sheet group to bring in existing shafts.</p>}

      <ScrollBox className="scroller bg-surface-container-lowest" boxRef={scroller} style={{ scrollPaddingTop: 76 * z, scrollPaddingLeft: (RN + FL) * z }}>
        <table ref={grid} tabIndex={0} className="sheet text-left select-none" onKeyDown={onKey} onCopy={onCopy} onCut={onCut} onPaste={onPaste} aria-label="CFM sheet"
          style={{ width: tableWidth, zoom: z }}>
          <colgroup>
            {st.showRef && <col style={{ width: RN }} />}
            <col style={{ width: FL }} />
            {model.map((m, si) => { const band = colOn(si) || prop === m.s.id ? 'bg-selection-tint/30' : si % 2 ? 'bg-surface-container-low/70' : '';
              return <Fragment key={m.s.id}><col className={band} style={{ width: W.cfm }} />{st.showCum && <col className={band} style={{ width: W.cum }} />}{st.showFric && <col className={band} style={{ width: W.fric }} />}<col className={band} style={{ width: W.size }} /></Fragment>; })}
            <col style={{ width: W.add }} />
          </colgroup>
          <thead className="sticky top-0 z-20">
            {/* Excel-style column letters */}
            {st.showRef && <tr className="bg-surface-container text-on-surface-variant">
              <th className="sticky z-30 bg-surface-container font-mono text-mono-sm text-center py-0.5" style={SL0}></th>
              <th className="sx sticky z-30 bg-surface-container font-mono text-mono-sm text-center py-0.5" style={SL1}>A</th>
              {Array.from({ length: nC * colsPer }, (_, c) => <th key={c} className={'font-mono text-mono-sm text-center py-0.5 ' + ((c + 1) % colsPer ? '' : 'sx ') + (colOn(Math.floor(c / colsPer)) ? 'bg-selection-tint text-primary' : '')}>{colLabel(c + 1)}</th>)}
              <th className="py-0.5"></th>
            </tr>}
            {/* FLOOR + shaft names + add */}
            <tr className="bg-surface-container-low">
              {st.showRef && <th className="sticky z-30 bg-surface-container font-mono text-mono-sm text-center text-on-surface-variant" style={SL0}>1</th>}
              <th rowSpan={2} className="hd r1 lf sx sticky z-30 bg-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm text-on-surface-variant text-left align-middle" style={SL1}>FLOOR</th>
              {model.map((m, si) => {
                const on = colOn(si) || prop === m.s.id;
                return <th key={m.s.id} colSpan={colsPer} data-sid={m.s.id} onContextMenu={(e) => shaftContext(e, m, si)}
                  className={'sx px-gutter-sm py-gutter-xs text-center ' + (on ? 'bg-selection-tint shadow-[inset_0_2px_0_rgb(var(--c-accent))]' : 'bg-surface-container-low') + (rd && rd.id === m.s.id ? ' dr-src' : '')}
                  onClick={(e) => { setProp(m.s.id); if (e.target.tagName !== 'INPUT') setSel({ a: { si, ri: 0 }, b: { si, ri: Math.max(0, nR - 1) } }); }}>
                  <div className="flex items-center justify-center gap-gutter-xs min-w-0">
                    <span title="Drag to reorder" className={'inline-flex cursor-grab touch-none ' + (on ? 'text-primary' : 'text-on-surface-variant')} onPointerDown={(e) => startReorder(e, 'sheet', m.s.id)}><Icon name="drag_indicator" size={14} /></span>
                    <Txt id={'nm-' + m.s.id} value={m.s.name} aria-label="Shaft name" size={Math.max(2, m.s.name.length)}
                      className={'min-w-0 max-w-full bg-transparent border border-transparent hover:border-outline-variant focus:border-accent focus:bg-field rounded-xs px-0.5 text-center font-headline text-label-lg focus:outline-none ' + (on ? 'text-primary' : 'text-on-surface')}
                      onChange={(v) => setShaft(m.s.id, (s) => { s.name = v; })}
                      onBlur={() => setShaft(m.s.id, (s) => { s.name = s.name.trim() || 'TX'; })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); focusGrid(); } }} />
                  </div>
                </th>;
              })}
              <th rowSpan={2} className="bg-surface-container-low px-gutter-xs py-gutter-xs text-center align-middle">
                <button type="button" onClick={addShaft} title="Add shaft" aria-label="Add shaft" className="w-7 h-7 inline-flex items-center justify-center rounded-sm hover:bg-surface-container text-on-surface-variant hover:text-accent transition-colors duration-state-change"><Icon name="add" size={18} /></button>
              </th>
            </tr>
            {/* CFM / C.CFM / FRIC / SIZE */}
            <tr className="bg-surface-container-low text-on-surface-variant">
              {st.showRef && <th className="sticky z-30 bg-surface-container font-mono text-mono-sm text-center" style={SL0}>2</th>}
              {model.map((m, si) => { const c = tint(colOn(si)); return <Fragment key={m.s.id}>
                <th data-col={m.s.id} className={TH_SUB + 'text-right ' + c}>CFM</th>
                {st.showCum && <th data-col={m.s.id} className={TH_SUB + 'text-right ' + c}>C.CFM</th>}
                {st.showFric && <th data-col={m.s.id} className={TH_SUB + 'text-right ' + c}>FRIC</th>}
                <th data-col={m.s.id} className={TH_SUB + 'sx text-center ' + c}>SIZE</th>
              </Fragment>; })}
            </tr>
          </thead>
          <tbody className="font-mono text-mono-sm tabular-nums">
            {st.showRoof && <tr className="bg-surface-container-low">
              {st.showRef && <td className="sticky z-10 bg-surface-container text-center text-on-surface-variant py-1" style={SL0}>3</td>}
              <th className="sx sticky z-10 bg-surface-container-low px-gutter-sm py-1 font-label text-label-sm text-on-surface text-left" style={SL1}>{st.roofLabel}</th>
              {model.map((m) => { const r = roofOf(m); return <Fragment key={m.s.id}>
                <td data-col={m.s.id} className={'px-gutter-sm py-1 text-right text-on-surface-variant' + dcol(m.s.id)} title="Shaft total (not copied to Excel)">{r.cum}</td>
                {st.showCum && <td data-col={m.s.id} className={'px-gutter-sm py-1' + dcol(m.s.id)}></td>}
                {st.showFric && <td data-col={m.s.id} className={'px-gutter-sm py-1' + dcol(m.s.id)}></td>}
                <td data-col={m.s.id} className={'sx px-gutter-sm py-1 text-center font-semibold' + dcol(m.s.id)} title="Riser size (not copied to Excel)">{r.size}</td>
              </Fragment>; })}
              <td></td>
            </tr>}
            {floors.map((f, ri) => <tr key={f.id} data-r={ri}>
              {st.showRef && <td className="sticky z-10 bg-surface-container text-center text-on-surface-variant py-1" style={SL0}>{ri + rowOff}</td>}
              <th onContextMenu={(e) => floorContext(e, ri)} style={SL1}
                className={'sx sticky z-10 px-gutter-sm py-1 text-left font-normal truncate ' + (isNum(f.label) ? '' : 'font-label text-label-sm ') + (rowOn(ri) ? 'bg-selection-tint text-primary !font-semibold' : 'bg-surface-container-low text-on-surface')}>{f.label}</th>
              {model.map((m, si) => {
                const r = m.rows[ri], zz = m.sz[ri];
                const inDrag = drag && si >= drag.c0 && si <= drag.c1 && ri >= Math.min(drag.r0, drag.to) && ri <= Math.max(drag.r1, drag.to);
                const isAct = sel.a.si === si && sel.a.ri === ri, editing = edit && edit.si === si && edit.ri === ri;
                const cls = 'cfm relative px-gutter-sm py-1 text-right cursor-cell' + (inDrag ? ' dfill' : '') + (inBox(si, ri) && (multi || isAct) ? ' bg-selection-tint' : '') + (isAct ? ' act' : '') + dcol(m.s.id);
                const fr = st.showFric ? fricOf(m, ri) : null, pv = fillPreview(si, ri);
                return <Fragment key={m.s.id}>
                  <td className={cls} data-col={m.s.id} data-c={si + '-' + ri} onPointerDown={(e) => cellDown(e, si, ri)} onContextMenu={(e) => cellContext(e, si, ri)}
                    onDoubleClick={() => { select({ si, ri }); setEdit({ si, ri, text: String(valAt(si, ri)), mode: 'edit' }); }}>
                    {editing ? <input ref={editor} className="cin" inputMode="decimal" aria-label={m.s.name + ' floor ' + f.label + ' CFM'} value={edit.text}
                      onChange={(e) => setEdit({ ...edit, text: e.target.value })} onKeyDown={editorKey} onBlur={() => commit(0, 0)} />
                      : pv !== undefined ? <span className="pv">{pv}</span> : (r.served ? r.cfm : '')}
                    {(drag ? si === drag.c1 && ri === (drag.to > drag.r1 ? drag.to : drag.r1) : box.c1 === si && box.r1 === ri) && !edit && <span className="fh" title="Drag up or down to fill" onPointerDown={startFill}></span>}
                  </td>
                  {st.showCum && <td data-col={m.s.id} className={'ro px-gutter-sm py-1 text-right text-on-surface-variant' + dcol(m.s.id)}>{r.served ? r.cum : ''}</td>}
                  {st.showFric && <td data-col={m.s.id} title={fr.tip} className={'ro px-gutter-sm py-1 text-right' + (fr.bad ? ' text-error font-semibold' : ' text-on-surface-variant') + dcol(m.s.id)}>{fr.txt}</td>}
                  {!zz.skip && <td data-col={m.s.id} rowSpan={zz.span} title={sizeTip(zz)} onClick={() => openOverride(m, zz)}
                    className={'sx px-gutter-sm py-1 text-center align-middle' + dcol(m.s.id) + (zz.blank ? '' : ' cursor-pointer hover:bg-selection-tint transition-colors duration-state-change')
                      + (zz.manual ? ' font-bold text-primary' : '') + (zz.size === 'N/A' ? ' text-error font-semibold' : '')}>
                    {zz.blank ? '' : zz.broke ? <span className="border-b-2 border-dotted border-error">{zz.size}</span> : zz.size}
                  </td>}
                </Fragment>;
              })}
              <td></td>
            </tr>)}
          </tbody>
        </table>
      </ScrollBox>
    </div>
    {prop && <Properties sid={prop} onSelect={setProp} />}
    <ContextMenu at={cm && { ...cm, items: cmItems }} onClose={() => { setCm(null); focusGrid(); }} />
  </main>;
}
